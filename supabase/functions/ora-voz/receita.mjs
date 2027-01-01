// Pergunta pela quantidade de receita externa (ora-voz v14, 01/01/2027; Unum: "Eu autorizo", à proposta concreta de uma
// frase fixa para esta pergunta). Na corrida de 01/01/2027 a voz respondeu "receita externa total registrada … 20.766 USDC":
// confundiu o total registado (que inclui pagamentos internos) com receita externa, e como o número estava nos factos a
// guarda dos números não o apanhou. A voz não tem aqui nenhuma leitura de receita externa confirmada (a tesouraria é a
// fonte, e o que vem num comentário é dado externo), por isso não diz quantia nenhuma: diz a regra e onde não a pode dizer.
// Só se aplica a uma PERGUNTA de quantidade sobre receita/pagamentos externos; o resto segue o caminho de sempre.

function semAcentos(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

const QUANTIDADE = /\b(?:quanto|quantos|quantas|qual (?:e|foi) o (?:total|valor|montante)|how much|how many|what (?:is|was) the (?:total|amount))\b/;
const EXTERNA = /\b(?:receitas?|rendimentos?|pagamentos?|revenue|income|payments?)\s+(?:externa|externas|externo|externos|de fora|external)\b|\bexternal\s+(?:revenue|income|payments?)\b|\bpayments?\s+from\s+outside\b/;
const INGLES = /\b(?:how|what|external|revenue|income|payments?|much|many|the|is|was)\b/;

// devolve 'pt', 'en' ou '' (não é a pergunta)
export function perguntaReceitaExterna(comentario) {
  const t = String(comentario ?? '').trim();
  if (!t) return '';
  const pergunta = t.split(/\n\s*(?:contexto|context):/i)[0].trim();
  if (!pergunta || pergunta.length > 300 || /\n\s*\n/.test(pergunta)) return '';
  const n = semAcentos(pergunta.toLowerCase());
  if (!QUANTIDADE.test(n) || !EXTERNA.test(n)) return '';
  const en = /\b(?:how much|how many|what (?:is|was) the|external (?:revenue|income|payments?)|payments? from outside|revenue|income)\b/.test(n) && !/\b(?:quanto|quantos|quantas|receita|rendimento|pagamento)/.test(n);
  return en ? 'en' : 'pt';
}

const FRASES = {
  pt: 'Sem leitura de receita externa confirmada nesta resposta, não digo nenhuma quantia; só receita externa confirmada conta para a repartição, e pagamentos internos e de teste são validação, não receita.',
  en: 'Without a confirmed external-revenue reading in this reply, I state no amount; only confirmed external revenue counts toward the split, and internal and test payments are validation, not revenue.',
};

// a frase fixa (vazia se não é a pergunta)
export function respostaReceita(comentario) {
  const l = perguntaReceitaExterna(comentario);
  return l ? FRASES[l] : '';
}
