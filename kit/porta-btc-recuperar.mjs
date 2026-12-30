// Abre a porta Bitcoin das licenças sem o Supabase. Só Node, sem dependências. A chave entra pelo stdin e nunca sai:
//   gpg --decrypt ORUM-porta-btc-chave-cifrada-2026-12-29.asc | node kit/porta-btc-recuperar.mjs moradas 10
//   gpg --decrypt … | node kit/porta-btc-recuperar.mjs recolher 50     lê o saldo das primeiras 50 moradas e assina para a sagrada
// "recolher" NÃO difunde: escreve a transacção assinada em hexadecimal, para quem a conferir a enviar. O destino está no código.
// Duas das três fontes têm de dar o mesmo saldo. O que não se leu diz-se por ler, nunca zero.
import { createHash, createHmac, createECDH, createPrivateKey, sign } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const { scriptDe } = createRequire(import.meta.url)('../api/_leitura-pagamento-btc.js');
export const SAGRADA = 'bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf';
const AGENTE = { 'user-agent': 'ORUM-leitor-btc/1 (+https://ora-x402-gateway.vercel.app)' }; // sem nome, o mempool.emzy.de responde 429
export const FONTES = ['https://blockstream.info/api', 'https://mempool.space/api', 'https://mempool.emzy.de/api'];
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const sha = (b) => createHash('sha256').update(b).digest(), dsha = (b) => sha(sha(b)), h160 = (b) => createHash('ripemd160').update(sha(b)).digest();
const num = (b) => BigInt('0x' + b.toString('hex')), b32 = (n) => Buffer.from(n.toString(16).padStart(64, '0'), 'hex');
const pub = (k, forma = 'compressed') => { const e = createECDH('secp256k1'); e.setPrivateKey(k); return e.getPublicKey(null, forma); };
const A58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', A32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

export function abrirXprv(t) {
  let n = 0n; for (const c of t) { const q = A58.indexOf(c); if (q < 0) throw new Error('chave ilegível'); n = n * 58n + BigInt(q); }
  const h = n.toString(16).padStart(164, '0'); if (h.length !== 164) throw new Error('chave ilegível');
  const b = Buffer.from(h, 'hex'), c = b.subarray(0, 78);
  if (!dsha(c).subarray(0, 4).equals(b.subarray(78)) || c.readUInt32BE(0) !== 0x0488ade4) throw new Error('não é uma xprv inteira');
  return { k: c.subarray(46, 78), c: c.subarray(13, 45) };
}
function filho({ k, c }, i) {
  const ix = Buffer.alloc(4); ix.writeUInt32BE(i); const h = createHmac('sha512', c).update(Buffer.concat([pub(k), ix])).digest(), m = num(h.subarray(0, 32)), r = (m + num(k)) % N;
  if (m >= N || r === 0n) throw new Error('índice sem chave'); return { k: b32(r), c: h.subarray(32) };
}
export function bc1q(h) {
  const d = [0]; let ac = 0, bits = 0; for (const x of h) { ac = ((ac << 8) | x) & 0xfff; bits += 8; while (bits >= 5) { bits -= 5; d.push((ac >> bits) & 31); } }
  let p = 1; for (const x of [3, 3, 0, 2, 3, ...d, 0, 0, 0, 0, 0, 0]) { const t = p >>> 25; p = ((p & 0x1ffffff) << 5) ^ x; [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((t >>> i) & 1) p ^= g; }); } p ^= 1;
  return 'bc1' + [...d, ...[0, 1, 2, 3, 4, 5].map((i) => (p >>> (5 * (5 - i))) & 31)].map((x) => A32[x]).join('');
}
export const chaveDe = (xprv, i) => filho(filho(abrirXprv(xprv), 0), i).k;
export const moradaDe = (xprv, i) => bc1q(h160(pub(chaveDe(xprv, i))));

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; }, u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
const der = (v) => { let b = b32(v); while (b.length > 1 && b[0] === 0) b = b.subarray(1); if (b[0] > 127) b = Buffer.concat([Buffer.from([0]), b]); return Buffer.concat([Buffer.from([2, b.length]), b]); };
function assinar(z, k) {
  const c = pub(k, 'uncompressed'), jwk = { kty: 'EC', crv: 'secp256k1', d: k.toString('base64url'), x: c.subarray(1, 33).toString('base64url'), y: c.subarray(33).toString('base64url') };
  const s = sign('sha256', sha(z), { key: createPrivateKey({ format: 'jwk', key: jwk }), dsaEncoding: 'ieee-p1363' }); let v = num(s.subarray(32)); if (v > N / 2n) v = N - v;
  const e = Buffer.concat([der(num(s.subarray(0, 32))), der(v)]); return Buffer.concat([Buffer.from([0x30, e.length]), e, Buffer.from([1])]);
}
export function montar(xprv, entradas, taxa) {
  if (!entradas.length || entradas.length > 50 || new Set(entradas.map((e) => e.txid + e.vout)).size !== entradas.length) throw new Error('entre 1 e 50 entradas, sem repetir');
  const total = entradas.reduce((t, e) => t + e.sats, 0), custo = Math.ceil(Math.max(taxa, 1) * (42 + 68 * entradas.length));
  if (custo * 10 > total || total - custo < 546) return { estado: 'ESPERA', recebido_sats: total, taxa_sats: custo };
  const seq = u32(0xfffffffd), pontos = entradas.map((e) => Buffer.concat([Buffer.from(e.txid, 'hex').reverse(), u32(e.vout)])), alvo = Buffer.from(scriptDe(SAGRADA), 'hex'), saida = Buffer.concat([u64(total - custo), Buffer.from([alvo.length]), alvo]);
  const testemunhas = entradas.map((e, i) => {
    const k = chaveDe(xprv, e.idx), p = pub(k), h = h160(p); if (bc1q(h) !== e.endereco) throw new Error('a chave não abre a morada ' + e.endereco);
    const z = Buffer.concat([u32(2), dsha(Buffer.concat(pontos)), dsha(Buffer.concat(entradas.map(() => seq))), pontos[i], Buffer.from('1976a914', 'hex'), h, Buffer.from('88ac', 'hex'), u64(e.sats), seq, dsha(saida), u32(0), u32(1)]), a = assinar(z, k);
    return Buffer.concat([Buffer.from([2, a.length]), a, Buffer.from([33]), p]);
  });
  const corpo = Buffer.concat([Buffer.from([entradas.length]), ...pontos.map((p) => Buffer.concat([p, Buffer.from([0]), seq])), Buffer.from([1]), saida]);
  return { estado: 'ASSINADA', destino: SAGRADA, recebido_sats: total, taxa_sats: custo, enviado_sats: total - custo, txid: dsha(Buffer.concat([u32(2), corpo, u32(0)])).reverse().toString('hex'), hex: Buffer.concat([u32(2), Buffer.from([0, 1]), corpo, ...testemunhas, u32(0)]).toString('hex') };
}
export async function lerMorada(endereco, { fetchFn = fetch, fontes = FONTES } = {}) {
  const l = await Promise.all(fontes.map(async (f) => { try { const r = await fetchFn(`${f}/address/${endereco}/utxo`, { headers: AGENTE, signal: AbortSignal.timeout(10000) }), j = r.ok ? await r.json() : null; return Array.isArray(j) ? JSON.stringify(j.filter((x) => x.status?.confirmed === true).map((x) => ({ txid: x.txid, vout: x.vout, sats: x.value })).sort((a, b) => (a.txid + a.vout < b.txid + b.vout ? -1 : 1))) : null; } catch { return null; } }));
  const certo = l.find((x, i) => x !== null && l.indexOf(x, i + 1) > i); return certo === undefined ? null : JSON.parse(certo);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , que, q] = process.argv, n = Math.min(Number(q) || 10, 1000); let t = ''; for await (const p of process.stdin) t += p;
  const m = t.match(/xprv[1-9A-HJ-NP-Za-km-z]{100,110}/); if (!m || !['moradas', 'recolher'].includes(que)) { console.error('uso: gpg --decrypt <cópia> | node kit/porta-btc-recuperar.mjs moradas|recolher [quantas]'); process.exit(2); }
  const lista = Array.from({ length: n }, (_, idx) => ({ idx, endereco: moradaDe(m[0], idx) }));
  if (que === 'moradas') console.log(JSON.stringify(lista, null, 1));
  else {
    const entradas = [], por_ler = []; for (const x of lista) { const u = await lerMorada(x.endereco); if (!u) por_ler.push(x.endereco); else entradas.push(...u.map((y) => ({ ...y, ...x }))); }
    const taxas = (await Promise.all([[FONTES[0] + '/fee-estimates', '6'], [FONTES[1] + '/v1/fees/recommended', 'hourFee'], [FONTES[2] + '/v1/fees/recommended', 'hourFee']].map(async ([u, k]) => { try { return Number((await (await fetch(u, { headers: AGENTE, signal: AbortSignal.timeout(10000) })).json())[k]); } catch { return NaN; } }))).filter((x) => x > 0);
    const r = !entradas.length ? { estado: 'NADA_A_RECOLHER' } : !taxas.length ? { estado: 'TAXA_POR_LER' } : montar(m[0], entradas.slice(0, 50), Math.max(...taxas));
    console.log(JSON.stringify({ ...r, moradas_lidas: lista.length - por_ler.length, por_ler, difundida: false }, null, 1)); if (por_ler.length) process.exitCode = 2;
  }
}
