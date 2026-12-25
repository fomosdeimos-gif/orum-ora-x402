// Verifica batida-v1.js: a última batida é a mais nova que veio de fora, nunca do futuro, e "por ler" não é zero. Sem rede.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T = Date.parse('2026-12-24T10:00:00Z');
function conferir(js, html, casca) {
  const novo = () => { const module = { exports: {} }; vm.runInNewContext(js, { module, Date, Math, Array }); return module.exports; };
  let B = novo();
  const ev = [{ tipo: 'moltbook', quando: '2026-12-24T09:59:59Z' }, { tipo: 'acesso', quando: '2026-12-24T10:05:00Z' }, { tipo: 'acesso', quando: '2026-12-24T09:40:00Z' }, { tipo: 'acesso', quando: '2026-12-24T09:58:46Z' }, { tipo: 'acesso', quando: 'x' }, null];
  assert.equal(B.ultima(ev, T), Date.parse('2026-12-24T09:58:46Z'));
  assert.equal(B.ultima([], T), null); assert.equal(B.ultima(undefined, T), null);
  assert.equal(B.linha(null, T), 'Última batida: por ler.');
  assert.equal(B.linha(B.receber({ eventos: ev }, T), T), 'Última batida lida há 1 min 14 s.');
  assert.equal(B.linha(B.receber(null, T), T + 3600000), 'Última batida lida há 1 h 1 min.');
  assert.equal(B.receber({ eventos: [ev[2]] }, T), Date.parse('2026-12-24T09:58:46Z'), 'uma leitura mais velha não faz recuar');
  assert.equal(B.ha(9000), '9 s');
  B = novo();
  assert.equal(B.receber({ estado: 'snapshot_desactualizado', eventos: ev }, T), null, 'uma cópia não é uma batida viva');
  const e = { textContent: '' }, doc = { hidden: false, getElementById: (id) => (id === 'batida' ? e : null) }; let tique, agora = T;
  B.receber({ eventos: ev }, T);
  B.ligar({ document: doc, Date: { now: () => agora }, setInterval: (f, ms) => { assert.equal(ms, 1000); tique = f; } });
  assert.equal(e.textContent, 'Última batida lida há 1 min 14 s.'); agora += 2000; tique(); assert.equal(e.textContent, 'Última batida lida há 1 min 16 s.');
  assert.doesNotMatch(js, /fetch\(|XMLHttp|localStorage/, 'sem rede nem memória');
  assert.match(html, /<script src="\/batida-v1\.js" defer><\/script>/); assert.match(html, /id="batida"/);
  assert.ok(html.indexOf('/batida-v1.js') < html.indexOf('/verdelaranja.js'), 'a batida carrega antes da casca');
  assert.match(casca, /if \(window\.ORUMBatida\) window\.ORUMBatida\.receber\(data, Date\.now\(\)\);/);
}
const real = [ler('batida-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.js')];
conferir(...real);
const estragos = [
  [0, "e.tipo === 'acesso'", 'true'], [0, 'q <= agoraMs', 'q'], [0, 'Math.max.apply(null, t)', 't[0]'], [0, "'Última batida: por ler.'", "'Última batida lida há 0 s.'"],
  [0, 't > lida', 'true'], [0, "|| dado.estado === 'snapshot_desactualizado'", ''], [0, '(s % 60)', '(m % 60)'], [0, 'escrever, 1000', 'escrever, 60000'],
  [1, 'id="batida"', 'id="x"'], [1, '<script src="/batida-v1.js" defer></script>', ''], [2, 'window.ORUMBatida.receber', 'window.ORUMBatida.ultima'],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de);
  const c = [...real]; c[i] = c[i].replace(de, () => para);
  assert.throws(() => conferir(...c), undefined, 'estrago não apanhado: ' + de);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
