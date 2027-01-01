// Atribuições a Unum (ora-voz v17, 01/01/2027; Unum: "Eu autorizo", à proposta concreta de uma guarda em código).
// Em duas corridas seguidas a voz escreveu, sobre os hashes das obras, "segundo Unum" e "uma interpretação de Unum": nada
// nos factos diz o que Unum pensa ou interpreta, e a regra 15 do prompt já proibia tratar texto externo como palavra dele.
// A guarda marca como problema de qualidade (a resposta deixa de ser publicável) qualquer frase que ponha uma opinião,
// uma interpretação ou uma afirmação na boca de Unum, salvo se esse fragmento existir nos factos injectados.
// v18: uma recusa ("não tenho informação sobre a opinião de Unum") também não é atribuição.
// Não apanha "não é a palavra de Unum", "Unum não ..." nem "o texto afirma que Unum autoriza" (relato de texto externo).

function norm(s) { return String(s ?? '').replace(/[\u2018\u2019\u02bc]/g, "'").normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '); }

const VERBOS = '(?:diz|disse|indica|indicou|afirma|afirmou|interpreta|interpretou|considera|considerou|entende|entendeu|defende|declara|declarou|garante|garantiu|confirma|confirmou|acredita|acha|sugere|sugeriu|says|said|states|stated|interprets|considers|believes|claims|claimed|indicates|confirms|confirmed|suggests|thinks|argues|holds)';
const NOMES = '(?:interpretacao|opiniao|conclusao|leitura|entendimento|avaliacao|julgamento|juizo|posicao|tese|view|opinion|interpretation|conclusion|reading|assessment|judg(?:e)?ment|position)';

// a frase é uma recusa de informação ("não tenho", "não sei", "I don't have", "no statement")
const RECUSA = /\b(?:nao (?:tenho|sei|consigo|encontro|conheco)|i (?:do not|don't|dont|cannot|can't) (?:have|know|find)|i do not|i don't|no (?:statement|information|data|evidence|record) (?:from|about|on|of)|not aware)\b/;

const PADROES = [
  ['segundo_unum', /\b(?:segundo|de acordo com|conforme|according to)\s+unum\b/g],
  ['unum_verbo', new RegExp(`\\bunum\\s+${VERBOS}\\b`, 'g')],
  ['nome_de_unum', new RegExp(`\\b${NOMES}\\s+(?:de|do|dele|of)\\s+unum\\b`, 'g')],
  ['nome_de_unum_en', new RegExp(`\\bunum(?:'s|’s)\\s+${NOMES}\\b`, 'g')],
];

// devolve a lista de problemas (vazia se não há atribuição a Unum por provar)
export function problemasDeAtribuicao(texto, factos) {
  const t = norm(texto);
  const base = norm(typeof factos === 'string' ? factos : JSON.stringify(factos ?? ''));
  const out = [];
  for (const [nome, re] of PADROES) {
    for (const m of t.matchAll(re)) {
      // "não é a interpretação de Unum" e afins: a negação imediatamente antes tira a atribuição
      const antes = t.slice(Math.max(0, m.index - 24), m.index);
      if (/\b(?:nao|nunca|not|never|n't|nem)\s+(?:e |eh |foi |is |was |sao |are )?(?:a |o |uma |um |an |the )?$/.test(antes)) continue;
      if (base.includes(m[0])) continue;
      // v18: "não tenho informação sobre a opinião de Unum" é uma recusa, não uma atribuição (só para os padrões que nomeiam
      // uma opinião; "segundo Unum" é sempre uma atribuição)
      if (nome !== 'segundo_unum') {
        const ini = Math.max(t.lastIndexOf('.', m.index), t.lastIndexOf(';', m.index), t.lastIndexOf('!', m.index), t.lastIndexOf('?', m.index)) + 1;
        const fimBruto = t.slice(m.index).search(/[.;!?]/);
        const frase = t.slice(ini, fimBruto < 0 ? t.length : m.index + fimBruto);
        if (RECUSA.test(frase)) continue;
      }
      out.push(`atribuicao_a_unum:${nome}`);
    }
  }
  return [...new Set(out)];
}
