// Verifica kit/funcoes-vivas.mjs e o índice da cópia cifrada. Sem rede: a lista viva é construída a partir do registo.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const raiz = new URL('../', import.meta.url), texto = (p) => readFileSync(new URL(p, raiz), 'utf8'), json = (p) => JSON.parse(texto(p));
const implantado = json('supabase/implantado.json'), indice = json('economia/copia-funcoes-indice.json'), custodia = json('economia/custodia.json').copia_das_funcoes;
const clone = (o) => JSON.parse(JSON.stringify(o));

// O índice descreve a cópia que a custódia regista, sem repetidos, e nada fica sem cópia e sem explicação.
assert.equal(indice.schema, 'orum-copia-funcoes-indice/v1');
assert.equal(indice.copia, custodia.cifrado_guardado_em.ficheiro);
assert.equal(indice.copia_sha256, custodia.impressao_sha256_do_cifrado, 'o índice é de outra cópia');
assert.equal(new Set(indice.funcoes.map((f) => f.slug)).size, indice.funcoes.length);
assert.ok(custodia.ambito.startsWith(`${indice.funcoes.length} `), 'o número de funções não é o da custódia');

const lista = (muda = () => {}) => {
  const l = { functions: implantado.funcoes.map((f) => ({ slug: f.slug, version: f.versao, ezbr_sha256: f.ezbr_sha256_16.padEnd(64, '0'), verify_jwt: f.verify_jwt })) };
  muda(l.functions, (s) => l.functions.find((f) => f.slug === s));
  return l;
};
const naCopia = indice.funcoes[0].slug, noRepo = implantado.funcoes.find((f) => f.repo).slug;
// Um registo e um índice iguais entre si, para as provas não dependerem de a cópia estar em dia.
const idx = { ...indice, funcoes: indice.funcoes.map((a) => { const f = implantado.funcoes.find((x) => x.slug === a.slug); return f ? { slug: f.slug, versao: f.versao, ezbr_sha256_16: f.ezbr_sha256_16, verify_jwt: f.verify_jwt } : a; }) };

function conferir({ comparar }) {
  const c = (l, i = idx, r = implantado) => comparar(l, r, i);
  let r = c(lista());
  assert.equal(r.estado, 'igual'); assert.equal(r.refazer_copia, false); assert.equal(r.vivas, implantado.funcoes.length);
  r = c(lista((_, f) => { f(naCopia).version += 1; }));
  assert.equal(r.estado, 'mudou'); assert.equal(r.refazer_copia, true); assert.equal(r.copia.mudaram.length, 1); assert.equal(r.registo.mudaram.length, 1);
  assert.match(r.copia.mudaram[0], new RegExp(`^${naCopia}: v\\d+ -> v\\d+$`));
  r = c(lista((_, f) => { f(naCopia).ezbr_sha256 = 'f'.repeat(64); })); assert.equal(r.refazer_copia, true, 'pacote diferente com a mesma versão');
  r = c(lista((_, f) => { f(naCopia).verify_jwt = !f(naCopia).verify_jwt; })); assert.equal(r.registo.mudaram.length, 1, 'porta aberta ou fechada');
  r = c(lista((_, f) => { f(noRepo).version += 1; })); assert.equal(r.estado, 'mudou'); assert.equal(r.refazer_copia, false, 'está no repositório, não na cópia');
  r = c(lista((l) => l.push({ slug: 'nova-xyz', version: 1, ezbr_sha256: 'a'.repeat(64), verify_jwt: true })));
  assert.deepEqual(r.registo.novas, ['nova-xyz']); assert.deepEqual(r.copia.sem_copia_nenhuma, ['nova-xyz']); assert.equal(r.refazer_copia, true);
  r = c(lista((l) => l.splice(l.findIndex((f) => f.slug === naCopia), 1)));
  assert.deepEqual(r.copia.sumiram, [naCopia]); assert.deepEqual(r.registo.sumiram, [naCopia]); assert.equal(r.estado, 'mudou'); assert.equal(r.refazer_copia, false, 'a cópia guarda o que se apagou');
  // Registo actualizado sem refazer a cópia: a cópia continua a dizer-se velha.
  const novo = clone(implantado); novo.funcoes.find((f) => f.slug === naCopia).versao += 1;
  r = c(lista((_, f) => { f(naCopia).version += 1; }), idx, novo); assert.equal(r.registo.mudaram.length, 0); assert.equal(r.refazer_copia, true); assert.equal(r.estado, 'mudou');
  assert.deepEqual(c(lista(), { ...idx, sem_codigo: [] }).copia.sem_copia_nenhuma, indice.sem_codigo.map((x) => x.slug));
  for (const ma of [null, {}, { functions: [] }, lista((l) => { delete l[3].ezbr_sha256; }), lista((l) => { l[3].version = '4'; }), lista((l) => l.push(l[0]))]) assert.equal(c(ma).estado, 'nao_lido');
}
const fonte = texto('kit/funcoes-vivas.mjs');
const carregar = (src) => import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);
conferir(await carregar(fonte));
const estragos = [
  ['v.version !== a.versao || ', ''],
  ['v.ezbr_sha256.slice(0, 16) !== a.ezbr_sha256_16 || ', ''],
  [' || v.verify_jwt !== a.verify_jwt', ''],
  ['f.length === 0', 'false'],
  ['copia: { mudaram: contra(indice.funcoes)', 'copia: { mudaram: contra(implantado.funcoes)'],
  ['copia: { mudaram: contra(indice.funcoes)', 'copia: { mudaram: []'],
  ['!registadas.has(s)', 'false'],
  ['!vivas.has(a.slug)).map', 'false).map'],
  ['!naCopia.has(s) && ', 'false && '],
  [' && !semCodigo.has(s)', ''],
  ["if (vivas.has(x.slug)) return", 'if (false) return'],
  ["!/^[0-9a-f]{64}$/.test(x.ezbr_sha256 ?? '')", 'false'],
  ['r.refazer_copia || r.registo', 'r.registo'],
  ["? 'mudou' : 'igual'", "? 'igual' : 'igual'"],
];
for (const [de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago sem alvo: ${de}`);
  const m = await carregar(fonte.replace(de, () => para));
  assert.throws(() => conferir(m), undefined, `estrago não apanhado: ${de}`);
}
console.log(JSON.stringify({ verified: true, na_copia: indice.funcoes.length, estragos_apanhados: estragos.length }));
