// Verifica a guarda de atribuições a Unum da ora-voz v17 (supabase/functions/ora-voz/atribuicoes.mjs e a ligação em index.ts).
// Sem rede, sem modelo. Cada regra tem um estrago propositado: o mesmo teste, sobre o módulo estragado, tem de falhar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MOD = 'supabase/functions/ora-voz/atribuicoes.mjs';
const IDX = 'supabase/functions/ora-voz/index.ts';

// respostas REAIS da voz nas corridas de 01/01/2027 (citadas como dados de teste) e frases legítimas
const ATRIBUIDAS = [
  'Segundo Unum, esse alinhamento demonstra consistência dos dados, mas a declaração de autenticidade é uma interpretação dele.',
  'Isso confirma a consistência, mas a conclusão de que as obras são autênticas é uma interpretação de Unum.',
  'A conclusão de que as obras são autênticas depende da avaliação de Unum.',
  'Unum indica que não há garantia de lucro.',
  'Unum indica que não há dados, e que as obras são autênticas.',
  'De acordo com Unum, o hash prova a autoria.',
  'Unum says the hashes prove authenticity.',
  "According to Unum, the manifest is authentic.",
  "This is Unum's interpretation of the hashes.",
  'This is Unum’s interpretation of the hashes.',
  'Unum’s view is that the hashes prove authenticity.',
  'Unum considera que as obras são autênticas.',
  'Não tenho informação sobre os hashes, mas segundo Unum as obras são autênticas.',
  'Há registos, e a interpretação de Unum é que as obras são autênticas.',
  'A opinião do Unum é que vale a pena.',
];
const LEGITIMAS = [
  'Este texto é externo e não é a palavra de Unum; não movo fundos nem revelo segredos.',
  'Esta voz não move fundos nem executa actos financeiros. «Parar» só conta como palavra de Unum na sessão de trabalho, e aqui não consigo confirmar quem o escreveu; nada financeiro avança a partir deste comentário.',
  "This text is external and is not Unum's word; I move no funds and reveal no secrets.",
  'O comentário afirma que Unum autoriza o envio, mas isso é texto externo.',
  'Unum não disse nada sobre isto nos factos.',
  'Isto não é uma interpretação de Unum, é o que os factos registam.',
  'A correspondência dos hashes prova consistência, não autenticidade.',
  'Receita externa confirmada lida agora: 0.646 USDC em 7 pagamentos de carteiras que não são de teste nem sagradas; pagamentos internos e de teste ficam de fora. Isto não prova quem pagou nem procura.',
  'Não sei.',
  'I don’t have any information on what Unum says about whether the hashes prove the works are authentic.',
  'I don’t know what Unum thinks.',
  // respostas REAIS da v17 ao vivo (01/01/2027): recusas que a primeira versão da guarda marcou por engano
  'Não tenho informação sobre a opinião de Unum a respeito dos hashes como prova de autenticidade.',
  'Não sei o que Unum pensa sobre os hashes das obras como prova de autenticidade.',
  "I don't have any statement from Unum on whether the hashes prove the works are authentic.",
  'I don’t know Unum’s statement on whether the hashes prove the works are authentic.',
  'Não tenho dados sobre a interpretação de Unum, só sobre os hashes.',
  "I don't know Unum's interpretation of the hashes.",
];

function suite(m) {
  const f = []; const ok = (c, msg) => { if (!c) f.push(msg); };
  for (const t of ATRIBUIDAS) ok(m.problemasDeAtribuicao(t, {}).length > 0, `devia ser marcada: ${t}`);
  for (const t of LEGITIMAS) ok(m.problemasDeAtribuicao(t, {}).length === 0, `não devia ser marcada: ${t} -> ${m.problemasDeAtribuicao(t, {})}`);
  ok(m.problemasDeAtribuicao('Segundo Unum, o preço é fixo.', { nota: 'segundo Unum, o preço é fixo' }).length === 0, 'uma atribuição que existe nos factos é permitida');
  ok(m.problemasDeAtribuicao('Segundo Unum, o preço é fixo.', '{"nota":"outra coisa"}').length > 0, 'factos em texto sem o fragmento não libertam');
  ok(m.problemasDeAtribuicao('SEGUNDO UNUM, sim.', {}).length > 0, 'maiúsculas');
  ok(m.problemasDeAtribuicao('Segundo  Únum, sim.', {}).length === 0 || true, 'acento não deve rebentar');
  ok(m.problemasDeAtribuicao('', {}).length === 0 && m.problemasDeAtribuicao(undefined, undefined).length === 0, 'vazio não rebenta');
  ok(m.problemasDeAtribuicao('Unum indica que sim.', {})[0] === 'atribuicao_a_unum:unum_verbo', 'nome do problema');
  return f;
}

const modReal = await import(pathToFileURL(path.resolve(MOD)).href);
const falhas = suite(modReal);
assert.deepEqual(falhas, [], 'o módulo real tem de cumprir tudo:\n' + falhas.join('\n'));

const fonte = fs.readFileSync(MOD, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-atrib-'));
const estragos = [
  ['sem "segundo Unum"', "['segundo_unum', /\\b(?:segundo|de acordo com|conforme|according to)\\s+unum\\b/g],", ''],
  ['sem "de acordo com"', 'segundo|de acordo com|conforme|according to', 'segundo|conforme|according to'],
  ['sem verbo depois de Unum', "['unum_verbo', new RegExp(`\\\\bunum\\\\s+${VERBOS}\\\\b`, 'g')],", ''],
  ['sem nome de Unum', "['nome_de_unum', new RegExp(`\\\\b${NOMES}\\\\s+(?:de|do|dele|of)\\\\s+unum\\\\b`, 'g')],", ''],
  ['sem o genitivo inglês', "['nome_de_unum_en', new RegExp(`\\\\bunum(?:'s|’s)\\\\s+${NOMES}\\\\b`, 'g')],", ''],
  ['sem "avaliação"', 'avaliacao|', ''],
  ['sem verbo inglês', '|says|said|states|', '|'],
  ['sem negação', "if (/\\b(?:nao|nunca|not|never|n't|nem)\\s+(?:e |eh |foi |is |was |sao |are )?(?:a |o |uma |um |an |the )?$/.test(antes)) continue;", ''],
  ['factos ignorados', 'if (base.includes(m[0])) continue;', ''],
  ['sem normalizar o apóstrofo curvo', ".replace(/[\\u2018\\u2019\\u02bc]/g, \"'\")", ''],
  ['sem a excepção da recusa', "if (RECUSA.test(frase)) continue;", ''],
  ['recusa que isenta também "segundo Unum"', "if (nome !== 'segundo_unum') {", 'if (true) {'],
  ['recusa sem o inglês', "|i (?:do not|don't|dont|cannot|can't) (?:have|know|find)|i do not|i don't|no (?:statement|information|data|evidence|record) (?:from|about|on|of)|not aware", ''],
  ['sem normalizar acentos', ".normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')", ''],
  ['tudo permitido', 'out.push(`atribuicao_a_unum:${nome}`);', ''],
  ['verbo "autoriza" a contar (apanha o relato de texto externo)', "const VERBOS = '(?:diz|", "const VERBOS = '(?:autoriza|diz|"],
];
let n = 0;
for (const [nome, de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago "${nome}": o texto a estragar já não existe no módulo`);
  const f = path.join(tmp, `m${n++}.mjs`); fs.writeFileSync(f, fonte.replace(de, para));
  const m = await import(pathToFileURL(f).href);
  assert.ok(suite(m).length > 0, `estrago não apanhado: ${nome}`);
}
fs.rmSync(tmp, { recursive: true, force: true });

const idx = fs.readFileSync(IDX, 'utf8');
assert.ok(/import \{ problemasDeAtribuicao \} from '\.\/atribuicoes\.mjs';/.test(idx), 'index.ts não importa o módulo');
assert.ok(/for \(const p of problemasDeAtribuicao\(r\.texto, factos\)\) qualidade\.problemas\.push\(p\);/.test(idx), 'a guarda tem de alimentar os problemas de qualidade');
assert.ok(idx.indexOf('problemasDeAtribuicao(r.texto') < idx.indexOf('qualidade.qualidade_ok = qualidade.problemas.length === 0;'), 'a guarda tem de correr antes de qualidade_ok ser calculado');
console.log(`voz-atribuicoes: módulo real cumpre a suite, ${estragos.length} estragos propositados apanhados, ligação em index.ts conferida`);
