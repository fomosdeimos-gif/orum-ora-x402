// Verifica kit/oro-btc.mjs e a cópia exacta do registo do ORO ancorado no Bitcoin. Sem rede. Com estragos propositados.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { conferir } from '../kit/oro-btc.mjs';

const bytes = fs.readFileSync('ancora/oro-json-2026-11-03.json');
const registo = JSON.parse(fs.readFileSync('ancora/oro-btc-2026-11-03.json', 'utf8'));
assert.equal(bytes.length, 5324);
assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), '0c6d5d086f2bf3483116c3c50f12765381514448bec80345f2fe68daec31e993');
const tx = () => ({ txid: registo.txid, vout: [{ scriptpubkey: registo.op_return.script_hex }], status: { confirmed: true, block_height: registo.confirmacao.bloco, block_hash: registo.confirmacao.hash_do_bloco } });
const clone = (x) => JSON.parse(JSON.stringify(x));
assert.equal(conferir({ bytes, registo, txs: null }).ok, true);
assert.equal(conferir({ bytes, registo, txs: [tx(), tx()] }).ok, true);

const estragos = [
  ['um byte trocado', () => { const b = Buffer.from(bytes); b[10] ^= 1; return { bytes: b, registo, txs: null }; }],
  ['um byte trocado, com rede', () => { const b = Buffer.from(bytes); b[10] ^= 1; return { bytes: b, registo, txs: [tx(), tx()] }; }],
  ['o ficheiro de hoje em vez do ancorado', () => ({ bytes: fs.readFileSync('token/oro.json'), registo, txs: null })],
  ['registo com outro hash', () => { const r = clone(registo); r.op_return.script_hex = r.op_return.script_hex.replace(/.$/, '0'); return { bytes, registo: r, txs: null }; }],
  ['uma só fonte', () => ({ bytes, registo, txs: [tx()] })],
  ['uma fonte devolve outra transacção', () => ({ bytes, registo, txs: [tx(), { ...tx(), txid: '0'.repeat(64) }] })],
  ['uma fonte não traz o hash', () => ({ bytes, registo, txs: [tx(), { ...tx(), vout: [] }] })],
  ['por confirmar', () => ({ bytes, registo, txs: [tx(), { ...tx(), status: { confirmed: false } }] })],
  ['outro bloco', () => { const t = tx(); t.status.block_height += 1; return { bytes, registo, txs: [tx(), t] }; }],
  ['outro hash de bloco', () => { const t = tx(); t.status.block_hash = 'f'.repeat(64); return { bytes, registo, txs: [tx(), t] }; }],
];
for (const [nome, f] of estragos) assert.equal(conferir(f()).ok, false, 'estrago NÃO apanhado: ' + nome);
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
