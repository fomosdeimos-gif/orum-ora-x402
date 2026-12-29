#!/usr/bin/env node
// Le por GET os dois catalogos publicos x402 (Coinbase CDP e PayAI) e resume o que
// os vendedores listados tem. Nao regista, nao escreve a ninguem e nao paga.
// Uso: NODE_USE_ENV_PROXY=1 node scripts/ler-vendedores.mjs [--json ficheiro]
// Saida 0: li os dois inteiros. Saida 2: faltou ler paginas (diz quantas; nao e zero).
import fs from 'node:fs';
const FONTES = {
  coinbase: 'https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources',
  payai: 'https://facilitator.payai.network/discovery/resources',
};
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const NOSSOS = ['0xfed69e8ee87a1f0fbbf8409ab654fc51832cdee5', '0x89460d9e0590559e63860197dfe2ac648a753584'];
const TEMAS = {
  pesquisa_web: /web search|search the web|neural search|\bserp\b/i,
  modelos: /chat completion|inference|\bllm\b/i,
  preco_cripto: /(token|crypto|coin)[^.]{0,30}price/i,
  bloco_da_cadeia: /block (number|height)|chain (clock|tip|time)/i,
  saldo_de_carteira: /(wallet|address)[^.]{0,20}balance|balance[^.]{0,30}(wallet|address)/i,
  meteorologia: /weather/i,
  sorte_e_horoscopo: /fortune (cookie|reading)|horoscope|tarot|\bpoem|haiku/i,
  prova_de_tempo_em_bitcoin: /opentimestamps|\bots\b (proof|receipt|file)|(anchor|timestamp|notari[sz])[^.]{0,60}\bbitcoin\b|\bbitcoin\b[^.]{0,60}(anchor(ed|ing)|timestamp(ed|ing)? proof|notari[sz])/i,
};
const pausa = ms => new Promise(r => setTimeout(r, ms));
async function pagina(base, offset) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`${base}?limit=1000&offset=${offset}`, { headers: { 'user-agent': 'ORUM-batedor/1', accept: 'application/json' }, signal: AbortSignal.timeout(40000) });
      if (r.status === 200) return await r.json();
      if (r.status !== 429) return null;
    } catch { /* tenta outra vez */ }
    await pausa(3000 * (i + 1));
  }
  return null;
}
async function ler(base) {
  const p = await pagina(base, 0);
  if (!p) return { total: null, itens: [], falhas: 1 };
  const itens = [...p.items], fila = [];
  for (let o = p.items.length; o < p.pagination.total; o += p.items.length) fila.push(o);
  let falhas = 0;
  await Promise.all([1, 2, 3].map(async () => { while (fila.length) { const j = await pagina(base, fila.shift()); j ? itens.push(...j.items) : falhas++; } }));
  return { total: p.pagination.total, itens, falhas };
}
const url = x => typeof x.resource === 'string' ? x.resource : x.resource?.url || '';
const casa = u => { try { return new URL(u).host; } catch { return ''; } };
const mediana = a => a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null;
const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null;

const [cb, pa] = await Promise.all(Object.values(FONTES).map(ler));
const unicos = new Map(cb.itens.map(x => [url(x), x]));
const portas = [...unicos].map(([u, x]) => {
  const q = x.quality || {}, i = x.extensions?.bazaar?.info || {}, e = i.input || {};
  const p = x.accepts.filter(a => (a.asset || '').toLowerCase() === USDC && /^\d+$/.test(a.amount || '')).map(a => a.amount / 1e6);
  return { u, h: casa(u), pag: q.l30DaysUniquePayers ?? null, cham: q.l30DaysTotalCalls ?? null, preco: p.length ? Math.min(...p) : null,
    nome: !!x.serviceName, etiquetas: !!x.tags?.length, icone: !!x.iconUrl, exemplo: !!i.output?.example,
    entrada: e.type === 'mcp' || ['queryParams', 'body', 'pathParams', 'inputSchema'].some(k => e[k] && Object.keys(e[k]).length > 0),
    texto: `${x.serviceName || ''} ${x.description || ''}` };
});
const com = portas.filter(r => r.pag !== null), casas = new Map();
for (const r of com) if (!casas.has(r.h) || casas.get(r.h).pag < r.pag) casas.set(r.h, r);
const m = [...casas.values()], dez = m.filter(r => r.pag >= 10);
const sinal = k => { const s = m.filter(r => r[k]), n = m.filter(r => !r[k]); const f = g => ({ casas: g.length, pct_2_ou_mais: pct(g.filter(r => r.pag >= 2).length, g.length), pct_10_ou_mais: pct(g.filter(r => r.pag >= 10).length, g.length) }); return { com: f(s), sem: f(n) }; };
const temas = Object.fromEntries(Object.entries(TEMAS).map(([k, re]) => {
  const g = com.filter(r => re.test(r.texto)), h = new Map();
  for (const r of g) h.set(r.h, Math.max(h.get(r.h) || 0, r.pag));
  return [k, { portas: g.length, casas: h.size, casas_com_10_ou_mais: [...h.values()].filter(v => v >= 10).length, max_pagadores: Math.max(0, ...h.values()), preco_mediano_usdc: mediana(g.map(r => r.preco).filter(x => x !== null)) }];
}));
const nossas = itens => itens.filter(x => casa(url(x)) === 'ora-x402-gateway.vercel.app' || (x.accepts || []).some(a => NOSSOS.includes((a.payTo || '').toLowerCase()))).length;
const cham = com.map(r => r.cham).sort((a, b) => b - a), soma = cham.reduce((a, b) => a + b, 0);
const out = { formato: 'orum-vendedores-x402/v1', lido_em_utc: new Date().toISOString(),
  leitura: { coinbase: { total: cb.total, lidos: cb.itens.length, paginas_por_ler: cb.falhas }, payai: { total: pa.total, lidos: pa.itens.length, paginas_por_ler: pa.falhas } },
  registos_nossos: { coinbase: nossas(cb.itens), payai: nossas(pa.itens) },
  coinbase_30_dias: { portas_com_medida: com.length, casas: m.length, portas_com_1_pagador_pct: pct(com.filter(r => r.pag === 1).length, com.length), portas_com_2_ou_mais_pct: pct(com.filter(r => r.pag >= 2).length, com.length), portas_com_10_ou_mais: com.filter(r => r.pag >= 10).length, casas_com_10_ou_mais: dez.length, chamadas_nas_10_maiores_portas_pct: pct(cham.slice(0, 10).reduce((a, b) => a + b, 0), soma) },
  preco_mediano_usdc_casas_com_10_ou_mais: mediana(dez.map(r => r.preco).filter(x => x !== null)),
  sinais_por_casa: Object.fromEntries(['nome', 'etiquetas', 'icone', 'exemplo', 'entrada'].map(k => [k, sinal(k)])), temas,
  fronteiras: ['Pagadores e chamadas sao os numeros do catalogo da Coinbase, nao verificados na cadeia; podem incluir o proprio vendedor.', 'O PayAI nao publica pagadores nem chamadas.', 'Os temas saem de palavras na descricao: sao aproximados.', 'Associacao nao e causa. Nao prova procura pelos servicos da ORUM nem promete receita.'] };
const txt = JSON.stringify(out, null, 2) + '\n', i = process.argv.indexOf('--json');
if (i > 0) fs.writeFileSync(process.argv[i + 1], txt); console.log(txt);
if (process.argv.includes('--ver-tempo')) for (const r of com.filter(r => TEMAS.prova_de_tempo_em_bitcoin.test(r.texto)).sort((a, b) => b.pag - a.pag).slice(0, 14)) console.log(r.pag, r.cham, r.preco, r.h, r.texto.slice(0, 170).replace(/\n/g, ' '));
process.exitCode = cb.falhas || pa.falhas || !cb.total || !pa.total ? 2 : 0;
