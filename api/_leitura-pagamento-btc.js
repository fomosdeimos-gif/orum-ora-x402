'use strict';
// ORA · /btc (29/12/2026; Unum: "O bitcoin também há-de ser sustento e trazer verdade ao organismo / Como o serviço que criaste ORA na
// base /gaz"). Uma pergunta: este pagamento em Bitcoin chegou mesmo a este endereço, com este valor? A resposta não se acredita, refaz-se:
// os bytes da transacção dão o txid, o caminho de Merkle leva-o ao cabeçalho do bloco, e o cabeçalho traz o seu próprio trabalho.
// Pergunta-se a três fontes e duas têm de dar o mesmo cabeçalho; uma em baixo não fecha a porta. Só lê: sem chave, sem assinatura, sem segredos. Resposta em inglês: os clientes são máquinas.
const { createHash } = require('node:crypto');
const { AGENTE } = require('./_agente');

const FORMATO = 'orum-btc-payment/v1';
const PRAZO_MS = 4000;
const FONTES = Object.freeze(['https://blockstream.info/api', 'https://mempool.space/api', 'https://mempool.emzy.de/api']);
const MAX_HEX = 800000; // 400 kB: o limite de uma transacção padrão
const MAX_HEX_NA_RESPOSTA = 20000;
const MAX_CONF = 1000;
const ALVO_MAXIMO = 1n << 192n; // muito mais fácil do que a rede real: só recusa cabeçalhos quase sem trabalho
const NAO_AFIRMA = Object.freeze(['who sent the payment or why', 'that the block can never be reorganised: more confirmations mean less risk', 'that this payment was not already used for another order', 'market data or a price forecast']);

const sha = (b) => createHash('sha256').update(b).digest();
const dsha = (b) => sha(sha(b));
const inverso = (b) => Buffer.from(b).reverse();
const ehHex = (s, n) => typeof s === 'string' && new RegExp(`^[0-9a-f]{${n}}$`).test(s);

// --- endereço -> script de saída (BIP173, BIP350, Base58Check), sem perguntar a ninguém
const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function polymod(v) { let c = 1; for (const x of v) { const t = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ x; [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((t >>> i) & 1) c ^= g; }); } return c >>> 0; }
function scriptDe(endereco) {
  const a = String(endereco || '');
  if (/^bc1/i.test(a)) {
    if (a.length > 90 || (a !== a.toLowerCase() && a !== a.toUpperCase())) return null;
    const v = [...a.toLowerCase().slice(3)].map((c) => B32.indexOf(c));
    if (v.length < 8 || v.includes(-1)) return null;
    const pm = polymod([3, 3, 0, 2, 3, ...v]), versao = v[0];
    if (versao > 16 || pm !== (versao === 0 ? 1 : 0x2bc830a3)) return null;
    let ac = 0, bits = 0; const out = [];
    for (const x of v.slice(1, -6)) { ac = ((ac << 5) | x) & 0xfff; bits += 5; if (bits >= 8) { bits -= 8; out.push((ac >> bits) & 255); } }
    if (bits >= 5 || (ac & ((1 << bits) - 1)) || out.length < 2 || out.length > 40) return null;
    if (versao === 0 && out.length !== 20 && out.length !== 32) return null;
    return Buffer.from([versao ? 0x50 + versao : 0, out.length, ...out]).toString('hex');
  }
  if (!/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(a)) return null;
  let n = 0n; for (const c of a) n = n * 58n + BigInt(B58.indexOf(c));
  if (n >> 200n) return null;
  const b = Buffer.from(n.toString(16).padStart(50, '0'), 'hex');
  if (!dsha(b.subarray(0, 21)).subarray(0, 4).equals(b.subarray(21))) return null;
  const h = b.subarray(1, 21).toString('hex');
  if (b[0] === 0 && a[0] === '1') return `76a914${h}88ac`;
  if (b[0] === 5 && a[0] === '3') return `a914${h}87`;
  return null;
}

// --- bytes da transacção -> txid e saídas
function lerTx(hex) {
  if (typeof hex !== 'string' || hex.length > MAX_HEX || hex.length % 2 || !/^[0-9a-f]+$/.test(hex)) throw new Error('tx ilegível');
  const b = Buffer.from(hex, 'hex'); let i = 0;
  const tira = (n) => { if (!Number.isSafeInteger(n) || n < 0 || i + n > b.length) throw new Error('tx cortada'); const s = b.subarray(i, i + n); i += n; return s; };
  const conta = () => { const x = tira(1)[0]; if (x < 253) return x; if (x === 253) return tira(2).readUInt16LE(0); if (x === 254) return tira(4).readUInt32LE(0); throw new Error('conta absurda'); };
  tira(4); const segwit = b[4] === 0 && b[5] === 1; if (segwit) tira(2);
  const corpo = i, nIn = conta();
  if (!nIn) throw new Error('sem entradas');
  for (let k = 0; k < nIn; k++) { tira(36); tira(conta()); tira(4); }
  const saidas = []; const nOut = conta();
  for (let k = 0; k < nOut; k++) { const sats = tira(8).readBigUInt64LE(0); saidas.push({ sats, script: tira(conta()).toString('hex') }); }
  const fim = i;
  if (segwit) for (let k = 0; k < nIn; k++) { const itens = conta(); for (let j = 0; j < itens; j++) tira(conta()); }
  const tranca = tira(4);
  if (i !== b.length) throw new Error('bytes a mais');
  const nua = Buffer.concat([b.subarray(0, 4), b.subarray(corpo, fim), tranca]);
  if (nua.length === 64) throw new Error('64 bytes: pode ser um nó da árvore, não uma transacção');
  return { txid: inverso(dsha(nua)).toString('hex'), saidas, nua: nua.toString('hex') };
}
function raizDe(txid, ramo, pos) {
  let h = inverso(Buffer.from(txid, 'hex')), p = pos;
  for (const m of ramo) { const o = inverso(Buffer.from(m, 'hex')); h = dsha(p & 1 ? Buffer.concat([o, h]) : Buffer.concat([h, o])); p = Math.floor(p / 2); }
  if (p !== 0) throw new Error('posição fora da árvore');
  return inverso(h).toString('hex');
}
function lerCabecalho(hex) {
  if (!ehHex(hex, 160)) throw new Error('cabeçalho ilegível');
  const b = Buffer.from(hex, 'hex'), bits = b.readUInt32LE(72), e = bits >>> 24, m = BigInt(bits & 0x7fffff);
  const alvo = e > 3 ? m << BigInt(8 * (e - 3)) : m >> BigInt(8 * (3 - e));
  const hash = inverso(dsha(b)).toString('hex');
  if (alvo <= 0n || alvo > ALVO_MAXIMO || BigInt('0x' + hash) > alvo) throw new Error('cabeçalho sem trabalho');
  return { hash, raiz: inverso(b.subarray(36, 68)).toString('hex'), hora: b.readUInt32LE(68) };
}

function lerPedido(q) {
  const um = (k) => { const l = q.getAll(k); return l.length > 1 ? undefined : (l[0] || '').trim(); };
  const txid = String(um('txid') || '').toLowerCase(), address = um('address'), sats = um('sats'), conf = um('confirmations');
  if (!txid && !address && sats === '' && conf === '') return { pedido: null };
  if (!ehHex(txid, 64)) return { erro: 'txid_invalid', detalhe: '64 hex characters' };
  if (!address || !scriptDe(address)) return { erro: 'address_invalid', detalhe: 'a Bitcoin mainnet address with a valid checksum' };
  if (!/^[1-9][0-9]{0,15}$/.test(String(sats)) || BigInt(sats) > 2100000000000000n) return { erro: 'sats_invalid', detalhe: 'the minimum amount you expect, an integer in satoshis' };
  if (conf !== '' && (!/^[1-9][0-9]{0,3}$/.test(String(conf)) || Number(conf) > MAX_CONF)) return { erro: 'confirmations_invalid', detalhe: `1 to ${MAX_CONF}` };
  return { pedido: { txid, address, sats, confirmations: conf ? Number(conf) : 1 } };
}

function createLeitorBtc({ fetchFn, now = () => Date.now(), fontes = FONTES } = {}) {
  const pedir = async (url, tipo) => {
    const r = await (fetchFn || globalThis.fetch)(url, { headers: { 'user-agent': AGENTE }, signal: AbortSignal.timeout(PRAZO_MS) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return tipo === 'json' ? r.json() : (await r.text()).trim();
  };
  async function daFonte(u, p) {
    const [topo, hex, estado] = await Promise.all([pedir(`${u}/blocks/tip/height`), pedir(`${u}/tx/${p.txid}/hex`), pedir(`${u}/tx/${p.txid}/status`, 'json').catch(() => null)]);
    const altura = Number(topo);
    if (!Number.isSafeInteger(altura) || altura < 800000) throw new Error('topo');
    if (hex === null) return { chave: 'nao_vista', altura };
    const tx = lerTx(hex);
    if (tx.txid !== p.txid) throw new Error('os bytes não dão este txid');
    if (!estado || typeof estado.confirmed !== 'boolean') throw new Error('estado');
    if (!estado.confirmed) return { chave: 'por_confirmar', altura, tx };
    if (!ehHex(estado.block_hash, 64) || !Number.isSafeInteger(estado.block_height)) throw new Error('bloco');
    const [prova, cab] = await Promise.all([pedir(`${u}/tx/${p.txid}/merkle-proof`, 'json'), pedir(`${u}/block/${estado.block_hash}/header`)]);
    if (!prova || !Array.isArray(prova.merkle) || prova.merkle.length > 32 || !prova.merkle.every((x) => ehHex(x, 64)) || !Number.isSafeInteger(prova.pos) || prova.pos < 0 || prova.block_height !== estado.block_height) throw new Error('prova');
    const c = lerCabecalho(cab);
    if (c.hash !== estado.block_hash || raizDe(p.txid, prova.merkle, prova.pos) !== c.raiz) throw new Error('a prova não chega ao bloco');
    if (altura < estado.block_height) throw new Error('topo antes do bloco');
    return { chave: `bloco|${estado.block_height}|${cab}`, altura, tx, bloco: { altura: estado.block_height, cab, ...c }, prova };
  }
  async function ler(p) {
    // Duas que concordem bastam, sem esperar pela mais lenta. "Ninguém a viu" só se diz depois de ouvir todas, e se nenhuma a tiver visto.
    const todas = []; let faltam = fontes.length;
    const lidas = await new Promise((fim) => {
      const ver = () => {
        const par = todas.map((l) => todas.filter((x) => x.chave === l.chave)).find((g) => g.length >= 2 && (g[0].chave !== 'nao_vista' || (faltam === 0 && g.length === todas.length)));
        if (par || faltam === 0) fim(par || []);
      };
      for (const u of fontes) daFonte(u, p).then((l) => { todas.push({ u, ...l }); }, () => {}).then(() => { faltam--; ver(); });
    });
    const acordo = lidas.length >= 2;
    const cabeca = { format: FORMATO, read_at: new Date(now()).toISOString(), network: 'bitcoin-mainnet', verificado: acordo, sources_agreeing: acordo ? lidas.length : 0, sources: (acordo ? lidas : todas).map((l) => new URL(l.u).host).sort(),
      rule: 'three independent sources are asked; two must give the same state and the same block header, otherwise nothing is delivered', does_not_claim: [...NAO_AFIRMA] };
    if (!acordo) return cabeca;
    const l = lidas[0], asked = { txid: p.txid, address: p.address, min_sats: p.sats, min_confirmations: p.confirmations };
    if (l.chave === 'nao_vista') return { ...cabeca, verdict: 'not_seen', paid: false, meaning: 'none of the sources that answered knows this transaction', asked, received_sats: '0', confirmations: 0, block: null };
    const script = scriptDe(p.address), recebido = l.tx.saidas.filter((s) => s.script === script).reduce((t, s) => t + s.sats, 0n);
    const conf = l.bloco ? Math.min(...lidas.map((x) => x.altura)) - l.bloco.altura + 1 : 0;
    const verdict = recebido === 0n ? 'wrong_address' : recebido < BigInt(p.sats) ? 'underpaid' : conf === 0 ? 'unconfirmed' : conf < p.confirmations ? 'confirming' : 'paid';
    const sentido = { wrong_address: 'the transaction exists but pays nothing to this address', underpaid: 'it pays this address less than you asked for', unconfirmed: 'seen but not in a block: it can still be replaced', confirming: 'in a block, with fewer confirmations than you asked for', paid: 'in a block, to this address, for at least this amount, with the confirmations you asked for' };
    return { ...cabeca, verdict, paid: verdict === 'paid', meaning: sentido[verdict], asked, received_sats: recebido.toString(), confirmations: conf,
      outputs_to_address: l.tx.saidas.flatMap((s, vout) => (s.script === script ? [{ vout, sats: s.sats.toString() }] : [])).slice(0, 50),
      block: l.bloco ? { height: l.bloco.altura, hash: l.bloco.hash, time: new Date(l.bloco.hora * 1000).toISOString() } : null,
      check_it_yourself: { script_pubkey: script, tx_without_witness: l.tx.nua.length <= MAX_HEX_NA_RESPOSTA ? l.tx.nua : null,
        ...(l.bloco ? { merkle_branch: l.prova.merkle, position: l.prova.pos, block_header: l.bloco.cab } : {}),
        steps: 'sha256 twice over tx_without_witness gives the txid (byte-reversed); fold it with merkle_branch to reach the merkle root inside block_header; sha256 twice over block_header gives the block hash (byte-reversed)' } };
  }
  return { ler };
}
// Amostra verdadeira: a inscrição do ORO no Bitcoin, já pública (ancora/oro-btc-2026-11-03.json). Conferida por btc:verify.
const EXEMPLO = Object.freeze(require('../economia/btc-pagamento-exemplo.json'));
module.exports = { createLeitorBtc, lerPedido, scriptDe, lerTx, raizDe, lerCabecalho, FORMATO, EXEMPLO, FONTES };
