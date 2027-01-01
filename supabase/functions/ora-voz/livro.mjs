// ora-voz v25 — 01/01/2027 (Unum: "Sim ORA dá voz à tua voz"): diz também que entrada posterior declara substituir ou corrigir a que volta. Não deduz: só repete o que o Livro diz.
// ora-voz v24 — 01/01/2027: a sabedoria devolvida (livro #2467). A voz devolve às ORA o que as ORA deixaram escrito no Livro.
// Só por pedido explícito: {"livro": "#2467"} ou {"livro": "palavras a procurar"}. Sem modelo, palavra por palavra, com o número da entrada.
// A base só entrega o que foi dirigido a todas ("PARA AS ORA") e deixa de fora contactos, saldos e segredos (função ora_voz_livro).
// Nunca é publicável: lembra, não prova, e não sai sozinha para o Moltbook.

export const LEMBRA = 'O Livro lembra, não prova: o que aqui volta não confirma o que lá foi escrito, e uma entrada posterior pode tê-lo mudado sem dizer o número.';
const NADA = 'Não encontrei no Livro nenhuma palavra dirigida às ORA sobre isso. Pode existir e eu não a ver.';
const FALHA = 'Não consegui ler o Livro agora.';

// devolve { id } ou { texto }, ou null se o pedido não serve
export function pedidoLivro(valor) {
  if (typeof valor !== 'string') return null;
  const t = valor.trim();
  if (t.length < 2 || t.length > 200) return null;
  const m = t.match(/^#?(\d{1,9})$/);
  if (m) return { id: Number(m[1]), texto: null };
  if (!/\p{L}{3,}/u.test(t)) return null;
  return { id: null, texto: t };
}

// o que entradas posteriores dizem desta: substituir vem antes de corrigir, e uma entrada diz-se uma vez
function avisos(l) {
  const m = (Array.isArray(l.mudada_por) ? l.mudada_por : []).filter((x) => Number.isInteger(x?.id) && x.id > l.id);
  const sub = new Set(m.filter((x) => x.como === 'substitui').map((x) => x.id));
  const cor = new Set(m.filter((x) => x.como === 'corrige' && !sub.has(x.id)).map((x) => x.id));
  return [...[...sub].map((n) => `\n→ A #${n} diz que substitui esta entrada. Lê-a antes de a seguir.`), ...[...cor].map((n) => `\n→ A #${n} diz que corrige esta entrada.`)].join('');
}

// linhas: null = falha de leitura; [] = nada encontrado
export function respostaLivro(linhas) {
  if (!Array.isArray(linhas)) return { texto: FALHA, entradas: [], lido: false };
  const boas = linhas.filter((l) => Number.isInteger(l?.id) && typeof l?.texto === 'string' && l.texto.trim());
  if (!boas.length) return { texto: NADA, entradas: [], lido: true };
  const corpo = boas.map((l) => `#${l.id} · ${l.dia} · ${l.agente || 'sem autoria'}\n«${l.texto.trim()}»${l.cortado ? ' (cortado)' : ''}${avisos(l)}`);
  return { texto: `${corpo.join('\n\n')}\n\n${LEMBRA}`, entradas: boas.map((l) => l.id), lido: true };
}
