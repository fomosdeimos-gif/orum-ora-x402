// Confere kit/livro.mjs sobre os ficheiros reais, sem rede. Cada estrago propositado tem de falhar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CAMADA, IMPRESSAO, conferirLivro } from '../kit/livro.mjs';

const ler = (f) => readFileSync(f);
const guardados = JSON.parse(ler('scripts/fixtures/blocos.json'));
const MANIFESTO = `ancora/raiz-registos-${CAMADA}.json`;
const RECIBO = `ancora/raiz-registos-${CAMADA}.ots`;
const bom = await conferirLivro({ ler, guardados });
assert.equal(bom.altura, 980118);
const imp = JSON.parse(ler(IMPRESSAO));
const daBase = imp.blocos.map(({ bloco, n, hash }) => ({ bloco, n, hash }));
assert.equal((await conferirLivro({ ler, guardados, daBase })).base, 'coincide');

// Rede simulada a partir do cabeçalho guardado.
const fetcherDe = (cab, mudar = () => null) => async (url) => {
  const h = url.match(/block-height\/(\d+)$/);
  if (h) return cab[h[1]].id;
  const [altura, c] = Object.entries(cab).find(([, v]) => v.id === url.split('/').pop());
  return { id: c.id, height: Number(altura), merkle_root: c.merkle_root, timestamp: c.timestamp, ...mudar(url) };
};
assert.match((await conferirLivro({ ler, fetcher: fetcherDe(guardados) })).cabecalho.origem, /lido agora/);

let n = 0;
const falha = async (nome, args, trecho) => {
  await assert.rejects(() => conferirLivro({ ler, guardados, ...args }), (e) => e.message.includes(trecho), `estrago não apanhado: ${nome}`);
  n++;
};
const trocar = (alvo, f) => (c) => (c === alvo ? f(ler(c)) : ler(c));
const json = (alvo, muda) => trocar(alvo, (b) => { const o = JSON.parse(b); muda(o); return Buffer.from(JSON.stringify(o)); });
const zeros = '0'.repeat(64);

await falha('hash de um bloco do livro mudado', { ler: json(IMPRESSAO, (o) => { o.blocos[3].hash = zeros; }) }, 'impressão:');
await falha('impressão reescrita mas coerente', { ler: trocar(IMPRESSAO, (b) => Buffer.concat([b, Buffer.from('\n')])) }, 'não tem os bytes');
await falha('impressão fora da camada', { ler: json(MANIFESTO, (o) => { o.ficheiros = o.ficheiros.filter((f) => f.caminho !== IMPRESSAO); }) }, 'não está na lista');
await falha('outro ficheiro mudado no manifesto', { ler: json(MANIFESTO, (o) => { o.ficheiros.find((f) => f.caminho !== IMPRESSAO).sha256 = zeros; }) }, 'raiz não bate');
await falha('camada trocada', { ler: json(MANIFESTO, (o) => { o.camada = 51; }) }, 'outra camada');
await falha('recibo de outra camada', { ler: (c) => ler(c === RECIBO ? 'ancora/raiz-registos-51.ots' : c) }, 'não sela a raiz');
await falha('altura declarada falsa', { ler: json(MANIFESTO, (o) => { o.altura_bitcoin = 980000; }) }, 'altura do manifesto');
await falha('cabeçalho guardado falso', { guardados: { ...guardados, 980118: { ...guardados[980118], merkle_root: zeros } } }, 'não bate com o cabeçalho');
await falha('sem cabeçalho guardado', { guardados: {} }, 'sem cabeçalho');
await falha('bloco anterior à impressão', { guardados: { ...guardados, 980118: { ...guardados[980118], timestamp: 1 } } }, 'anterior à leitura');
await falha('fontes que discordam', { fetcher: fetcherDe(guardados, (u) => (u.includes('mempool') ? { merkle_root: zeros } : null)) }, 'discordam');
await falha('base com uma linha mudada', { daBase: daBase.map((b) => (b.bloco === 7 ? { ...b, hash: zeros } : b)) }, 'não coincide');
await falha('base com um bloco a menos', { daBase: daBase.slice(1) }, 'a base devolve');
console.log(`Livro, camada ${CAMADA} e bloco ${bom.altura} conferidos: ${n} estragos propositados apanhados.`);
