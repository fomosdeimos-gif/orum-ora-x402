// Bitcoin P2WPKH: BIP-322 "simple" e signmessage (BIP-137), so verificacao. Nao corre sozinho: usa a curva (P, N, G, mod, add, mul, inv, pow) do eip191.mjs, junto
// pelo gerador (scripts/gerar-prova-pagador.mjs). sha256 e ripemd160 aqui
// mesmo, para nao depender de bibliotecas nem do fornecedor de criptografia do alojamento.
const K256 = (() => { const k = []; for (let n = 2; k.length < 64; n++) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; } if (p) k.push(Math.floor((Math.cbrt(n) % 1) * 2 ** 32) >>> 0); } return k; })();
export function sha256(m) {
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
export function ripemd160(m) {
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
export function programaP2wpkh(endereco) {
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
export function hashBip322(programa, mensagem) {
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
export function hashSignmessage(mensagem) { const m = utf8(mensagem); return dsha(juntar(utf8('\x18Bitcoin Signed Message:\n'), varint(m.length), m)); }
export function verificarBitcoin(endereco, mensagem, assinaturaB64) {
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
