// Recalcula a travessia sem a ORA: node kit/travessia.mjs [ficheiro.json | URL]
// Lê a série publicada e refaz x e sigma pela regra de contratos/travessia-v1.json. As contagens são as publicadas.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('../travessia-v1.js');
const onde = process.argv[2] || 'https://ora-x402-gateway.vercel.app/travessia.json';
const linhas = /^https?:/.test(onde) ? await (await fetch(onde)).json() : JSON.parse(readFileSync(onde, 'utf8'));
if (!Array.isArray(linhas)) throw new Error('a série não é uma lista');
for (const r of linhas) console.log(r.dia, r.medido ? `toca=${r.toca} pede=${r.pede} traz=${r.traz} passa=${r.passa} x=${T.x(r)}` : 'silêncio');
console.log(JSON.stringify(T.sigma(linhas)));
