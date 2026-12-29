// Verifica a porta /btc: endereços contra vectores públicos, os bytes até ao bloco com um pagamento real guardado, a concordância das
// fontes, os seis veredictos e a entrega só depois de pagar. Sem rede; `--vivo` relê o mesmo pagamento na cadeia. Acaba com estragos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import Module, { createRequire } from 'node:module';
import { carteiraEvm } from './lib/assinar-teste.mjs';
const require = createRequire(import.meta.url);
const B = require('../api/_leitura-pagamento-btc.js'), D = require('../api/_x402-directo.js');
const E = B.EXEMPLO, V = E.check_it_yourself, TXID = E.asked.txid, ADDR = E.asked.address;
const dsha = (b) => { const s = (x) => createHash('sha256').update(x).digest(); return s(s(b)); };
const q = (o) => new URLSearchParams({ txid: TXID, address: ADDR, sats: '10072', ...o });

if (process.argv[2] === '--vivo') {
  const l = await B.createLeitorBtc().ler(B.lerPedido(q({})).pedido);
  assert.equal(l.verdict, 'paid'); assert.equal(l.block.hash, E.block.hash); console.log(`btc:vivo · pago, ${l.confirmations} confirmações, ${l.sources_agreeing} fontes`); process.exit(0);
}

function enderecos(m) {
  for (const [a, s] of [['BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4', '0014751e76e8199196d454941c45d1b3a323f1433bd6'], ['bc1pw508d6qejxtdg4y5r3zarvary0c5xw7kw508d6qejxtdg4y5r3zarvary0c5xw7kt5nd6y', '5128751e76e8199196d454941c45d1b3a323f1433bd6751e76e8199196d454941c45d1b3a323f1433bd6'],
    ['bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0', '512079be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798'], ['1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', '76a91462e907b15cbf27d5425399ebf6f0fb50ebb88f1888ac'], ['3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy', 'a914b472a266d0bd89c13706a4132ccfb16f7c3b9fcb87']]) assert.equal(m.scriptDe(a), s, a);
  for (const a of ['', 'bc1', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb', 'tb1qw508d6qejxtdg4y5r3zarvary0c5xw7kxpjzsx', 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t5', 'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd', 'bc1qW508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 'mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn', '0x89460d9e0590559e63860197dfe2ac648A753584']) assert.equal(m.scriptDe(a), null, a);
}
function pedidos(m) {
  assert.deepEqual(m.lerPedido(new URLSearchParams('')), { pedido: null }); assert.equal(m.lerPedido(q({})).pedido.confirmations, 1);
  assert.equal(m.lerPedido(q({ txid: TXID.toUpperCase() })).pedido.txid, TXID);
  for (const [o, e] of [[{ txid: 'ab' }, 'txid_invalid'], [{ txid: '' }, 'txid_invalid'], [{ address: 'bc1qerrado' }, 'address_invalid'], [{ address: '' }, 'address_invalid'], [{ sats: '0' }, 'sats_invalid'], [{ sats: '' }, 'sats_invalid'], [{ sats: '1.5' }, 'sats_invalid'], [{ sats: '2100000000000001' }, 'sats_invalid'], [{ confirmations: '0' }, 'confirmations_invalid'], [{ confirmations: '1001' }, 'confirmations_invalid']]) assert.equal(m.lerPedido(q(o)).erro, e, JSON.stringify(o));
  const dois = q({}); dois.append('sats', '1'); assert.equal(m.lerPedido(dois).erro, 'sats_invalid', 'um parâmetro repetido não se escolhe por ninguém');
}
// refaz a conta sem usar o módulo: é o que um comprador faria com a resposta
function sozinho(v, txid, bloco) {
  let h = dsha(Buffer.from(v.tx_without_witness, 'hex')); assert.equal(Buffer.from(h).reverse().toString('hex'), txid);
  let p = v.position; for (const x of v.merkle_branch) { const o = Buffer.from(x, 'hex').reverse(); h = dsha(p & 1 ? Buffer.concat([o, h]) : Buffer.concat([h, o])); p >>= 1; }
  assert.equal(h.toString('hex'), v.block_header.slice(72, 136)); assert.equal(dsha(Buffer.from(v.block_header, 'hex')).reverse().toString('hex'), bloco);
}
sozinho(V, TXID, E.block.hash);

const FA = 'https://a.t', FB = 'https://b.t';
const mundo = (cfg = {}) => async (u, o) => {
  if (!/^ORUM-/.test(o?.headers?.['user-agent'] || '')) throw new Error('sem nome');
  const f = u.slice(0, 11), c = { topo: E.block.height + 5, hex: V.tx_without_witness, conf: true, altura: E.block.height, hash: E.block.hash, ramo: V.merkle_branch, pos: V.position, cab: V.block_header, ...(cfg[f] || {}) };
  if (c.baixo) throw new Error('baixo');
  const r = (b) => (b === null ? { status: 404, ok: false } : { status: 200, ok: true, text: async () => String(b), json: async () => b });
  if (u.endsWith('/tip/height')) return r(c.topo); if (u.endsWith('/hex')) return r(c.hex); if (u.endsWith('/status')) return r(c.hex === null ? null : c.conf ? { confirmed: true, block_height: c.altura, block_hash: c.hash } : { confirmed: false });
  if (u.endsWith('/merkle-proof')) return r({ block_height: c.altura, merkle: c.ramo, pos: c.pos }); if (u.endsWith('/header')) return r(c.cab); throw new Error(u);
};
async function fontes(m) {
  const ler = (cfg, o = {}) => m.createLeitorBtc({ fetchFn: mundo(cfg), fontes: [FA, FB], now: () => 0 }).ler(m.lerPedido(q(o)).pedido);
  const ambas = (c) => ({ [FA]: c, [FB]: c });
  let l = await ler({}, { confirmations: '6' }); assert.equal(l.verdict, 'paid'); assert.equal(l.paid, true); assert.equal(l.confirmations, 6); assert.equal(l.received_sats, '10072'); assert.equal(l.sources_agreeing, 2); sozinho(l.check_it_yourself, TXID, l.block.hash);
  l = await ler({ [FA]: { topo: E.block.height + 3 } }, { confirmations: '5' }); assert.equal(l.verdict, 'confirming', 'conta pela fonte mais atrasada'); assert.equal(l.confirmations, 4); assert.equal(l.paid, false);
  l = await ler({}, { sats: '10073' }); assert.equal(l.verdict, 'underpaid'); assert.equal(l.paid, false);
  l = await ler({}, { address: '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa' }); assert.equal(l.verdict, 'wrong_address'); assert.equal(l.received_sats, '0');
  l = await ler(ambas({ conf: false })); assert.equal(l.verdict, 'unconfirmed'); assert.equal(l.paid, false); assert.equal(l.block, null);
  l = await ler(ambas({ hex: null })); assert.equal(l.verdict, 'not_seen'); assert.equal(l.paid, false); assert.equal(l.verificado, true);
  const outro = V.block_header.slice(0, 158) + '00', ramoMau = ['00'.repeat(32), ...V.merkle_branch.slice(1)], hexMau = V.tx_without_witness.replace('58270000', '59270000');
  assert.notEqual(hexMau, V.tx_without_witness);
  for (const [nome, cfg] of [['uma fonte só', { [FA]: { baixo: 1 } }], ['só uma viu', { [FA]: { hex: null } }], ['só uma confirma', { [FA]: { conf: false } }], ['ramo falso', ambas({ ramo: ramoMau })], ['posição falsa', ambas({ pos: V.position + 1 })], ['posição fora da árvore', ambas({ pos: V.position + 4096 })],
    ['valor mudado nos bytes', ambas({ hex: hexMau })], ['cabeçalho mudado', ambas({ cab: outro })], ['cabeçalho mudado e hash a condizer', ambas({ cab: outro, hash: dsha(Buffer.from(outro, 'hex')).reverse().toString('hex') })], ['altura da prova diferente', { [FA]: { altura: E.block.height - 1 } }], ['topo antes do bloco', ambas({ topo: E.block.height - 1 })], ['bytes a mais', ambas({ hex: V.tx_without_witness + '00' })], ['erro em texto', ambas({ hex: 'Transaction not found' })]]) {
    l = await ler(cfg); assert.equal(l.verificado, false, nome); assert.ok(!('paid' in l) && !('verdict' in l), nome + ': sem veredicto');
  }
  // três fontes: bastam duas, uma má não pára nem engana, e não se espera pela lenta
  const FC = 'https://c.t', tres = (cfg, demora = {}) => Promise.race([new Promise((_, x) => setTimeout(x, 1500, new Error('preso'))), m.createLeitorBtc({ fetchFn: async (u, o) => { if (demora[u.slice(0, 11)]) await new Promise(() => {}); return mundo(cfg)(u, o); }, fontes: [FA, FB, FC], now: () => 0 }).ler(m.lerPedido(q({})).pedido)]);
  for (const f of [FA, FB, FC]) { for (const mau of [{ baixo: 1 }, { hex: null }, { conf: false }, { ramo: ramoMau }, { hex: hexMau }]) { l = await tres({ [f]: mau }); assert.equal(l.verdict, 'paid', JSON.stringify(mau).slice(0, 30)); assert.equal(l.sources_agreeing, 2); assert.ok(!l.sources.includes(new URL(f).host)); }
    l = await tres({}, { [f]: 1 }); assert.equal(l.verdict, 'paid', 'a fonte que não responde não prende a resposta');
    l = await tres({ [FA]: { hex: null }, [FB]: { hex: null }, [FC]: { hex: null }, [f]: {} }); assert.equal(l.verificado, false, 'se uma a viu, não se diz que ninguém a viu');
    l = await tres({ [FA]: { baixo: 1 }, [FB]: { baixo: 1 }, [FC]: { baixo: 1 }, [f]: {} }); assert.equal(l.verificado, false, 'uma só não chega'); }
  l = await tres({ [FA]: { hex: null }, [FB]: { hex: null }, [FC]: { baixo: 1 } }); assert.equal(l.verdict, 'not_seen');
  l = await tres({ [FA]: { conf: false }, [FB]: { hex: null } }); assert.equal(l.verificado, false);
  assert.equal(m.FONTES.length, 3); assert.equal(new Set(m.FONTES.map((x) => new URL(x).host)).size, 3);
  // um cabeçalho inventado, coerente consigo mesmo mas com dificuldade ridícula, não passa
  const facil = Buffer.from(V.block_header, 'hex'); facil.writeUInt32LE(0x207fffff, 72); for (let n = 0; ; n++) { facil.writeUInt32LE(n, 76); if (dsha(facil)[31] < 0x7f) break; }
  l = await ler(ambas({ cab: facil.toString('hex'), hash: dsha(facil).reverse().toString('hex') })); assert.equal(l.verificado, false, 'sem trabalho não há bloco');
}
function bytes(m) {
  const t = Buffer.from(V.tx_without_witness, 'hex'), comTestemunha = Buffer.concat([t.subarray(0, 4), Buffer.from('0001', 'hex'), t.subarray(4, -4), Buffer.from('0102beef', 'hex'), t.subarray(-4)]);
  assert.equal(m.lerTx(comTestemunha.toString('hex')).txid, TXID, 'a testemunha não muda o txid'); assert.equal(m.lerTx(V.tx_without_witness).saidas[1].sats, 10072n);
  for (const mau of ['', 'zz', '00', V.tx_without_witness.slice(0, -2), 'a'.repeat(800002)]) assert.throws(() => m.lerTx(mau));
}
const NOW = Date.parse('2026-12-29T13:00:00Z'), O = 'https://casa.t', PAG = '0x' + '11'.repeat(32), pagador = carteiraEvm(), hexa = (n) => '0x' + BigInt(n).toString(16);
async function porta(d) {
  const chamadas = [], lidas = []; let leitura = { ...E };
  const h = d.createHandler({ now: () => NOW, esperar: async () => {}, btc: { oferta: async () => ({ disponivel: false }), fronteiras: () => ({}), activa: () => false }, leitorBtc: { ler: async (p) => { lidas.push(p); return leitura; } },
    rpc: async (m) => (m === 'eth_getTransactionReceipt' ? { status: '0x1', blockNumber: '0x1', logs: [{ address: d.USDC_BASE, topics: [d.TRANSFER_TOPIC, '0x' + '0'.repeat(24) + pagador.endereco.slice(2), '0x' + '0'.repeat(24) + d.WALLET.slice(2)], data: hexa(5000) }] } : { timestamp: hexa(Math.floor(NOW / 1000) - 2) }),
    cdp: { pronto: async () => 'cdp', chamar: async (k) => { chamadas.push(k); return { status: 200, json: k === 'verify' ? { isValid: true } : { success: true, transaction: PAG } }; } } });
  const prova = (value = '5000') => ({ 'payment-signature': Buffer.from(JSON.stringify({ x402Version: 2, payload: { signature: '0x' + '22'.repeat(65), authorization: { from: pagador.endereco, to: d.WALLET, value, validAfter: '0', validBefore: String(Math.floor(NOW / 1000) + 200), nonce: '0x' + '33'.repeat(32) } } })).toString('base64') });
  const pede = async (rest, busca = '', headers = {}) => { const res = { h: {}, setHeader(k, v) { this.h[k] = v; }, end(b) { this.body = JSON.parse(b); } }; await h({ url: '/btc' + busca, method: 'GET', headers }, res, { base: 'ora-leitura', rest, origin: O }); return res; };
  const B1 = '?' + q({ sats: '10000' });
  let r = await pede('btc'); assert.equal(r.statusCode, 402, 'sem parâmetros mostra-se o preço');
  const v2 = JSON.parse(Buffer.from(r.h['payment-required'], 'base64')); assert.equal(v2.accepts[0].amount, '5000'); assert.equal(v2.accepts[0].payTo, '0x89460d9e0590559e63860197dfe2ac648A753584'); assert.equal(v2.resource.url, O + '/btc');
  assert.ok(v2.resource.serviceName.length <= 32 && v2.resource.tags.length <= 5 && /^[\x20-\x7e]+$/.test(v2.resource.description + v2.resource.serviceName + v2.resource.tags.join('')));
  assert.ok(D.lerPedido === undefined && B.lerPedido(new URLSearchParams(v2.extensions.bazaar.info.input.queryParams)).pedido, 'o exemplo anunciado é um pedido válido');
  r = await pede('btc', B1); assert.equal(r.statusCode, 402); assert.equal(r.body.pedido_entendido.txid, TXID); assert.equal(lidas.length, 0, 'sem pagar não se lê'); assert.ok(!('verdict' in r.body));
  r = await pede('btc/eco'); assert.equal(r.statusCode, 200); assert.equal(r.body.exemplo_datado.verdict, 'paid');
  for (const mau of ['', '?txid=ab', '?' + q({ address: 'bc1qerrado' }), '?' + q({ sats: '0' })]) { r = await pede('btc', mau, prova()); assert.equal(r.statusCode, 400, mau); }
  r = await pede('btc', B1, prova('4999')); assert.equal(r.statusCode, 402); assert.deepEqual(chamadas, [], 'um pedido errado nunca gasta o pagamento');
  leitura = { verificado: false }; r = await pede('btc', B1, prova()); assert.equal(r.statusCode, 503, 'sem concordância não se entrega e o pagamento continua a valer');
  leitura = { ...E }; r = await pede('btc', B1, prova()); assert.equal(r.statusCode, 200); assert.equal(r.body.leitura.verdict, 'paid'); assert.equal(r.body.valor_atomic, '5000'); assert.deepEqual(lidas.at(-1), { txid: TXID, address: ADDR, sats: '10000', confirmations: 1 });
}
function carrega(ficheiro, trocas) {
  const f = new URL('../api/' + ficheiro, import.meta.url).pathname; let s = readFileSync(f, 'utf8');
  for (const [a, b] of trocas) { assert.ok(s.includes(a), 'estrago sem alvo: ' + a.slice(0, 60)); s = s.replace(a, b); }
  const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(new URL('../api', import.meta.url).pathname); m._compile(s, f); return m.exports;
}
const leitor = async (m) => { enderecos(m); pedidos(m); bytes(m); await fontes(m); };
await leitor(B); await porta(D);
const L = '_leitura-pagamento-btc.js', P = '_x402-directo.js';
const estragos = [
  [L, "headers: { 'user-agent': AGENTE }, ", ''],
  [L, 'pm !== (versao === 0 ? 1 : 0x2bc830a3)', 'false'], [L, "if (!dsha(b.subarray(0, 21)).subarray(0, 4).equals(b.subarray(21))) return null;", ''], [L, "if (i !== b.length) throw new Error('bytes a mais');", ''], [L, "if (tx.txid !== p.txid) throw new Error('os bytes não dão este txid');", ''],
  [L, ' || raizDe(p.txid, prova.merkle, prova.pos) !== c.raiz', ''], [L, "if (p !== 0) throw new Error('posição fora da árvore');", ''], [L, " || BigInt('0x' + hash) > alvo", ''], [L, ' || alvo > ALVO_MAXIMO', ''], [L, 'g.length >= 2 && ', ''], [L, 'x.chave === l.chave', 'true'], [L, '(faltam === 0 && g.length === todas.length)', 'true'], [L, 'if (par || faltam === 0)', 'if (faltam === 0)'],
  [L, "if (altura < estado.block_height) throw new Error('topo antes do bloco');", ''], [L, 'Math.min(...lidas', 'Math.max(...lidas'], [L, '- l.bloco.altura + 1', '- l.bloco.altura'], [L, 'recebido < BigInt(p.sats)', 'false'], [L, "recebido === 0n ? 'wrong_address'", "false ? 'wrong_address'"], [L, "conf < p.confirmations ? 'confirming'", "false ? 'confirming'"], [L, "conf === 0 ? 'unconfirmed'", "false ? 'unconfirmed'"],
  [L, "return l.length > 1 ? undefined : ", 'return '], [L, 'b.subarray(corpo, fim)', 'b.subarray(4, fim)'], [L, "p & 1 ? Buffer.concat([o, h]) : ", ''],
  [P, "path: '/btc', usdc: '0.005', atomic: 5000n", "path: '/btc', usdc: '0.005', atomic: 1n"], [P, "if (tier.key === 'btc' && !pedido) return", 'if (false) return'], [P, "tier.key === 'btc' ? pagBtc : ", ''], [P, "tier.key === 'btc' ? leitorBtc : ", ''], [P, "if (pedido && !leitura.verificado)", 'if (false)'],
];
for (const [f, a, b] of estragos) { let ok = false; try { const m = carrega(f, [[a, b]]); await (f === L ? leitor(m) : porta(m)); } catch (e) { if (/estrago sem alvo/.test(e.message)) throw e; ok = true; } assert.ok(ok, 'estrago não apanhado: ' + a); }
const cod = readFileSync(new URL('../api/' + L, import.meta.url), 'utf8'); assert.ok(!/process\.env|privateKey|method:\s*'POST'/.test(cod), 'só lê');
console.log(`PASS btc: 5 endereços bons e 9 maus, um pagamento real refeito dos bytes ao bloco ${E.block.height}, 6 veredictos, a porta; ${estragos.length} estragos apanhados`);
process.exit(0); // os relógios de guarda ainda correm
