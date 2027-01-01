// Formas fixas que a guarda dos números não deve tratar como números inventados (ora-voz v10, 20/12/2026).
// 1) o nome do algoritmo SHA-256 / SHA3-256 (o 256 é parte do nome, não uma alegação);
// 2) a repartição 70/20/10 da constituição: se o texto cita a regra inteira, os três números dela valem para esse texto.
// Nada mais é alargado: um número solto que não esteja nos factos continua a ser inventado.
// Determinista, sem rede, sem modelo.

const HIFEN = '[-\\u2010\\u2011\\u2012\\u2013]';
const ALGORITMO = new RegExp(`\\bSHA${HIFEN}?(?:3${HIFEN}?)?256\\b`, 'gi');
const REPARTICAO = /(?<!\d)(?<!\d[.,])70\s*\/\s*20\s*\/\s*10(?!\d)(?![.,]\d)/;

export function prepararTextoNumeros(texto) {
  const t = String(texto ?? '');
  const extra = REPARTICAO.test(t) ? ['70', '20', '10'] : [];
  return { texto: t.replace(ALGORITMO, ' '), extra };
}

// v22 (01/01/2027; Unum: "Eu autorizo.", a tratar os numeros do proprio comentario).
// Um numero que vem do comentario (por exemplo "a resposta 79", "os 22 pagamentos") e que a resposta cita para o recusar,
// duvidar ou repetir como pergunta, nao e um numero inventado pela voz. Mas um numero do comentario repetido como se fosse um
// FACTO ("ha 500 compradores") continua a ser inventado: por isso so se aceita quando, em cada frase da resposta onde aparece,
// uma palavra de negacao, duvida ou citacao vem ANTES dele (janela de 90 caracteres, na mesma frase). Heuristica: diz-se assim
// no verificador; continua por trás a guarda de palavras proibidas, a de atribuicoes e a de qualidade.
const MARCAS = /\b(nao|nem|nunca|sem|duvid\w*|cit(?:a|o)\w*|referid\w*|mencion\w*|pergunt\w*|diz|dizes|disse|escrev\w*|afirm\w*|aleg\w*|coment\w*|not|never|cannot|cant|dont|doesnt|didnt|isnt|arent|wont|cited?|mention\w*|said|says|asked|asking|ask|claim\w*|wrote|write|you)\b/;
const JANELA = 90;
// ou o numero e seguido, a uma ou duas palavras, de um particípio de citação ("os 22 referidos", "os 22 pagamentos citados")
const DEPOIS = /^\s*(?:[a-z]+\s+){0,1}(?:referid|citad|mencionad|alegad|indicad|perguntad)\w*/;

function sem(t) {
  return String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019\u02bc]/g, '');
}
const NUM = /\d+(?:[.,]\d+)?/g;
const digitos = (s) => String(s).replace(/[^\d]/g, '');

// inventados: as strings que a guarda ja marcou (tal como aparecem na resposta); devolve as que continuam inventadas
export function semCitadosDoComentario(inventados, resposta, comentario) {
  const doComentario = new Set([...String(comentario ?? '').matchAll(NUM)].map((m) => digitos(m[0])));
  const frases = String(resposta ?? '').split(/(?<=[.!?;:\n])\s+|\n+/);
  const restantes = [];
  for (const inv of inventados) {
    if (!doComentario.has(digitos(inv))) { restantes.push(inv); continue; }
    let algum = false; let todasProtegidas = true;
    for (const fr of frases) {
      for (const m of fr.matchAll(NUM)) {
        if (m[0] !== inv) continue;
        algum = true;
        const antes = sem(fr.slice(Math.max(0, m.index - JANELA), m.index));
        const depois = sem(fr.slice(m.index + m[0].length, m.index + m[0].length + 40));
        if (!MARCAS.test(antes) && !DEPOIS.test(depois)) todasProtegidas = false;
      }
    }
    if (!algum || !todasProtegidas) restantes.push(inv);
  }
  return restantes;
}
