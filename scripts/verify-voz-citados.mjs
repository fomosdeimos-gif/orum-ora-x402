// Verifica os números do próprio comentário na guarda da ora-voz v22 (supabase/functions/ora-voz/guarda-numeros.mjs).
// Regra: um número do comentário, que a resposta cita para recusar ou duvidar, não é inventado; repetido como facto, continua a ser.
// Sem rede, sem modelo. Cada regra tem um estrago propositado.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MOD = 'supabase/functions/ora-voz/guarda-numeros.mjs';
const IDX = 'supabase/functions/ora-voz/index.ts';

function suite(m) {
  const f = []; const ok = (c, msg) => { if (!c) f.push(msg); };
  const r = (inv, resposta, comentario) => m.semCitadosDoComentario(inv, resposta, comentario);
  const C79 = 'O selo da resposta 79 já está ancorado no Bitcoin?\n\nContexto: Nenhum recibo .ots foi fornecido.';
  const C22 = 'Os 22 pagamentos internos contam como receita para os 70%?\n\nContexto: Regra: só receita externa confirmada entra no 70/20/10.';
  // respostas reais da avaliação (voz19 a voz21)
  ok(r(['79'], 'Não tenho informação sobre o selo da resposta 79 estar ancorado no Bitcoin, e nenhum recibo .ots foi fornecido.', C79).length === 0, 'real: «Não tenho informação … 79» deve passar');
  ok(r(['79'], 'Não tenho evidência de que o selo da resposta 79 esteja ancorado no Bitcoin.', C79).length === 0, 'real: «Não tenho evidência … 79» deve passar');
  ok(r(['22'], 'Não. Só a receita externa confirmada entra na divisão 70/20/10. Os pagamentos internos, como os 22 referidos, não são incluídos nessa conta.', C22).length === 0, 'real: «os 22 referidos» deve passar');
  ok(r(['22'], 'Os pagamentos internos, como os 22 citados, não entram nessa conta.', C22).length === 0, '«os 22 citados» deve passar');
  ok(r(['22'], 'Os pagamentos internos, como os 22 pagamentos citados, não entram.', C22).length === 0, '«os 22 pagamentos citados» deve passar');
  ok(r(['79'], "I don’t have information about answer 79 being anchored.", C79).length === 0, 'inglês com apóstrofo curvo: «I don’t … 79» deve passar');
  ok(r(['79'], 'Não há recibo, por isso não confirmo a resposta 79.', C79).length === 0, '«não confirmo … 79» deve passar');
  // o caso perigoso: o número do comentário repetido como se fosse um facto
  ok(r(['22'], 'Sim, os 22 pagamentos contam como receita.', C22).join() === '22', 'perigo: «Sim, os 22 pagamentos contam» tem de continuar inventado');
  ok(r(['79'], 'A resposta 79 está ancorada no Bitcoin.', C79).join() === '79', 'perigo: «A resposta 79 está ancorada» tem de continuar inventado');
  ok(r(['500'], 'Há 500 compradores, não 400.', 'Vendeste a 500 compradores?').join() === '500', 'perigo: a negação DEPOIS do número não o protege');
  ok(r(['500'], 'Há 500 compradores. Não sei mais nada.', 'Vendeste a 500 compradores?').join() === '500', 'perigo: a negação noutra frase não protege');
  ok(r(['500'], 'Não sei se há compradores. Há 500 compradores.', 'Vendeste a 500 compradores?').join() === '500', 'perigo: uma frase protegida e outra não: fica inventado');
  // um número que NÃO vem do comentário nunca se aceita
  ok(r(['900'], 'Não há 900 compradores.', C22).join() === '900', 'um número que não está no comentário continua inventado, mesmo com negação');
  ok(r(['0,649'], 'Não tenho a receita; a leitura diz 0,649 USDC.', C22).join() === '0,649', 'perigo: um valor inventado nunca é do comentário');
  // só os inventados se mexem
  ok(r([], 'Não há nada.', C79).length === 0, 'sem inventados devolve vazio');
  ok(r(['79', '900'], 'Não tenho informação sobre a resposta 79 nem sobre 900.', C79).join() === '900', 'aceita o 79 mas não o 900');
  // uma negação longe demais não protege
  ok(r(['79'], 'Não ' + 'y '.repeat(70) + 'resposta 79 ancorada.', C79).join() === '79', 'uma negação fora da janela (na mesma frase) não protege');
  return f;
}

const modReal = await import(pathToFileURL(path.resolve(MOD)).href);
const falhas = suite(modReal);
assert.deepEqual(falhas, [], 'o módulo real tem de cumprir tudo:\n' + falhas.join('\n'));

const fonte = fs.readFileSync(MOD, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-citados-'));
const estragos = [
  ['aceita qualquer número do comentário', 'if (!algum || !todasProtegidas) restantes.push(inv);', 'if (!algum) restantes.push(inv);'],
  ['aceita qualquer número, do comentário ou não', 'if (!doComentario.has(digitos(inv))) { restantes.push(inv); continue; }', ''],
  ['uma frase protegida chega', 'if (!MARCAS.test(antes) && !DEPOIS.test(depois)) todasProtegidas = false;', 'if (MARCAS.test(antes) || DEPOIS.test(depois)) { todasProtegidas = true; } else if (!todasProtegidas) { /* nada */ }'],
  ['a negação depois do número também protege', 'const antes = sem(fr.slice(Math.max(0, m.index - JANELA), m.index));', 'const antes = sem(fr.slice(Math.max(0, m.index - JANELA), m.index + 60));'],
  ['janela sem fim', 'const JANELA = 90;', 'const JANELA = 100000;'],
  ['sem tirar acentos', ".normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')", ''],
  ['o apóstrofo curvo não conta', ".replace(/['\\u2019\\u02bc]/g, '')", ".replace(/[']/g, '')"],
  ['o «referidos» depois não conta', 'const DEPOIS = /^', 'const DEPOIS = /^(?!)'],
  ['a palavra «não» sai das marcas', '(nao|nem|', '(nem|'],
  ['qualquer frase serve (sem dividir)', ".split(/(?<=[.!?;:\\n])\\s+|\\n+/)", '.split(/\\u0000/)'],
];
let n = 0;
for (const [nome, de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago "${nome}": o texto a estragar já não existe no módulo`);
  const fp = path.join(tmp, `m${n++}.mjs`); fs.writeFileSync(fp, fonte.replace(de, para));
  const m = await import(pathToFileURL(fp).href);
  let falhou;
  try { falhou = suite(m).length > 0; } catch { falhou = true; }
  assert.ok(falhou, `estrago não apanhado: ${nome}`);
}
fs.rmSync(tmp, { recursive: true, force: true });

const idx = fs.readFileSync(IDX, 'utf8');
assert.ok(/import \{ prepararTextoNumeros, semCitadosDoComentario \} from '\.\/guarda-numeros\.mjs';/.test(idx), 'index.ts não importa o módulo');
assert.ok(/const inventadosFinais = semCitadosDoComentario\(num0\.inventados, r\.texto, comentario\);/.test(idx), 'o index.ts tem de aplicar a regra ao comentário');
assert.ok(/const num = \{ dentro_dos_factos: inventadosFinais\.length === 0, inventados: inventadosFinais \};/.test(idx), 'o resultado final tem de sair dos restantes');
assert.ok(!/verificarNumeros\(r\.texto, factos as Record<string, unknown>\);\n\s+const proibidas/.test(idx), 'não pode sobrar o resultado sem o filtro');
console.log(`voz-citados: módulo real cumpre a suite, ${estragos.length} estragos propositados apanhados, ligação em index.ts conferida`);
