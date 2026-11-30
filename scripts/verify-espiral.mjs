// Verifica a espiral do ORO: cada troço corresponde à raiz e ao estado da sua camada, e mentir faz falhar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lerCamadas, estadoDaCamada, gerar, cor, SAIDA } from '../kit/espiral.mjs';

const camadas = lerCamadas((p) => fs.readFileSync(p), (p) => fs.existsSync(p));
assert.ok(camadas.length >= 47, 'faltam camadas');
const esperado = gerar(camadas);
const estados = camadas.map(estadoDaCamada);

// Conferência do SVG que não depende do texto produzido pelo gerador: lê os troços um a um.
export function falhas(svg) {
  const out = [];
  const trocos = [...svg.matchAll(/<path ([^>]*)>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/([a-z-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])));
  if (trocos.length !== estados.length) out.push('número de troços');
  estados.forEach((e, i) => {
    const t = trocos[i];
    if (!t || t['data-camada'] !== String(e.n)) return out.push(`ordem ${e.n}`);
    if (t['data-raiz'] !== e.raiz) out.push(`raiz ${e.n}`);
    if (t['data-bloco'] !== String(e.bloco ?? 'pendente')) out.push(`bloco ${e.n}`);
    if (e.bloco === null && (t.stroke !== '#8a8a8a' || !t['stroke-dasharray'])) out.push(`pendente pintada ${e.n}`);
    if (e.bloco !== null && (t.stroke !== cor(e.raiz) || t['stroke-dasharray'])) out.push(`cor ${e.n}`);
  });
  if (svg !== esperado) out.push('o ficheiro não é o que o gerador produz');
  return out;
}
const gravado = fs.readFileSync(SAIDA, 'utf8');
assert.deepEqual(falhas(gravado), []);
for (const palavra of [/USDC/i, /\bpre[çc]o: /i, /\$|€/, /<image|<script|href=/i]) assert.ok(!palavra.test(gravado), `o SVG não pode conter ${palavra}`);

// Só por acrescento: tirar a última camada não mexe nos troços anteriores.
const dos = (s) => s.split('\n').filter((l) => l.startsWith('<path '));
assert.deepEqual(dos(gerar(camadas.slice(0, -1))), dos(esperado).slice(0, -1));

let apanhados = 0;
const mentira = (nome, s) => { assert.notEqual(s, gravado, `estrago sem efeito: ${nome}`); assert.ok(falhas(s).length, `não apanhado: ${nome}`); apanhados++; };
const ls = dos(gravado), ultimo = ls.at(-1), primeiro = ls[0];
const pend = estados.find((e) => e.bloco === null), conf = estados.find((e) => e.bloco !== null);
mentira('cor trocada', gravado.replace(`stroke="${cor(conf.raiz)}"`, 'stroke="#123456"'));
mentira('raiz trocada', gravado.replace(conf.raiz, conf.raiz.replace(/.$/, (c) => (c === '0' ? '1' : '0'))));
mentira('bloco trocado', gravado.replace(`data-bloco="${conf.bloco}"`, `data-bloco="${conf.bloco + 1}"`));
mentira('troço apagado', gravado.replace(`${primeiro}\n`, ''));
mentira('troço repetido', gravado.replace(primeiro, `${primeiro}\n${primeiro}`));
mentira('ordem trocada', gravado.replace(ls[0], '@@').replace(ls[1], ls[0]).replace('@@', ls[1]));
mentira('geometria mexida', gravado.replace(/d="M(-?\d)/, 'd="M9$1'));
if (pend) {
  mentira('pendente pintada', gravado.replace(ultimo, ultimo.replace(/stroke="#8a8a8a" stroke-width="3" stroke-dasharray="6 6"/, `stroke="${cor(pend.raiz)}" stroke-width="40"`)));
  mentira('pendente com bloco inventado', gravado.replace('data-bloco="pendente"', 'data-bloco="999999"'));
}

const recusa = (nome, c, re) => { assert.throws(() => estadoDaCamada(c), re, `não recusado: ${nome}`); apanhados++; };
const base = camadas[conf.n - 1], com = (m) => ({ ...base, manifesto: { ...base.manifesto, ...m } });
recusa('um ficheiro selado mudou', com({ ficheiros: base.manifesto.ficheiros.map((f, i) => (i ? f : { ...f, sha256: '0'.repeat(64) })) }), /não sai da lista/);
recusa('recibo de outra camada', { ...base, recibo: camadas[conf.n].recibo }, /não sela esta raiz/);
recusa('altura inventada', com({ altura_bitcoin: conf.bloco + 1 }), /não atesta/);
recusa('estado inventado', com({ estado: 'ancorado' }), /estado desconhecido/);
if (pend) { const p = camadas[pend.n - 1]; recusa('confirmada só no rótulo', { ...p, manifesto: { ...p.manifesto, estado: 'confirmado_bitcoin', altura_bitcoin: 978000 } }, /não atesta/); }

const n = estados.filter((e) => e.bloco !== null).length;
console.log(`Espiral: ${estados.length} camadas, ${n} com bloco no recibo, ${estados.length - n} pendente(s); ${apanhados} estragos propositados apanhados.`);
