// Confere kit/juiz.mjs com valores calculados à mão e estraga-o de propósito.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fonte = readFileSync(new URL('../kit/juiz.mjs', import.meta.url), 'utf8');
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} != ${b}`);
const carregar = (s) => import(`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`);

function conferir(m) {
  const [lo, hi] = m.wilson(5, 10); perto(lo, 0.23659); perto(hi, 0.76341);
  perto(m.wilson(0, 10)[1], 0.27753); assert.equal(m.wilson(0, 162)[0], 0); assert.equal(m.wilson(9, 9)[1], 1);
  perto(m.tectoSemEventos(100), 0.029513);
  assert.equal(m.conta(0, 100).leitura, 'zero_observado_nao_e_taxa_zero');
  assert.equal(m.conta(2, 10).leitura, 'amostra_insuficiente');
  assert.equal(m.conta(2, 20).leitura, 'taxa_com_intervalo');
  assert.throws(() => m.conta(3, 2));
  const de = (p, k, n) => Array.from({ length: n }, (_, i) => ({ p, y: i < k ? 1 : 0 }));
  const bom = m.previsoes(de(0.1, 4, 40));
  perto(bom.brier, 0.09); perto(bom.brier_sempre_zero, 0.1); perto(bom.taxa_de_equilibrio, 0.05);
  assert.equal(bom.veredicto, 'vantagem_observada_nao_e_prova');
  assert.equal(bom.discrimina, false);
  assert.equal(m.previsoes(de(0.3, 2, 40)).veredicto, 'sem_capacidade_demonstrada');
  assert.equal(m.previsoes(de(0.1, 0, 40)).veredicto, 'sem_capacidade_demonstrada');
  assert.equal(m.previsoes(de(0.1, 2, 10)).veredicto, 'amostra_insuficiente');
  assert.throws(() => m.previsoes([{ p: 2, y: 0 }]));
}

conferir(await carregar(fonte));
const estragos = [
  ['1.959963984540054', '1'], ['export const MINIMO = 20', 'export const MINIMO = 2'],
  ['0.05 ** (1 / n)', '0.5 ** (1 / n)'], ["k === 0 ? 'zero_observado_nao_e_taxa_zero'", "k === -1 ? 'zero_observado_nao_e_taxa_zero'"],
  ['brier >= brier_sempre_zero', 'brier > 1'], ["'vantagem_observada_nao_e_prova';", "'capaz';"],
  ['n < MINIMO || k === 0 || k === n', 'false'], ['lista[0].p / 2', 'lista[0].p'],
  ['(r.p - r.y) ** 2', 'Math.abs(r.p - r.y)'], ['constante ? false :', 'constante ? true :'],
  ['k > n) throw', 'k > n + 9) throw'], ['r.p <= 1', 'r.p <= 9'],
];
for (const [de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago sem alvo: ${de}`);
  await assert.rejects(async () => conferir(await carregar(fonte.replace(de, para))), undefined, `estrago passou: ${de}`);
}
console.log(`Juiz conferido. Estragos propositados apanhados: ${estragos.length}.`);
