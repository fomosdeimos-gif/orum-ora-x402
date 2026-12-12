// So para testes: chaves descartaveis e assinaturas secp256k1 (EIP-191 e Bitcoin) sem dependencias.
// Nunca usar com chaves reais.
import { createECDH, createHash, randomBytes } from 'node:crypto';
import { keccak256, hashMensagem } from './eip191.mjs';
import { createRequire } from 'node:module';
const { ripemd160, hashSignmessage, hashBip322 } = createRequire(import.meta.url)('../../api/_prova-pagador.js');
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const big = (b) => BigInt('0x' + Buffer.from(b).toString('hex'));
const b32 = (v) => Buffer.from(v.toString(16).padStart(64, '0'), 'hex');
const inv = (a) => { let [r0, r1, s0, s1] = [a % N, N, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return ((s0 % N) + N) % N; };
const ponto = (k) => { const e = createECDH('secp256k1'); e.setPrivateKey(b32(k)); return e.getPublicKey(); };
function ecdsa(d, hash) {
  const k = big(randomBytes(32)) % N, R = ponto(k), r = big(R.subarray(1, 33)) % N;
  let s = (inv(k) * ((big(hash) + r * d) % N)) % N, v = Number(R[64] & 1);
  if (s > N / 2n) { s = N - s; v ^= 1; }
  return { r, s, v };
}
function charset(programa) {
  const C = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', G = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  const d = [0]; let acc = 0, bits = 0;
  for (const b of programa) { acc = ((acc << 8) | b) & 0xfff; bits += 8; while (bits >= 5) { bits -= 5; d.push((acc >> bits) & 31); } }
  if (bits) d.push((acc << (5 - bits)) & 31);
  let c = 1;
  for (const v of [3, 3, 0, 2, 3, ...d, 0, 0, 0, 0, 0, 0]) { const t = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ v; for (let i = 0; i < 5; i++) if ((t >>> i) & 1) c ^= G[i]; }
  c ^= 1;
  return 'bc1' + [...d, ...[0, 1, 2, 3, 4, 5].map((i) => (c >> (5 * (5 - i))) & 31)].map((v) => C[v]).join('');
}
export function carteiraEvm() {
  const d = (big(randomBytes(32)) % (N - 1n)) + 1n;
  const endereco = '0x' + Buffer.from(keccak256(ponto(d).subarray(1))).subarray(12).toString('hex');
  return { endereco, assinar(mensagem) { const g = ecdsa(d, hashMensagem(mensagem)); return '0x' + Buffer.concat([b32(g.r), b32(g.s), Buffer.from([27 + g.v])]).toString('hex'); } };
}
export function carteiraBtc() {
  const d = (big(randomBytes(32)) % (N - 1n)) + 1n, P = ponto(d);
  const pub = Buffer.concat([Buffer.from([2 + (P[64] & 1)]), P.subarray(1, 33)]);
  const programa = ripemd160(createHash('sha256').update(pub).digest());
  const der = (x) => { let b = Buffer.from(x.toString(16).padStart(64, '0'), 'hex'); while (b[0] === 0 && !(b[1] & 0x80)) b = b.subarray(1); if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]); return Buffer.concat([Buffer.from([2, b.length]), b]); };
  return { endereco: charset(programa),
    signmessage(m) { const g = ecdsa(d, hashSignmessage(m)); return Buffer.concat([Buffer.from([39 + g.v]), b32(g.r), b32(g.s)]).toString('base64'); },
    bip322(m) { const g = ecdsa(d, hashBip322(programa, m)); const corpo = Buffer.concat([der(g.r), der(g.s)]); const sig = Buffer.concat([Buffer.from([0x30, corpo.length]), corpo, Buffer.from([1])]);
      return Buffer.concat([Buffer.from([2, sig.length]), sig, Buffer.from([33]), pub]).toString('base64'); } };
}

// Cliente de teste da via directa: se o 402 pedir assinatura, assina com a carteira pagadora e repete.
export function comAssinatura(handler, { evm, btc } = {}) {
  const envolvido = async (req, res, alvo) => {
    const h = {}; let raw; const captura = { statusCode: 200, setHeader(k, v) { h[k] = v; }, end(x) { raw = x; } };
    const tratado = await handler(req, captura, alvo);
    if (tratado === false) return false;
    let corpo = null; try { corpo = JSON.parse(raw); } catch {}
    if (captura.statusCode === 402 && corpo?.assinar) {
      const a = corpo.assinar, bruto = req.headers['x-payment'] || req.headers['payment-signature'];
      let p; try { p = JSON.parse(bruto); } catch { p = JSON.parse(Buffer.from(bruto, 'base64').toString('utf8')); }
      const extra = { issued_at: a.issued_at, nonce: a.nonce };
      const prova = a.prova.bitcoin ? { bitcoin: { ...p.bitcoin, txid: a.prova.bitcoin.txid, ...extra, signature: btc.bip322(a.mensagem) } }
        : { transactionHash: a.prova.transactionHash, ...extra, signature: evm.assinar(a.mensagem) };
      return handler({ ...req, headers: { ...req.headers, 'x-payment': Buffer.from(JSON.stringify(prova)).toString('base64'), 'payment-signature': undefined } }, res, alvo);
    }
    for (const [k, v] of Object.entries(h)) res.setHeader(k, v);
    res.statusCode = captura.statusCode; res.end(raw); return tratado;
  };
  return Object.assign(envolvido, handler);
}
