// Verifica a porta /gas: a conta da taxa do bloco seguinte, a concordância das fontes, a entrega só depois de pagar e o cofre do
// facilitador. Sem rede: cabeçalhos reais guardados em economia/gas-blocos-amostra.json. `--vivo` refaz a conta em blocos de agora.
// Acaba com estragos propositados.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Module from 'node:module';
import { carteiraEvm } from './lib/assinar-teste.mjs';

const require = createRequire(import.meta.url);
const G = require('../api/_leitura-gas.js');
const D = require('../api/_x402-directo.js');
const F = require('../api/_facilitador.js');
const conta = (m, b) => m.seguinte({ base: BigInt(b.baseFeePerGas), usado: BigInt(b.gasUsed), limite: BigInt(b.gasLimit), dados: BigInt(b.blobGasUsed || 0), p: m.parametros(b.extraData) });

if (process.argv[2] === '--vivo') {
  const q = async (m, p) => (await (await fetch('https://base-rpc.publicnode.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: m, params: p }) })).json()).result;
  const topo = Number(await q('eth_blockNumber', [])) - 45; let antes = null, iguais = 0;
  for (let i = 0; i < 40; i++) { const b = await q('eth_getBlockByNumber', ['0x' + (topo + i).toString(16), false]); if (antes) { assert.equal(conta(G, antes), BigInt(b.baseFeePerGas), 'bloco ' + (topo + i)); iguais++; } antes = b; }
  console.log(`gas:vivo · ${iguais} blocos seguidos, todos iguais ao wei`); process.exit(0);
}

const amostra = JSON.parse(readFileSync(new URL('../economia/gas-blocos-amostra.json', import.meta.url), 'utf8'));
const hexa = (n) => '0x' + BigInt(n).toString(16);
const EXTRA = '0x01000003e80000000500000000004c4b40';
function aritmetica(m) {
  let n = 0;
  for (const s of amostra.series) for (let i = 1; i < s.length; i++) { assert.equal(conta(m, s[i - 1]), BigInt(s[i].baseFeePerGas), 'bloco ' + s[i].number); n++; }
  const p = m.parametros(EXTRA); assert.deepEqual(p, { versao: 1, denominador: 1000n, elasticidade: 5n, minima: 5000000n });
  const c = (x) => m.seguinte({ base: 10000000n, usado: 8000000n, limite: 40000000n, dados: 0n, p, ...x });
  assert.equal(c({}), 10000000n, 'no alvo não mexe'); assert.equal(c({ usado: 40000000n }), 10040000n, 'cheio: +0,4%'); assert.equal(c({ usado: 0n }), 9990000n, 'vazio: -0,1%');
  assert.equal(c({ usado: 0n, dados: 40000000n }), 10040000n, 'conta o espaço de dados quando é maior'); assert.equal(c({ base: 5000000n, usado: 0n }), 5000000n, 'nunca abaixo da mínima');
  assert.equal(c({ base: 100n, usado: 8000001n, p: { ...p, minima: 0n } }), 101n, 'sobe pelo menos 1 wei');
  for (const mau of [null, '0x', '0x02000003e80000000500000000004c4b40', '0x01000003e800000005', '0x01000000000000000500000000004c4b40', '0x00000003e800000000']) assert.equal(m.parametros(mau), null, 'formato desconhecido não se adivinha: ' + mau);
  // o tecto nunca é passado, seja qual for a sequência de blocos
  let r = 6000000n; const t = m.tecto(r, 40000000n, p, m.HORIZONTE);
  for (let i = 0; i < m.HORIZONTE; i++) { r = m.seguinte({ base: r, usado: BigInt(i % 7 ? 40000000 : 39000000), limite: 40000000n, dados: 0n, p }); assert.ok(r <= t); }
  return n;
}
const comparados = aritmetica(G);

const NOW = Date.parse('2026-12-28T17:00:10Z');
function rede(cfg = {}) {
  return async (u, i) => {
    const c = { altura: 1000, hash: '0x' + 'ab'.repeat(32), base: 6000000, gorjeta: 1000000, extra: EXTRA, ...(cfg[u] || {}) };
    if (c.baixo) throw new Error('baixo');
    return { json: async () => JSON.parse(i.body).map((x) => ({ id: x.id, result: x.method === 'eth_blockNumber' ? hexa(c.altura)
      : x.method === 'eth_getBlockByNumber' && Number(x.params[0]) === 700 ? (c.semAntigo ? null : { timestamp: hexa(1798477148) })
      : x.method === 'eth_getBlockByNumber' ? (c.semBloco || BigInt(x.params[0]) > BigInt(c.altura) ? null : { number: x.params[0], hash: c.hash, baseFeePerGas: hexa(c.base), gasUsed: hexa(20000000), gasLimit: hexa(40000000), blobGasUsed: '0x0', extraData: c.extra, timestamp: hexa(1798477208) })
      : { reward: Array.from({ length: 20 }, () => [hexa(c.gorjeta), hexa(c.gorjeta + 1), hexa(c.gorjeta + 2)]) } })).reverse() };
  };
}
async function fontes(m) {
  const ler = (cfg) => m.createLeitorGas({ fetchFn: rede(cfg), now: () => NOW, rpcs: ['https://a.t', 'https://b.t', 'https://c.t'] }).ler();
  let l = await ler({ 'https://a.t': { altura: 1002 } });
  assert.equal(l.verificado, true); assert.equal(l.block.number, 1000, 'o bloco mais recente que duas fontes têm'); assert.equal(l.sources_agreeing, 3);
  assert.equal(l.next_base_fee_wei, '6009000'); assert.equal(BigInt(l.ready_to_sign.normal.maxFeePerGas), BigInt(l.base_fee_ceiling_long.wei) + 1000001n, 'os valores prontos usam o tecto longo');
  assert.equal(l.seconds_per_block, 0.2); assert.equal(l.base_fee_ceiling.about_seconds, 6); assert.equal(l.base_fee_ceiling_long.about_seconds, 60); assert.ok(BigInt(l.base_fee_ceiling_long.wei) > BigInt(l.base_fee_ceiling.wei));
  assert.equal((await ler({ 'https://a.t': { semAntigo: 1 }, 'https://b.t': { semAntigo: 1 }, 'https://c.t': { semAntigo: 1 } })).seconds_per_block, null, 'sem ritmo medido não se inventam segundos');
  assert.ok(BigInt(l.base_fee_ceiling.wei) > BigInt(l.next_base_fee_wei));
  l = await ler({ 'https://a.t': { hash: '0x' + 'cd'.repeat(32) } }); assert.equal(l.verificado, true); assert.equal(l.sources_agreeing, 2, 'a que discorda fica de fora');
  for (const [nome, cfg] of [['uma fonte só', { 'https://a.t': { baixo: 1 }, 'https://b.t': { baixo: 1 } }], ['só uma mostra o bloco', { 'https://a.t': { semBloco: 1 }, 'https://b.t': { semBloco: 1 } }], ['todas em baixo', { 'https://a.t': { baixo: 1 }, 'https://b.t': { baixo: 1 }, 'https://c.t': { baixo: 1 } }],
    ['todas discordam', { 'https://a.t': { base: 1 }, 'https://b.t': { base: 2 } }], ['formato novo', { 'https://a.t': { extra: '0x05' }, 'https://b.t': { extra: '0x05' }, 'https://c.t': { extra: '0x05' } }]]) {
    l = await ler(cfg); assert.equal(l.verificado, false, nome); assert.ok(!('next_base_fee_wei' in l) && !('ready_to_sign' in l), nome + ': sem valores');
  }
}
await fontes(G);

// --- a porta: 402, amostra, e entrega só com pagamento visto na cadeia
const O = 'https://casa.t', TX = '0x' + '11'.repeat(32), pagador = carteiraEvm();
async function porta(d, { fac = 'ok', leitura = null, valor = 2000n, atraso = 0 } = {}) {
  let vistas = 0; const chamadas = [];
  const h = d.createHandler({ now: () => NOW, esperar: async () => {}, btc: { oferta: async () => ({ disponivel: false }), fronteiras: () => ({}), activa: () => false },
    leitorGas: { ler: async () => leitura || { format: G.FORMATO, verificado: true, next_base_fee_wei: '1' } },
    rpc: async (m) => m === 'eth_getTransactionReceipt' ? (vistas++ < atraso ? null : { status: '0x1', blockNumber: '0x1', logs: [{ address: d.USDC_BASE, topics: [d.TRANSFER_TOPIC, '0x' + '0'.repeat(24) + pagador.endereco.slice(2), '0x' + '0'.repeat(24) + d.WALLET.slice(2)], data: hexa(valor) }] }) : { timestamp: hexa(Math.floor(NOW / 1000) - 2) },
    cdp: { pronto: async () => 'cdp', chamar: async (k, p, r, u) => { chamadas.push([k, u]); return { status: 200, json: k === 'verify' ? { isValid: fac === 'ok' } : { success: fac === 'ok', transaction: TX } }; } } });
  const pede = async (rest, prova) => { const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.body = JSON.parse(b); } }; await h({ url: '/gas', method: 'GET', headers: prova ? { 'payment-signature': Buffer.from(JSON.stringify(prova)).toString('base64') } : {} }, res, { base: 'ora-leitura', rest, origin: O }); return res; };
  return { pede, chamadas };
}
const autorizacao = (d, o = {}) => ({ x402Version: 2, payload: { signature: '0x' + '22'.repeat(65), authorization: { from: pagador.endereco, to: d.WALLET, value: '2000', validAfter: '0', validBefore: String(Math.floor(NOW / 1000) + 200), nonce: '0x' + '33'.repeat(32), ...o } } });
async function entrega(d) {
  let p = await porta(d); let r = await p.pede('gas');
  assert.equal(r.statusCode, 402); const v2 = JSON.parse(Buffer.from(r.h['payment-required'], 'base64'));
  assert.equal(v2.accepts[0].amount, '2000'); assert.equal(v2.accepts[0].payTo, '0x89460d9e0590559e63860197dfe2ac648A753584'); assert.equal(v2.resource.url, O + '/gas');
  assert.ok(v2.resource.serviceName.length <= 32 && v2.resource.tags.length <= 5 && v2.resource.iconUrl.startsWith('https://') && /^[\x20-\x7e]+$/.test(v2.resource.description + v2.resource.serviceName + v2.resource.tags.join('')));
  assert.deepEqual(v2.extensions.bazaar.info.input, { type: 'http', method: 'GET', queryParams: {} });
  assert.ok(!JSON.stringify(r.body).includes('"next_base_fee_wei":"1"'), 'sem pagar não se lê');
  r = await p.pede('gas/eco'); assert.equal(r.statusCode, 200); assert.equal(r.body.exemplo_datado.block.number, G.EXEMPLO.block.number);
  r = await p.pede('gas', autorizacao(d)); assert.equal(r.statusCode, 200); assert.equal(r.body.leitura.next_base_fee_wei, '1'); assert.equal(r.body.valor_atomic, '2000'); assert.deepEqual(p.chamadas, [['verify', O + '/gas'], ['settle', O + '/gas']]);
  p = await porta(d, { atraso: 4 }); r = await p.pede('gas', autorizacao(d)); assert.equal(r.statusCode, 200, 'quem pagou não recebe "pending" por a cadeia tardar uns segundos');
  p = await porta(d, { fac: 'nao' }); r = await p.pede('gas', autorizacao(d)); assert.equal(r.statusCode, 402);
  for (const mau of [{ to: '0x' + '9'.repeat(40) }, { value: '1999' }]) { p = await porta(d); r = await p.pede('gas', autorizacao(d, mau)); assert.equal(r.statusCode, 402); assert.equal(p.chamadas.length, 0); }
  p = await porta(d, { leitura: { verificado: false } }); r = await p.pede('gas', autorizacao(d)); assert.equal(r.statusCode, 503, 'sem concordância não se entrega e o pagamento continua a valer');
}
await entrega(D);

// --- o cofre: primeiro a Coinbase, depois o público; o cofre só recebe o endereço da porta e a autorização
async function cofre(m) {
  const SUP = { kinds: [{ x402Version: 2, scheme: 'exact', network: 'eip155:8453' }] };
  const casa = (ok) => { const v = []; return { v, f: async (u, i) => { v.push([u, i.body && JSON.parse(i.body)]); if (u.startsWith(m.URL_COFRE)) { if (!ok) throw new Error('baixo'); return { status: 200, json: async () => (u.endsWith('/supported') ? SUP : { isValid: true }) }; } return { status: 200, json: async () => (u.endsWith('/supported') ? SUP : { isValid: true }) }; } }; };
  let c = casa(true), f = m.createFacilitador({ env: {}, fetchFn: c.f });
  assert.equal(await f.pronto(), 'cdp'); await f.chamar('verify', { payload: { a: 1 }, accepted: { x: 1 } }, { x: 1 }, O + '/gas');
  assert.deepEqual(c.v.at(-1), [m.URL_COFRE + '/verify', { resource: O + '/gas', payload: { a: 1 } }]);
  // o cofre cai a meio: a verificação e a liquidação seguem as duas pelo público
  c = casa(true); const f0 = c.f; f = m.createFacilitador({ env: {}, fetchFn: async (u, i) => (u === m.URL_COFRE + '/verify' ? (c.v.push([u]), { status: 503, json: async () => ({}) }) : f0(u, i)) });
  await f.chamar('verify', { payload: {} }, {}, O + '/gas'); await f.chamar('settle', { payload: {} }, {}, O + '/gas');
  assert.ok(!c.v.some(([u]) => u === m.URL_COFRE + '/settle') && c.v.filter(([u]) => /payai.*\/(verify|settle)$/.test(u)).length === 2);
  c = casa(false); f = m.createFacilitador({ env: {}, fetchFn: c.f }); assert.equal(await f.pronto(), 'publico', 'com o cofre em baixo, o público serve');
  c = casa(true); f = m.createFacilitador({ env: { ORUM_COFRE_URL: 'off' }, fetchFn: c.f }); assert.equal(await f.pronto(), 'publico'); assert.ok(!c.v.some(([u]) => u.startsWith(m.URL_COFRE)));
}
await cofre(F);
const fonte = readFileSync(new URL('../supabase/functions/ora-cdp-teste-payto-cdp/index.ts', import.meta.url), 'utf8');
function cofreFonte(s) {
  assert.ok(s.includes("const OPERACIONAL = '0x89460d9e0590559e63860197dfe2ac648A753584'") && s.includes("const CASA = 'https://ora-x402-gateway.vercel.app'"));
  assert.ok(s.includes('!igual(a.payTo, OPERACIONAL)') && s.includes('!igual(a.to, OPERACIONAL)') && s.includes('String(a.value) !== montante') && s.includes('PORTAS.find((p) => c?.resource === CASA + p)'));
  assert.ok(!/console\.\w+\([^\n]*(key_secret|bruto|signature|authorization)/.test(s) && !/json\([^\n]*(key_secret|key_id)/.test(s), 'o cofre não mostra segredos nem provas');
  assert.ok(/const corpo = \{[^\n]*resource: d\.resource, accepted, payload, extensions: d\.extensions/.test(s), 'a declaração vem do 402 da casa');
}
cofreFonte(fonte);

// --- estragos
function estragada(ficheiro, de, para) {
  const file = require.resolve(ficheiro), src = readFileSync(file, 'utf8'); assert.ok(src.includes(de), 'estrago nao aplicado: ' + de);
  const m = new Module(file); m.filename = file; m.paths = Module._nodeModulePaths(file.slice(0, file.lastIndexOf('/'))); m._compile(src.replace(de, para), file); return m.exports;
}
const L = '../api/_leitura-gas.js', X = '../api/_x402-directo.js', FA = '../api/_facilitador.js';
let apanhados = 0;
const cai = async (nome, f) => { let caiu = false; try { await f(); } catch { caiu = true; } assert.ok(caiu, 'estrago não apanhado: ' + nome); apanhados++; };
await cai('ignora o espaço de dados', () => aritmetica(estragada(L, 'p.versao === 1 && dados > usado ? dados : usado', 'usado')));
await cai('esquece a taxa mínima', () => aritmetica(estragada(L, 'r < p.minima ? p.minima : r', 'r')));
await cai('troca denominador e elasticidade', () => aritmetica(estragada(L, 'b.readUInt32BE(1)), elasticidade = BigInt(b.readUInt32BE(5))', 'b.readUInt32BE(5)), elasticidade = BigInt(b.readUInt32BE(1))')));
await cai('adivinha formatos novos', () => aritmetica(estragada(L, '(b[0] === 1 && b.length === 17)', '(b.length === 17)')));
await cai('os valores prontos usam o tecto curto', () => fontes(estragada(L, 'hex(longo + g)', 'hex(teto + g)')));
await cai('uma fonte chega', () => fontes(estragada(L, 'melhor.length >= 2 && !empate', 'melhor.length >= 1 && !empate')));
await cai('ignora o empate', () => fontes(estragada(L, 'const verificado = melhor.length >= 2 && !empate && Boolean(p)', 'const verificado = melhor.length >= 1 && Boolean(p)')));
await cai('entrega sem concordância', () => entrega(estragada(X, "if (pedido && !leitura.verificado) throw", 'if (false) throw')));
await cai('desiste cedo da cadeia', () => entrega(estragada(X, 'i < 5; i++', 'i < 2; i++')));
await cai('preço errado', () => entrega(estragada(X, "usdc: '0.002', atomic: 2000n", "usdc: '0.002', atomic: 200n")));
await cai('o cofre fica para trás do público', () => cofre(estragada(FA, "if (await cofre.pronto()) return 'cdp';", '')));
await cai('não muda de facilitador quando o cofre cai', () => cofre(estragada(FA, 'cofre.cair();', '')));
await cai('cofre aceita outro destino', () => cofreFonte(fonte.replace('!igual(a.to, OPERACIONAL)', 'false')));
await cai('cofre acredita em quem chama', () => cofreFonte(fonte.replace('extensions: d.extensions', 'extensions: c.extensions')));
console.log(JSON.stringify({ verified: true, blocos_comparados: comparados, estragos_apanhados: apanhados, prova: 'a conta dá a taxa do bloco seguinte nos cabeçalhos reais guardados; sem duas fontes iguais não há entrega; só se liquida para a operacional', nao_prova: 'procura, receita, nem que a rede mantenha a fórmula' }));
