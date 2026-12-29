// Verifica api/_recebimentos.js com RPC e indexador simulados: sem rede, sem pagamentos.
// Inclui o caso observado em producao: RPC publico que limita eth_getLogs a 50 blocos.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const m = require('../api/_recebimentos.js');
const WALLET = '0x89460d9e0590559e63860197dfe2ac648A753584'; // operacional: payTo da via directa desde 21/10/2026
const EDGE = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'; // sagrada antiga: payTo implantado nas funcoes de borda
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const pad = (a) => '0x' + a.toLowerCase().replace(/^0x/, '').padStart(64, '0');
const HEAD = 40_000_000, NOW = Date.now();
const A1 = '0x1111111111111111111111111111111111111111', A2 = '0x2222222222222222222222222222222222222222', A3 = '0x3333333333333333333333333333333333333333';
const log = (bn, from, val, i, to = WALLET) => ({ blockNumber: '0x' + bn.toString(16), logIndex: '0x' + i.toString(16), transactionHash: '0x' + String(i).repeat(64).slice(0, 64),
  address: USDC, topics: [TOPIC, pad(from), pad(to)], data: '0x' + BigInt(val).toString(16) });
const ALL = [log(HEAD - 100, A1, 161000, 1), log(HEAD - 30000, A2, 330000, 2), log(HEAD - 50, A3, 5, 3)];
// Um bloco com a sua hora. `ritmo` em segundos por bloco: 2 (até 05/11/2026) ou 0,2 (desde a Denim).
const bloco = (params, ritmo = 2) => { const n = params[0] === 'latest' ? HEAD : parseInt(params[0], 16); return { number: '0x' + n.toString(16), timestamp: '0x' + Math.floor(Math.floor(NOW / 1000) - (HEAD - n) * ritmo).toString(16) }; };
const sizes = [];
let ritmoDoTeste = 2;
// RPC que serve intervalos ate maxRange blocos.
const rpcCom = (maxRange) => async (url, method, params) => {
  if (method === 'eth_getBlockByNumber') return bloco(params, ritmoDoTeste);
  const [f] = params, a = parseInt(f.fromBlock, 16), b = parseInt(f.toBlock, 16);
  assert.equal(f.address, USDC); assert.equal(f.topics[0], TOPIC); assert.deepEqual(f.topics[2], [pad(WALLET), pad(EDGE)], 'le as duas carteiras de recebimento num so pedido');
  sizes.push(b - a + 1);
  if (b - a + 1 > maxRange) throw new Error(`eth_getLogs is limited to 0 - ${maxRange} blocks range`);
  return ALL.filter((l) => { const n = parseInt(l.blockNumber, 16); return n >= a && n <= b; });
};
const semRede = async () => { throw new Error('sem rede'); };
const indexadorOk = async (url) => {
  if (!url.includes('blockscout')) return { ok: false, status: 500 };
  const u = url.toLowerCase();
  assert.ok((u.includes(`/addresses/${WALLET.toLowerCase()}/token-transfers`) || u.includes(`/addresses/${EDGE.toLowerCase()}/token-transfers`)) && url.includes('filter=to'));
  const item = (tx, val, ago, from) => ({ transaction_hash: tx, block_number: 39999900, log_index: 1, timestamp: new Date(NOW - ago).toISOString(),
    from: { hash: from }, to: { hash: WALLET }, token: { address_hash: USDC }, total: { value: String(val) } });
  return { ok: true, json: async () => ({ items: [item('0xaaa', 161000, 3600e3, A1), item('0xbbb', 330000, 5 * 3600e3, A2), item('0xold', 999, 200 * 3600e3, A3)] }) };
};
const urls = ['https://rpc-a.test', 'https://rpc-b.test'];

// 1) RPC que aceita 9000 blocos: 24 h em 5 pedidos.
let out = await m.recebimentos({ call: rpcCom(10000), fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
assert.equal(out.fonte.tipo, 'rpc-base-publico');
assert.equal(out.n_transferencias, 3);
assert.equal(out.total_usdc, 0.491005);
assert.deepEqual(out.transferencias.map((t) => t.corresponde_ao_preco_de), [null, 'oraculo', 'campo']);
assert.ok(out.transferencias.every((t) => t.classificacao === 'nao_classificada'));
assert.ok(out.transferencias[0].bloco > out.transferencias[1].bloco, 'mais recente primeiro');
{ const n = out.janela.bloco_a - out.janela.bloco_de; assert.ok(n >= 43200 && n <= 43260, '24 h a 2 s, com folga de 2 min: ' + n); }
assert.ok(out.nao_afirma.includes('adopcao externa'));
assert.ok(sizes.includes(9000), 'recusado o pedido largo, desce para 9000');

// 2) RPC que so aceita 2500 blocos: desce para 2000 (22 pedidos, dentro do orcamento).
sizes.length = 0;
out = await m.recebimentos({ call: rpcCom(2500), fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
assert.equal(out.fonte.tipo, 'rpc-base-publico');
assert.equal(out.n_transferencias, 3);
assert.ok(sizes.includes(2000));

// 2b) RPC que so aceita 500 blocos (caso observado em producao a 08/10/2026): 87 pedidos, nunca mais de 4 em curso.
let emCurso = 0, maximo = 0;
const rpc500 = async (url, method, params) => {
  if (method === 'eth_getBlockByNumber') return bloco(params, ritmoDoTeste);
  emCurso++; maximo = Math.max(maximo, emCurso);
  await new Promise((r) => setTimeout(r, 2));
  try { return await rpcCom(500)(url, method, params); } finally { emCurso--; }
};
sizes.length = 0;
out = await m.recebimentos({ call: rpc500, fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
assert.equal(out.fonte.tipo, 'rpc-base-publico');
assert.equal(out.n_transferencias, 3);
assert.ok(sizes.includes(500) && sizes.filter((x) => x === 500).length >= 86);
assert.ok(maximo <= 4, 'paralelismo limitado: ' + maximo);

// 2c) limite de taxa: a primeira chamada a cada janela falha com "over rate limit" e a repeticao serve.
{
  const vistos = new Set();
  const limitado = async (url, method, params) => {
    if (method === 'eth_getBlockByNumber') return bloco(params, ritmoDoTeste);
    const chave = params[0].fromBlock;
    if (!vistos.has(chave)) { vistos.add(chave); throw new Error('over rate limit'); }
    return rpcCom(500)(url, method, params);
  };
  out = await m.recebimentos({ call: limitado, fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
  assert.equal(out.fonte.tipo, 'rpc-base-publico', 'uma repeticao por limite de taxa');
  assert.equal(out.n_transferencias, 3);
}

// 3) RPC que so aceita 50 blocos (o caso de producao): o indexador serve.
out = await m.recebimentos({ call: rpcCom(50), fetchFn: indexadorOk, urls, pausa: 0 }, 24, NOW);
assert.equal(out.fonte.tipo, 'indexador-blockscout');
assert.equal(out.n_transferencias, 2, 'a transferencia de ha 200 h fica fora da janela de 24 h');
assert.deepEqual(out.transferencias.map((t) => t.corresponde_ao_preco_de), ['oraculo', 'campo']);
assert.ok(out.transferencias.every((t) => t.classificacao === 'nao_classificada' && t.hora_utc));
assert.equal(out.fonte.hora, 'do indexador');

// 4) RPC em baixo e indexador a servir.
out = await m.recebimentos({ call: semRede, fetchFn: indexadorOk, urls, pausa: 0 }, 24, NOW);
assert.equal(out.fonte.tipo, 'indexador-blockscout');

// 5) Indexador com formato inesperado ou HTTP de erro nao passa por bom.
await assert.rejects(m.recebimentos({ call: semRede, fetchFn: async () => ({ ok: true, json: async () => ({ x: 1 }) }), urls, pausa: 0 }, 24, NOW), (e) => e.tentativas.some((t) => /formato inesperado/.test(t.erro)));
await assert.rejects(m.recebimentos({ call: semRede, fetchFn: async () => ({ ok: false, status: 429 }), urls, pausa: 0 }, 24, NOW), (e) => e.tentativas.some((t) => /HTTP 429/.test(t.erro)));

function res() { const h = {}; return { h, setHeader(k, v) { h[k] = v; }, end(r) { this.body = JSON.parse(r); } }; }
const handler = m.createHandler({ call: rpcCom(10000), fetchFn: semRede, urls, now: () => NOW });
let r = res(); await handler({ query: {} }, r);
assert.equal(r.statusCode, 200); assert.equal(r.body.janela.horas, 24);
r = res(); await handler({ query: { horas: '9999' } }, r); assert.equal(r.body.janela.horas, 72);
r = res(); await handler({ query: { horas: 'abc' } }, r); assert.equal(r.statusCode, 400);
r = res(); await handler({ query: { horas: '-1' } }, r); assert.equal(r.statusCode, 400);

// 5b) RPC que so aguenta 50 blocos e sem indexador: leitura PARCIAL declarada (100 janelas = 5000 blocos = 2,8 h), nunca 'completa'.
r = res(); await m.createHandler({ call: rpcCom(50), fetchFn: async () => ({ ok: false, status: 503 }), urls, pausa: 0, now: () => NOW })({ query: {} }, r);
assert.equal(r.statusCode, 200);
assert.equal(r.body.cobertura.completa, false);
assert.equal(r.body.cobertura.horas_pedidas, 24);
assert.ok(r.body.cobertura.horas_cobertas > 2 && r.body.cobertura.horas_cobertas < 3.1, 'cobertura: ' + r.body.cobertura.horas_cobertas);
assert.match(r.body.aviso, /PARCIAL/);
assert.equal(r.body.ausencia_provada, false, 'cobertura parcial nunca prova ausencia');
assert.equal(r.body.n_transferencias, 2, 'so as transferencias dentro da parte coberta (HEAD-100 e HEAD-50)');
assert.ok(r.body.janela.bloco_a - r.body.janela.bloco_de < 43200);

// 5b') Parcial e vazia: 0 transferencias nao e ausencia provada.
const rpcVazio = async (url, method, params) => method === 'eth_getLogs' ? (await rpcCom(50)(url, method, params), []) : rpcCom(50)(url, method, params);
r = res(); await m.createHandler({ call: rpcVazio, fetchFn: async () => ({ ok: false, status: 503 }), urls, pausa: 0, now: () => NOW })({ query: {} }, r);
assert.equal(r.body.cobertura.completa, false); assert.equal(r.body.n_transferencias, 0);
assert.equal(r.body.ausencia_provada, false, 'zero numa leitura parcial nao prova ausencia');

// 5c) Uma leitura completa do indexador ganha a uma parcial do RPC.
out = await m.recebimentos({ call: rpcCom(50), fetchFn: indexadorOk, urls, pausa: 0 }, 24, NOW);
assert.equal(out.fonte.tipo, 'indexador-blockscout'); assert.equal(out.cobertura.completa, true);
assert.equal(out.ausencia_provada, out.n_transferencias === 0, 'leitura completa: ausencia provada so se 0 transferencias');

// 6) Tudo em baixo: 503 sem cache e com o motivo de cada fonte.
r = res(); await m.createHandler({ call: semRede, fetchFn: async () => ({ ok: false, status: 503 }), urls, pausa: 0, now: () => NOW })({ query: {} }, r);
assert.equal(r.statusCode, 503); assert.equal(r.h['cache-control'], 'no-store');
assert.equal(r.body.error, 'fontes_indisponiveis');
assert.ok(r.body.tentativas.some((t) => /sem rede/.test(t.erro)), 'diz o erro do RPC');
assert.ok(r.body.tentativas.some((t) => /HTTP 503/.test(t.erro)), 'diz o erro do indexador');

// 6b) O URL de um RPC com chave (BASE_RPC_URL) nunca aparece na resposta.
{
  process.env.BASE_RPC_URL = 'https://rpc.exemplo.test/v3/SEGREDO123';
  try {
    r = res(); await m.createHandler({ call: semRede, fetchFn: async () => ({ ok: false, status: 503 }), pausa: 0, now: () => NOW })({ query: {} }, r);
    const txt = JSON.stringify(r.body);
    assert.ok(!txt.includes('SEGREDO123') && txt.includes('BASE_RPC_URL (ambiente)'), 'chave nao exposta');
  } finally { delete process.env.BASE_RPC_URL; }
}

// 7) Rota via proxy: nunca toca no Supabase e nao cria funcao nova.
{
  const proxy = require('../api/proxy.js');
  const f = globalThis.fetch; const urlsVistas = [];
  globalThis.fetch = async (u) => { urlsVistas.push(String(u)); throw new Error('sem rede no teste'); };
  const pr = res();
  await proxy({ method: 'GET', query: { base: 'recebimentos', horas: '1' }, headers: {}, socket: {} }, pr);
  globalThis.fetch = f;
  assert.ok(urlsVistas.length > 0 && urlsVistas.every((u) => !u.includes('supabase')), 'so RPC/indexador, nunca Supabase: ' + urlsVistas.join(','));
  assert.equal(pr.statusCode, 503);
}

// 8) Plano Hobby do Vercel: no maximo 12 funcoes (api/*.js sem prefixo _).
{
  const fns = readdirSync(new URL('../api/', import.meta.url)).filter((n) => n.endsWith('.js') && !n.startsWith('_'));
  assert.ok(fns.length <= 12, `funcoes serverless: ${fns.length} > 12 (${fns.join(', ')})`);
}
const vj = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
assert.equal(vj.rewrites.find((x) => x.source === '/economia/recebimentos.json').destination, '/api/proxy?base=recebimentos');
// o plano gratuito limita a 100 deploys/dia por equipa e este repo alimenta varios projectos: ramos claude/* nao fazem deploy
assert.equal(vj.git.deploymentEnabled['claude/*'], false);
// 7) Duas carteiras de recebimento: a operacional (via directa) e a sagrada antiga (funcoes de borda); cada transferencia diz para qual.
{
  const so = (to) => async (url, method, params) => method === 'eth_getBlockByNumber' ? bloco(params)
    : [log(HEAD - 10, A1, 161000, 7, to)].filter(() => parseInt(params[0].fromBlock, 16) <= HEAD - 10 && parseInt(params[0].toBlock, 16) >= HEAD - 10);
  for (const [to, rotulo] of [[WALLET, 'operacional'], [EDGE, 'sagrada antiga']]) {
    const r = await m.recebimentos({ call: so(to), fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
    assert.equal(r.n_transferencias, 1, rotulo);
    assert.equal(r.transferencias[0].para, to.toLowerCase(), rotulo);
    assert.deepEqual(r.carteiras, [WALLET.toLowerCase(), EDGE.toLowerCase()]);
  }
  const lidas = [];
  await m.recebimentos({ call: semRede, fetchFn: async (url) => { lidas.push(url.toLowerCase()); return { ok: true, json: async () => ({ items: [] }) }; }, urls, pausa: 0 }, 24, NOW);
  assert.ok(lidas.some((u) => u.includes(WALLET.toLowerCase())) && lidas.some((u) => u.includes(EDGE.toLowerCase())), 'o indexador le as duas carteiras');
}

// 9) Erro de intervalo à maneira do tenderly ("invalid params", razão só em `data`): passa a blocos de 1000.
{
  const original = globalThis.fetch;
  const pedidos = [];
  globalThis.fetch = async (u, o) => {
    const { method, params } = JSON.parse(o.body);
    if (method === 'eth_getBlockByNumber') return { json: async () => ({ result: bloco(params) }) };
    const n = parseInt(params[0].toBlock, 16) - parseInt(params[0].fromBlock, 16) + 1;
    pedidos.push(n);
    return { json: async () => n > 1000 ? { error: { code: -32602, message: 'invalid params', data: 'Block range too large: maximum 1000 blocks' } } : { result: [] } };
  };
  try {
    const r = await m.recebimentos({ call: m.chamarRpc, fetchFn: semRede, urls: ['https://rpc-t.test'], pausa: 0 }, 24, NOW);
    assert.equal(r.cobertura.completa, true, 'tenderly cobre 24 h');
    assert.equal(pedidos.filter((x) => x === 1000).length, 43, 'usa blocos de 1000');
    assert.ok(!pedidos.includes(500), 'nao desce abaixo do que o no aceita');
  } finally { globalThis.fetch = original; }
  const l = m.listaRpc();
  assert.ok(l.indexOf('https://base-rpc.publicnode.com') < l.indexOf('https://base.gateway.tenderly.co'), 'o publicnode vem antes do tenderly');
}

// 10) O ritmo vem da cadeia. A 200 ms por bloco (Denim, 05/11/2026), 24 h são 432 000 blocos: a versão anterior lia 43 200 (2,4 h)
// e dizia "completa, ausência provada".
{
  const antiga = log(HEAD - 400000, A1, 10000, 6); // há 22,2 h
  const fora = log(HEAD - 440000, A2, 10000, 8); // há 24,4 h
  const casa = (max, ritmo) => async (url, method, params) => {
    if (method === 'eth_getBlockByNumber') return bloco(params, ritmo);
    const a = parseInt(params[0].fromBlock, 16), b = parseInt(params[0].toBlock, 16);
    if (b - a + 1 > max) throw new Error(`eth_getLogs is limited to 0 - ${max} blocks range`);
    return [antiga, fora].filter((l) => { const n = parseInt(l.blockNumber, 16); return n >= a && n <= b; });
  };
  let r = await m.recebimentos({ call: casa(50000, 0.2), fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
  assert.equal(r.cobertura.completa, true); assert.equal(r.n_transferencias, 1, 'vê a entrada de há 22 h e não a de há 24,4 h'); assert.equal(r.ausencia_provada, false);
  assert.ok(Math.abs(Date.parse(r.transferencias[0].hora_utc) - (NOW - 80000e3)) < 3000, 'hora certa: ' + r.transferencias[0].hora_utc);
  assert.ok(r.janela.bloco_a - r.janela.bloco_de >= 432000); assert.ok(Date.parse(r.janela.cabeca_utc) - Date.parse(r.janela.inicio_utc) >= 86400e3);
  r = await m.recebimentos({ call: casa(50000, 0.2), fetchFn: semRede, urls, pausa: 0 }, 72, NOW);
  assert.equal(r.cobertura.completa, true); assert.equal(r.n_transferencias, 2, '72 h');
  // pedidos pequenos já não chegam para 24 h: parcial e dito, nunca ausência provada
  r = await m.recebimentos({ call: casa(500, 0.2), fetchFn: semRede, urls, pausa: 0 }, 24, NOW);
  assert.equal(r.cobertura.completa, false); assert.ok(r.cobertura.horas_cobertas > 2.5 && r.cobertura.horas_cobertas < 3, String(r.cobertura.horas_cobertas)); assert.equal(r.ausencia_provada, false);
  // sem hora do bloco não há janela
  await assert.rejects(m.recebimentos({ call: async (u, me, p) => { if (me === 'eth_getBlockByNumber' && p[0] === 'latest') return bloco(p, 0.2); if (me === 'eth_getBlockByNumber') throw new Error('sem arquivo'); return []; }, fetchFn: semRede, urls, pausa: 0 }, 24, NOW), (e) => e.tentativas.some((t) => /inicio da janela/.test(t.erro)));
  // ritmo que muda a meio da janela
  const muda = async (n) => Math.floor(1e9 - (HEAD - n <= 36000 ? (HEAD - n) * 0.2 : 7200 + (HEAD - n - 36000) * 2));
  const i = await m.blocoNaHora(muda, HEAD, 1e9, 1e9 - 86400);
  assert.ok(i.t <= 1e9 - 86400 && 1e9 - 86400 - i.t <= 120, 'início certo com mudança de ritmo: ' + (1e9 - 86400 - i.t));
}

console.log('recebimentos: RPC com intervalo limitado, indexador alternativo, falhas com diagnostico, limites, proxy e limite de 12 funcoes passaram.');
