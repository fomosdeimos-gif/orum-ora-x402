// Verifica o envio das moradas da porta Bitcoin para a sagrada, num Postgres local de verdade. O juiz é o OpenSSL do Node, que não
// partilha código com a curva escrita em SQL: relê a transacção, refaz o resumo BIP 143 e confere cada assinatura. A cadeia é simulada
// e nada é difundido. Sai 2 (não verificado) se não houver Postgres local.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, createHmac, createECDH, createPublicKey, pbkdf2Sync, verify as confere } from 'node:crypto';
import { createRequire } from 'node:module';
const { scriptDe, lerTx } = createRequire(import.meta.url)('../api/_leitura-pagamento-btc.js');
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const CURVA = ler('supabase/origem/orum_porta_curva.sql'), SQL = ler('supabase/migrations/20261229160000_porta_btc_recolher.sql') + '\n' + ler('supabase/migrations/20261229161000_porta_btc_recolher_por_ler.sql') + '\n' + ler('supabase/migrations/20261229170000_porta_btc_tres_fontes.sql').replace(/create or replace function orum_porta\.(olhar|colher|velar)\([\s\S]*?end \$(function)?\$;/g, ''); // a leitura dos pedidos tem o seu verificador
const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin';
if (!existsSync(join(BIN, 'pg_ctl'))) { console.error('não verificado: sem Postgres local (PG_BIN)'); process.exit(2); }
const SAGRADA = 'bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf';
const sha = (b) => createHash('sha256').update(b).digest(), dsha = (b) => sha(sha(b)), h160 = (b) => createHash('ripemd160').update(sha(b)).digest();
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

const dir = mkdtempSync(join(tmpdir(), 'recolher-')); chmodSync(dir, 0o777);
const root = process.getuid && process.getuid() === 0;
const pg = (cmd, args) => execFileSync(root ? 'runuser' : join(BIN, cmd), root ? ['-u', 'postgres', '--', join(BIN, cmd), ...args] : args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], cwd: dir });
const psql = (db, sql) => execFileSync('psql', ['-h', dir, '-p', '5498', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1 << 26 }).trim();
const J = (db, sql) => JSON.parse(psql(db, sql));

const BASE = `create schema extensions; create extension pgcrypto schema extensions; create schema vault; create schema orum_porta; create role anon; create role authenticated; create role service_role;
create table vault.decrypted_secrets (name text, decrypted_secret text);
create table orum_porta.pedidos (idx int, endereco text, estado text);
create table extensions.cadeia (url text primary key, status int, content text);
create table extensions.difundido (url text, corpo text);
create function extensions.http_set_curlopt(text, text) returns boolean language sql as 'select true';
create function extensions.http_get(u text) returns table(status int, content text) language sql as 'select status, content from extensions.cadeia where url = u';
create function extensions.http_post(u text, c text, t text) returns table(status int, content text) language sql as 'insert into extensions.difundido values (u, c); select status, content from extensions.cadeia where url = u';
`;
// carteira de teste pública: a mnemónica dos vectores do BIP 84
const semente = pbkdf2Sync('abandon '.repeat(11) + 'about', 'mnemonic', 2048, 64, 'sha512').toString('hex');

function julga(hex, entradas) {
  const b = Buffer.from(hex, 'hex'); let i = 0; const t = (n) => { const s = b.subarray(i, i + n); assert.equal(s.length, n); i += n; return s; };
  assert.equal(t(4).toString('hex'), '02000000'); assert.equal(t(2).toString('hex'), '0001');
  const m = t(1)[0]; assert.equal(m, entradas.length); const pontos = [], seqs = [];
  for (let k = 0; k < m; k++) { pontos.push(t(36)); assert.equal(t(1)[0], 0); seqs.push(t(4)); }
  assert.equal(t(1)[0], 1, 'uma só saída'); const i0 = i; const sats = t(8).readBigUInt64LE(); assert.equal(t(t(1)[0]).toString('hex'), scriptDe(SAGRADA), 'só paga à sagrada'); const saidas = b.subarray(i0, i);
  for (let k = 0; k < m; k++) {
    const e = entradas[k]; assert.equal(Buffer.from(pontos[k].subarray(0, 32)).reverse().toString('hex'), e.txid); assert.equal(pontos[k].readUInt32LE(32), e.vout); assert.ok(seqs[k].readUInt32LE() < 0xfffffffe, 'taxa pode subir-se');
    assert.equal(t(1)[0], 2); const sig = t(t(1)[0]), pub = t(t(1)[0]); assert.equal(sig.at(-1), 1); assert.equal('0014' + h160(pub).toString('hex'), scriptDe(e.endereco));
    const val = Buffer.alloc(8); val.writeBigUInt64LE(BigInt(e.sats));
    const z = Buffer.concat([Buffer.from('02000000', 'hex'), dsha(Buffer.concat(pontos)), dsha(Buffer.concat(seqs)), pontos[k], Buffer.from('1976a914', 'hex'), h160(pub), Buffer.from('88ac', 'hex'), val, seqs[k], dsha(saidas), Buffer.from('0000000001000000', 'hex')]);
    const xy = createECDH('secp256k1'); const cheia = Buffer.from(xy.constructor.convertKey(pub, 'secp256k1', undefined, undefined, 'uncompressed'));
    const chave = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'secp256k1', x: cheia.subarray(1, 33).toString('base64url'), y: cheia.subarray(33).toString('base64url') } });
    assert.ok(confere('sha256', sha(z), chave, sig.subarray(0, -1)), 'o OpenSSL recusa a assinatura ' + k);
    const s = sig.subarray(0, -1), rl = s[3], S = s.subarray(6 + rl); assert.ok(BigInt('0x' + S.toString('hex')) <= N / 2n, 's baixo');
    for (const x of [s.subarray(4, 4 + rl), S]) assert.ok(x[0] < 128 && !(x.length > 1 && x[0] === 0 && x[1] < 128), 'DER mínimo');
  }
  assert.equal(t(4).toString('hex'), '00000000'); assert.equal(i, b.length);
  const peso = lerTx(hex).nua.length / 2 * 3 + b.length; return { sats, vb: Math.ceil(peso / 4), txid: lerTx(hex).txid };
}

const K = await import('../kit/porta-btc-recuperar.mjs');
let xprv, xpub, moradas;
async function suite(db, sql, completo) {
  psql('postgres', `create database ${db}`); psql(db, BASE + CURVA + sql);
  if (!xprv) {
    const zero = J(db, `select to_jsonb(orum_porta.conta('\\x${semente}', 0))`);
    assert.equal(psql(db, `select orum_porta.morada('${zero[1]}', 0)`), 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu', 'vector do BIP 84');
    [xprv, xpub] = J(db, `select to_jsonb(orum_porta.conta('\\x${semente}', 1))`);
    moradas = J(db, `select jsonb_agg(orum_porta.morada('${xpub}', i) order by i) from generate_series(0, 3) i`);
  }
  // RFC 6979 em secp256k1, vector público (chave 1, "Satoshi Nakamoto")
  assert.equal(psql(db, `select encode(orum_porta.assinar(extensions.digest('Satoshi Nakamoto', 'sha256'), 1), 'hex')`), '3045022100934b1ea10a4b3c1757e2b0c017d0b6143ce3c9a7e6a4a49860d7a6ab210ee3d802202442ce9d2b916064108014783e923ec36b49743e2ffa1c4496f01a512aafd9e5');
  assert.equal(psql(db, `select encode(orum_porta.der(128), 'hex') || encode(orum_porta.der(1), 'hex')`), '02020080' + '020101');
  const e = (i, sats, o = {}) => ({ txid: sha(Buffer.from('tx' + i)).toString('hex'), vout: i * 300, sats, idx: i, endereco: moradas[i], ...o });
  const monta = (l, taxa = 1) => J(db, `select orum_porta.recolher_montar('${xprv}', '${JSON.stringify(l)}', ${taxa})`);
  let l = [e(0, 1280)], r = monta(l), j = julga(r.hex, l); assert.equal(r.enviado_sats, 1170); assert.equal(j.sats, 1170n); assert.equal(j.txid, r.txid); assert.ok(r.taxa_sats >= j.vb && r.taxa_sats <= j.vb + 3, 'a taxa paga o tamanho real');
  l = [e(0, 1280), e(1, 33500), e(2, 335000)]; r = monta(l, 3.5); j = julga(r.hex, l); assert.equal(BigInt(r.taxa_sats) + j.sats, 369780n); assert.ok(r.taxa_sats >= j.vb * 3.5 && r.taxa_sats < j.vb * 3.5 + 12);
  assert.equal(monta([e(0, 1280)], 2).estado, 'ESPERA', 'a taxa nunca leva mais de um décimo'); assert.ok(!('hex' in monta([e(0, 1280)], 2)));
  assert.equal(monta([e(0, 1280)], 0).taxa_sats, 110, 'nunca abaixo de 1 sat/vB');
  for (const mau of [[], [e(0, 1280), e(0, 1280)], [e(0, 1280, { endereco: moradas[1] })], [e(0, 1280, { endereco: SAGRADA })], [e(0, -5)], [e(0, 1280, { txid: 'ab' })], [e(0, 1280, { vout: -1 })], Array.from({ length: 51 }, (_, k) => e(0, 1280, { vout: k }))]) assert.throws(() => monta(mau), /ERROR/, JSON.stringify(mau).slice(0, 80));
  // a leitura da cadeia: só pedidos pagos, saldo confirmado e igual nas duas fontes
  const [A, M, Z] = ['https://blockstream.info/api', 'https://mempool.space/api', 'https://mempool.emzy.de/api'];
  const utxo = (i, sats, conf = true) => ({ txid: e(i, 0).txid, vout: i * 300, value: sats, status: { confirmed: conf } });
  const cadeia = (m) => psql(db, 'truncate extensions.cadeia; ' + Object.entries(m).map(([u, c]) => `insert into extensions.cadeia values ('${u}', 200, '${typeof c === 'string' ? c : JSON.stringify(c)}');`).join('\n'));
  const mundo = (o = {}) => { const m = { [A + '/fee-estimates']: { 6: 1.2 }, [M + '/v1/fees/recommended']: { hourFee: 2 }, [Z + '/v1/fees/recommended']: { hourFee: 1 } }; for (const f of [A, M, Z]) [[utxo(0, 40000)], [utxo(1, 33500), { ...utxo(1, 700, false), vout: 9 }], [utxo(2, 99999)], [utxo(3, 5000)]].forEach((x, i) => { m[`${f}/address/${moradas[i]}/utxo`] = x; }); cadeia({ ...m, ...o }); };
  psql(db, `insert into vault.decrypted_secrets values ('orum_porta_btc_xprv_v1', '${xprv}'); insert into orum_porta.pedidos values ` + ['PAGO', 'PAGO_TARDE', 'INSUFICIENTE', 'DA_CASA'].map((s, i) => `(${i}, '${moradas[i]}', '${s}')`).join(','));
  const prepara = () => J(db, 'select orum_porta.recolher_preparar()');
  mundo(); r = prepara(); assert.equal(r.estado, 'ASSINADA'); assert.equal(r.recebido_sats, 73500, 'só pagos e confirmados'); assert.equal(r.taxa_sats, 2 * (42 + 136), 'usa a taxa mais alta das duas'); assert.ok(!('hex' in r)); assert.deepEqual(r.por_ler, []);
  const guardada = J(db, 'select to_jsonb(c) from orum_porta.recolhas c'); assert.equal(julga(guardada.hex, guardada.entradas).txid, r.txid); assert.equal(guardada.enviada_em, null); assert.equal(psql(db, 'select count(*) from extensions.difundido'), '0', 'preparar não envia');
  const u0 = (f) => `${f}/address/${moradas[0]}/utxo`;
  for (const mau of [[utxo(0, 39999)], '<html>', { erro: 'limite' }, []]) for (const f of [A, M, Z]) { mundo({ [u0(f)]: mau }); r = prepara(); assert.equal(r.recebido_sats, 73500, 'uma fonte só não pára nem engana'); assert.deepEqual(r.por_ler, []); }
  mundo({ [u0(A)]: [utxo(0, 39999)], [u0(M)]: [utxo(0, 39998)] }); r = prepara(); assert.equal(r.recebido_sats, 33500); assert.deepEqual(r.por_ler, [moradas[0]], 'sem duas iguais fica de fora e diz-se');
  mundo({ [u0(A)]: '<html>', [u0(M)]: { erro: 'limite' } }); assert.deepEqual(prepara().por_ler, [moradas[0]], 'uma só não chega');
  mundo({ [M + '/v1/fees/recommended']: {} }); assert.equal(prepara().taxa_sats, Math.ceil(1.2 * 178), 'usa as taxas que se leram');
  mundo({ [M + '/v1/fees/recommended']: {}, [Z + '/v1/fees/recommended']: '<html>', [A + '/fee-estimates']: {} }); assert.equal(prepara().estado, 'TAXA_POR_LER');
  cadeia({}); r = prepara(); assert.equal(r.estado, 'NADA_A_RECOLHER'); assert.deepEqual(r.por_ler, moradas.slice(0, 2), 'por ler não é zero');
  const vazio = {}; for (const f of [A, M, Z]) for (const x of moradas) vazio[`${f}/address/${x}/utxo`] = []; cadeia(vazio); r = prepara(); assert.equal(r.estado, 'NADA_A_RECOLHER'); assert.deepEqual(r.por_ler, []);
  // o envio: difunde o que ficou guardado, e só diz aceite com o mesmo txid
  cadeia({ [A + '/tx']: 'sendrawtransaction RPC error', [M + '/tx']: 'f'.repeat(64) }); r = J(db, 'select orum_porta.recolher_enviar(1)'); assert.equal(r.aceite, false); assert.equal(psql(db, 'select enviada_em is null from orum_porta.recolhas where id=1'), 't');
  cadeia({ [M + '/tx']: guardada.txid }); r = J(db, 'select orum_porta.recolher_enviar(1)'); assert.equal(r.aceite, true); assert.equal(psql(db, 'select enviada_em is not null from orum_porta.recolhas where id=1'), 't'); assert.equal(psql(db, 'select count(distinct corpo) from extensions.difundido'), '1'); assert.equal(psql(db, 'select corpo from extensions.difundido limit 1'), guardada.hex);
  assert.throws(() => psql(db, 'select orum_porta.recolher_enviar(999)'));
  assert.throws(() => psql(db, `update orum_porta.recolhas set destino='${moradas[0]}'`), /check/);
  for (const papel of ['anon', 'authenticated', 'service_role']) for (const f of ['recolher_preparar()', 'recolher_enviar(bigint)', 'recolher_montar(text,jsonb,numeric)', 'assinar(bytea,numeric)', 'filho_priv(numeric,bytea,integer)']) assert.equal(psql(db, `select has_function_privilege('${papel}', 'orum_porta.${f}', 'execute')`), 'f', papel + ' ' + f);
  if (completo) {
    // a recuperação sem o Supabase: as mesmas moradas, a mesma transacção, assinaturas aceites pelo mesmo juiz
    assert.deepEqual(moradas.map((_, i) => K.moradaDe(xprv, i)), moradas); l = [e(0, 1280), e(1, 33500), e(2, 335000)]; r = monta(l, 2); const q = K.montar(xprv, l, 2); julga(q.hex, l); assert.equal(q.txid, r.txid); assert.equal(q.taxa_sats, r.taxa_sats); assert.equal(K.montar(xprv, [e(0, 1280)], 2).estado, 'ESPERA');
    assert.throws(() => K.montar(xprv, [e(0, 1280, { endereco: moradas[1] })], 1)); assert.throws(() => K.abrirXprv(xprv.slice(0, -1) + (xprv.endsWith('1') ? '2' : '1'))); assert.throws(() => K.abrirXprv(xpub));
    const rede = (m) => async (u) => { const x = m[K.FONTES.findIndex((f) => u.startsWith(f))]; if (!x) throw new Error('baixo'); return { ok: true, json: async () => x }; };
    const U = [utxo(0, 700), utxo(1, 5, false)]; assert.deepEqual(await K.lerMorada('x', { fetchFn: rede([U, null, U]) }), [{ txid: U[0].txid, vout: 0, sats: 700 }]); assert.equal(await K.lerMorada('x', { fetchFn: rede([U, null, []]) }), null); assert.equal(await K.lerMorada('x', { fetchFn: rede([U]) }), null); assert.deepEqual(await K.lerMorada('x', { fetchFn: rede([[], [], U]) }), []);
  }
  if (completo) for (let k = 1; k <= 12; k++) { l = [e(k % 4, 100000 + k)]; julga(monta(l, k).hex, l); }
}
assert.ok(!/cron\.schedule/.test(SQL), 'nada corre sozinho');
const estragos = [["h20 constant bytea:='\\xbe21", "h20 constant bytea:='\\xbf21"], ["if orum_porta.bc1q(h) is distinct from u->>'endereco' then", 'if false then'], ['if s>div(n,2) then s:=n-s; end if;', ''], ["'\\x1976a914'::bytea||h", "'\\x1976a914'::bytea||h20"],
  ["taxa*10>total or total-taxa<546", 'false'], ['greatest(p_taxa,1)', 'p_taxa'], ["raise exception 'entrada repetida'", 'null'], ["if get_byte(b,0)>127 then b:='\\x00'::bytea||b; end if;", ''], ['x||e,k', 'e||x,k'], ["where p.estado in ('PAGO','PAGO_TARDE') and", 'where'], ['if s = any(vistos) then return s; end if;', 'return s;'],
  ["where (x->'status'->>'confirmed')::boolean;", ';'], ['if a is null then fora:=fora||q.endereco; elsif', 'if a is null then null; elsif'], ['taxa:=greatest(taxa,t);', 'taxa:=least(taxa,t);'], ['s=200 and btrim(t)=c.txid', 's=200'], ["return (r-'hex')", 'return r'], ['revoke all on function %s from public, anon', 'revoke all on function %s from anon'], ["check (destino = 'bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf')", ''], ['m<1 or m>50', 'm<1'], ["if jsonb_typeof(r) is distinct from 'array' then raise exception 'fonte por ler'; end if;", '']];
let apanhados = 0;
try {
  pg('initdb', ['-D', join(dir, 'd'), '-A', 'trust', '-U', 'postgres', '-E', 'UTF8']); pg('pg_ctl', ['-D', join(dir, 'd'), '-w', '-l', join(dir, 'log'), '-o', `-p 5498 -k ${dir} -c listen_addresses=''`, 'start']);
  await suite('bom', SQL, true);
  for (const [k, [de, para]] of estragos.entries()) { assert.ok(SQL.includes(de), 'estrago sem alvo: ' + de); let ok = false; try { await suite('mau' + k, SQL.replaceAll(de, para)); } catch { ok = true; } assert.ok(ok, 'estrago não apanhado: ' + de); apanhados++; }
} finally { try { pg('pg_ctl', ['-D', join(dir, 'd'), '-m', 'immediate', 'stop']); } catch {} rmSync(dir, { recursive: true, force: true }); }
console.log(`PASS porta-btc-recolher: assinaturas feitas em SQL e conferidas pelo OpenSSL, destino único, duas fontes de três, taxa até 10%; ${apanhados} estragos apanhados; nada difundido`);
