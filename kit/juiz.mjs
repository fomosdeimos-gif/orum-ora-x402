#!/usr/bin/env node
// Juiz de números: diz o que os dados permitem afirmar, e o que não permitem.
// Só Node, sem dependências e sem rede. Corre sem a ORA.
//   node kit/juiz.mjs conta <sucessos> <tentativas>
//   node kit/juiz.mjs previsoes <ficheiro.json>   // [{"p":0.02,"y":0}, ...]
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const Z = 1.959963984540054; // normal, 95 % bilateral
export const MINIMO = 20;

// Intervalo de Wilson a 95 % para k sucessos em n tentativas independentes.
export function wilson(k, n) {
  if (!Number.isInteger(k) || !Number.isInteger(n) || n < 1 || k < 0 || k > n) throw new Error('k e n inteiros, 0 <= k <= n, n >= 1');
  const t = k / n, d = 1 + (Z * Z) / n;
  const c = (t + (Z * Z) / (2 * n)) / d;
  const m = (Z / d) * Math.sqrt((t * (1 - t)) / n + (Z * Z) / (4 * n * n));
  return [k === 0 ? 0 : c - m, k === n ? 1 : c + m];
}

// Zero sucessos em n: a taxa pode ainda ser até este valor (95 %, unilateral).
export const tectoSemEventos = (n) => 1 - 0.05 ** (1 / n);

export function conta(k, n) {
  const ic = wilson(k, n);
  return {
    sucessos: k, tentativas: n, taxa_observada: k / n, intervalo_95: ic,
    ...(k === 0 ? { tecto_95_sem_eventos: tectoSemEventos(n) } : {}),
    leitura: k === 0 ? 'zero_observado_nao_e_taxa_zero' : n < MINIMO ? 'amostra_insuficiente' : 'taxa_com_intervalo',
    pressupoe: 'tentativas independentes e comparáveis; pedidos repetidos do mesmo cliente não o são',
  };
}

export function previsoes(lista) {
  if (!Array.isArray(lista) || !lista.length) throw new Error('lista vazia');
  for (const r of lista) if (!(typeof r?.p === 'number' && r.p >= 0 && r.p <= 1 && (r.y === 0 || r.y === 1))) throw new Error('cada linha é {p: 0..1, y: 0|1}');
  const n = lista.length, k = lista.reduce((s, r) => s + r.y, 0);
  const media = (f) => lista.reduce((s, r) => s + f(r), 0) / n;
  const brier = media((r) => (r.p - r.y) ** 2);
  const brier_sempre_zero = k / n;
  const constante = lista.every((r) => r.p === lista[0].p);
  const veredicto = brier >= brier_sempre_zero ? 'sem_capacidade_demonstrada'
    : n < MINIMO || k === 0 || k === n ? 'amostra_insuficiente'
      : 'vantagem_observada_nao_e_prova';
  return {
    n, sucessos: k, brier, brier_sempre_zero, previsao_media: media((r) => r.p), veredicto,
    discrimina: constante ? false : 'nao_avaliado',
    ...(constante ? { taxa_de_equilibrio: lista[0].p / 2 } : {}),
  };
}

const directo = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (directo()) {
  const [modo, a, b] = process.argv.slice(2);
  try {
    if (modo === 'conta' && a !== undefined && b !== undefined) console.log(JSON.stringify(conta(Number(a), Number(b)), null, 2));
    else if (modo === 'previsoes' && a) console.log(JSON.stringify(previsoes(JSON.parse(readFileSync(a, 'utf8'))), null, 2));
    else throw new Error('uso: juiz.mjs conta <k> <n> | previsoes <ficheiro.json>');
  } catch (e) { console.error(e.message); process.exit(2); }
}
