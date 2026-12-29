// Verifica, num Postgres local de verdade, a leitura dos pedidos da porta Bitcoin em três fontes: bastam duas que concordem, uma só nunca
// chega, e uma fonte em baixo, atrasada, ilegível ou a mentir não fecha a porta nem a engana. Sem rede. Sai 2 se não houver Postgres.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const LEITURA = ler('supabase/origem/orum_porta_leitura.sql'), TODA = ler('supabase/migrations/20261229170000_porta_btc_tres_fontes.sql');
const SQL = TODA.slice(0, TODA.indexOf('-- o saldo de uma morada'));
const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin';
if (!existsSync(join(BIN, 'pg_ctl'))) { console.error('não verificado: sem Postgres local (PG_BIN)'); process.exit(2); }
const dir = mkdtempSync(join(tmpdir(), 'fontes-')); chmodSync(dir, 0o777);
const root = process.getuid && process.getuid() === 0;
const pg = (c, a) => execFileSync(root ? 'runuser' : join(BIN, c), root ? ['-u', 'postgres', '--', join(BIN, c), ...a] : a, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], cwd: dir });
const psql = (db, sql) => execFileSync('psql', ['-h', dir, '-p', '5497', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const BASE = `create schema net; create schema orum_porta; create role anon; create role authenticated; create role service_role;
create table net.pedidos (id bigint generated always as identity, url text); create table net._http_response (id bigint, status_code int, content text);
create function net.http_get(url text, timeout_milliseconds int) returns bigint language sql as 'insert into net.pedidos (url) values (url) returning id';
create function orum_porta.casa() returns text[] language sql as $$ select array['bc1qcasa'] $$;
`.replace(/create role \w+;/g, (x) => `do $r$ begin ${x} exception when duplicate_object then null; end $r$;`);
const tx = (o = {}) => ({ txid: 'ab', vin: [{ prevout: { scriptpubkey_address: o.de || 'bc1qfora' } }], vout: [{ scriptpubkey_address: o.para || 'bc1qpedido', value: o.sats ?? 1280 }], status: o.bloco === 0 ? { confirmed: false } : { confirmed: true, block_height: o.bloco || 982000, block_time: o.hora || Math.floor(Date.now() / 1000) } });
let id = 0;
function suite(db, sql) {
  psql('postgres', `create database ${db}`); psql(db, BASE + LEITURA + sql);
  assert.equal(psql(db, "select has_function_privilege('anon', 'orum_porta.lista_de(text)', 'execute') or has_function_privilege('service_role', 'orum_porta.fontes()', 'execute')"), 'f');
  // cada fonte: [transacções | texto | null (não respondeu ainda) | número (erro HTTP com um corpo que parece bom)], altura
  const lerPedido = (fontes, { colhe = 1, idade = '0' } = {}) => {
    const n = ++id, u = `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
    psql(db, `insert into orum_porta.pedidos (id, idx, endereco, valor_sats, recurso, segredo_sha256, estado) values ('${u}', ${n}, 'bc1qpedido', 1280, 'licenca:x', 's', 'SEM_PAGAMENTO') on conflict do nothing`);
    const l = psql(db, `select orum_porta.olhar('${u}')`), req = psql(db, `select array_to_string(req, ',') from orum_porta.leituras where id=${l}`).split(','); assert.equal(req.length, 6, 'três fontes, duas perguntas a cada');
    const urls = psql(db, `select url from net.pedidos where id in (${req}) order by id`).split('\n'); assert.equal(new Set(urls.map((x) => new URL(x).host)).size, 3);
    fontes.forEach(([c, h = 982001], i) => { if (c === null) return; const corpo = typeof c === 'number' ? JSON.stringify([tx()]) : typeof c === 'string' ? c : JSON.stringify(c), st = typeof c === 'number' ? c : 200;
      psql(db, `insert into net._http_response values (${req[2 * i]}, ${st}, $c$${corpo}$c$), (${req[2 * i + 1]}, 200, '${h}')`); });
    if (idade !== '0') psql(db, `update orum_porta.leituras set pedida_em = now() - interval '${idade}' where id=${l}`);
    let r; for (let k = 0; k < colhe; k++) r = JSON.parse(psql(db, `select orum_porta.colher(${l})`));
    const p = JSON.parse(psql(db, `select to_jsonb(p) from orum_porta.pedidos p where id='${u}'`)), fechada = psql(db, `select fechada_em is not null from orum_porta.leituras where id=${l}`) === 't';
    psql(db, `update orum_porta.pedidos set endereco='x${n}' where id='${u}'`); return { r, p, fechada };
  };
  const P = [[tx()]], V = [[]];
  let x = lerPedido([P, P, P]); assert.equal(x.r.estado, 'PAGO'); assert.equal(x.p.estado, 'PAGO'); assert.deepEqual(x.p.txid, ['ab']); assert.equal(x.fechada, true);
  for (const mau of [[null], [500], [429], ['<html>'], ['{"erro":1}'], [''], V, [[tx({ sats: 1279 })]], [[tx()], 'abc'], [[tx({ bloco: 981999 })]]]) for (const i of [0, 1, 2]) { const f = [P, P, P]; f[i] = mau; x = lerPedido(f); assert.equal(x.p.estado, 'PAGO', `uma fonte má não fecha a porta: ${JSON.stringify(mau).slice(0, 40)} em ${i}`); assert.equal(x.fechada, true); }
  // uma só nunca chega, diga o que disser
  for (const mau of [[null], [500], ['<html>']]) for (const i of [0, 1, 2]) { const f = [mau, mau, mau]; f[i] = P; x = lerPedido(f); assert.equal(x.r.estado, 'INCOMPLETO'); assert.equal(x.p.estado, 'SEM_PAGAMENTO'); assert.equal(x.fechada, false); }
  for (const i of [0, 1, 2]) { const f = [V, V, V]; f[i] = P; x = lerPedido(f); assert.notEqual(x.p.estado, 'PAGO', 'uma fonte a mentir não entrega'); }
  // duas que discordam esperam pela terceira; se as três discordam, diz-se
  x = lerPedido([P, V, [null]]); assert.equal(x.r.estado, 'INCOMPLETO'); assert.equal(x.fechada, false);
  x = lerPedido([P, V, [500]]); assert.equal(x.r.estado, 'DISCORDAM'); assert.equal(x.p.estado, 'DISCORDAM'); assert.equal(x.fechada, true);
  x = lerPedido([P, V, [[tx({ sats: 5 })]]]); assert.equal(x.p.estado, 'DISCORDAM');
  // as regras de sempre continuam
  const tres = (o) => [[[tx(o)]], [[tx(o)]], [500]];
  assert.equal(lerPedido(tres({ bloco: 0 })).p.estado, 'AGUARDA_CONFIRMACAO'); assert.equal(lerPedido(tres({ sats: 1279 })).p.estado, 'INSUFICIENTE'); assert.equal(lerPedido(tres({ de: 'bc1qcasa' })).p.estado, 'DA_CASA'); assert.equal(lerPedido(tres({ para: 'bc1qoutro' })).p.estado, 'SEM_PAGAMENTO');
  assert.equal(lerPedido(tres({ hora: Math.floor(Date.now() / 1000) + 2 * 86400 })).p.estado, 'PAGO_TARDE');
  x = lerPedido([P, P, P], { idade: '11 minutes' }); assert.equal(x.r.estado, 'INCOMPLETO', 'uma leitura velha não decide'); assert.equal(x.p.estado, 'SEM_PAGAMENTO');
  x = lerPedido([P, P, P], { colhe: 2 }); assert.equal(x.r.estado, 'PAGO');
  // uma leitura antiga, de duas fontes, ainda se colhe depois da mudança
  psql(db, `insert into orum_porta.pedidos (id, idx, endereco, valor_sats, recurso, segredo_sha256, estado) values ('00000000-0000-0000-0000-999999999999', 99999, 'bc1qpedido', 1280, 'licenca:x', 's', 'SEM_PAGAMENTO'); insert into net._http_response values (900001,200,$c$${JSON.stringify([tx()])}$c$),(900002,200,'982001'),(900003,200,$c$${JSON.stringify([tx()])}$c$),(900004,200,'982001')`);
  assert.equal(JSON.parse(psql(db, "with l as (insert into orum_porta.leituras (pedido, req) values ('00000000-0000-0000-0000-999999999999', array[900001,900002,900003,900004]) returning id) select id from l").replace(/^/, '')) > 0, true);
  assert.equal(JSON.parse(psql(db, 'select orum_porta.colher(max(id)) from orum_porta.leituras')).estado, 'PAGO');
  // a vigia: novos de 4 em 4 minutos, velhos uma vez por dia, até 90 dias
  psql(db, 'truncate orum_porta.leituras, orum_porta.pedidos; truncate net._http_response');
  const velho = (k, dias, estado = 'SEM_PAGAMENTO', recurso = 'licenca:x') => psql(db, `insert into orum_porta.pedidos (id, idx, endereco, valor_sats, recurso, segredo_sha256, estado, criado_em) values ('00000000-0000-0000-0001-${String(k).padStart(12, '0')}', ${k}, 'm${k}', 1280, '${recurso}', 's', '${estado}', now() - interval '${dias} days')`);
  velho(1, 0); velho(2, 6); velho(3, 30); velho(4, 89); velho(5, 91); velho(6, 1, 'PAGO'); velho(7, 1, 'SEM_PAGAMENTO', 'ensaio');
  const vela = () => psql(db, 'select orum_porta.velar()'), recua = (t) => psql(db, `update orum_porta.leituras set pedida_em = pedida_em - interval '${t}'`);
  assert.equal(vela(), '4', 'os quatro até 90 dias'); assert.equal(vela(), '0', 'não repete logo'); recua('5 minutes'); assert.equal(vela(), '2', 'só os da semana voltam depressa'); recua('25 hours'); assert.equal(vela(), '4');
  psql(db, "insert into orum_porta.leituras (pedido, req) values ('00000000-0000-0000-0001-000000000006', '{}')"); recua('4 days'); vela(); assert.equal(psql(db, "select count(*) from orum_porta.leituras where pedido='00000000-0000-0000-0001-000000000006'"), '1', 'a última leitura de um pago fica'); assert.equal(psql(db, 'select max(c) from (select count(*) c from orum_porta.leituras group by pedido) x'), '1', 'leituras velhas saem, a última fica');
  for (let k = 10; k < 30; k++) velho(k, 1); assert.equal(vela(), '8', 'no máximo oito por passagem');
}
const estragos = [["not in ('DISCORDAM','INCOMPLETO')", "not in ('INCOMPLETO')"], ['array_remove(orum_porta.casa(),p.endereco),txs[i],tips[i],txs[k],tips[k]', 'array_remove(orum_porta.casa(),p.endereco),txs[i],tips[i],txs[i],tips[i]'], ["exception when others then return null; end $f$", 'end $f$'],
  ["case when a.status_code=200 then a.content end", 'a.content'], ["or not (select bool_and(x) from unnest(chegou) x)", ''], ["if l.pedida_em<now()-interval '10 minutes' then return jsonb_build_object('estado','INCOMPLETO'); end if;", ''], [",'https://mempool.emzy.de/api'", ''], ["interval '90 days'", "interval '7 days'"], ["else interval '1 day' end", "else interval '4 minutes' end"], ['limit 8', 'limit 80'],
  [' and exists (select 1 from orum_porta.leituras y where y.pedido = le.pedido and y.id > le.id)', ''], ["btrim(t) ~ '^[0-9]{6,8}$'", 'true'], ['for i in 1..m-1 loop for k in i+1..m loop', 'for i in 1..1 loop for k in 2..2 loop'], ['a.id is not null and b.id is not null', 'true']];
// os revoke vivem no fim da migração; aqui só os das funções desta parte
const comRevoke = (s) => s + "\nrevoke all on function orum_porta.fontes(), orum_porta.lista_de(text), orum_porta.altura_de(text) from public, anon, authenticated, service_role;";
assert.match(TODA, /revoke all on function orum_porta\.fontes\(\), orum_porta\.lista_de\(text\), orum_porta\.altura_de\(text\), orum_porta\.saldo_de\(integer,text\) from public, anon, authenticated, service_role;/);
let apanhados = 0;
try {
  pg('initdb', ['-D', join(dir, 'd'), '-A', 'trust', '-U', 'postgres', '-E', 'UTF8']); pg('pg_ctl', ['-D', join(dir, 'd'), '-w', '-l', join(dir, 'log'), '-o', `-p 5497 -k ${dir} -c listen_addresses=''`, 'start']);
  suite('bom', comRevoke(SQL));
  for (const [k, [a, b]] of estragos.entries()) { assert.ok(SQL.includes(a), 'estrago sem alvo: ' + a); let ok = false; try { suite('mau' + k, comRevoke(SQL.replaceAll(a, b))); } catch { ok = true; } assert.ok(ok, 'estrago não apanhado: ' + a); apanhados++; }
} finally { try { pg('pg_ctl', ['-D', join(dir, 'd'), '-m', 'immediate', 'stop']); } catch {} rmSync(dir, { recursive: true, force: true }); }
console.log(`PASS porta-btc-fontes: duas de três, 10 avarias em cada fonte, vigia até 90 dias; ${apanhados} estragos apanhados`);
