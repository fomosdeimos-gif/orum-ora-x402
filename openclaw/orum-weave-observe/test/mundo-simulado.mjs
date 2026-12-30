// Preload de teste (node --import): troca o fetch por um mundo simulado. Nada sai para a rede.
// O cenário vem em ORUM_CENARIO (JSON). A cadeia simulada tem hora própria por bloco; é ela que decide as 24 h.
const c = JSON.parse(process.env.ORUM_CENARIO);
const real = globalThis.setTimeout;
globalThis.setTimeout = (f, _ms, ...a) => real(f, 0, ...a);
const AGORA = Math.floor(Date.now() / 1000), H = 80_000_000;
const TROCA = c.troca_segundos ?? Infinity; // há mais de TROCA segundos, a cadeia andava a 2 s por bloco
const horaDe = (n) => { const s = (H - n) * 0.2; return Math.floor(AGORA - (s <= TROCA ? s : TROCA + (s - TROCA) * 10)); };
const blocoHa = (seg) => { let a = 0, b = H; while (b - a > 1) { const m = (a + b) >> 1; if (horaDe(m) <= AGORA - seg) a = m; else b = m; } return a; };
const hx = (n) => '0x' + n.toString(16), t64 = (a) => '0x' + a.slice(2).padStart(64, '0');
const CARTEIRAS = ['0x89460d9e0590559e63860197dfe2ac648a753584', '0xfed69e8ee87a1f0fbbf8409ab654fc51832cdee5'];
const log = { address: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', blockNumber: hx(blocoHa(20 * 3600)), logIndex: '0x1', transactionHash: '0x' + 'ab'.repeat(32), data: hx(2000),
  topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', t64('0x' + '11'.repeat(20)), t64(CARTEIRAS[0])] };
let pedidosDeLogs = 0;
process.on('exit', () => process.stderr.write(`LOGS=${pedidosDeLogs}\n`));
const resposta = (corpo, status = 200) => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (alvo, opt = {}) => {
  const url = String(alvo?.url ?? alvo), casa = new URL(url).host;
  if (url.includes('/economia/recebimentos.json')) {
    const a = c.fim ?? H, de = c.de_segundos ? blocoHa(c.de_segundos) : a - c.blocos;
    return resposta({ ok: true, carteira: CARTEIRAS[0], carteiras: CARTEIRAS, cobertura: { completa: true, horas_pedidas: 24, horas_cobertas: 24 }, janela: { horas: 24, bloco_de: de, bloco_a: a }, n_transferencias: 0, total_usdc: 0, transferencias: [] });
  }
  if (opt.method !== 'POST') return resposta({ ok: false }, 404);
  const { method, params } = JSON.parse(opt.body), varre = casa === 'base-rpc.publicnode.com';
  const erro = (m) => resposta({ jsonrpc: '2.0', id: 1, error: { code: -32005, message: m } }), ok = (result) => resposta({ jsonrpc: '2.0', id: 1, result });
  if ((c.mortos ?? []).includes(casa)) return erro('rate limit exceeded');
  const cabeca = varre ? H - (c.atraso_varredura ?? 0) : H;
  if (method === 'eth_blockNumber') return ok(hx(cabeca));
  if (method === 'eth_getBlockByNumber') { const n = Number(params[0]); return ok(n > cabeca ? null : { number: hx(n), timestamp: hx(horaDe(n)) }); }
  if (method === 'eth_getTransactionReceipt') return ok(params[0] === log.transactionHash ? { status: '0x1', blockNumber: log.blockNumber, logs: [{ ...log, data: casa !== 'base.public.blockpi.network' && c.recibo_difere ? hx(9999) : log.data }] } : null);
  if (method === 'eth_getTransactionByHash') return ok({ from: '0x' + '22'.repeat(20), to: log.address, input: '0xe3ee160e00' });
  if (method === 'eth_getLogs') {
    const { fromBlock, toBlock, topics } = params[0], a = Number(fromBlock), b = Number(toBlock), n = Number(log.blockNumber);
    if (varre) pedidosDeLogs += 1;
    if (b - a + 1 > (varre ? 50000 : 5000)) return erro('block range too large');
    if (varre && c.fatia_falha && a <= n && n <= b) return erro('fatia falhada');
    if (!varre && c.discorda) return ok([]);
    return ok(a <= n && n <= b && topics[2] === log.topics[2] ? [log] : []);
  }
  return erro('método não simulado: ' + method);
};
