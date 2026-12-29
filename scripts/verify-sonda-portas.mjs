// Verifica a sonda das portas pagas (migração 20261229103000) num Postgres local de verdade, com pg_net e pg_cron simulados.
// Precisa dos binários do Postgres (PG_BIN, por omissão /usr/lib/postgresql/16/bin). Acaba com estragos propositados.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const SQL = ler('supabase/migrations/20261229103000_ora_sonda_portas.sql') + '\n' + ler('supabase/migrations/20261229141000_sonda_ve_a_porta_btc.sql');
const ALERTA = ler('scripts/sql/sonda-portas-alerta.sql');
const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin';
if (!existsSync(join(BIN, 'pg_ctl'))) { console.error('não verificado: sem Postgres local (PG_BIN)'); process.exit(2); }

// as portas sondadas são as pagas do catálogo
const cat = JSON.parse(ler('catalogo.json'));
const pagas = [...cat.ler, ...cat.outras_leituras_internas, ...cat.usar_arte].map((x) => new URL(x.url).pathname).sort();
const sondadas = [...SQL.match(/unnest\(array\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).concat('/btc').sort(); // /btc entra pela segunda migração; o Postgres local corre as duas
assert.deepEqual(sondadas, pagas, 'a sonda cobre exactamente as portas pagas do catálogo');

const dir = mkdtempSync(join(tmpdir(), 'sonda-')); chmodSync(dir, 0o777);
const root = process.getuid && process.getuid() === 0;
const pg = (cmd, args, input) => execFileSync(root ? 'runuser' : join(BIN, cmd), root ? ['-u', 'postgres', '--', join(BIN, cmd), ...args] : args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], cwd: dir });
const psql = (db, sql) => execFileSync('psql', ['-h', dir, '-p', '5499', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();

const BASE = `create schema net; create schema cron;
create table net.pedidos (id bigint generated always as identity, url text, headers jsonb);
create table net._http_response (id bigint, status_code int, headers jsonb, content text, error_msg text);
create function net.http_get(url text, params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint language sql as
  'insert into net.pedidos (url, headers) values (url, headers) returning id';
create table cron.jobs (nome text, horario text, comando text);
create function cron.schedule(text, text, text) returns bigint language sql as 'insert into cron.jobs values ($1,$2,$3); select 1::bigint';`;

const um = (db, q) => JSON.parse(psql(db, `select to_jsonb(t) from (${q}) t`) || 'null');
function suite(db, sql) {
  psql('postgres', `create database ${db}`);
  psql(db, BASE); psql(db, sql);
  const tick = () => psql(db, 'select public.ora_sonda_portas_tick()');
  // responde a última batida e lê
  const casos = [
    [402, { 'X-Ora-Via': 'vercel-directa' }, '{}', null, 'responde'],
    [403, { 'X-Vercel-Mitigated': 'challenge' }, '<html>', null, 'vercel_desafio'],
    [403, {}, '<title>Vercel Security Checkpoint</title>', null, 'vercel_desafio'],
    [403, { 'x-vercel-mitigated': 'deny' }, '', null, 'vercel_bloqueio'],
    [429, {}, '', null, 'limite'],
    [503, {}, '', null, 'erro_servidor'],
    [200, {}, '', null, 'inesperado'],
    [null, null, null, 'Timeout of 20000 ms', 'sem_resposta'],
  ];
  for (const [estado, cab, corpo, erro, causa] of casos) {
    tick();
    const u = um(db, 'select id, pedido_id from public.ora_sonda_portas order by id desc limit 1');
    const q = (v) => v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`;
    psql(db, `insert into net._http_response values (${u.pedido_id}, ${estado ?? 'null'}, ${cab ? q(JSON.stringify(cab)) : 'null'}, ${q(corpo)}, ${q(erro)})`);
    tick();
    const l = um(db, `select causa, estado, sinais from public.ora_sonda_portas where id = ${u.id}`);
    assert.equal(l.causa, causa, `${estado} ${causa}`); assert.equal(l.estado, estado);
    if (causa === 'vercel_bloqueio') assert.equal(l.sinais['x-vercel-mitigated'], 'deny');
    if (causa === 'responde') { assert.ok(!('corpo' in l.sinais), 'o desafio de pagamento não se guarda'); assert.equal(l.sinais['x-ora-via'], 'vercel-directa'); }
  }
  // roda as 12 portas sem repetir, e cada batida diz quem é
  const urls = psql(db, 'select url from net.pedidos order by id limit 12').split('\n');
  assert.equal(new Set(urls).size, 12); assert.ok(urls.every((u) => u.startsWith('https://ora-x402-gateway.vercel.app/')));
  assert.equal(psql(db, 'select url from net.pedidos order by id offset 12 limit 1'), urls[0], 'volta à primeira');
  const h = um(db, 'select headers from net.pedidos limit 1').headers;
  assert.ok(/^ORUM-/.test(h['user-agent'])); assert.ok(!Object.keys(h).some((k) => /payment/i.test(k)), 'nunca leva pagamento');
  // sem resposta guardada há mais de uma hora: por ler, não é recusa
  psql(db, "insert into public.ora_sonda_portas (porta, pedido_id, enviado_em) values ('/gas', 999999, now() - interval '2 hours'), ('/gas', 999998, now() - interval '91 days')");
  tick();
  assert.equal(um(db, 'select causa from public.ora_sonda_portas where pedido_id = 999999').causa, 'por_ler');
  assert.equal(um(db, 'select count(*)::int n from public.ora_sonda_portas where pedido_id = 999998').n, 0, 'apaga com mais de 90 dias');
  const s = um(db, 'select sum(lidas)::int lidas, sum(recusas)::int recusas, sum(por_ler)::int por_ler, sum(desafios_vercel)::int d from public.ora_sonda_portas_resumo');
  assert.deepEqual(s, { lidas: 8, recusas: 7, por_ler: 1, d: 2 });
  for (const t of ['ora_sonda_portas', 'ora_sonda_portas_resumo']) assert.equal(psql(db, `select has_table_privilege('anon', 'public.${t}', 'select')`), 'f', 'o público não lê ' + t);
  assert.equal(psql(db, "select has_function_privilege('anon', 'public.ora_sonda_portas_tick()', 'execute')"), 'f', 'o público não bate');
  assert.equal(psql(db, "select relrowsecurity from pg_class where relname = 'ora_sonda_portas'"), 't');
  assert.equal(psql(db, 'select horario from cron.jobs'), '2-59/5 * * * *');
}

// a regra de aviso da passagem diária: só duas recusas seguidas da mesma porta
function alerta(db, q) {
  psql(db, 'truncate public.ora_sonda_portas');
  const ler26 = () => um(db, q);
  assert.deepEqual(ler26(), { lidas: 0, portas_lidas: 0, alertas: [] }, 'sem leituras não há alerta nem leitura');
  const bate = (porta, causa, ha) => psql(db, `insert into public.ora_sonda_portas (porta, causa, enviado_em) values ('${porta}', '${causa}', now() - interval '${ha}')`);
  bate('/gas', 'limite', '5 hours'); bate('/gas', 'responde', '4 hours'); bate('/gas', 'limite', '3 hours'); // duas, mas não seguidas
  bate('/leitura', 'erro_servidor', '2 hours'); // uma só
  bate('/campo', 'limite', '40 hours'); bate('/campo', 'limite', '30 hours'); // fora da janela
  bate('/kernel', 'vercel_desafio', '1 hour'); bate('/oraculo', 'vercel_desafio', '50 minutes'); // uma em cada porta
  assert.deepEqual(ler26().alertas, []);
  bate('/sedimento', 'vercel_desafio', '3 hours'); bate('/sedimento', 'por_ler', '2 hours'); bate('/sedimento', 'erro_servidor', '1 hour');
  const r = ler26();
  assert.equal(r.lidas, 8); assert.equal(r.portas_lidas, 5);
  assert.equal(r.alertas.length, 1);
  assert.deepEqual([r.alertas[0].porta, r.alertas[0].pares, r.alertas[0].causas], ['/sedimento', 1, ['erro_servidor', 'vercel_desafio']]);
}

const estragosAlerta = [
  ["where l.causa <> 'responde' and l.antes <> 'responde'", "where l.causa <> 'responde'"],
  ["and causa <> 'por_ler' and", 'and'],
  ['partition by porta order by', 'order by'],
  ["interval '26 hours'", "interval '26 days'"],
  ['(values (l.antes), (l.causa))', '(values (l.causa))'],
];

const estragos = [
  ["when estado = 402 then 'responde'", "when estado in (200, 402) then 'responde'"],
  ["when estado is null then 'sem_resposta'", "when estado is null then 'responde'"],
  [" or coalesce(corpo, '') like '%Vercel Security Checkpoint%'", ''],
  ["set causa = 'por_ler'", "set causa = 'sem_resposta'"],
  ["order by u.uid asc nulls first, t.n", 'order by t.n'],
  ["where causa not in ('responde', 'por_ler')) as recusas", "where causa <> 'responde') as recusas"],
  ["'user-agent', 'ORUM-Sonda-Portas/1'", "'user-agent', 'Sonda/1'"],
  ['enable row level security', 'disable row level security'],
  ['revoke all on table public.ora_sonda_portas from anon, authenticated;', 'grant select on public.ora_sonda_portas to anon;'],
  ['revoke all on function public.ora_sonda_portas_tick() from public, anon, authenticated;', ''],
  ["case when r.status_code is distinct from 402 then left(r.content, 200) end", 'left(r.content, 200)'],
];
let apanhados = 0;
try {
  pg('initdb', ['-D', join(dir, 'db'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8']);
  execFileSync(root ? 'runuser' : join(BIN, 'pg_ctl'), [...(root ? ['-u', 'postgres', '--', join(BIN, 'pg_ctl')] : []), '-D', join(dir, 'db'), '-l', join(dir, 'log'), '-o', `-k ${dir} -p 5499 -c listen_addresses=''`, '-w', 'start'], { stdio: 'ignore', cwd: dir });
  psql('postgres', 'create role anon; create role authenticated; create role service_role;');
  suite('original', SQL);
  alerta('original', ALERTA);
  for (const [de, para] of estragosAlerta) {
    assert.ok(ALERTA.includes(de), 'estrago sem alvo: ' + de);
    try { alerta('original', ALERTA.replace(de, para)); console.error('NÃO apanhado: ' + de); } catch { apanhados++; }
  }
  for (const [i, [de, para]] of estragos.entries()) {
    assert.ok(SQL.includes(de), 'estrago sem alvo: ' + de);
    try { suite('estrago' + i, SQL.replace(de, para)); console.error('NÃO apanhado: ' + de); } catch { apanhados++; }
  }
} finally {
  try { pg('pg_ctl', ['-D', join(dir, 'db'), '-m', 'immediate', 'stop']); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
assert.equal(apanhados, estragos.length + estragosAlerta.length);
console.log(`PASS sonda-portas: ${pagas.length} portas, 8 causas e a regra de aviso num Postgres local, ${apanhados} estragos apanhados`);
