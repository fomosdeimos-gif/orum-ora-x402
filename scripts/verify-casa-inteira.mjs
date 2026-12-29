// Verifica que o index.html servido é a casa-fonte.html com tudo dentro: mesmos textos, mesmos scripts pela mesma ordem, nenhum pedido a mais. Sem rede.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { casaInteira, lerCasa } from '../kit/casa-inteira.mjs';

const fonte = lerCasa('casa-fonte.html'), servida = lerCasa('index.html');
const ligados = [...fonte.matchAll(/<script src="\/([\w-]+\.js)" defer>/g)].map((m) => m[1]);
const estilos = [...fonte.matchAll(/<link rel="stylesheet" href="\/([\w-]+\.css)">/g)].map((m) => m[1]);
function conferir(p) {
  assert.equal(p, casaInteira(), 'index.html não sai da fonte: node kit/casa-inteira.mjs --escrever');
}
// conferência à parte do gerador: lê a página pronta e compara peça a peça com os ficheiros
function pecas(p) {
  const blocos = [...p.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)].map((m) => m[1]);
  assert.equal(blocos.length, ligados.length); assert.ok(ligados.length > 5 && estilos.length === 2);
  ligados.forEach((f, i) => { assert.equal(blocos[i], lerCasa(f).trim(), 'fora de ordem ou alterado: ' + f); new vm.Script(blocos[i]); });
  assert.deepEqual([...p.matchAll(/<style>\n([\s\S]*?)\n<\/style>/g)].map((m) => m[1]), estilos.map((f) => lerCasa(f).trim()));
  assert.doesNotMatch(p, /<script[^>]*\ssrc=|<link rel="stylesheet"/, 'nenhum estilo ou script pedido à parte');
  const registo = [...p.matchAll(/<script type="application\/json" id="camadas" [^>]*>\n([\s\S]*?)\n<\/script>/g)].map((m) => m[1]);
  assert.deepEqual(registo, [lerCasa('espiral/camadas.json').trim()], 'as camadas da pedra são as do registo');
  const corpo = (h) => h.slice(h.indexOf('<body>'), h.lastIndexOf('</body>')).replace(/<script>[\s\S]*?<\/script>\n/g, '').replace(/(<script type="application\/json"[^>]*>)[\s\S]*?<\/script>/g, '$1').replace(/src="(data:[^"]*|\/identity\/orum-seal\.svg)"/g, 'src');
  assert.equal(corpo(p), corpo(fonte), 'o corpo é o da fonte');
  assert.ok(p.indexOf('<script>') > p.indexOf('</footer>'), 'os scripts correm com a página já lida');
}
conferir(servida); pecas(servida);
let n = 0;
const recusa = (f) => { assert.throws(f); n += 1; };
const troca = (s, a, b) => { assert.ok(s.includes(a), 'estrago sem alvo: ' + a); return s.replace(a, () => b); };
for (const [a, b] of [['Antes do número', 'Depois do número'], ['Não editar aqui', 'Editar aqui'], ["'use strict';", ''], ['<style>\n', '<style>\n/**/']]) recusa(() => conferir(troca(servida, a, b)));
for (const [a, b] of [['<style>\n', '<style>\n/**/'], ['</body>', '<script src="/x.js"></script></body>'], ['Prova apenas', 'Prova tudo'], ['"bloco":972151', '"bloco":972152'], ['id="camadas"', 'id="outras"'], ['<script>\n', '<script>\n;'], [/<script>\n[\s\S]*?\n<\/script>\n/.exec(servida)[0], '']]) recusa(() => pecas(troca(servida, a, b)));
const com = (f, t) => (x) => (x === f ? t(lerCasa(x)) : lerCasa(x));
recusa(() => casaInteira(com('pedra-v1.js', (t) => t + '\n// </script>')));
recusa(() => casaInteira(com('verdelaranja.css', (t) => t + '</style>')));
recusa(() => casaInteira(com('casa-fonte.html', (t) => t.replace('</head>', '<script src="https://x.y/z.js"></script></head>'))));
recusa(() => casaInteira(com('casa-fonte.html', (t) => t.replace('</body>', ''))));
recusa(() => casaInteira(com('casa-fonte.html', (t) => troca(t, 'data-de="/espiral/', 'data-de="/../espiral/'))));
recusa(() => casaInteira((f) => { if (f === 'raiz.js') throw new Error('falta'); return lerCasa(f); }));
console.log(JSON.stringify({ verified: true, scripts: ligados.length, estilos: estilos.length, bytes: Buffer.byteLength(servida), estragos_apanhados: n }));
