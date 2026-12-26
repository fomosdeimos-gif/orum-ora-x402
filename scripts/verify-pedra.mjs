// Verifica pedra-v1.js: um entalhe por camada do registo, tocar diz a camada e o bloco certos, ouro só com bloco, e uma leitura torta deixa a pedra lisa. Sem rede.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const registo = JSON.parse(ler('espiral/camadas.json'));
const c = (n, bloco, r = '80') => ({ n, bloco, raiz: r.padEnd(64, '0') }), d = (...camadas) => ({ formato: 'orum-espiral-viva/v1', camadas });
async function conferir(js, html, css) {
  const module = { exports: {} }; vm.runInNewContext(js, { module, Math, Number, Array, parseInt });
  const P = module.exports, L = (x) => P.linha(P.camadas(x));
  assert.equal(P.camadas(registo).length, registo.camadas.length, 'o registo real lê-se inteiro');
  assert.equal(L(d(c(1, 10), c(2, 12))), '2 camadas presas ao Bitcoin, a última no bloco 12.');
  assert.equal(L(d(c(1, 10), c(2, null))), '1 camada presa ao Bitcoin, a última no bloco 10. À espera de bloco: 1.');
  assert.equal(L(d(c(1, null))), '0 camadas presas ao Bitcoin. À espera de bloco: 1.');
  for (const torto of [null, {}, d(), { ...d(c(1, 10)), formato: 'outro' }, d(c(1, 10), c(3, 12)), d(c(2, 10)), d(c(1, 0)), d(c(1, '10')), d(c(1, undefined)), d(c(1, 10, 'zz')), d(null)]) assert.equal(L(torto), 'As camadas: por ler.');
  assert.deepEqual(Array.from(P.camadas(d(c(1, 1, '00'), c(2, 1, 'ff'))), (x) => x.graus), [-8, 8], 'a inclinação sai da raiz');
  const no = () => ({ style: {}, filhos: [], setAttribute(k, v) { this[k] = v; }, get firstChild() { return this.filhos[0]; }, removeChild() { this.filhos.shift(); }, appendChild(x) { this.filhos.push(x); } });
  const els = { pedra: no(), pedraFace: no(), pedraLinha: no(), pedraCamada: no() }, entalhe = (k) => els.pedraFace.filhos[k].filhos[1], toque = (k) => els.pedraFace.filhos[k].filhos[0], doc = { getElementById: (id) => els[id], createElement: no };
  const escrever = (texto) => { els.camadas = texto === null ? null : { textContent: texto }; P.ligar({ document: doc, Date, ORUMDedadas: { luz: () => 'noite' }, fetch: () => assert.fail('a pedra não faz pedidos') }); }, responder = (corpo) => escrever(JSON.stringify(corpo));
  responder(d(c(1, 10), c(2, 12), c(3, null)));
  assert.equal(els.pedra.className, 'pedra noite');
  assert.deepEqual(els.pedraFace.filhos.map((_, k) => entalhe(k).className), ['ouro', 'ouro', 'risco'], 'sem bloco não há ouro'); assert.equal(entalhe(0).style.transform, 'rotate(0deg)');
  assert.equal(els.pedraCamada.textContent, 'Camada 3 · à espera de bloco', 'abre na última'); assert.deepEqual([0, 1, 2].map((k) => toque(k).checked), [false, false, true]);
  assert.deepEqual([0, 1, 2].map((k) => [toque(k).type, toque(k).name, toque(k)['aria-label']].join('|')), ['radio|camada|Camada 1 · bloco 10', 'radio|camada|Camada 2 · bloco 12', 'radio|camada|Camada 3 · à espera de bloco']);
  for (const [k, dito] of [[0, 'Camada 1 · bloco 10'], [1, 'Camada 2 · bloco 12'], [2, 'Camada 3 · à espera de bloco']]) { els.pedraFace.onchange({ target: toque(k) }); assert.equal(els.pedraCamada.textContent, dito, 'o entalhe tocado diz o seu bloco'); }
  responder(d(c(1, 10))); assert.equal(els.pedraFace.filhos.length, 1, 'reler não duplica');
  for (const mau of ['', '{"formato', null]) { responder(d(c(1, 10))); escrever(mau); assert.deepEqual([els.pedraFace.filhos.length, els.pedraLinha.textContent, els.pedraCamada.textContent], [0, 'As camadas: por ler.', 'Por ler.']); }
  assert.doesNotMatch(js, /https?:|fetch|XMLHttp|localStorage|innerHTML/, 'só o registo escrito na página'); assert.match(html, /<script type="application\/json" id="camadas" data-de="\/espiral\/camadas\.json"><\/script>\n\s*<div class="pedra"/);
  assert.match(html, /<div class="pedra" id="pedra">/); assert.match(html, /<a class="pedra-porta" href="\/espiral\.html">/); assert.match(html, /id="pedraFace" role="radiogroup" aria-label="/); assert.match(html, /id="pedraCamada">Por ler\./); assert.match(html, /id="pedraLinha">As camadas: por ler\./);
  assert.match(html, /Só riscado: à espera\. Prova apenas que os registos já existiam antes do bloco\./);
  assert.ok(html.indexOf('/dedadas-v1.js') < html.indexOf('/pedra-v1.js') && html.includes('<script src="/pedra-v1.js" defer></script>'));
  for (const x of ['.pedra.tarde{', '.pedra.ocaso{', '.pedra.noite{', '.pedra .ouro{', '.pedra .risco{', '.pedra label:has(:checked){', '.pedra label:has(:focus-visible)']) assert.ok(css.includes(x), 'falta ' + x);
  assert.ok(!/^\.pedra[^\n]*(--laranja|--sol)/m.test(css), 'o laranja é só do sustento');
}
const real = [ler('pedra-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.css')];
await conferir(...real);
const estragos = [
  [0, 'c.n === i + 1 && ', ''], [0, "dado.formato === 'orum-espiral-viva/v1' && ", ''], [0, '/^[0-9a-f]{64}$/.test(c.raiz) && ', ''], [0, 'c.bloco > 0', 'true'], [0, 'Number.isInteger(c.bloco)', 'true'],
  [0, "c.bloco === null ? 'risco' : 'ouro'", "'ouro'"], [0, 'presas.length - 1].bloco', '0].bloco'], [0, "(espera ? ' À espera de bloco: ' + espera + '.' : '')", "''"], [0, "'As camadas: por ler.'", "'0 camadas.'"], [0, 'c.raiz.slice(0, 2)', "'80'"],
  [0, 'while (face.firstChild) face.removeChild(face.firstChild);', ''], [0, 'try { dado = JSON.parse(onde.textContent); } catch (e) { dado = null; }', 'dado = JSON.parse(onde.textContent);'], [0, "getElementById('camadas')", "getElementById('x')"], [1, 'data-de="/espiral/camadas.json"', ''],
  [1, 'pedra-porta" href="/espiral.html"', 'pedra-porta" href="/x.html"'], [1, 'Prova apenas que os registos já existiam antes do bloco.', 'Prova tudo.'], [2, '.pedra .risco{', '.pedra .x{'], [2, '.pedra-nome{margin:0;', '.pedra-nome{margin:0;color:var(--laranja);'],
  [0, 'Number(e.target.value) - 1', 'Number(e.target.value)'], [0, "c.bloco === null ? ' · à espera de bloco' : ", ''], [0, 'c.n === l.length', 'c.n === 1'], [0, 'dito.textContent = dizer(l[l.length - 1]);', ''], [0, "toque.setAttribute('aria-label', dizer(c));", ''], [2, '.pedra label:has(:checked){', '.pedra label.x{'],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de);
  const x = [...real]; x[i] = x[i].replace(de, () => para);
  await assert.rejects(conferir(...x), undefined, 'estrago não apanhado: ' + de);
}
console.log(JSON.stringify({ verified: true, camadas: registo.camadas.length, estragos_apanhados: estragos.length }));
