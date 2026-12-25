// Verifica dedadas-v1.js: cada marca no barro é uma janela lida, um zero é relevo e o que falta fica liso. Sem rede.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T = Date.parse('2026-12-25T09:00:00Z');
const j = (inicio, y, registo = true) => ({ inicio, y, registo });
function conferir(js, html, css, mat) {
  const module = { exports: {} }; vm.runInNewContext(js, { module, Date, Math, Array });
  const D = module.exports, igual = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);
  const s = D.semana([j('2026-12-25T08:00:00Z', 1), j('2026-12-25T00:00:00Z', 1), j('2026-12-24T16:00:00+00:00', 0), j('2026-12-24T08:00:00Z', 0, false), j('2026-12-19T00:00:00Z', 1), j('2026-12-18T16:00:00Z', 1), j('2026-12-23T01:00:00Z', 1), j('x', 1), j('2026-12-23T00:00:00Z', 2), null], T);
  assert.equal(s.length, 7); igual(s.map((d) => d.nome), ['sáb', 'dom', 'seg', 'ter', 'qua', 'qui', 'sex']);
  igual(s[6].marcas, ['funda', 'lisa', 'lisa'], 'uma janela por fechar não se marca');
  igual(s[5].marcas, ['lisa', 'lisa', 'relevo'], 'sem registo é liso; zero lido é relevo');
  igual(s[4].marcas, ['lisa', 'lisa', 'lisa']); igual(s[0].marcas, ['funda', 'lisa', 'lisa']);
  assert.equal(D.linha(s), 'Atendemos pedidos de fora em 2 das 3 janelas de 8 horas lidas nestes sete dias.');
  assert.equal(D.linha(D.semana(undefined, T)), 'Dedadas: por ler.');
  igual([6, 7, 12, 13, 17, 18, 21, 22].map(D.luz), ['noite', 'manha', 'manha', 'tarde', 'tarde', 'ocaso', 'ocaso', 'noite']);
  const no = () => ({ filhos: [], get firstChild() { return this.filhos[0]; }, removeChild() { this.filhos.shift(); }, appendChild(x) { this.filhos.push(x); } });
  const els = { dedadas: no(), dedadasLinha: no() }, doc = { getElementById: (id) => els[id], createElement: no };
  D.mostrar(doc, [j('2026-12-25T00:00:00Z', 1)], new Date(T)); D.mostrar(doc, [j('2026-12-25T00:00:00Z', 1)], new Date(T));
  assert.equal(els.dedadas.filhos.length, 7, 'reler não duplica'); igual(els.dedadas.filhos[6].filhos.map((x) => x.className ?? x.textContent), ['funda', 'lisa', 'lisa', 'sex']);
  assert.match(els.dedadas.className, /^barro (manha|tarde|ocaso|noite)$/);
  D.mostrar({ getElementById: () => null }, [], new Date(T));
  assert.doesNotMatch(js, /fetch\(|XMLHttp|localStorage/, 'sem rede nem memória');
  assert.match(html, /id="dedadas" aria-hidden="true"/); assert.match(html, /id="dedadasLinha">Dedadas: por ler\./); assert.match(html, /Relevo: nenhum\. Liso: por ler\./);
  assert.ok(html.indexOf('/dedadas-v1.js') > 0 && html.indexOf('/dedadas-v1.js') < html.indexOf('/matematica-v1.js'), 'carrega antes de quem lhe entrega a série');
  for (const c of ['funda', 'relevo', 'tarde', 'ocaso', 'noite']) assert.match(css, new RegExp('\\.barro[ .]' + '\\.?' + c + '\\{'), 'sem barro para ' + c);
  assert.match(mat, /if \(janela\.ORUMDedadas\) janela\.ORUMDedadas\.mostrar\(doc, j, new janela\.Date\(\)\);/);
}
const real = [ler('dedadas-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.css'), ler('matematica-v1.js')];
conferir(...real);
const estragos = [
  [0, 't + JANELA <= agoraMs', 'true'], [0, ' && j.registo === true', ''], [0, "y === 0 ? 'relevo' : 'lisa'", "'relevo'"], [0, "y === 1 ? 'funda'", "y !== undefined ? 'funda'"],
  [0, 'inicio + n * JANELA', 'inicio'], [0, "m !== 'lisa'", 'true'], [0, "'Dedadas: por ler.'", "'0 pedidos.'"], [0, 'while (barro.firstChild) barro.removeChild(barro.firstChild);', ''], [0, 'hora < 13', 'hora < 10'],
  [1, 'id="dedadas"', 'id="x"'], [1, '<script src="/dedadas-v1.js" defer></script>', ''], [1, 'Liso: por ler.', 'Liso: zero.'], [2, '.barro .relevo{', '.barro .x{'], [3, 'janela.ORUMDedadas.mostrar', 'janela.ORUMDedadas.linha'],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de);
  const c = [...real]; c[i] = c[i].replace(de, () => para);
  assert.throws(() => conferir(...c), undefined, 'estrago não apanhado: ' + de);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
