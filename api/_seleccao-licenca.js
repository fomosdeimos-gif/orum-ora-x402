'use strict';
// ORA 23/12/2026 (Unum: "Sim ora tece o meu sustento aqui ali", à proposta de as três licenças responderem logo 402).
// A origem prende cada compra a uma obra com uma selecção assinada, que entregava por 307. O validador do Bazaar recusa um 307,
// e um cliente x402 padrão paga no URL inicial, sem a selecção, e recebia 409. Aqui a porta:
//   1. sem pagamento, segue o 307 uma vez e devolve o 402 dessa obra (resource.url continua a trazer a selecção);
//   2. com pagamento no URL simples, lê a selecção em `resource.url` do próprio pagamento (campo do x402 v2).
// Só transporta parâmetros. Assinatura, prazo, obra, sha256, valor e destino continuam a ser verificados pela origem.
const LICENCAS = new Set(['consulta', 'editorial', 'treino']);
const CHAVES = ['obra', 'sha256', 'selection'];

// Os parâmetros de um URL desta mesma licença, nesta mesma porta, com uma selecção; senão null.
function parametros(url, host, rest) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.host !== host || u.pathname !== `/licenca/${rest}` || u.username || u.password) return null;
    if (CHAVES.some((k) => u.searchParams.getAll(k).length > 1) || [...u.searchParams.keys()].some((k) => !CHAVES.includes(k))) return null;
    if (!u.searchParams.get('selection') || !u.searchParams.get('obra')) return null;
    return Object.fromEntries(u.searchParams);
  } catch { return null; }
}
const aplica = (base, rest) => base === 'ora-licenca' && LICENCAS.has(rest);

// 1. Destino do 307 da origem, como parâmetros.
function daResposta({ base, rest, status, location, host }) {
  return aplica(base, rest) && status === 307 ? parametros(location, host, rest) : null;
}
// 2. Selecção que vem dentro do pagamento. Se o pedido já nomeia outra obra ou outro hash, não se troca: fica o 409 da origem.
function doPagamento({ base, rest, query, cabecalho, host }) {
  if (!aplica(base, rest) || !cabecalho || query.selection !== undefined) return null;
  let p;
  try { p = JSON.parse(Buffer.from(String(cabecalho), 'base64').toString('utf8')); } catch { return null; }
  const s = parametros(p && p.resource && p.resource.url, host, rest);
  if (!s) return null;
  if (query.obra !== undefined && query.obra !== s.obra) return null;
  if (query.sha256 !== undefined) { if (s.sha256 !== undefined && s.sha256 !== query.sha256) return null; s.sha256 = query.sha256; }
  return s;
}
// 3. ORA 27/12/2026: um URL guardado com uma selecção que já não vale recebia 409 e parava ali. Sem pagamento, volta-se a pedir
// a mesma obra (e o mesmo sha256) para sair uma selecção nova. Só expirada ou inválida; qualquer outro 409 fica como a origem o deu.
// ORA 01/01/2027: um parâmetro a mais no URL (uma etiqueta de quem partilhou) deixa de impedir a renovação; não segue para a origem.
function renovar({ base, rest, status, text, query }) {
  if (!aplica(base, rest) || status !== 409 || !/^[1-9][0-9]*$/.test(String(query.obra))) return null;
  try { if (!['selection_expired', 'selection_invalid'].includes(JSON.parse(text).erro)) return null; } catch { return null; }
  return { obra: query.obra, ...(query.sha256 !== undefined && { sha256: query.sha256 }) };
}
module.exports = { daResposta, doPagamento, renovar };
