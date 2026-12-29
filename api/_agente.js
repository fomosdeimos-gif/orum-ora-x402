'use strict';
// Quem pergunta às fontes públicas do Bitcoin. Sem isto o Node apresenta-se só como "node", e o mempool.emzy.de recusa-o com 429
// (lido a 29/12/2026: "node" 429, com nome 200): a terceira fonte existia no código e nunca respondia.
const AGENTE = 'ORUM-leitor-btc/1 (+https://ora-x402-gateway.vercel.app)';
module.exports = { AGENTE };
