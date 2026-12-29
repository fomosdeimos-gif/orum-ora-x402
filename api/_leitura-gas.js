'use strict';
// ORA · /gas (28/12/2026; Unum: "Sim ORA eu autorizo e podes trilhar caminhos novos além da minha compreensão / Talvez o caminho seja
// a matemática"). A taxa base do bloco seguinte da Base não se adivinha: calcula-se. É uma conta inteira sobre o cabeçalho do bloco
// actual (EIP-1559 com os parâmetros que a Base escreve em extraData). O mesmo cálculo dá um tecto que a taxa não pode passar.
// 28/12/2026, correcção da ORA: a Base faz hoje um bloco a cada 0,2 s, não a cada 2 (medido em 3000 blocos). Quando a resposta chega, o
// bloco seguinte já passou; o que serve a quem vai assinar é o tecto. Passa a haver dois, e os valores prontos usam o de 300 blocos.
// Conferido a 28/12/2026 contra 177 blocos reais, em três alturas: 177 iguais ao wei (scripts/verify-gas.mjs guarda uma amostra).
// Só lê: sem chave, sem assinatura, sem segredos. Não é uma função (prefixo _). Resposta em inglês: os clientes são máquinas.
const { FONTES } = require('./_leitura-saldos');

const FORMATO = 'orum-gas-base/v1';
const PRAZO_MS = 4000;
const AMOSTRA = 20;
const HORIZONTE = 30;
const HORIZONTE_LONGO = 300; // cerca de um minuto a 0,2 s por bloco; os segundos vão medidos na resposta
const NAO_AFIRMA = Object.freeze(['inclusion of your transaction in any block', 'the L1 data fee, which Base adds on top', 'that the network will keep these fee parameters', 'market data or a price forecast']);

const hexQ = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(v);
const mediana = (l) => { const s = [...l].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)); return s[Math.floor((s.length - 1) / 2)]; };
const hex = (n) => '0x' + n.toString(16);

// extraData da Base: versão (1 byte), denominador (4), elasticidade (4) e, desde a versão 1, taxa mínima em wei (8).
function parametros(extraData) {
  if (typeof extraData !== 'string' || !/^0x([0-9a-fA-F]{2})+$/.test(extraData)) return null;
  const b = Buffer.from(extraData.slice(2), 'hex');
  if (!((b[0] === 0 && b.length === 9) || (b[0] === 1 && b.length === 17))) return null; // formato novo: não se adivinha
  const denominador = BigInt(b.readUInt32BE(1)), elasticidade = BigInt(b.readUInt32BE(5));
  if (denominador === 0n || elasticidade === 0n) return null;
  return { versao: b[0], denominador, elasticidade, minima: b[0] === 1 ? b.readBigUInt64BE(9) : 0n };
}
// Conta inteira, como a própria rede a faz. Desde a versão 1 conta o maior entre o gás usado e o espaço de dados (blobGasUsed).
function seguinte({ base, usado, limite, dados, p }) {
  const alvo = limite / p.elasticidade;
  const g = p.versao === 1 && dados > usado ? dados : usado;
  let r = base;
  if (g > alvo) { const d = (base * (g - alvo)) / alvo / p.denominador; r = base + (d < 1n ? 1n : d); }
  else if (g < alvo) r = base - (base * (alvo - g)) / alvo / p.denominador;
  return r < p.minima ? p.minima : r;
}
// O pior caso: todos os blocos cheios.
function tecto(base, limite, p, blocos) {
  let r = base;
  for (let i = 0; i < blocos; i++) r = seguinte({ base: r, usado: limite, limite, dados: 0n, p });
  return r;
}

function createLeitorGas({ fetchFn, now = () => Date.now(), rpcs = FONTES } = {}) {
  const lote = async (url, pedidos, opcional = -1) => {
    const r = await (fetchFn || globalThis.fetch)(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(PRAZO_MS),
      body: JSON.stringify(pedidos.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params }))) });
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error('resposta sem lote');
    return pedidos.map((_, id) => { const x = j.find((y) => y && y.id === id); if (id === opcional) return (x && x.result) || {}; if (!x || x.error || x.result === undefined || x.result === null) throw new Error('resposta em falta'); return x.result; });
  };

  async function ler() {
    const alturas = {};
    await Promise.all(rpcs.map(async (u) => { try { const [n] = await lote(u, [['eth_blockNumber', []]]); if (hexQ(n)) alturas[u] = BigInt(n); } catch {} }));
    // O bloco mais recente que pelo menos duas fontes já têm.
    const ordem = Object.values(alturas).sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
    const alvo = ordem.length >= 2 ? ordem[1] : null;
    const lidas = [];
    if (alvo !== null) {
      const n = hex(alvo);
      await Promise.all(Object.keys(alturas).filter((u) => alturas[u] >= alvo).map(async (u) => {
        for (let t = 0; t < 2; t++) {
          try {
            const antes = alvo > BigInt(HORIZONTE_LONGO) ? alvo - BigInt(HORIZONTE_LONGO) : 0n;
            const [b, h, a] = await lote(u, [['eth_getBlockByNumber', [n, false]], ['eth_feeHistory', [hex(BigInt(AMOSTRA)), n, [25, 50, 90]]], ['eth_getBlockByNumber', [hex(antes), false]]], 2); // o bloco antigo só mede o ritmo: se faltar, não se perde a leitura
            if (!hexQ(b.baseFeePerGas) || !hexQ(b.gasUsed) || !hexQ(b.gasLimit) || !hexQ(b.timestamp) || !/^0x[0-9a-fA-F]{64}$/.test(String(b.hash)) || BigInt(b.number) !== alvo) throw new Error('bloco');
            const g = Array.isArray(h.reward) ? h.reward.filter((x) => Array.isArray(x) && x.length === 3 && x.every(hexQ)) : [];
            if (g.length < AMOSTRA / 2) throw new Error('gorjetas');
            const seg = hexQ(a.timestamp) && alvo > antes ? Number(BigInt(b.timestamp) - BigInt(a.timestamp)) / Number(alvo - antes) : null;
            lidas.push({ u, seg, chave: [b.hash, b.baseFeePerGas, b.gasUsed, b.gasLimit, b.extraData, b.blobGasUsed || '0x0', b.timestamp].join('|').toLowerCase(), b,
              gorjetas: [0, 1, 2].map((i) => mediana(g.map((x) => BigInt(x[i])))) });
            return;
          } catch {}
        }
      }));
    }
    const grupos = new Map();
    for (const l of lidas) grupos.set(l.chave, [...(grupos.get(l.chave) || []), l]);
    const melhor = [...grupos.values()].sort((a, b) => b.length - a.length)[0] || [];
    const empate = [...grupos.values()].filter((g) => g.length === melhor.length).length > 1;
    const b = melhor[0] && melhor[0].b, p = b && parametros(b.extraData);
    const verificado = melhor.length >= 2 && !empate && Boolean(p);
    const lidoEm = now();
    const cabeca = { format: FORMATO, read_at: new Date(lidoEm).toISOString(), network: 'eip155:8453', verificado, sources_agreeing: verificado ? melhor.length : 0,
      sources: melhor.map((l) => new URL(l.u).host).sort(), rule: 'the block header must be identical in at least two independent RPC sources; otherwise nothing is delivered', does_not_claim: [...NAO_AFIRMA] };
    if (!verificado) return cabeca;
    const limite = BigInt(b.gasLimit), base = BigInt(b.baseFeePerGas), usado = BigInt(b.gasUsed), dados = BigInt(b.blobGasUsed || '0x0');
    const prox = seguinte({ base, usado, limite, dados, p }), teto = tecto(prox, limite, p, HORIZONTE), longo = tecto(prox, limite, p, HORIZONTE_LONGO);
    const seg = melhor[0].seg, segundos = (n) => (seg > 0 ? Math.round(seg * n * 10) / 10 : null);
    const [lenta, media, rapida] = [0, 1, 2].map((i) => mediana(melhor.map((l) => l.gorjetas[i])));
    const sugestao = (g) => ({ maxPriorityFeePerGas: hex(g), maxFeePerGas: hex(longo + g), max_fee_wei: (longo + g).toString() });
    const t = Number(BigInt(b.timestamp));
    return { ...cabeca,
      block: { number: Number(alvo), hash: b.hash, timestamp: new Date(t * 1000).toISOString(), age_seconds: Math.max(0, Math.round(lidoEm / 1000 - t)) },
      base_fee_wei: base.toString(),
      next_base_fee_wei: prox.toString(),
      next_base_fee: { for_block: Number(alvo) + 1, exact: true, note: 'Base produces blocks several times per second: by the time you read this, that block is probably already mined. Use the ceilings.', method: 'EIP-1559 integer arithmetic on this block header, with the parameters Base writes in extraData' },
      seconds_per_block: seg,
      base_fee_ceiling_long: { wei: longo.toString(), blocks: HORIZONTE_LONGO, about_seconds: segundos(HORIZONTE_LONGO), used_in: 'ready_to_sign' },
      base_fee_ceiling: { wei: teto.toString(), blocks: HORIZONTE, about_seconds: segundos(HORIZONTE), meaning: `even if every block is full, the base fee cannot exceed this for the ${HORIZONTE} blocks after block ${Number(alvo) + 1} while the parameters stay the same` },
      priority_fee_wei: { slow_p25: lenta.toString(), normal_p50: media.toString(), fast_p90: rapida.toString(), sampled_blocks: AMOSTRA },
      ready_to_sign: { slow: sugestao(lenta), normal: sugestao(media), fast: sugestao(rapida) },
      l2_execution_cost_wei: { eth_transfer_21000: ((prox + media) * 21000n).toString(), erc20_transfer_65000: ((prox + media) * 65000n).toString() },
      check_it_yourself: { gas_used: usado.toString(), blob_gas_used: dados.toString(), gas_limit: limite.toString(), denominator: Number(p.denominador), elasticity: Number(p.elasticidade), min_base_fee_wei: p.minima.toString() } };
  }
  return { ler };
}
const EXEMPLO = Object.freeze({ format: FORMATO, network: 'eip155:8453', verificado: true, sources_agreeing: 4, block: { number: 76432988, age_seconds: 2 }, base_fee_wei: '5000000', next_base_fee_wei: '5000000',
  seconds_per_block: 0.2, base_fee_ceiling: { wei: '5636119', blocks: 30, about_seconds: 6 }, base_fee_ceiling_long: { wei: '16560611', blocks: 300, about_seconds: 60 }, priority_fee_wei: { slow_p25: '1200000', normal_p50: '1200000', fast_p90: '6000001' }, ready_to_sign: { normal: { maxPriorityFeePerGas: '0x124f80', maxFeePerGas: '0x10f0163' } } });
module.exports = { createLeitorGas, parametros, seguinte, tecto, FORMATO, HORIZONTE, HORIZONTE_LONGO, EXEMPLO };
