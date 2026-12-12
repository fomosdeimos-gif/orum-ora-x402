// O hash/txid e publico: so quem assina com a carteira que pagou recebe o servico. Sem rede, sem pagamentos.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { carteiraEvm, carteiraBtc } from './lib/assinar-teste.mjs';
import { gerar, FUNCOES } from './gerar-prova-pagador.mjs';
import { createHash } from 'node:crypto';
process.env.ORUM_PEDIDOS = 'off'; process.env.ORUM_FACILITATOR_URL = 'off';
const require = createRequire(import.meta.url);
const fonte = require('../api/_prova-pagador.js');
const { verificarBitcoin, sha256, ripemd160 } = fonte;

// 1. hashes proprios iguais aos do node; vectores oficiais BIP-322.
for (const n of [0, 1, 55, 56, 64, 200, 1000]) {
  const b = Buffer.alloc(n, 7);
  assert.equal(Buffer.from(sha256(b)).toString('hex'), createHash('sha256').update(b).digest('hex'));
  assert.equal(Buffer.from(ripemd160(b)).toString('hex'), createHash('ripemd160').update(b).digest('hex'));
}
const OFICIAL = 'bc1q9vza2e8x573nczrlzms0wvx3gsqjx7vavgkx0l';
assert.equal(verificarBitcoin(OFICIAL, 'Hello World', 'AkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI='), true);
assert.equal(verificarBitcoin(OFICIAL, 'Hello World!', 'AkcwRAIgZRfIY3p7/DoVTty6YZbWS71bc5Vct9p9Fia83eRmw2QCICK/ENGfwLtptFluMGs2KsqoNSk89pO7F29zJLUx9a/sASECx/EgAxlkQpQ9hYjgGu6EBCPMVPwVIVJqO4XCsMvViHI='), false);

// 2. o modulo: so o pagador, so para este servico e esta tx, so durante 300 s.
const NOW = Date.parse('2026-12-12T12:00:00Z');
const pagador = carteiraEvm(), estranho = carteiraEvm(), TX = '0x' + 'ab'.repeat(32);
const base = { servico: 'directa:campo', rede: 'eip155:8453', tx: TX, pagador: pagador.endereco, agoraMs: NOW };
const semNada = fonte.conferirPagador({ ...base, prova: null });
assert.equal(semNada.ok, false); assert.equal(semNada.erro, 'wallet_signature_required');
const assinado = (quem, msg = semNada.assinar) => ({ issuedAt: msg.issued_at, nonce: msg.nonce, signature: quem.assinar(msg.mensagem) });
assert.equal(fonte.conferirPagador({ ...base, prova: assinado(pagador) }).ok, true);
assert.equal(fonte.conferirPagador({ ...base, prova: assinado(estranho) }).ok, false);
assert.equal(fonte.conferirPagador({ ...base, servico: 'directa:oraculo', prova: assinado(pagador) }).ok, false);
assert.equal(fonte.conferirPagador({ ...base, tx: '0x' + 'cd'.repeat(32), prova: assinado(pagador) }).ok, false);
assert.equal(fonte.conferirPagador({ ...base, agoraMs: NOW + 301000, prova: assinado(pagador) }).erro, 'signature_expired');
assert.equal(fonte.conferirPagador({ ...base, pagador: null, prova: assinado(pagador) }).ok, false);
assert.equal(fonte.lerAssinatura({ signature: 'x', issued_at: 'y' }), null);
const b = carteiraBtc(), outroB = carteiraBtc();
const bb = { servico: 'directa:campo', rede: 'bitcoin', tx: 'ef'.repeat(32), pagador: b.endereco, agoraMs: NOW };
const pedidoB = fonte.conferirPagador({ ...bb, prova: null }).assinar;
for (const modo of ['signmessage', 'bip322']) {
  assert.equal(fonte.conferirPagador({ ...bb, prova: { issuedAt: pedidoB.issued_at, nonce: pedidoB.nonce, signature: b[modo](pedidoB.mensagem) } }).ok, true, modo);
  assert.equal(fonte.conferirPagador({ ...bb, prova: { issuedAt: pedidoB.issued_at, nonce: pedidoB.nonce, signature: outroB[modo](pedidoB.mensagem) } }).ok, false, modo + ' estranho');
}

// 3. a porta directa: Base (quatro servicos) e Bitcoin.
const d = require('../api/_x402-directo.js');
const pad = (h) => '0x' + h.replace(/^0x/, '').toLowerCase().padStart(64, '0');
const rpc = async (metodo) => metodo === 'eth_getTransactionReceipt'
  ? { status: '0x1', blockNumber: '0x10', logs: [{ address: d.USDC_BASE, topics: [d.TRANSFER_TOPIC, pad(pagador.endereco), pad(d.WALLET)], data: '0x' + (1000000n).toString(16) }] }
  : { timestamp: '0x' + Math.floor(NOW / 1000 - 60).toString(16) };
let leituras = 0;
const btc = { activa: () => true, oferta: async () => null, fronteiras: () => ({}), verificar: async () => ({ valid: true, sats: 1000, confirmacoes: 3, payer: b.endereco, blockMs: NOW - 60000 }) };
const porta = (criar = d.createHandler) => criar({ rpc, now: () => NOW, btc, leitor: { ler: async () => { leituras++; return { formato: 'orum-leitura-verificada/v1', valium_na_sagrada: { verificado: false }, fundacao_btc: { verificado: false } }; } } });
async function chamar(handler, alvo, prova, url = '/') {
  const res = { h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(r) { this.body = JSON.parse(r); } };
  await handler({ url, headers: { 'x-payment': Buffer.from(JSON.stringify(prova)).toString('base64') } }, res, { base: alvo, rest: '', origin: fonte.DOMINIO });
  return res;
}
async function atacar(handler) {
  const entregues = [];
  for (const [alvo, url] of [['ora-oraculo', '/oraculo'], ['ora-x402', '/campo'], ['ora-leitura', '/leitura']]) {
    const so = await chamar(handler, alvo, { transactionHash: TX }, url);
    if (so.statusCode === 200) { entregues.push(alvo + ':hash'); continue; }
    assert.equal(so.statusCode, 402); assert.ok(so.h['payment-required']); assert.ok(so.body.assinar?.mensagem);
    const m = so.body.assinar;
    const provaDe = (q) => ({ transactionHash: TX, issued_at: m.issued_at, nonce: m.nonce, signature: q.assinar(m.mensagem) });
    if ((await chamar(handler, alvo, provaDe(estranho), url)).statusCode === 200) entregues.push(alvo + ':estranho');
    assert.equal((await chamar(handler, alvo, provaDe(pagador), url)).statusCode, 200, alvo + ' pagador');
  }
  const soB = await chamar(handler, 'ora-oraculo', { bitcoin: { txid: 'ef'.repeat(32) } });
  if (soB.statusCode === 200) entregues.push('btc:txid');
  else {
    const m = soB.body.assinar;
    const provaDe = (q) => ({ bitcoin: { txid: 'ef'.repeat(32), issued_at: m.issued_at, nonce: m.nonce, signature: q.bip322(m.mensagem) } });
    if ((await chamar(handler, 'ora-oraculo', provaDe(outroB))).statusCode === 200) entregues.push('btc:estranho');
    assert.equal((await chamar(handler, 'ora-oraculo', provaDe(b))).statusCode, 200, 'btc pagador');
  }
  return entregues;
}
assert.deepEqual(await atacar(porta()), [], 'um estranho recebeu um servico');
assert.equal(leituras, 1, 'a leitura so se faz para quem provou');

// 4. estragos: sem a conferencia, o ataque tem de passar (o teste ve a falha).
const Module = require('node:module');
function estragada(de, para) {
  const file = require.resolve('../api/_x402-directo.js'), src = fs.readFileSync(file, 'utf8');
  assert.ok(src.includes(de), 'estrago nao aplicado: ' + de);
  const m = new Module(file); m.filename = file; m.paths = Module._nodeModulePaths(fileURL(file)); m._compile(src.replace(de, para), file); return m.exports;
}
function fileURL(p) { return p.slice(0, p.lastIndexOf('/')); }
let apanhados = 0;
for (const [de, para] of [['if (!dono.ok) return', 'if (false) return'], ['if (!donoB.ok) return', 'if (false) return'], ['pagador: v.payer, prova', 'pagador: null, prova']]) {
  try { const x = await atacar(porta(estragada(de, para).createHandler)); if (x.length) apanhados++; } catch { apanhados++; }
}
assert.equal(apanhados, 3);

// 5. as copias sao as fontes, e nas quatro funcoes a conferencia vem antes de marcar, registar ou entregar.
for (const [p, t] of Object.entries(gerar())) assert.equal(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'), t, p + ' desactualizado: node scripts/gerar-prova-pagador.mjs');
const DEPOIS = { 'ora-x402': "const claim = await claimPagamento({ tx_hash: th,", 'ora-oraculo': "const claim = await claimPagamento({ tx_hash: th,",
  'ora-nft-dedicar-simbolica': "await sb.from('ora_pagamentos').insert(", 'ora-cdp-teste-payto-cdp': "await sbInsert('ora_pagamentos'," };
const ordem = (src, f) => { const i = src.indexOf('= conferirPagador({'), g = src.indexOf('if (!dono.ok) return', i), e = src.indexOf(DEPOIS[f], i); return i > 0 && g > i && e > g; };
for (const f of FUNCOES) {
  const src = fs.readFileSync(new URL(`../supabase/functions/${f}/index.ts`, import.meta.url), 'utf8');
  assert.ok(ordem(src, f), f);
  assert.ok(!ordem(src.replace('if (!dono.ok) return', 'if (false) return'), f)); apanhados++;
}
console.log(`prova-pagador: ok (porta directa sem entrega a estranhos; 4 funcoes; ${apanhados} estragos apanhados)`);
