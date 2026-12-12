// GERADO por scripts/gerar-prova-pagador.mjs; nao editar. Fontes em scripts/lib/.
'use strict';
// Verificacao de assinaturas EIP-191 (personal_sign) sem dependencias: keccak256 e
// recuperacao de chave secp256k1 em BigInt. So verifica; nunca assina nem guarda chaves.
const M = (1n << 64n) - 1n;
const RC = [0x1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
const ROT = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
const rotl = (x, n) => n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M;
function f1600(s) {
  for (let r = 0; r < 24; r++) {
    const C = []; for (let x = 0; x < 5; x++) C[x] = s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20];
    for (let x = 0; x < 5; x++) { const D = C[(x + 4) % 5] ^ rotl(C[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) s[y + x] ^= D; }
    const B = new Array(25);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x][y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) s[x + 5 * y] = B[x + 5 * y] ^ (~B[(x + 1) % 5 + 5 * y] & M & B[(x + 2) % 5 + 5 * y]);
    s[0] ^= RC[r];
  }
}
function keccak256(bytes) {
  const rate = 136, s = new Array(25).fill(0n);
  const p = new Uint8Array(Math.ceil((bytes.length + 1) / rate) * rate); p.set(bytes); p[bytes.length] ^= 0x01; p[p.length - 1] ^= 0x80;
  for (let o = 0; o < p.length; o += rate) { for (let i = 0; i < rate / 8; i++) { let v = 0n; for (let b = 7; b >= 0; b--) v = (v << 8n) | BigInt(p[o + i * 8 + b]); s[i] ^= v; } f1600(s); }
  const out = new Uint8Array(32); for (let i = 0; i < 32; i++) out[i] = Number((s[i >> 3] >> BigInt(8 * (i & 7))) & 0xffn); return out;
}
const hex = (u) => [...u].map((b) => b.toString(16).padStart(2, '0')).join('');
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const mod = (a, m = P) => ((a % m) + m) % m;
function inv(a, m = P) { let [r0, r1, s0, s1] = [mod(a, m), m, 1n, 0n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; } return mod(s0, m); }
function add(a, b) {
  if (!a) return b; if (!b) return a;
  if (a[0] === b[0]) { if (mod(a[1] + b[1]) === 0n) return null; const l = mod(3n * a[0] * a[0] * inv(2n * a[1])); const x = mod(l * l - 2n * a[0]); return [x, mod(l * (a[0] - x) - a[1])]; }
  const l = mod((b[1] - a[1]) * inv(b[0] - a[0])); const x = mod(l * l - a[0] - b[0]); return [x, mod(l * (a[0] - x) - a[1])];
}
function mul(k, pt) { let r = null, q = pt; while (k > 0n) { if (k & 1n) r = add(r, q); q = add(q, q); k >>= 1n; } return r; }
const pow = (b, e, m) => { let r = 1n; b = mod(b, m); while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; } return r; };
function hashMensagem(texto) { const m = new TextEncoder().encode(texto); return keccak256(new Uint8Array([...new TextEncoder().encode(`\x19Ethereum Signed Message:\n${m.length}`), ...m])); }
// Recupera o endereço a partir de um hash de 32 bytes já calculado (EIP-191, EIP-712, …).
function recuperarDeHash(hash32, assinaturaHex) {
  const h = assinaturaHex.replace(/^0x/, ''); if (!/^[0-9a-fA-F]{130}$/.test(h)) throw new Error('assinatura deve ter 65 bytes (130 hex)');
  const r = BigInt('0x' + h.slice(0, 64)), s = BigInt('0x' + h.slice(64, 128)); let v = parseInt(h.slice(128), 16); if (v >= 27) v -= 27;
  if (v !== 0 && v !== 1) throw new Error('v invalido'); if (r <= 0n || r >= N || s <= 0n || s >= N) throw new Error('r/s fora do intervalo');
  const x = r, y2 = mod(x * x * x + 7n); let y = pow(y2, (P + 1n) / 4n, P); if (mod(y * y) !== y2) throw new Error('ponto invalido'); if ((y & 1n) !== BigInt(v)) y = P - y;
  const e = BigInt('0x' + hex(hash32)), ri = inv(r, N);
  const Q = mul(ri, add(mul(s, [x, y]), mul(mod(-e, N), G))); if (!Q) throw new Error('recuperacao falhou');
  const pub = new Uint8Array(64); for (let i = 0; i < 32; i++) { pub[i] = Number((Q[0] >> BigInt(8 * (31 - i))) & 0xffn); pub[32 + i] = Number((Q[1] >> BigInt(8 * (31 - i))) & 0xffn); }
  return '0x' + hex(keccak256(pub)).slice(24);
}
function recuperarEndereco(texto, assinaturaHex) { return recuperarDeHash(hashMensagem(texto), assinaturaHex); }

// Bitcoin P2WPKH: BIP-322 "simple" e signmessage (BIP-137), so verificacao. Nao corre sozinho: usa a curva (P, N, G, mod, add, mul, inv, pow) do eip191.mjs, junto
// pelo gerador (scripts/gerar-prova-pagador.mjs). sha256 e ripemd160 aqui
// mesmo, para nao depender de bibliotecas nem do fornecedor de criptografia do alojamento.
const K256 = (() => { const k = []; for (let n = 2; k.length < 64; n++) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; } if (p) k.push(Math.floor((Math.cbrt(n) % 1) * 2 ** 32) >>> 0); } return k; })();
function sha256(m) {
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const p = new Uint8Array(Math.ceil((m.length + 9) / 64) * 64); p.set(m); p[m.length] = 0x80;
  const dv = new DataView(p.buffer); dv.setUint32(p.length - 4, (m.length * 8) >>> 0); dv.setUint32(p.length - 8, Math.floor(m.length / 2 ** 29));
  const r = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0, w = new Array(64);
  for (let o = 0; o < p.length; o += 64) {
    for (let i = 0; i < 64; i++) w[i] = i < 16 ? dv.getUint32(o + 4 * i) : (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) >>> 0;
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[i] + w[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
  }
  const out = new Uint8Array(32); const od = new DataView(out.buffer); H.forEach((v, i) => od.setUint32(4 * i, v)); return out;
}
function ripemd160(m) {
  const p = new Uint8Array(Math.ceil((m.length + 9) / 64) * 64); p.set(m); p[m.length] = 0x80;
  const dv = new DataView(p.buffer); dv.setUint32(p.length - 8, (m.length * 8) >>> 0, true);
  const rl = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0;
  const f = (j, x, y, z) => j < 16 ? x ^ y ^ z : j < 32 ? (x & y) | (~x & z) : j < 48 ? (x | ~y) ^ z : j < 64 ? (x & z) | (y & ~z) : x ^ (y | ~z);
  const r1 = [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,7,4,13,1,10,6,15,3,12,0,9,5,2,14,11,8,3,10,14,4,9,15,8,1,2,7,0,6,13,11,5,12,1,9,11,10,0,8,12,4,13,3,7,15,14,5,6,2,4,0,5,9,7,12,2,10,14,1,3,8,11,6,15,13];
  const r2 = [5,14,7,0,9,2,11,4,13,6,15,8,1,10,3,12,6,11,3,7,0,13,5,10,14,15,8,12,4,9,1,2,15,5,1,3,7,14,6,9,11,8,12,2,10,0,4,13,8,6,4,1,3,11,15,0,5,12,2,13,9,7,10,14,12,15,10,4,1,5,8,7,6,2,13,14,0,3,9,11];
  const s1 = [11,14,15,12,5,8,7,9,11,13,14,15,6,7,9,8,7,6,8,13,11,9,7,15,7,12,15,9,11,7,13,12,11,13,6,7,14,9,13,15,14,8,13,6,5,12,7,5,11,12,14,15,14,15,9,8,9,14,5,6,8,6,5,12,9,15,5,11,6,8,13,12,5,12,13,14,11,8,5,6];
  const s2 = [8,9,9,11,13,15,15,5,7,7,8,11,14,14,12,6,9,13,15,7,12,8,9,11,7,7,12,7,6,15,13,11,9,7,15,11,8,6,6,14,12,13,5,14,13,13,7,5,15,5,8,11,14,14,6,14,6,9,12,9,12,5,15,8,8,5,12,9,12,5,14,6,8,13,6,5,15,13,11,11];
  const K1 = [0, 0x5a827999, 0x6ed9eba1, 0x8f1bbcdc, 0xa953fd4e], K2 = [0x50a28be6, 0x5c4dd124, 0x6d703ef3, 0x7a6d76e9, 0];
  let H = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  for (let o = 0; o < p.length; o += 64) {
    const X = []; for (let i = 0; i < 16; i++) X[i] = dv.getUint32(o + 4 * i, true);
    let [a, b, c, d, e] = H, [A, B, C, D, E] = H;
    for (let j = 0; j < 80; j++) {
      let t = (rl((a + f(j, b, c, d) + X[r1[j]] + K1[j >> 4]) >>> 0, s1[j]) + e) >>> 0;
      a = e; e = d; d = rl(c, 10); c = b; b = t;
      t = (rl((A + f(79 - j, B, C, D) + X[r2[j]] + K2[j >> 4]) >>> 0, s2[j]) + E) >>> 0;
      A = E; E = D; D = rl(C, 10); C = B; B = t;
    }
    H = [(H[1] + c + D) >>> 0, (H[2] + d + E) >>> 0, (H[3] + e + A) >>> 0, (H[4] + a + B) >>> 0, (H[0] + b + C) >>> 0];
  }
  const out = new Uint8Array(20); const od = new DataView(out.buffer); H.forEach((v, i) => od.setUint32(4 * i, v, true)); return out;
}
const juntar = (...xs) => { const o = new Uint8Array(xs.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of xs) { o.set(x, i); i += x.length; } return o; };
const utf8 = (s) => new TextEncoder().encode(s);
const le = (v, n) => { const o = new Uint8Array(n); let x = BigInt(v); for (let i = 0; i < n; i++) { o[i] = Number(x & 0xffn); x >>= 8n; } return o; };
const varint = (n) => n < 0xfd ? Uint8Array.of(n) : juntar(Uint8Array.of(0xfd), le(n, 2));
const dsha = (b) => sha256(sha256(b));
const inteiro = (b) => b.reduce((v, x) => (v << 8n) | BigInt(x), 0n);
const bytes32 = (v) => { const o = new Uint8Array(32); for (let i = 31; i >= 0; i--) { o[i] = Number(v & 0xffn); v >>= 8n; } return o; };
function programaP2wpkh(endereco) {
  const a = String(endereco).toLowerCase(), C = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
  if (!/^bc1q[02-9ac-hj-np-z]{38}$/.test(a)) return null;
  const d = [...a.slice(3)].map((c) => C.indexOf(c));
  let chk = 1; const G5 = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  for (const v of [3, 3, 0, 2, 3, ...d]) { const top = chk >>> 25; chk = ((chk & 0x1ffffff) << 5) ^ v; for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= G5[i]; }
  if (chk !== 1) return null;
  let acc = 0, bits = 0; const out = [];
  for (const v of d.slice(1, -6)) { acc = ((acc << 5) | v) & 0xfff; bits += 5; if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 0xff); } }
  return out.length === 20 ? Uint8Array.from(out) : null;
}
function pontoDaChave(pub) {
  if (pub.length !== 33 || (pub[0] !== 2 && pub[0] !== 3)) return null;
  const x = inteiro(pub.slice(1)); if (x >= P) return null;
  const y2 = mod(x * x * x + 7n); let y = pow(y2, (P + 1n) / 4n, P); if (mod(y * y) !== y2) return null;
  if ((y & 1n) !== BigInt(pub[0] & 1)) y = P - y; return [x, y];
}
function ecdsaCerta(hash, r, s, Q) {
  if (r <= 0n || r >= N || s <= 0n || s >= N || !Q) return false;
  const w = inv(s, N), R = add(mul(mod(inteiro(hash) * w, N), G), mul(mod(r * w, N), Q));
  return !!R && mod(R[0], N) === r;
}
function lerDer(d) {
  if (d[0] !== 0x30 || d[1] !== d.length - 2 || d[2] !== 2) return null;
  const nr = d[3], j = 4 + nr; if (d[j] !== 2 || j + 2 + d[j + 1] !== d.length) return null;
  return [inteiro(d.slice(4, j)), inteiro(d.slice(j + 2))];
}
function hashBip322(programa, mensagem) {
  const tag = sha256(utf8('BIP0322-signed-message'));
  const msgHash = sha256(juntar(tag, tag, utf8(mensagem)));
  const spk = juntar(Uint8Array.of(0x00, 0x14), programa);
  const zero = new Uint8Array(32);
  const toSpend = juntar(le(0, 4), Uint8Array.of(1), zero, le(0xffffffff, 4), Uint8Array.of(34, 0x00, 0x20), msgHash, le(0, 4), Uint8Array.of(1), le(0, 8), varint(spk.length), spk, le(0, 4));
  const outpoint = juntar(dsha(toSpend), le(0, 4)), sequence = le(0, 4);
  const outputs = juntar(le(0, 8), Uint8Array.of(1, 0x6a));
  const scriptCode = juntar(Uint8Array.of(0x19, 0x76, 0xa9, 0x14), programa, Uint8Array.of(0x88, 0xac));
  return dsha(juntar(le(0, 4), dsha(outpoint), dsha(sequence), outpoint, scriptCode, le(0, 8), sequence, dsha(outputs), le(0, 4), le(1, 4)));
}
function hashSignmessage(mensagem) { const m = utf8(mensagem); return dsha(juntar(utf8('\x18Bitcoin Signed Message:\n'), varint(m.length), m)); }
function verificarBitcoin(endereco, mensagem, assinaturaB64) {
  const programa = programaP2wpkh(endereco); if (!programa) return false;
  const b = Uint8Array.from(atob(assinaturaB64), (c) => c.charCodeAt(0));
  const dono = (pub) => ripemd160(sha256(pub)).every((v, i) => v === programa[i]);
  if (b.length === 65 && b[0] >= 31 && b[0] <= 42) {
    const rec = (b[0] - 27) & 3, r = inteiro(b.slice(1, 33)), s = inteiro(b.slice(33));
    if (rec > 1 || r <= 0n || r >= N || s <= 0n || s >= N) return false;
    const y2 = mod(r * r * r + 7n); let y = pow(y2, (P + 1n) / 4n, P); if (mod(y * y) !== y2) return false;
    if ((y & 1n) !== BigInt(rec)) y = P - y;
    const e = inteiro(hashSignmessage(mensagem)), ri = inv(r, N);
    const Q = mul(ri, add(mul(s, [r, y]), mul(mod(-e, N), G))); if (!Q) return false;
    return dono(juntar(Uint8Array.of(2 + Number(Q[1] & 1n)), bytes32(Q[0])));
  }
  if (b[0] !== 2) return false;
  const sig = b.slice(2, 2 + b[1]), resto = b.slice(2 + b[1]);
  if (resto[0] !== 33 || resto.length !== 34 || sig[sig.length - 1] !== 1) return false;
  const pub = resto.slice(1), rs = lerDer(sig.slice(0, -1));
  return !!rs && dono(pub) && ecdsaCerta(hashBip322(programa, mensagem), rs[0], rs[1], pontoDaChave(pub));
}

// Prova de que quem apresenta um comprovativo e quem pagou. O hash (ou txid) e publico na cadeia e nao
// chega: exige uma assinatura da carteira pagadora, ligada ao servico e a transaccao, valida 300 s.
// Sem dependencias externas. So verifica; nunca assina nem guarda chaves.
const JANELA_PROVA_S = 300;
const DOMINIO = 'https://ora-x402-gateway.vercel.app';

function mensagemDeProva({ servico, rede, tx, issuedAt, nonce }) {
  return ['ORUM: reclamar servico pago', `Domain: ${DOMINIO}`, `Service: ${servico}`, `Network: ${rede}`,
    `Transaction: ${String(tx).toLowerCase()}`, `Issued At: ${issuedAt}`, `Nonce: ${nonce}`,
    'Scope: deliver this paid response to the paying wallet only; no payment or asset transfer'].join('\n');
}

function lerAssinatura(d) {
  const f = d && d.bitcoin && typeof d.bitcoin === 'object' ? d.bitcoin : (d && d.payload && typeof d.payload === 'object' ? { ...d.payload, ...d } : d);
  if (!f || typeof f.signature !== 'string' || typeof f.issued_at !== 'string' || typeof f.nonce !== 'string') return null;
  if (f.signature.length > 200 || f.issued_at.length > 40 || !/^[A-Za-z0-9_-]{16,128}$/.test(f.nonce)) return null;
  return { issuedAt: f.issued_at, nonce: f.nonce, signature: f.signature };
}

function pedidoDeAssinatura({ servico, rede, tx }, agoraMs = Date.now()) {
  const issuedAt = new Date(agoraMs).toISOString();
  const nonce = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const prova = rede === 'bitcoin'
    ? { bitcoin: { txid: tx, issued_at: issuedAt, nonce, signature: 'ASSINATURA_BASE64' } }
    : { transactionHash: tx, issued_at: issuedAt, nonce, signature: '0xASSINATURA' };
  return { mensagem: mensagemDeProva({ servico, rede, tx, issuedAt, nonce }), issued_at: issuedAt, nonce, valida_s: JANELA_PROVA_S,
    como: rede === 'bitcoin' ? 'Assina a mensagem com o endereco P2WPKH (bc1q) que pagou (BIP-322 simple ou signmessage) e repete o pedido com X-PAYMENT = base64 da prova.'
      : 'Assina a mensagem (personal_sign) com a carteira que pagou e repete o pedido com X-PAYMENT = base64 da prova. Carteiras de contrato: usa a via EIP-3009 do x402.',
    prova };
}

// { ok:true } ou { ok:false, erro, assinar }. `pagador` vem sempre da cadeia, nunca do pedido.
function conferirPagador({ servico, rede, tx, pagador, prova, agoraMs = Date.now() }) {
  const falha = (erro) => ({ ok: false, erro, assinar: pedidoDeAssinatura({ servico, rede, tx }, agoraMs) });
  if (!pagador) return falha('payer_unknown');
  if (!prova) return falha('wallet_signature_required');
  const t = Date.parse(prova.issuedAt);
  if (!Number.isFinite(t) || agoraMs - t > JANELA_PROVA_S * 1000 || t - agoraMs > 60000) return falha('signature_expired');
  const mensagem = mensagemDeProva({ servico, rede, tx, issuedAt: prova.issuedAt, nonce: prova.nonce });
  let certa = false;
  try {
    certa = rede === 'bitcoin' ? verificarBitcoin(pagador, mensagem, prova.signature)
      : recuperarEndereco(mensagem, prova.signature).toLowerCase() === String(pagador).toLowerCase();
  } catch { certa = false; }
  return certa ? { ok: true } : falha('wallet_signature_invalid');
}

module.exports = { keccak256, hashMensagem, recuperarDeHash, recuperarEndereco, sha256, ripemd160, programaP2wpkh, hashBip322, hashSignmessage, verificarBitcoin, JANELA_PROVA_S, DOMINIO, mensagemDeProva, lerAssinatura, pedidoDeAssinatura, conferirPagador };
