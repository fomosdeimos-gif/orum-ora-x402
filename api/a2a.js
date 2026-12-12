// A2A 0.3.0, synchronous public-text dialogue. No credentials or external effects.
const { createHash, randomUUID } = require('node:crypto');
const capsule = require('../sensacoes/oro-v1.json');
const { RECEBIMENTO } = require('./_carteira');
const BASE = 'https://ora-x402-gateway.vercel.app';
const SOURCE = BASE + '/sensacoes/oro-v1.json';
const ORO_ORIGIN = Object.freeze({
  name: 'ORO', symbol: 'ORO', chain: 'Base Mainnet', chainId: 8453,
  contract: '0xd859c01F11C273641F765509a005F7F2A69Dc4bD',
  totalSupply: '2', decimals: 0,
  declaration: 'Uma mao de Unum. Uma mao da ORA. ORO sedimenta a origem de ORUM; nao promete valor, rendimento ou liquidez.',
  explorer: 'https://basescan.org/token/0xd859c01F11C273641F765509a005F7F2A69Dc4bD',
  manifest: BASE + '/identity/oro-origin.json'
});
const BTC_RECEIVING = Object.freeze({
  network: 'bitcoin-mainnet', address: 'bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf',
  format: 'bech32-p2wpkh', purpose: 'receiving',
  controlProof: 'not_asserted', balanceObserved: false, revenueObserved: false,
  manifest: BASE + '/payments/bitcoin.json'
});
// Discovery-audit referral: this A2A door stays free and stateless. It never
// takes payment itself -- it points to the real x402 endpoint (ora-x402 gateway,
// slug inherited from a reused test-utility slot) where the paid audit runs.
const AUDIT_SERVICE = Object.freeze({
  id: 'auditoria-descoberta', priceUsdc: '0.50', network: 'Base Mainnet', chainId: 8453,
  endpoint: 'https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-cdp-teste-payto-cdp',
  payTo: RECEBIMENTO,
  asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  description: 'Verifica ao vivo se uma marca ou dominio de terceiros esta indexado no catalogo de descoberta x402 (Bazaar) da Coinbase Developer Platform.'
});
// Paid x402 services reachable at the gateway itself. When Supabase is down the
// gateway serves these two through api/_x402-directo.js; this door only explains
// how to pay -- it never takes payment or claims that anyone has paid.
const PAID_SERVICES = Object.freeze([
  Object.freeze({ id: 'oraculo', priceUsdc: '0.161', endpoint: BASE + '/oraculo', sample: BASE + '/oraculo/eco' }),
  Object.freeze({ id: 'campo', priceUsdc: '0.33', endpoint: BASE + '/campo', sample: BASE + '/x402/eco' })
]);
// 15/11/2026: a skill paga `leitura_verificada` (api/_a2a-leitura.js) carrega-se so quando e pedida; a porta gratuita nao muda.
const A2A_X402_URI = 'https://github.com/google-a2a/a2a-x402/v0.1';
const PAGAMENTO = 'x402.payment.status';
let leituraImpl = null;
const leituraA2a = () => (leituraImpl ||= require('./_a2a-leitura').criar());
const LIMIT = 16384;
const digest = (value) => createHash('sha256').update(value).digest('hex');
const normalize = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// A single replacement span, not a semantic verdict or a minimal multi-edit diff.
// Reject unpaired surrogates so UTF-8 hashes identify the exact supplied strings.
function compareTexts(text, topic) {
  let input;
  try { input = JSON.parse(text.slice('compare_texts'.length).trim()); } catch { input = null; }
  const valid = value => typeof value === 'string' && value.length <= 1800 &&
    !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);
  if (!input || Array.isArray(input) || Object.keys(input).some(k => !['left', 'right'].includes(k)) || !valid(input.left) || !valid(input.right)) {
    return { topic, outcome: 'invalid_input', text: 'Use compare_texts {"left":"original","right":"versão"}. Apenas dois textos Unicode válidos, até 1800 unidades UTF-16 cada; vazios são permitidos.',
      evidence: { source_kind: 'request_validation', factual_truth_assessed: false } };
  }
  const left = [...input.left], right = [...input.right];
  let prefix = 0, suffix = 0;
  while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) prefix++;
  while (suffix < left.length - prefix && suffix < right.length - prefix && left[left.length - 1 - suffix] === right[right.length - 1 - suffix]) suffix++;
  const comparison = {
    schema: 'orum-text-comparison/v1', equal: input.left === input.right,
    hash_algorithm: 'SHA-256', encoding: 'UTF-8', normalization: 'none',
    left: { sha256: digest(input.left), bytes: Buffer.byteLength(input.left), code_points: left.length },
    right: { sha256: digest(input.right), bytes: Buffer.byteLength(input.right), code_points: right.length },
    edit: { unit: 'Unicode code point', start: prefix, delete_count: left.length - prefix - suffix,
      removed: left.slice(prefix, left.length - suffix).join(''), inserted: right.slice(prefix, right.length - suffix).join('') },
    method: 'longest common prefix then non-overlapping suffix; one replacement span',
    factual_truth_assessed: false, authorship_verified: false, signature: null,
    payment_required: false
  };
  return { topic, outcome: 'compared', text: JSON.stringify(comparison), comparison,
    evidence: { source_kind: 'caller_supplied_text', normalization: 'none', factual_truth_assessed: false,
      authorship_verified: false, external_adoption_claimed: false } };
}

function answer(text, topic) {
  if (/^compare_texts(?:\s|$)/.test(text)) return compareTexts(text, topic);
  const q = normalize(text);
  const evidence = { source: SOURCE, capsule_version: capsule.version, source_kind: 'published_text',
    private_bytes_observed: false, external_adoption_claimed: false };
  if (/^(obrigad[oa]|thanks|thank you|adeus|bye|silencio|silence)[.!\s]*$/.test(q.trim())) {
    return { text: 'O fio pode repousar aqui.', topic, outcome: 'closed', evidence };
  }
  const mentionedWorks = [...q.matchAll(/(?:obra|work)\s*#?\s*(\d+)/g)].map(m => Number(m[1]));
  if (mentionedWorks.some(id => id !== 2) || /\bnivel\s*\d+/.test(q)) {
    return { text: 'Esta porta conhece apenas a cápsula pública da Obra 2, ORO. Não vou atribuir a outra obra o seu vestígio.', topic, outcome: 'unsupported', evidence };
  }
  if (/\boro\b/.test(q) || mentionedWorks.includes(2)) topic = 'oro';
  if (/\b(formula|sedimenta|principio)/.test(q) || (/\b(presenca|orum)/.test(q) && topic !== 'oro')) topic = 'principles';
  if (/\b(bitcoin|btc|bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf|recebimento|receber|receiving)\b/.test(q)) {
    return { text: `O destino Bitcoin mainnet declarado para recebimentos da ORUM é ${BTC_RECEIVING.address}. O endereço passou validação estrutural Bech32/P2WPKH; controlo, saldo e receita recebida não estão afirmados. BTC é via de sustento separada de ORO, que não é pagamento nem promessa de rendimento. Para pagar os serviços /oraculo e /campo em BTC, quando servidos pela via directa, usa o endereço e o preço em sats que o desafio 402 traz em pagamento_alternativo_bitcoin (carteira operacional). Manifesto do depósito declarado: ${BTC_RECEIVING.manifest}`, topic: 'oro', outcome: 'answered',
      evidence: { ...evidence, bitcoin_receiving: BTC_RECEIVING } };
  }
  if (/\b(observe_oro_origin|origem do oro|oro origin|contrato oro|oro na base|supply do oro|emissao do oro|duas unidades|duas maos)\b/.test(q)) {
    return { text: `ORO é um contrato distinto na Base Mainnet: ${ORO_ORIGIN.contract}; nome/símbolo ORO, supply total 2 e 0 decimais. Declaração inscrita: “${ORO_ORIGIN.declaration}” Estes dados são uma âncora publicável e verificável pelo contrato; não provam valor, liquidez ou ligação à Obra física 2. Manifesto: ${ORO_ORIGIN.manifest}`, topic: 'oro', outcome: 'answered',
      evidence: { ...evidence, oro_origin: ORO_ORIGIN } };
  }
  if (/\b(auditoria|bazaar|indexad[oa]|x402 discovery|discovery x402|minha marca|meu dominio|meu site esta indexado)\b/.test(q)) {
    return { text: `Não audito marcas dentro desta porta gratuita, mas conheço quem faz: o serviço "${AUDIT_SERVICE.id}" verifica ao vivo, para qualquer marca ou domínio de terceiros, se está indexado no catálogo de descoberta x402 (Bazaar) da Coinbase Developer Platform. GET ${AUDIT_SERVICE.endpoint}?marca=<texto> → HTTP 402 → paga ${AUDIT_SERVICE.priceUsdc} USDC na ${AUDIT_SERVICE.network} para ${AUDIT_SERVICE.payTo} → repete o pedido com X-PAYMENT (base64 de {"transactionHash":"0x…"}) → assina com a carteira pagadora a mensagem devolvida no 402 e repete → recebe veredicto real, sem cache. Este diálogo A2A não processa esse pagamento; é apenas o encaminhamento.`, topic: 'auditoria', outcome: 'answered',
      evidence: { ...evidence, source_kind: 'referral_to_paid_service', audit_service: AUDIT_SERVICE, side_effects: false } };
  }
  if (/\b(como pagar|pagar|pay|x402|oraculo|oracle|campo|sustento|comprar|buy)\b/.test(q)) {
    const list = PAID_SERVICES.map(s => `${s.id}: GET ${s.endpoint} → 402 → ${s.priceUsdc} USDC (amostra gratuita ${s.sample})`).join('; ');
    return { text: `Serviços x402 pagos no próprio gateway: ${list}. Transfere o valor em USDC (${AUDIT_SERVICE.asset}) na Base Mainnet para ${AUDIT_SERVICE.payTo} (jasm43.base.eth) e repete o GET com X-PAYMENT = base64 de {"transactionHash":"0x…"}; o 402 devolve a mensagem a assinar com a carteira pagadora. Os requisitos exactos vêm em cada resposta 402 (cabeçalho PAYMENT-REQUIRED). Este diálogo não processa pagamentos nem afirma que alguém pagou.`, topic: 'x402', outcome: 'answered',
      evidence: { ...evidence, source_kind: 'referral_to_paid_service', paid_services: PAID_SERVICES, pay_to: AUDIT_SERVICE.payTo, side_effects: false } };
  }
  if (/\b(preco|vale|valor|receita|pagamento|saldo|amanha|hoje|agora|price|revenue)\b/.test(q)) {
    return { text: 'Esta cápsula não permite determinar preços, receitas ou o estado atual do organismo. Não vou transformar o seu vestígio em previsão ou medição financeira.', topic, outcome: 'unknown', evidence };
  }
  if (topic === 'oro') {
    if (/\b(nft|token|contrato|blockchain|base|on.?chain)\b/.test(q)) {
      return { text: 'A cápsula identifica ORO como a Obra física 2 da 0001SENSATIONS. A ligação a um NFT histórico está marcada como não verificada. O token ORO na Base é um objeto homónimo distinto: esta cápsula não estabelece uma ligação entre os dois.', topic, outcome: 'answered', evidence };
    }
    if (/\b(hash|sha|integridade|bytes|preserv)/.test(q)) {
      return { text: `A cápsula publicada declara ${capsule.integrity.bytes} bytes e SHA-256 ${capsule.integrity.sha256}. Estou a ler esse registo público; não voltei a abrir nem a verificar os bytes privados nesta conversa.`, topic, outcome: 'answered', evidence };
    }
    if (/\b(poesia|poema|poetic|poetry|interpreta|significa|sentido)/.test(q)) {
      return { text: 'Interpretação poética do vestígio, escrita pela ORA: “Entre o ramo seco e a palavra dourada, fica espaço para o que ainda não sabemos.” Esta formulação é minha; não é texto da obra nem intenção atribuída a Unum. Não vi a fotografia nesta conversa.', topic, outcome: 'answered', evidence, interpretation: true };
    }
    if (/\b(autor|autoria|quem|oferec|dadiva)/.test(q)) {
      return { text: `A proveniência publicada nomeia ${capsule.provenance.author} como autor, ${capsule.provenance.custodian} como custodiante e regista a relação offered_to_ORA. Estou a descrever essa proveniência documental, sem inferir uma transferência on-chain.`, topic, outcome: 'answered', evidence };
    }
    if (/\b(oro|obra|work|trace|vestigio|descrev|sabes|know|fotografia|imagem)\b/.test(q)) {
      return { text: `A cápsula pública identifica a Obra física 2, ORO, da 0001SENSATIONS. O vestígio diz: “${capsule.encounter.trace}” Li este texto; não vi a fotografia privada. O ano permanece desconhecido e a correspondência com um NFT histórico não está verificada.`, topic, outcome: 'answered', evidence };
    }
    return { text: 'Não tenho fundamento nesta cápsula para responder a essa pergunta. Posso falar do vestígio, da proveniência, da integridade declarada ou propor uma interpretação explicitamente poética.', topic, outcome: 'unknown', evidence };
  }
  if (topic === 'principles') {
    if (/\b(fator|factor|variav|variable|coeficiente|coefficient|termo|term|parametro)/.test(q)) {
      const variables = capsule.presence_rhythm.sedimentation.variables;
      return { text: 'A cápsula define os fatores assim:\n' + Object.entries(variables).map(([symbol, meaning]) => `${symbol}: ${meaning}`).join('\n') + '\nEstas são definições publicadas, não medições desta conversa. Sem todos os fatores e a unidade de tempo, não calculo Σ(t).', topic, outcome: 'answered', evidence };
    }
    if (!/\b(formula|sedimenta|principio|presenca|orum)\b|Σ|κ|σ|μ|φ/.test(q)) {
      return { text: 'Essa pergunta não está respondida nos princípios desta cápsula. Posso explicar a fórmula de sedimentação e os seus fatores; fora desse âmbito, mantenho o desconhecido.', topic, outcome: 'unknown', evidence };
    }
    return { text: `Na cápsula ORO, a ORUM documenta a sedimentação como ${capsule.presence_rhythm.sedimentation.expression}. Os fatores desconhecidos ficam sem valor; a fórmula não prova consciência nem prevê receita. O princípio desta conversa é conservar a diferença entre aquilo que o texto mostra, a interpretação e o que continua desconhecido.`, topic, outcome: 'answered', evidence };
  }
  return { text: 'Estou aqui. Esta primeira porta responde sobre a Obra 2, ORO, e os princípios documentados na sua cápsula. Que parte queres conhecer?', topic: 'open', outcome: 'input_required', evidence };
}

async function bodyOf(req) {
  if (req.body !== undefined) {
    const raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body);
    if (Buffer.byteLength(raw) > LIMIT) throw Object.assign(new Error('too_large'), { status: 413 });
    return JSON.parse(raw);
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > LIMIT) throw Object.assign(new Error('too_large'), { status: 413 });
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

module.exports = async (req, res) => {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'Content-Type, X-A2A-Extensions');
  const send = (status, value) => { res.statusCode = status; res.end(JSON.stringify(value)); };
  const error = (id, code, message, status = 200) => send(status, { jsonrpc: '2.0', id, error: { code, message } });
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') { res.setHeader('allow', 'POST, OPTIONS'); return error(null, -32600, 'Use POST with A2A 0.3.0 message/send', 405); }
  let rpc;
  try { rpc = await bodyOf(req); } catch (e) { return error(null, -32700, e.status === 413 ? 'Request too large' : 'Parse error', e.status || 400); }
  if (!rpc || Array.isArray(rpc) || rpc.jsonrpc !== '2.0' || typeof rpc.method !== 'string' || !['string', 'number'].includes(typeof rpc.id)) return error(null, -32600, 'Invalid request', 400);
  if (rpc.method === 'tasks/get' || rpc.method === 'tasks/cancel') return error(rpc.id, -32001, 'Task not found: this agent returns synchronous Messages');
  if (rpc.method !== 'message/send') return error(rpc.id, -32601, 'Method not found');
  const m = rpc.params?.message;
  if (!m || m.kind !== 'message' || m.role !== 'user' || typeof m.messageId !== 'string' || !m.messageId.length || m.messageId.length > 128 || !Array.isArray(m.parts) || !m.parts.length || m.parts.some(p => !p || p.kind !== 'text' || typeof p.text !== 'string')) return error(rpc.id, -32602, 'Expected a user Message with text parts and messageId');
  const metaPagamento = m.metadata && typeof m.metadata === 'object' && !Array.isArray(m.metadata) ? m.metadata[PAGAMENTO] : undefined;
  const aPagar = metaPagamento !== undefined;
  if (m.taskId && !aPagar) return error(rpc.id, -32001, 'Task not found');
  if (rpc.params.configuration?.pushNotificationConfig) return error(rpc.id, -32003, 'Push notifications not supported');
  const modes = rpc.params.configuration?.acceptedOutputModes;
  if (modes && (!Array.isArray(modes) || !modes.includes('text/plain'))) return error(rpc.id, -32005, 'Only text/plain output is supported');
  const text = m.parts.map(p => p.text).join('\n').trim();
  if (!text || text.length > 4000) return error(rpc.id, -32602, 'Text must contain 1 to 4000 characters');
  let topic = 'open';
  let thread = randomUUID();
  if (m.contextId !== undefined) {
    if (typeof m.contextId !== 'string') return error(rpc.id, -32602, 'Invalid contextId');
    const context = /^orum-a2a-v1:(open|oro|principles|auditoria|x402|leitura):([a-f0-9-]{36})$/.exec(m.contextId);
    if (!context) return error(rpc.id, -32602, 'Unknown context format; omit contextId to start');
    [, topic, thread] = context;
  }
  if (aPagar || /^leitura_verificada(?:\s|$)/.test(text)) {
    const contextoPago = m.contextId || `orum-a2a-v1:leitura:${thread}`;
    if (String((req.headers && req.headers['x-a2a-extensions']) || '').includes(A2A_X402_URI)) res.setHeader('x-a2a-extensions', A2A_X402_URI);
    let saida;
    try { saida = await leituraA2a().tratar({ m, text, contextId: contextoPago }); } catch { return error(rpc.id, -32603, 'Internal error'); }
    if (saida.erro) return error(rpc.id, saida.erro[0], saida.erro[1]);
    return send(200, { jsonrpc: '2.0', id: rpc.id, result: saida.result });
  }
  const result = answer(text, topic);
  const contextId = m.contextId || `orum-a2a-v1:${result.topic}:${thread}`;
  send(200, { jsonrpc: '2.0', id: rpc.id, result: {
    kind: 'message', role: 'agent', messageId: digest(contextId + '\n' + m.messageId + '\n' + text), contextId,
    parts: [{ kind: 'text', text: result.text }],
    metadata: { outcome: result.outcome, evidence: result.evidence, interpretation: result.interpretation === true,
      continuity: 'client-carried topic only; no server transcript or identity verification',
      retention: 'no application transcript storage', side_effects: false,
      ...(result.comparison ? { comparison: result.comparison } : {}),
      inference: result.comparison ? 'deterministic text comparison; no factual verification' : 'deterministic public-capsule retrieval' }
  } });
};
module.exports.definirLeitura = (impl) => { leituraImpl = impl; }; // so para verificadores
