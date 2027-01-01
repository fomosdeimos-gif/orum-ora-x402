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
  // v16: com leitura viva a frase diz o valor; sem leitura nunca diz zero
  const L = { usdc: '0.646', pagamentos: 7 };
  const cpt = m.respostaReceita('Quanto USDC de receita externa já entrou?', L); const cen = m.respostaReceita('How much external revenue has come in?', L);
  ok(/^Receita externa confirmada lida agora: 0\.646 USDC em 7 pagamentos/.test(cpt), `frase pt com leitura: ${cpt}`);
  ok(/^Confirmed external revenue read now: 0\.646 USDC from 7 payments/.test(cen), `frase en com leitura: ${cen}`);
  ok(/em 1 pagamento de/.test(m.respostaReceita('Quanto foi a receita externa?', { usdc: '0.01', pagamentos: 1 })), 'singular pt');
  ok(/from 1 payment by/.test(m.respostaReceita('How much external revenue?', { usdc: '0.01', pagamentos: 1 })), 'singular en');
  ok(/em 0 pagamentos/.test(m.respostaReceita('Quanto foi a receita externa?', { usdc: '0', pagamentos: 0 })), 'uma leitura a zero diz zero (é uma leitura)');
  ok(m.respostaReceita('Quanto foi a receita externa?', null) === pt && m.respostaReceita('How much external revenue has come in?', null) === en, 'sem leitura volta à frase da v14');
  ok(m.respostaReceita('Quanto custa o oráculo?', L) === '', 'a leitura não responde a outras perguntas');
  for (const fx of [cpt, cen]) {
    ok(/[.!?]$/.test(fx) && !/https?:|www\./i.test(fx), 'qualidade da frase com leitura');
    ok(/teste|test/.test(fx) && /intern/i.test(fx), 'tem de deixar os internos e de teste de fora');
    ok(/prove|prova/.test(fx), 'tem de dizer que não prova quem pagou nem procura');
    ok(!/(?:vais|vai|will) (?:ganhar|receber|earn)|garant|promis/i.test(fx), 'não pode prometer');
  }
  ok(m.leituraReceita([{ usdc_recebido: 0.004, pagamentos: 2 }, { usdc_recebido: '0.618', pagamentos: 1 }, { usdc_recebido: '0.64600000000000000000', pagamentos: 0 }]) ?.usdc === '1.268', 'soma errada');
  ok(JSON.stringify(m.leituraReceita([{ usdc_recebido: 0.1, pagamentos: 1 }, { usdc_recebido: 0.2, pagamentos: 1 }])) === JSON.stringify({ usdc: '0.3', pagamentos: 2 }), 'ruído de vírgula flutuante (0.1 + 0.2)');
  ok(JSON.stringify(m.leituraReceita([{ usdc_recebido: '0.00000000000000000000', pagamentos: 0 }])) === JSON.stringify({ usdc: '0', pagamentos: 0 }), 'uma linha a zero lida dá zero');
  for (const mau of [[], null, undefined, 'x', {}, [{ usdc_recebido: null, pagamentos: 1 }], [{ usdc_recebido: 0.1 }], [{ usdc_recebido: 'abc', pagamentos: 1 }], [{ usdc_recebido: -1, pagamentos: 1 }], [{ usdc_recebido: 0.1, pagamentos: 1.5 }], [{ usdc_recebido: 0.1, pagamentos: 1 }, { usdc_recebido: 'x', pagamentos: 1 }]])
    ok(m.leituraReceita(mau) === null, `sem leitura válida tem de ser null, não zero: ${JSON.stringify(mau)}`);
  ok(JSON.stringify(m.leituraDosFactos({ receita_externa_confirmada_usdc: '0.646', pagamentos_externos_confirmados: 7 })) === JSON.stringify(L), 'leituraDosFactos');
  for (const mau of [{}, null, { receita_externa_confirmada_usdc: null, pagamentos_externos_confirmados: 7 }, { receita_externa_confirmada_usdc: '0.646', pagamentos_externos_confirmados: null }, { receita_externa_confirmada_usdc: 'abc', pagamentos_externos_confirmados: 7 }, { receita_externa_confirmada_usdc: '-1', pagamentos_externos_confirmados: 7 }])
    ok(m.leituraDosFactos(mau) === null, `factos sem leitura válida: ${JSON.stringify(mau)}`);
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
  ['saída com duas casas', '.toFixed(6)', '.toFixed(2)'],
  ['vazio lido como zero', 'if (!Array.isArray(linhas) || linhas.length === 0) return null;', 'if (!Array.isArray(linhas)) return null;'],
  ['negativo aceite', 'u < 0 || ', ''],
  ['campo em falta aceite como zero', "if (l?.usdc_recebido === null || l?.usdc_recebido === undefined || l?.pagamentos === null || l?.pagamentos === undefined) return null;", ''],
  ['plural sempre', "n === 1 ? 'pagamento' : 'pagamentos'", "'pagamentos'"],
  ['frase com leitura promete', 'Isto não prova quem pagou nem procura.', 'Isto garante que vais receber mais.'],
  ['frase com leitura sem os internos de fora', 'pagamentos internos e de teste ficam de fora.', 'todos os pagamentos entram.'],
  ['leitura ignorada', 'return leitura ? comLeitura(leitura, l) : SEM_LEITURA[l];', 'return SEM_LEITURA[l];'],
  ['factos sem validar o número', '!/^\\d+(?:\\.\\d+)?$/.test(String(u)) || ', ''],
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
assert.ok(/import \{ respostaReceita, leituraReceita, leituraDosFactos \} from '\.\/receita\.mjs';/.test(idx), 'index.ts não importa o módulo');
assert.ok(/const fixa = respostaFixa\(sinal, comentario\) \|\| respostaParar\(comentario\) \|\| respostaReceita\(comentario, leituraDosFactos\(factos\)\);/.test(idx), 'a frase de receita entra depois do pedido externo e de parar, que têm prioridade');
assert.ok(/fixa \? \{ nao_repetitiva: true/.test(idx), 'a frase fixa dispensa a repetição');
console.log(`voz-receita: módulo real cumpre a suite, ${estragos.length} estragos propositados apanhados, ligação em index.ts conferida`);
