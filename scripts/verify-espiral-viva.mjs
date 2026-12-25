// Verifica a ligação da espiral viva ao organismo: os dados saem das camadas, a página só lê esses dados e sem leitura não desenha.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { lerCamadas, estadoDaCamada, cor } from '../kit/espiral.mjs';
import { dados, SAIDA, CINZENTO } from '../kit/espiral-viva.mjs';

const viva = createRequire(import.meta.url)('../espiral-viva.js');
const ler = (p) => fs.readFileSync(p, 'utf8');
const camadas = lerCamadas((p) => fs.readFileSync(p), (p) => fs.existsSync(p));
const estados = camadas.map(estadoDaCamada);
const real = { json: ler(SAIDA), js: ler('espiral-viva.js'), html: ler('espiral.html'), casa: ler('casa-fonte.html') };

export function falhas({ json, js, html, casa }) {
  const out = [];
  if (json !== dados(camadas)) out.push('o ficheiro não é o que o gerador produz (correr node kit/espiral-viva.mjs --escrever)');
  try {
    const d = JSON.parse(json);
    if (d.camadas.length !== estados.length) out.push('número de camadas');
    estados.forEach((e, i) => {
      const c = d.camadas[i] || {};
      if (c.raiz !== e.raiz || c.bloco !== e.bloco || c.cor !== (e.bloco === null ? CINZENTO : cor(e.raiz))) out.push(`camada ${e.n}`);
    });
  } catch { out.push('json'); }
  if (!js.includes("fetch('/espiral/camadas.json'")) out.push('a página não lê as camadas do organismo');
  if (/https?:\/\//.test(js + html)) out.push('pedido a um fornecedor de fora');
  if (!js.includes('Sem leitura não há espiral.')) out.push('falta dizer que não há leitura');
  if (!js.includes('prefers-reduced-motion')) out.push('ignora o pedido de menos movimento');
  if (/#[0-9a-f]{6}'/i.test(js)) out.push('cores escritas à mão no desenho');
  if (!html.includes('src="/espiral-viva.js"') || !html.includes('id="espiral"') || !html.includes('id="nota"') || !html.includes('id="pausa"')) out.push('página desligada do script');
  if (/USDC|rendimento|lucro|invest/i.test(html)) out.push('a página não fala de dinheiro');
  if (!casa.includes('href="/espiral.html"')) out.push('a casa não liga à espiral');
  return out;
}
assert.deepEqual(falhas(real), []);

const d = JSON.parse(real.json), p = viva.paleta(d);
assert.equal(p.total, estados.length);
assert.equal(p.pendentes, estados.filter((e) => e.bloco === null).length);
// Cada camada aparece na textura, no fio e no passo que lhe cabem.
for (const c of d.camadas) {
  const i = (((c.n - 1) % 3) * p.largura + Math.floor((c.n - 1) / 3)) * 4;
  assert.equal('#' + [...p.pixels.slice(i, i + 3)].map((x) => x.toString(16).padStart(2, '0')).join(''), c.cor, `textura da camada ${c.n}`);
}

let apanhados = 0;
const mentira = (nome, chave, de, para) => {
  const s = real[chave].replace(de, para);
  assert.notEqual(s, real[chave], `estrago sem efeito: ${nome}`);
  assert.ok(falhas({ ...real, [chave]: s }).length, `não apanhado: ${nome}`); apanhados++;
};
const conf = d.camadas.find((c) => c.bloco !== null);
mentira('cor trocada', 'json', `"cor":"${conf.cor}"`, '"cor":"#123456"');
mentira('raiz trocada', 'json', conf.raiz, '0'.repeat(64));
mentira('bloco inventado', 'json', `"bloco":${conf.bloco}`, `"bloco":${conf.bloco + 1}`);
mentira('camada apagada', 'json', /\n\{"n":2,[^\n]*/, '');
if (p.pendentes) mentira('pendente com bloco', 'json', '"bloco":null', '"bloco":999999');
mentira('outra fonte', 'js', "fetch('/espiral/camadas.json'", "fetch('/outro.json'");
mentira('fornecedor de fora', 'html', '</body>', '<script src="https://exemplo.invalid/a.js"></script></body>');
mentira('silêncio sem leitura', 'js', 'Sem leitura não há espiral.', '');
mentira('movimento imposto', 'js', 'prefers-reduced-motion', 'x');
mentira('cor à mão', 'js', 'const FIOS = 3', "const X = '#ff00aa', FIOS = 3");
mentira('página desligada', 'html', 'src="/espiral-viva.js"', 'src="/outro.js"');
mentira('promessa de dinheiro', 'html', '<p id="nota"', '<p>Rendimento</p><p id="nota"');
mentira('casa sem ligação', 'casa', 'href="/espiral.html"', 'href="/oro.html"');

const recusa = (nome, mudar) => { const x = structuredClone(d); mudar(x); assert.throws(() => viva.paleta(x), undefined, `não recusado: ${nome}`); apanhados++; };
recusa('formato', (x) => { x.formato = 'outro'; });
recusa('vazio', (x) => { x.camadas = []; });
recusa('fora de ordem', (x) => { x.camadas.reverse(); });
recusa('cor inválida', (x) => { x.camadas[0].cor = 'red'; });
recusa('bloco inválido', (x) => { x.camadas[0].bloco = 'sim'; });

console.log(`Espiral viva: ${p.total} camadas ligadas, ${p.comBloco} com bloco no recibo, ${p.pendentes} pendente(s); ${apanhados} estragos propositados apanhados.`);
