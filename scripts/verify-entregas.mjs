// Verifica a ligação entre pagamento e entrega (api/_pedidos.js, migração 20261229101000): a porta /gas verdadeira, com cadeia e
// facilitador simulados, e o registo por cima. Sem rede. Acaba com estragos propositados.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carteiraEvm } from './lib/assinar-teste.mjs';

process.env.ORUM_PEDIDOS = '';
const require = createRequire(import.meta.url);
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(join(RAIZ, 'supabase/migrations/20261229101000_ora_entregas_relatadas.sql'), 'utf8');
const NOW = Date.parse('2026-12-29T10:00:00Z'), TX = '0x' + 'Ab'.repeat(32), pagador = carteiraEvm();
const hexa = (n) => '0x' + BigInt(n).toString(16);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');

async function suite(api) {
  const d = require(join(api, '_x402-directo.js'));
  const { medir } = require(join(api, '_pedidos.js'));
  async function pede({ rest = 'gas', paga = true, fac = true, leitura = true, falhaRegisto = false, semProva = false } = {}) {
    const h = d.createHandler({ now: () => NOW, esperar: async () => {}, btc: { oferta: async () => ({ disponivel: false }), fronteiras: () => ({}), activa: () => false },
      leitorGas: { ler: async () => ({ verificado: leitura, next_base_fee_wei: '1' }) },
      rpc: async (m) => m === 'eth_getTransactionReceipt' ? { status: '0x1', blockNumber: '0x1', logs: [{ address: d.USDC_BASE, topics: [d.TRANSFER_TOPIC, '0x' + '0'.repeat(24) + pagador.endereco.slice(2), '0x' + '0'.repeat(24) + d.WALLET.slice(2)], data: hexa(2000) }] } : { timestamp: hexa(Math.floor(NOW / 1000) - 2) },
      cdp: { pronto: async () => 'cdp', chamar: async (k) => ({ status: 200, json: k === 'verify' ? { isValid: fac } : { success: fac, transaction: TX } }) } });
    const prova = { x402Version: 2, payload: { signature: '0x' + '22'.repeat(65), authorization: { from: pagador.endereco, to: d.WALLET, value: '2000', validAfter: '0', validBefore: String(Math.floor(NOW / 1000) + 200), nonce: '0x' + '33'.repeat(32) } } };
    const relatos = [];
    let fechar; const fim = new Promise((r) => { fechar = r; });
    const res = { h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, getHeader(k) { return this.h[k.toLowerCase()]; }, end(b) { this.body = JSON.parse(b); fechar(); } };
    const req = { url: '/' + rest, method: 'GET', headers: paga && !semProva ? { 'payment-signature': b64(prova) } : {} };
    medir(req, res, { kind: rest.endsWith('eco') ? 'eco' : 'pago', tier: { path: '/gas' } }, { rpc: async () => {}, rpcEntrega: async (e) => { relatos.push(e); if (falhaRegisto) throw new Error('base em baixo'); }, prazoMs: 200, env: {} });
    await h(req, res, { base: 'ora-leitura', rest, origin: 'https://casa.t' });
    await fim;
    return { estado: res.statusCode, relatos };
  }
  let r = await pede();
  assert.equal(r.estado, 200); assert.deepEqual(r.relatos, [{ tx_hash: TX.toLowerCase(), rota: '/gas' }], 'a entrega relata só a transacção e a rota');
  assert.ok(!JSON.stringify(r.relatos).includes(pagador.endereco.slice(2)), 'sem pagador');
  r = await pede({ paga: false }); assert.equal(r.estado, 402); assert.deepEqual(r.relatos, [], '402 não é entrega');
  r = await pede({ fac: false }); assert.equal(r.estado, 402); assert.deepEqual(r.relatos, [], 'pagamento recusado não é entrega');
  r = await pede({ leitura: false }); assert.equal(r.estado, 503); assert.deepEqual(r.relatos, [], 'sem leitura não há entrega');
  r = await pede({ rest: 'gas/eco' }); assert.equal(r.estado, 200); assert.deepEqual(r.relatos, [], 'a amostra não é entrega paga');
  r = await pede({ rest: 'gas/eco', semProva: true }); assert.deepEqual(r.relatos, []);
  r = await pede({ falhaRegisto: true }); assert.equal(r.estado, 200, 'a resposta sai com o registo em baixo');
  // um 200 de outra origem ou sem transacção Base não relata
  const { entregaDe } = require(join(api, '_pedidos.js'));
  const reg = { estado_http: 200, sinal_pagamento: true, via: 'vercel-directa', metodo: 'GET', rota: '/gas' };
  const com = (o) => ({ getHeader: () => b64(o) });
  const boa = { success: true, transaction: TX };
  assert.ok(entregaDe(com(boa), reg));
  for (const [nome, res, mudanca] of [['origem', com(boa), { via: 'origem' }], ['HEAD', com(boa), { metodo: 'HEAD' }], ['sem prova', com(boa), { sinal_pagamento: false }], ['409', com(boa), { estado_http: 409 }],
    ['sem sucesso', com({ ...boa, success: false }), {}], ['bitcoin', com({ success: true, transaction: 'a'.repeat(64) }), {}], ['lixo', { getHeader: () => 'xx' }, {}]]) {
    assert.equal(entregaDe(res, { ...reg, ...mudanca }), null, nome);
  }
}
function migracao(s) {
  const m = (re, msg) => assert.match(s, re, msg);
  m(/enable row level security/i); m(/revoke all on table public\.ora_entregas_relatadas from anon, authenticated/i); m(/security definer/i);
  m(/unique \(tx_hash, rota\)/i, 'um relato falso não tapa o verdadeiro'); m(/interval '1 minute'\) >= 60\b/i, 'tecto de escrita');
  m(/revoke all on public\.ora_pagamento_entrega from anon, authenticated/i); m(/security_invoker = true/i); m(/else 'por_saber'/, 'ausência de relato não é "não entregue"');
  assert.ok(!/\b(drop|delete\s+from|truncate|update\s+public)\b/i.test(s.replace(/--.*/g, '')), 'só aditiva');
  assert.ok(!/\b(ip|user_agent|payer|pagador)\b\s+(text|inet)/i.test(s), 'sem dados pessoais');
  assert.ok(!/grant\s+(select|insert|update|delete)[^;]*to\s+(anon|authenticated)/i.test(s), 'sem grant de tabela');
}

await suite(join(RAIZ, 'api'));
migracao(SQL);
const estragos = [
  ["reg.estado_http !== 200 || ", ''], ["!reg.sinal_pagamento || ", ''], ["reg.via !== 'vercel-directa' || ", ''], [" || reg.metodo !== 'GET'", ''],
  ['r.success === true && ', ''], ['r.transaction.toLowerCase()', 'r.transaction'], ['rota: reg.rota }', 'rota: reg.rota, prova: reg }'],
  ['entrega && Promise.resolve().then(() => rpcEntrega(entrega)).catch(() => {}),', ''], ['rpcEntrega(entrega)).catch(() => {}),', 'rpcEntrega(entrega)),'],
];
for (const [i, [de, para]] of estragos.entries()) {
  const dir = mkdtempSync(join(tmpdir(), 'entregas-'));
  const semTratar = []; const ouvir = (e) => semTratar.push(e); process.on('unhandledRejection', ouvir);
  try {
    cpSync(join(RAIZ, 'api'), join(dir, 'api'), { recursive: true });
    const f = join(dir, 'api/_pedidos.js'), antes = readFileSync(f, 'utf8');
    assert.ok(antes.includes(de), 'estrago sem alvo: ' + de);
    writeFileSync(f, antes.replace(de, para));
    let apanhado = false;
    try { await Promise.race([suite(join(dir, 'api')), new Promise((_, n) => setTimeout(() => n(new Error('prazo')), 3000).unref())]); } catch { apanhado = true; }
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(apanhado || semTratar.length, `estrago ${i} não apanhado: ${de} → ${para}`);
  } finally { process.off('unhandledRejection', ouvir); rmSync(dir, { recursive: true, force: true }); }
}
const estragosSql = [["unique (tx_hash, rota)", 'unique (tx_hash)'], ['>= 60', '>= 600000'], ["else 'por_saber'", "else 'nao_entregue'"], ['enable row level security', 'disable row level security'], ['with (security_invoker = true) ', '']];
for (const [de, para] of estragosSql) { assert.ok(SQL.includes(de)); assert.throws(() => migracao(SQL.replace(de, para)), undefined, 'estrago não apanhado: ' + de); }
// a regra de aviso da passagem diária, num Postgres local
const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin';
let regra = 'não verificada (sem Postgres local)';
if (existsSync(join(BIN, 'pg_ctl'))) {
  const ALERTA = readFileSync(join(RAIZ, 'scripts/sql/entregas-alerta.sql'), 'utf8');
  const OP = require(join(RAIZ, 'api/_carteira.js')).RECEBIMENTO;
  assert.ok(ALERTA.includes(OP.toLowerCase()), 'o aviso olha para a carteira que recebe');
  const dir = mkdtempSync(join(tmpdir(), 'entregas-pg-')); chmodSync(dir, 0o777);
  const root = process.getuid && process.getuid() === 0;
  const pg = (cmd, args) => execFileSync(root ? 'runuser' : join(BIN, cmd), root ? ['-u', 'postgres', '--', join(BIN, cmd), ...args] : args, { stdio: 'ignore', cwd: dir });
  const psql = (sql) => execFileSync('psql', ['-h', dir, '-p', '5498', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
  // relógio fixo: os dados e a consulta usam o mesmo 'agora'
  const AGORA = "timestamptz '2026-12-30 09:00:00+00'";
  const corre = (q) => JSON.parse(psql(`select to_jsonb(t) from (${q.replaceAll('now()', AGORA)}) t`));
  const cenario = (q) => {
    const r = corre(q);
    assert.equal(r.considerados, 3);
    assert.deepEqual(r.alertas.map((a) => [a.id, a.classe]), [[2, 'externo_confirmado'], [3, 'por_classificar']]);
  };
  try {
    pg('initdb', ['-D', join(dir, 'db'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8']);
    pg('pg_ctl', ['-D', join(dir, 'db'), '-l', join(dir, 'log'), '-o', `-k ${dir} -p 5498 -c listen_addresses=''`, '-w', 'start']);
    psql(`create table public.ora_pagamentos (id int, tx_hash text, payer text, amount text, destino text, registado_em timestamptz);
create table public.ora_carteiras_classificacao (endereco text, classificacao text);
create table public.ora_entregas_relatadas (tx_hash text, rota text);
insert into public.ora_carteiras_classificacao values ('0xEXT', 'externo_confirmado'), ('0xINT', 'interno');
insert into public.ora_entregas_relatadas values ('0xa1', '/gas'), ('0xa1', '/leitura');`);
    const pag = (id, payer, quando, destino = OP) => psql(`insert into public.ora_pagamentos values (${id}, '0xA${id}', '${payer}', '2000', '${destino}', timestamptz '${quando}+00')`);
    assert.deepEqual(corre(ALERTA), { considerados: 0, alertas: [] });
    pag(1, '0xext', '2026-12-29 12:00'); // relatada (maiúsculas no tx)
    pag(2, '0xext', '2026-12-29 13:00'); // sem relato
    pag(3, '0xnovo', '2026-12-30 08:00'); // por classificar, sem relato
    pag(4, '0xint', '2026-12-29 14:00'); // interna
    pag(5, '0xext', '2026-12-29 09:00'); // antes de o relato existir
    pag(6, '0xext', '2026-12-30 08:55'); // há menos de 10 minutos
    pag(7, '0xext', '2026-12-29 15:00', '0xfed69e8ee87a1f0fbbf8409ab654fc51832cdee5'); // licença, outra via
    cenario(ALERTA);
    const estragosAlerta = [
      ["<> 'interno'", "<> 'x'"], ["e.tx_hash = lower(p.tx_hash)", 'e.tx_hash = p.tx_hash'], ['filter (where not relatada)', ''],
      ["timestamptz '2026-12-29 10:00:00+00'", "timestamptz '2026-12-01 00:00:00+00'"], ["interval '10 minutes'", "interval '0 minutes'"],
      ["where lower(p.destino) = '" + OP.toLowerCase() + "'\n    and", 'where'], ["coalesce(c.classificacao, '') <> 'interno'", "c.classificacao <> 'interno'"],
    ];
    for (const [de, para] of estragosAlerta) {
      assert.ok(ALERTA.includes(de), 'estrago sem alvo: ' + de);
      assert.throws(() => cenario(ALERTA.replace(de, para)), undefined, 'estrago não apanhado: ' + de);
    }
    regra = `verificada num Postgres local, ${estragosAlerta.length} estragos apanhados`;
  } finally {
    try { pg('pg_ctl', ['-D', join(dir, 'db'), '-m', 'immediate', 'stop']); } catch {}
    rmSync(dir, { recursive: true, force: true });
  }
}
console.log(`PASS entregas: porta /gas verdadeira com cadeia simulada; ${estragos.length + estragosSql.length} estragos apanhados; regra de aviso ${regra}`);
process.exit(0);
