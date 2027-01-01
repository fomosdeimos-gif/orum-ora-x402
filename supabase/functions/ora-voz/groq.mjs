// Chamada ao Groq com uma repetição (ora-voz v21, 01/01/2027; Unum: "Eu autorizo.", à proposta concreta de ler a causa da
// resposta vazia e de esperar e repetir uma vez). Lido nos registos de 01/01/2027: em cerca de 180 pedidos houve 2 x 502 (v12 e v20),
// ambos rápidos (1,5 a 2,3 s) e com "resposta vazia", que só sai de um HTTP 200 com conteúdo vazio: não foi o limite de pedidos.
// Suspeita, por confirmar: o modelo (gpt-oss, com raciocínio) gasta o max_tokens a raciocinar. Por isso regista-se o finish_reason e os
// tokens de raciocínio, e repete-se UMA vez: com mais espaço se veio vazio, e depois de esperar (no máximo 8 s) se veio 429, 5xx ou
// falha de rede. Nunca mais do que duas chamadas por pedido. A chave nunca entra no resultado.

export const URL_GROQ = 'https://api.groq.com/openai/v1/chat/completions';
export const MODELO = 'openai/gpt-oss-120b';
export const MAX_TOKENS = 600;
export const MAX_TOKENS_REPETICAO = 1200;
export const ESPERA_MAXIMA_MS = 8000;

function esperaDe(status, headers) {
  const h = headers?.get?.('retry-after');
  const ra = h === null || h === undefined || String(h).trim() === '' ? NaN : Number(h);
  if (Number.isFinite(ra) && ra >= 0) return Math.min(ra * 1000, ESPERA_MAXIMA_MS);
  return status === 429 ? 2000 : 1000;
}

const dormirPorOmissao = (ms) => new Promise((r) => setTimeout(r, ms));

// devolve { texto, motor, tentativas } ou { erro, diagnostico }
export async function chamarGroq({ fetchFn, key, messages, dormir = dormirPorOmissao }) {
  const limpar = (x) => String(x).split(key).join('[chave]');
  const diagnostico = [];
  let maxTokens = MAX_TOKENS;
  for (let t = 1; t <= 2; t++) {
    let r; let j;
    try {
      r = await fetchFn(URL_GROQ, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODELO, max_tokens: maxTokens, messages }),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) {
      diagnostico.push({ tentativa: t, rede: limpar((e && e.message) || 'falha de rede').slice(0, 120) });
      if (t === 1) { await dormir(1000); continue; }
      return { erro: 'groq rede', diagnostico };
    }
    if (!r.ok) {
      diagnostico.push({ tentativa: t, estado: r.status });
      if (t === 1 && (r.status === 429 || r.status >= 500)) { await dormir(esperaDe(r.status, r.headers)); continue; }
      return { erro: limpar(j?.error?.message ?? `groq ${r.status}`), diagnostico };
    }
    const escolha = j?.choices?.[0];
    const txt = (escolha?.message?.content ?? '').trim();
    diagnostico.push({
      tentativa: t, estado: r.status, max_tokens: maxTokens,
      finish_reason: escolha?.finish_reason ?? null,
      tokens_completion: j?.usage?.completion_tokens ?? null,
      tokens_raciocinio: j?.usage?.completion_tokens_details?.reasoning_tokens ?? null,
    });
    if (txt) return { texto: txt, motor: 'groq/gpt-oss-120b', tentativas: t };
    if (t === 1) { maxTokens = MAX_TOKENS_REPETICAO; continue; }
    return { erro: 'resposta vazia', diagnostico };
  }
  return { erro: 'groq sem resposta', diagnostico };
}
