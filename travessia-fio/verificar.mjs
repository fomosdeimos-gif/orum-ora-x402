// Fio da travessia: refaz fio.json sem rede e sem dependencias. Uso: node travessia-fio/verificar.mjs
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const h = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
// dia medido: f|dia|toca|pede|traz|passa ; dia por medir: f|dia|∅ (silencio nao e zero)
const elo = (ant, d) => h(d.medido === false ? `${ant}|${d.dia}|∅` : `${ant}|${d.dia}|${d.toca}|${d.pede}|${d.traz}|${d.passa}`);
const fio = JSON.parse(readFileSync(new URL('fio.json', import.meta.url), 'utf8'));

let f = '0'.repeat(64), anterior = '';
for (const d of fio.dias) {
  assert.ok(d.dia > anterior, 'ordem dos dias: ' + d.dia);
  f = elo(f, d); anterior = d.dia;
  assert.equal(d.f, f, 'elo partido em ' + d.dia);
}

// Peso e ordem: sigma colide, o fio separa
const PHI = (1 + Math.sqrt(5)) / 2;
const sigma = (xs) => xs.reduce((s, x) => s / PHI + x / PHI ** 2, 0);
const fioDe = (xs) => xs.reduce((a, x, i) => elo(a, { dia: String(i), toca: x, pede: x, traz: x, passa: x }), '0'.repeat(64));
assert.ok(Math.abs(sigma([0, 0, 1]) - sigma([1, 1, 0])) < 1e-12);
assert.notEqual(fioDe([0, 0, 1]), fioDe([1, 1, 0]));
// silencio e zero dao elos diferentes
assert.notEqual(elo(f, { dia: 'd', medido: false }), elo(f, { dia: 'd', toca: 0, pede: 0, traz: 0, passa: 0 }));

console.log(`ok: ${fio.dias.length} dias, ponta ${f}`);
