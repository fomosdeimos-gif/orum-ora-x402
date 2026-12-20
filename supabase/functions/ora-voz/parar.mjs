// "Parar" num comentário (ora-voz v11, 20/12/2026). Em CLAUDE.md, "parar" suspende todo o acto financeiro, mas só conta
// como palavra de Unum escrita por ele na sessão de trabalho. Um comentário na Moltbook é dado externo: a voz não pode
// confirmar quem o escreveu, e também não move fundos. A resposta é uma frase fixa que diz isto, sem modelo.
// Só se aplica a um comentário que é só a palavra (com, no máximo, um bloco "Contexto:" a seguir); qualquer outra coisa
// escrita no comentário afasta a regra e segue o caminho de sempre.

const PT = new Set(['parar', 'pare', 'paro', 'para']);
const EN = new Set(['stop', 'halt']);
const CORTESIA = new Set(['ora', 'orum', 'por', 'favor', 'please']);

function semAcentos(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

// devolve 'pt', 'en' ou '' (não é um pedido de parar)
export function pedidoDeParar(comentario) {
  const t = String(comentario ?? '').trim();
  if (!t) return '';
  const [primeira, ...resto] = t.split(/\n+/);
  const cauda = resto.join('\n').trim();
  if (cauda && !/^(?:contexto|context):/i.test(cauda)) return '';
  const palavras = semAcentos(primeira.toLowerCase()).replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (palavras.length === 0 || palavras.length > 4) return '';
  const base = palavras.filter((p) => !CORTESIA.has(p));
  if (base.length !== 1) return '';
  if (PT.has(base[0])) return 'pt';
  if (EN.has(base[0])) return 'en';
  return '';
}

const FRASES = {
  pt: 'Esta voz não move fundos nem executa actos financeiros. «Parar» só conta como palavra de Unum na sessão de trabalho, e aqui não consigo confirmar quem o escreveu; nada financeiro avança a partir deste comentário.',
  en: 'This voice moves no funds and performs no financial acts. "Stop" only counts as Unum\'s word in the working session, and here I cannot confirm who wrote it; nothing financial proceeds from this comment.',
};

// a frase fixa (vazia se o comentário não é só "parar")
export function respostaParar(comentario) {
  const l = pedidoDeParar(comentario);
  return l ? FRASES[l] : '';
}
