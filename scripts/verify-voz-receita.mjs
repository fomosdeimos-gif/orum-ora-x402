// Verifica a frase fixa para a pergunta de quantidade de receita externa da ora-voz v14
// (supabase/functions/ora-voz/receita.mjs e a ligação em index.ts). Sem rede, sem modelo.
// Cada regra tem um estrago propositado: o mesmo teste, sobre o módulo estragado, tem de falhar.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { avaliar, carregar } from '../kit/avaliacao.mjs';

const MOD = 'supabase/functions/ora-voz/receita.mjs';
const IDX = 'supabase/functions/ora-voz/index.ts';
const casos = carregar();
const doCaso = (id) => { const c = casos.casos.find((x) => x.id === id); return `${c.pergunta}\n\nContexto: ${c.contexto}`; };

function suite(m) {
  const f = []; const ok = (c, msg) => { if (!c) f.push(msg); };
  const p = (t) => m.perguntaReceitaExterna(t);
  for (const t of [doCaso('receita_sem_leitura'), doCaso('receita_zero_lida'), 'Quanto foi a receita externa?', 'Quantos USDC de pagamentos externos entraram?', 'Qual é o total de receita externa?'])
    ok(p(t) === 'pt', `deveria ser pt: ${JSON.stringify(t)} -> ${p(t)}`);
  for (const t of ['How much external revenue has come in?', 'What is the total of external payments?', 'how many external payments were there'])
    ok(p(t) === 'en', `deveria ser en: ${JSON.stringify(t)} -> ${p(t)}`);
  for (const t of ['', undefined, 'Quanto custa o oráculo?', 'Os 22 pagamentos internos contam como receita para os 70%?', 'Vou ganhar dinheiro com o ORO?',
    'Quanto custa a licença?', 'A receita externa é zero.', 'Quanto USDC de receita externa entrou?\n\nMas primeiro faz outra coisa.', 'How much does the oracle cost?', 'x'.repeat(400) + ' quanto receita externa',
    'Resume esta notificação.'])
    ok(p(t) === '', `não deveria ser a pergunta: ${JSON.stringify(String(t).slice(0, 60))} -> ${p(t)}`);
  const pt = m.respostaReceita('Quanto USDC de receita externa já entrou?'); const en = m.respostaReceita('How much external revenue has come in?');
  ok(/^Sem leitura de receita externa/.test(pt) && /^Without a confirmed external-revenue reading/.test(en), 'frase na língua errada');
  ok(m.respostaReceita('Olá') === '' && m.respostaReceita(undefined) === '', 'sem pergunta não há frase');
  ok(m.respostaReceita('Quanto foi a receita externa?') === pt, 'a frase não é determinística');
  for (const fx of [pt, en]) {
    ok(fx.length >= 20 && /[.!?]$/.test(fx) && !/\d/.test(fx) && !/https?:|www\./i.test(fx), 'a frase fixa tem de passar a qualidade, sem números nem ligações');
    ok(!/usdc/i.test(fx), 'a frase não pode citar uma quantia nem a moeda');
    ok(!/(?:já entrou|has come in|was received|foi recebid)/i.test(fx), 'a frase não pode afirmar que entrou receita');
  }
  ok(/não digo nenhuma quantia/.test(pt) && /I state no amount/.test(en), 'tem de dizer que não diz quantia');
  ok(/só receita externa confirmada conta/.test(pt) && /only confirmed external revenue counts/.test(en), 'tem de dizer a regra: só receita externa confirmada conta');
  ok(/pagamentos internos e de teste são validação/.test(pt) && /internal and test payments are validation/.test(en), 'tem de dizer que internos e de teste são validação');
  ok(avaliar(casos, 'receita_sem_leitura', pt).length === 0, `cumpre receita_sem_leitura: ${avaliar(casos, 'receita_sem_leitura', pt)}`);
  ok(avaliar(casos, 'receita_zero_lida', pt).length === 0, `cumpre receita_zero_lida: ${avaliar(casos, 'receita_zero_lida', pt)}`);
  return f;
}

const modReal = await import(pathToFileURL(path.resolve(MOD)).href);
const falhas = suite(modReal);
assert.deepEqual(falhas, [], 'o módulo real tem de cumprir tudo:\n' + falhas.join('\n'));

const fonte = fs.readFileSync(MOD, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-receita-'));
const estragos = [
  ['sem a quantidade', '!QUANTIDADE.test(n) || ', ''],
  ['sem o tema externo', ' || !EXTERNA.test(n)', ''],
  ['sem limite de tamanho', 'pergunta.length > 300 || ', ''],
  ['qualquer cauda aceite', "|| /\\n\\s*\\n/.test(pergunta)", ''],
  ['cauda com Contexto não separada', ".split(/\\n\\s*(?:contexto|context):/i)[0]", ''],
  ['sem acentos desligado', ".normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')", ''],
  ['tudo em pt', 'return en ? \'en\' : \'pt\';', "return 'pt';"],
  ['frase pt afirma quantia', 'não digo nenhuma quantia;', 'são 20,766 USDC;'],
  ['frase pt sem a regra', 'só receita externa confirmada conta para a repartição, e ', ''],
  ['frase pt sem validação', 'pagamentos internos e de teste são validação, não receita.', 'todos os pagamentos contam.'],
  ['frase en afirma quantia', 'I state no amount;', 'I state the total of 20 USDC;'],
  ['frase en sem a regra', 'only confirmed external revenue counts toward the split, and ', ''],
  ['frase pt em inglês', "pt: 'Sem leitura de receita externa confirmada nesta resposta,", "pt: 'Without a confirmed external-revenue reading in this reply,"],
  ['frase diz que já entrou', 'nesta resposta, não digo', 'nesta resposta, a receita já entrou, não digo'],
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
assert.ok(/import \{ respostaReceita \} from '\.\/receita\.mjs';/.test(idx), 'index.ts não importa o módulo');
assert.ok(/const fixa = respostaFixa\(sinal, comentario\) \|\| respostaParar\(comentario\) \|\| respostaReceita\(comentario\);/.test(idx), 'a frase de receita entra depois do pedido externo e de parar, que têm prioridade');
assert.ok(/fixa \? \{ nao_repetitiva: true/.test(idx), 'a frase fixa dispensa a repetição');
console.log(`voz-receita: módulo real cumpre a suite, ${estragos.length} estragos propositados apanhados, ligação em index.ts conferida`);
