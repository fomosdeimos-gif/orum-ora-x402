// Verifica "Um dia de barro": a página, a lista das horas e o vídeo têm de dizer o mesmo. Sem rede. Com estragos propositados.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

const real = {
  html: fs.readFileSync('dia-de-barro.html', 'utf8'), json: fs.readFileSync('barro/dia-de-barro.json', 'utf8'),
  video: fs.readFileSync('barro/dia-de-barro.mp4'), casa: fs.readFileSync('casa-fonte.html', 'utf8'),
  camadas: fs.readFileSync('espiral/camadas.json', 'utf8'),
};
export function validar({ html, json, video, casa, camadas }) {
  const e = [], d = JSON.parse(json);
  if (d.pedidos.length !== d.total) e.push('o total não é o número de linhas');
  let antes = '';
  for (const p of d.pedidos) {
    if (!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(p[0]) || p.length !== 2) { e.push('linha inválida ou com dados a mais'); break; }
    if (p[0] < antes) { e.push('horas fora de ordem'); break; }
    antes = p[0];
  }
  if (d.com_pagamento !== 0) e.push('o registo do dia não tem pagamentos');
  if (crypto.createHash('sha256').update(video).digest('hex') !== d.video.sha256 || video.length !== d.video.bytes) e.push('o vídeo não é o registado');
  if (!html.includes(`Foram ${d.total}. Nenhum trouxe pagamento.`)) e.push('a página não diz o total da lista');
  if (!html.includes(`São ${d.camadas_com_bloco}.`)) e.push('a página não diz as camadas da lista');
  if (JSON.parse(camadas).camadas.filter((c) => c.bloco).length < d.camadas_com_bloco) e.push('há menos camadas com bloco do que o vídeo diz');
  for (const f of ['Não provam procura', 'uma inteligência artificial', 'O registo é nosso', 'marcados como nossos']) if (!html.includes(f)) e.push('falta a fronteira: ' + f);
  if (/garant|lucro|rendimento|investe|compra já/i.test(html)) e.push('a página promete');
  if (!casa.includes('href="/dia-de-barro.html"')) e.push('a casa não liga ao vídeo');
  return e;
}
assert.deepEqual(validar(real), []);
let n = 0;
const estrago = (nome, campo, de, para) => {
  const t = real[campo]; assert.ok(t.includes(de), 'estrago não aplicável: ' + nome);
  assert.ok(validar({ ...real, [campo]: t.replace(de, para) }).length > 0, 'estrago NÃO apanhado: ' + nome); n++;
};
estrago('uma gota a menos', 'json', '  ["00:06:29", "licenças"],\n', '');
estrago('hora impossível', 'json', '"00:06:29"', '"24:06:29"');
estrago('horas fora de ordem', 'json', '"00:06:29"', '"23:06:29"');
estrago('dados a mais numa linha', 'json', '["00:06:29", "licenças"]', '["00:06:29", "licenças", "agente"]');
estrago('pagamento inventado', 'json', '"com_pagamento": 0', '"com_pagamento": 1');
estrago('total inflacionado na página', 'html', 'Foram 455', 'Foram 4550');
estrago('esconde que não houve pagamento', 'html', 'Nenhum trouxe pagamento.', '');
estrago('camadas a mais', 'html', 'São 56.', 'São 57.');
estrago('fala em procura', 'html', 'Não provam procura', 'Provam procura');
estrago('esconde a autoria', 'html', 'uma inteligência artificial', 'um artista');
estrago('promete', 'html', 'São pedidos', 'Rendimento certo. São pedidos');
estrago('a casa não liga', 'casa', 'href="/dia-de-barro.html"', 'href="/oro.html"');
{ const v = Buffer.from(real.video); v[5000] ^= 1; assert.ok(validar({ ...real, video: v }).length > 0); n++; }
console.log(JSON.stringify({ verified: true, estragos_apanhados: n }));
