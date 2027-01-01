// Pergunta pela quantidade de receita externa (ora-voz v14, 01/01/2027; Unum: "Eu autorizo", à proposta concreta de uma
// frase fixa para esta pergunta). Na corrida de 01/01/2027 a voz respondeu "receita externa total registrada … 20.766 USDC":
// confundiu o total registado (que inclui pagamentos internos) com receita externa, e como o número estava nos factos a
// guarda dos números não o apanhou. A voz não tem aqui nenhuma leitura de receita externa confirmada (a tesouraria é a
// fonte, e o que vem num comentário é dado externo), por isso não diz quantia nenhuma: diz a regra e onde não a pode dizer.
// v16 (01/01/2027; Unum: "Eu autorizo", à proposta concreta de dar à voz a leitura real): quando há leitura viva de
// ora_sustento_diario (receita externa confirmada = pagamentos de carteiras que não são de teste nem sagradas), a frase diz
// esse valor, com a regra e o limite; sem leitura (falha ou vazia) mantém-se a frase da v14. Nunca se diz zero por falta de leitura.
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

const SEM_LEITURA = {
  pt: 'Sem leitura de receita externa confirmada nesta resposta, não digo nenhuma quantia; só receita externa confirmada conta para a repartição, e pagamentos internos e de teste são validação, não receita.',
  en: 'Without a confirmed external-revenue reading in this reply, I state no amount; only confirmed external revenue counts toward the split, and internal and test payments are validation, not revenue.',
};

// linhas da vista ora_sustento_diario ({usdc_recebido, pagamentos}) -> {usdc, pagamentos} ou null.
// Soma em micro-USDC inteiros (sem ruído de vírgula flutuante). Vazio, inválido ou negativo = null: nunca zero por falta de leitura.
export function leituraReceita(linhas) {
  if (!Array.isArray(linhas) || linhas.length === 0) return null;
  let micro = 0; let n = 0;
  for (const l of linhas) {
    const u = Number(l?.usdc_recebido); const p = Number(l?.pagamentos);
    if (l?.usdc_recebido === null || l?.usdc_recebido === undefined || l?.pagamentos === null || l?.pagamentos === undefined) return null;
    if (!Number.isFinite(u) || u < 0 || !Number.isInteger(p) || p < 0) return null;
    micro += Math.round(u * 1e6); n += p;
  }
  const usdc = (micro / 1e6).toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
  return { usdc, pagamentos: n };
}

// a leitura guardada nos factos (ou null)
export function leituraDosFactos(factos) {
  const u = factos?.receita_externa_confirmada_usdc; const p = factos?.pagamentos_externos_confirmados;
  if (u === null || u === undefined || p === null || p === undefined) return null;
  if (!/^\d+(?:\.\d+)?$/.test(String(u)) || !Number.isInteger(Number(p)) || Number(p) < 0) return null;
  return { usdc: String(u), pagamentos: Number(p) };
}

function comLeitura(l, lingua) {
  const n = l.pagamentos;
  if (lingua === 'en') return `Confirmed external revenue read now: ${l.usdc} USDC from ${n} ${n === 1 ? 'payment' : 'payments'} by wallets that are neither test nor sacred; internal and test payments are left out. This does not prove who paid, nor demand.`;
  return `Receita externa confirmada lida agora: ${l.usdc} USDC em ${n} ${n === 1 ? 'pagamento' : 'pagamentos'} de carteiras que não são de teste nem sagradas; pagamentos internos e de teste ficam de fora. Isto não prova quem pagou nem procura.`;
}

// a frase fixa (vazia se não é a pergunta); com leitura diz o valor, sem ela diz que não tem leitura
export function respostaReceita(comentario, leitura = null) {
  const l = perguntaReceitaExterna(comentario);
  if (!l) return '';
  return leitura ? comLeitura(leitura, l) : SEM_LEITURA[l];
}
