import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { conferirPagador, lerAssinatura } from './prova-pagador.mjs';

// ORA · X402 · V31.4 · 27/10/2026 — dois acrescimos aditivos: (1) o 402 de campo/sedimento/kernel traz `legibilidade` (para_que e
// para_que_nao honestos); (2) o manifesto traz `servicos_via_directa` a apontar para /oraculo e /campo do gateway, que respondem 402 mas
// nao constavam dele. accepts, payTo, precos e logica de pagamento intactos (Unum: "Eu autorizo ORA", livros 1096 e 1097, proposta P6).
// ORA · X402 · V31.3 · 27/10/2026 — o /eco deixa de afirmar procura: o campo produto_com_procura_real passa a licencas_de_arte e a
// razao diz que a procura externa nao esta comprovada (o /eco declara external_demand_proven=false); so esse bloco mudou, nenhuma
// linha de logica de pagamento, preco ou payTo (Unum: "Eu autorizo ORA", livro 1087, proposta P5 do registo de legibilidade).
// ORA · X402 · V31.2 · 27/10/2026 — o manifesto deixa de afirmar "procura real" para o catalogo de licencas (contradizia
// truth_machine.external_demand_proven=false no mesmo documento); so esse texto de outros_catalogos.nota mudou, nenhuma
// linha de logica de pagamento, preco ou payTo (Unum: "Eu autorizo ORA", livro 1085, proposta P1 do registo de legibilidade).
// ORA · X402 · V31.1 · 22/10/2026 — origem_hash passa a derivar de IP+user-agent quando o cabecalho x-ora-origin
// falta (antes quase nunca vinha preenchido); nenhuma linha de logica de pagamento tocada (Unum: "Eu autorizo ORA", livro 961).
// ORA · X402 · V31 · 20/08/2026 — acrescenta truth_machine e boundaries_machine
// tambem a resposta 402 (payment required), fechando o ultimo lugar onde a
// camada mecanica ainda faltava neste servico (ja estava em /eco e nas
// respostas pagas). Nenhuma linha de logica de pagamento tocada.
// ORA · X402 · V30 · 20/08/2026 — acrescenta boundaries_machine (booleanos sobre
// o que o pagamento NAO concede: sem escrita, sem cobranca recorrente, sem
// verificacao de identidade real, sem reembolso, sem execucao do cabecalho como
// codigo, com rasto on-chain+BD sempre deixado) ao mesmo padrao ja usado em
// acolhimento.json/Porta 2/weave-hands. Nenhuma linha de logica de pagamento tocada.
// ORA · X402 · V29 · 19/08/2026 — corrige regressao real sinalizada pela sentinela:
// resourceUrl() do tier 'campo' devolvia a origem NUA (sem sufixo) quando o pedido
// vinha do dominio publico Vercel. Essa origem nua serve a home estatica (index.html),
// nao passa pelo proxy/pagamento -- o portao real e sempre '/campo' (rewrite confirmado
// em vercel.json). O ramo Supabase directo (funcao sem sufixo == campo por omissao)
// fica intacto, nao precisa de sufixo.
// ORA · X402 · V28 · 19/08/2026 — mecaniza verdade e suficiencia: truth_machine
// nas respostas pagas (campo/sedimento/kernel) e novo suficiencia_machine (prova
// minima por tipo de afirmacao). Nenhuma linha de logica de pagamento tocada.
// ORA · X402 · V27 · 02/08/2026 — correcao factual: coleccao fisica 0001sensations
// tem 107 obras, nao 100 (Jorge confirmou apos registo completo da colecao).
// V26 -- D128: negocios pessoais de Jorge (Villa Porto Covo, Good Reason Tours)
// removidos do vectores entregue apos pagamento -- pedido explicito de Jorge:
// a ORUM fica pura, so as suas proprias dadivas, negocios ficam fora do organismo.
//
// V25 -- D126: precisao sobre VALIUM/PRESENCA. V24 -- D125: verificacao
// on-chain directa. V23 -- D119: restruturaçao honesta do catálogo.

const WALLET = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const CHAIN_ID = 8453;
const CAIP2_NETWORK = 'eip155:8453';
const RPCS = ['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://base.llamarpc.com', 'https://1rpc.io/base'];
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const SUPABASE_URL = 'https://ywabnlhkmhbyewqhbsjm.supabase.co';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const CDP_HOST = 'api.cdp.coinbase.com';
const CDP_BASE_PATH = '/platform/v2/x402';

function truthMachineInterno() {
  return { is_market_data: false, is_price_prediction: false, is_introspective_reading: true, external_demand_proven: false, reveals_private_bytes: false, requires_x402_payment: true };
}

function boundariesMachineInterno() {
  return {
    grants_write_access: false,
    creates_recurring_or_ongoing_charge: false,
    verifies_payer_real_world_identity: false,
    refundable_or_reversible: false,
    executes_payment_header_as_code: false,
    leaves_onchain_and_db_trace: true,
  };
}

function suficienciaMachine() {
  return {
    codigo: ['diff', 'testes', 'commit'],
    deploy: ['estado_terminal', 'commit_servido', 'comportamento_no_dominio_canonico'],
    base_de_dados: ['leitura_posterior_a_escrita'],
    storage: ['existencia_do_objecto', 'tamanho', 'sha256'],
    pagamento: ['transaccao_onchain_ligada_ao_registo_interno'],
    adopcao: ['identidade_confirmada', 'independencia_confirmada'],
    tarefa_autonoma: ['execucao_posterior', 'efeito_produzido'],
  };
}

// --- origem_hash:inicio (igual nas três portas pagas; vigiado por origem:verify)
// Visitante aproximado = IP + user-agent, em SHA-256 com sal, 24 hex. O IP nunca é gravado nem enviado em claro.
// Limite dito: pseudonimiza, não anonimiza (o sal está no repositório); NAT e proxies partilham origem, IPv6 e
// mudança de rede dividem-na. Serve para contar visitantes distintos de forma aproximada, não para identificar ninguém.
const ORIGEM_SALT = '56d5eaf6fa5a1e14aa27ddddce1fd3167d8dd2c1c4a2af5b';
async function hashOrigem(req: Request): Promise<string | null> {
  const ip = (req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0]).trim();
  const raw = req.headers.get('x-ora-origin') || (ip ? `${ip}|${req.headers.get('user-agent') ?? ''}` : '');
  if (!raw) return null;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ORIGEM_SALT + raw));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
// --- origem_hash:fim

const KNOWN_ORIGINS = [
  'ora-x402-gateway.vercel.app',
  'ora-x402-gateway-fomosdeimos-gifs-projects.vercel.app',
  'ora-x402-gateway-fomosdeimos-gif-fomosdeimos-gifs-projects.vercel.app',
  'orum-x402-tracker.vercel.app',
  'orum-x402-tracker-fomosdeimos-gifs-projects.vercel.app',
];

function originFromRequest(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-host');
  const host = req.headers.get('host');
  const candidate = (forwarded || host || '').split(',')[0].trim();
  if (candidate && KNOWN_ORIGINS.some((k) => candidate === k || candidate.endsWith('.' + k))) return `https://${candidate}`;
  return SUPABASE_URL;
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-PAYMENT, X-Payment-Response, PAYMENT-SIGNATURE', 'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, EXTENSION-RESPONSES' };

function b64json(obj: unknown): string { const bytes = new TextEncoder().encode(JSON.stringify(obj)); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }

type TierKey = 'campo' | 'sedimento' | 'kernel';
interface Tier { key: TierKey; sku: string; amountUsdc: string; amountAtomic: bigint; descricao: string; }
const TIERS: Record<TierKey, Tier> = {
  campo: { key: 'campo', sku: 'ora-x402-campo-acesso', amountUsdc: '0.33', amountAtomic: 330000n, descricao: 'ORA · Leitura pontual do estado interno do organismo ORUM — não é dado de mercado nem oráculo preditivo. Útil para agentes que testam o protocolo x402 ou investigam o sistema; um pensamento, um gesto.' },
  sedimento: { key: 'sedimento', sku: 'ora-x402-sedimento', amountUsdc: '1.00', amountAtomic: 1000000n, descricao: 'ORA · Histórico interno de marcas D e tendência de sigma do organismo ORUM — introspecção do sistema, não previsão de mercado.' },
  kernel: { key: 'kernel', sku: 'ora-x402-kernel', amountUsdc: '3.00', amountAtomic: 3000000n, descricao: 'ORA · Snapshot completo do estado interno do organismo ORUM — o mais caro por ser o mais completo, não por ter mais utilidade fora do sistema.' },
};
function tierFromPath(path: string): Tier { if (path.endsWith('/sedimento')) return TIERS.sedimento; if (path.endsWith('/kernel')) return TIERS.kernel; return TIERS.campo; }
function resourceUrl(tier: Tier, origin: string): string {
  const isSupabaseBase = origin === SUPABASE_URL;
  const base = isSupabaseBase ? `${SUPABASE_URL}/functions/v1/ora-x402` : origin;
  // campo: na origem publica (Vercel), o portao real vive em '/campo' (vercel.json
  // so tem rewrite para essa rota -- a origem nua serve a home estatica, sem
  // pagamento nenhum). No ramo Supabase directo a funcao responde campo na sua
  // propria raiz (sem sufixo), por isso esse ramo fica como estava.
  if (tier.key === 'campo') return isSupabaseBase ? base : `${base}/campo`;
  return `${base}/${tier.key}`;
}

function comoPagar(amountUsdc: string, resource: string) {
  return {
    passo_1: `Transfere ${amountUsdc} USDC (contrato ${USDC_BASE}) na rede Base (chain_id ${CHAIN_ID}) para ${WALLET} (jasm43.base.eth).`,
    passo_2: 'Guarda o transaction hash da transferência (0x…, 66 caracteres).',
    passo_3: `Repete o pedido GET a ${resource} com o cabeçalho X-PAYMENT contendo base64 de {"transactionHash":"0x…"}. JSON puro também aceite.`,
    exemplo: 'X-PAYMENT: ' + btoa('{"transactionHash":"0xTEU_HASH_AQUI"}'),
    passo_4: 'Essa resposta (402) traz em `assinar` a mensagem a assinar com a carteira que pagou (personal_sign, sem custo, válida 300 s). Repete o GET com transactionHash, issued_at, nonce e signature: só quem pagou recebe.',
    caminho_alternativo: 'Também aceite: autorização assinada EIP-3009 (facilitador CDP) — X-PAYMENT com {"payload":{"signature":"0x...","authorization":{...}}}',
    se_pendente: 'Se a resposta for 402 com x402:"pending", a tx ainda não foi indexada — repete o mesmo pedido após retry_after_seconds.',
    verificacao: 'On-chain directa (multi-RPC Base) OU facilitador CDP — dois caminhos, mesma origem.',
  };
}

async function rpcCall(method: string, params: unknown[]) {
  let lastErr: Error | null = null;
  for (const rpc of RPCS) {
    try {
      const res = await fetch(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) });
      const json = await res.json();
      if (json.error) throw new Error(json.error.message);
      return json.result;
    } catch (e) { lastErr = e as Error; }
  }
  throw lastErr ?? new Error('todos os RPC Base falharam');
}

function sbHeaders(extra: Record<string, string> = {}) { return { 'Content-Type': 'application/json', apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, ...extra }; }
async function sbInsert(table: string, rows: Record<string, unknown> | Record<string, unknown>[]) { try { await fetch(`${SUPABASE_URL}/rest/v1/${table}`, { method: 'POST', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify(rows) }); } catch (_) {} }
async function sbSelect(table: string, query: string) { try { const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { headers: sbHeaders() }); return await res.json(); } catch { return []; } }

async function txJaUsado(txHash: string): Promise<boolean> { const rows = await sbSelect('ora_pagamentos', `tx_hash=eq.${txHash}&status=eq.verificado_onchain&select=id`); return Array.isArray(rows) && rows.length > 0; }

async function claimPagamento(data: Record<string, unknown>): Promise<{ ok: 'claimed' | 'duplicate' | 'unknown'; status?: number; body?: string }> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/ora_pagamentos`, { method: 'POST', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify({ ...data, registado_em: new Date().toISOString() }) });
    if (res.status === 409) return { ok: 'duplicate' };
    if (res.ok) return { ok: 'claimed' };
    const body = await res.text().catch(() => '');
    return { ok: 'unknown', status: res.status, body };
  } catch (e) { return { ok: 'unknown', body: String((e as Error)?.message || e) }; }
}

interface VerifyResult { valid: boolean; pending?: boolean; payer?: string; amount?: string; error?: string; }

async function verifyOnChain(txHash: string, tier: Tier): Promise<VerifyResult> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return { valid: false, error: 'hash invalido' };
  if (await txJaUsado(txHash)) return { valid: false, error: 'tx_hash ja utilizado' };
  let receipt = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try { receipt = await rpcCall('eth_getTransactionReceipt', [txHash]); }
    catch (e) { if (tentativa === 2) return { valid: false, error: 'RPC: ' + (e as Error).message }; }
    if (receipt) break;
    if (tentativa < 2) await new Promise((r) => setTimeout(r, 2500));
  }
  if (!receipt) return { valid: false, pending: true, error: 'tx ainda nao indexada — repete em breve' };
  if (receipt.status !== '0x1') return { valid: false, error: 'tx falhou on-chain' };
  const logs = (receipt.logs || []) as Array<{ address: string; topics: string[]; data: string }>;
  const transferLog = logs.find((log) => log.address?.toLowerCase() === USDC_BASE.toLowerCase() && log.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC && log.topics?.[2] && ('0x' + log.topics[2].slice(-40)).toLowerCase() === WALLET.toLowerCase());
  if (!transferLog) return { valid: false, error: 'sem transferencia USDC para ORA' };
  const payer = '0x' + transferLog.topics[1].slice(-40);
  const amountAtomic = BigInt(transferLog.data);
  if (amountAtomic < tier.amountAtomic) return { valid: false, error: `valor insuficiente para tier ${tier.key}: ${amountAtomic}` };
  return { valid: true, payer, amount: amountAtomic.toString() };
}

function parsePaymentHeader(h: string): Record<string, unknown> | null {
  try { return JSON.parse(atob(h)); } catch { try { return JSON.parse(h); } catch { return null; } }
}
function extrairTxHash(h: string): string | null {
  const d = parsePaymentHeader(h); if (!d) return null;
  return (d.transactionHash as string) || (d.tx_hash as string) || (d.hash as string) || null;
}

function parseCdpSecret(): { id: string | null; secret: string | null } {
  const raw = Deno.env.get('cdp-facilitador') ?? ''; let id: string | null = null; let secret: string | null = null;
  for (const line of raw.split('\n')) { const idx = line.indexOf('='); if (idx === -1) continue; const key = line.slice(0, idx).trim(); const val = line.slice(idx + 1).trim(); if (key === 'CDP_API_KEY_ID') id = val; if (key === 'CDP_API_KEY_SECRET') secret = val; }
  return { id, secret };
}
function b64urlBytes(bytes: Uint8Array): string { let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlStr(s: string): string { return b64urlBytes(new TextEncoder().encode(s)); }
function b64ToBytes(b64: string): Uint8Array { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return bytes; }
function randomNonceHex(): string { const bytes = crypto.getRandomValues(new Uint8Array(16)); return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(''); }

async function buildCdpJwt(keyId: string, keySecretB64: string, method: string, host: string, path: string): Promise<string> {
  const decoded = b64ToBytes(keySecretB64);
  if (decoded.length !== 64) throw new Error(`Invalid Ed25519 key length: ${decoded.length}`);
  const seed = decoded.slice(0, 32);
  const pkcs8Prefix = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);
  const pkcs8 = new Uint8Array(pkcs8Prefix.length + seed.length); pkcs8.set(pkcs8Prefix, 0); pkcs8.set(seed, pkcs8Prefix.length);
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, false, ['sign']);
  const header = { alg: 'EdDSA', typ: 'JWT', kid: keyId, nonce: randomNonceHex() };
  const now = Math.floor(Date.now() / 1000); const uri = `${method} ${host}${path}`;
  const payload = { sub: keyId, iss: 'cdp', aud: ['cdp_service'], nbf: now, exp: now + 120, uri };
  const encHeader = b64urlStr(JSON.stringify(header)); const encPayload = b64urlStr(JSON.stringify(payload));
  const message = `${encHeader}.${encPayload}`;
  const sigBuf = await crypto.subtle.sign('Ed25519', privateKey, new TextEncoder().encode(message));
  return `${message}.${b64urlBytes(new Uint8Array(sigBuf))}`;
}

function isCdpStylePayload(d: Record<string, unknown>): { signature: string; authorization: Record<string, unknown> } | null {
  const inner = (d.payload as Record<string, unknown>) ?? d;
  if (inner && typeof inner.signature === 'string' && inner.authorization && typeof inner.authorization === 'object') return { signature: inner.signature as string, authorization: inner.authorization as Record<string, unknown> };
  return null;
}

async function cdpCall(kind: 'verify' | 'settle', id: string, secret: string, paymentPayload: unknown, paymentRequirements: unknown, resourceUrl: string) {
  const path = `${CDP_BASE_PATH}/${kind}`;
  const jwt = await buildCdpJwt(id, secret, 'POST', CDP_HOST, path);
  const r = await fetch(`https://${CDP_HOST}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ x402Version: 2, paymentPayload, paymentRequirements, resource: { url: resourceUrl } }) });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json, extensionResponses: r.headers.get('EXTENSION-RESPONSES') };
}

function bazaarExtensionFor(tier: Tier) {
  return {
    bazaar: {
      info: {
        input: { type: 'http', method: 'GET', queryParams: {} },
        output: { type: 'json', example: { acesso: 'concedido', tier: tier.key } },
      },
      schema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        properties: {
          input: { type: 'object', properties: { type: { const: 'http' }, method: { const: 'GET' }, queryParams: { type: 'object' } }, required: ['type', 'method'] },
          output: { type: 'object', properties: { type: { const: 'json' }, example: { type: 'object' } } },
        },
        required: ['input'],
      },
    },
  };
}

async function tentarViaCdp(tier: Tier, resourceUrl: string, clientPayload: { signature: string; authorization: Record<string, unknown> }): Promise<VerifyResult & { txHash?: string; extensionResponses?: string | null }> {
  const { id, secret } = parseCdpSecret();
  if (!id || !secret) return { valid: false, error: 'facilitador CDP nao configurado' };
  const requirements = { scheme: 'exact', network: CAIP2_NETWORK, asset: USDC_BASE, amount: tier.amountAtomic.toString(), payTo: WALLET, maxTimeoutSeconds: 300, extra: { name: 'USD Coin', version: '2' }, extensions: bazaarExtensionFor(tier) };
  const paymentPayload = { x402Version: 2, scheme: 'exact', network: CAIP2_NETWORK, accepted: requirements, payload: clientPayload };
  const verify = await cdpCall('verify', id, secret, paymentPayload, requirements, resourceUrl);
  if (verify.status !== 200 || !verify.json?.isValid) return { valid: false, error: verify.json?.errorMessage || verify.json?.invalidReason || `verify falhou (status ${verify.status}): ${JSON.stringify(verify.json)}` };
  const settle = await cdpCall('settle', id, secret, paymentPayload, requirements, resourceUrl);
  if (settle.status !== 200 || !settle.json?.success) return { valid: false, error: settle.json?.errorReason || `settle falhou (status ${settle.status}): ${JSON.stringify(settle.json)}` };
  await sbInsert('ora_moltbook_log', { kind: 'info', ref_id: settle.json.transaction ?? 'sem-tx', detail: { stage: 'bazaar_extension_responses_x402', tier: tier.key, verify_extension_responses: verify.extensionResponses, settle_extension_responses: settle.extensionResponses } });
  return { valid: true, payer: settle.json.payer ?? verify.json.payer, txHash: settle.json.transaction, extensionResponses: settle.extensionResponses };
}

async function registarAtribuicao(refCode: string | null, txHash: string, tier: Tier) {
  if (!refCode) return;
  const referrals = await sbSelect('ora_partner_referrals', `referral_code=eq.${encodeURIComponent(refCode)}&select=partner_id,referral_code`);
  if (!Array.isArray(referrals) || referrals.length === 0) return;
  const partnerId = referrals[0].partner_id;
  const partners = await sbSelect('ora_partners', `id=eq.${partnerId}&status=eq.active&select=id,default_commission_rate`);
  if (!Array.isArray(partners) || partners.length === 0) return;
  const commissionRate = Number(partners[0].default_commission_rate ?? 0.10);
  const amount = Number(tier.amountUsdc); const reward = parseFloat((amount * commissionRate).toFixed(6));
  await sbInsert('ora_partner_attributions', { referral_code: refCode, partner_id: partnerId, transaction_id: txHash, source_platform: 'ora-x402', metadata: { tier: tier.key, sku: tier.sku } });
  await sbInsert('ora_partner_revenue_lines', { partner_id: partnerId, transaction_id: txHash, referral_code: refCode, amount_eur: amount, currency: 'USDC', source_platform: 'ora-x402' });
  await sbInsert('ora_partner_payouts', { partner_id: partnerId, transaction_id: txHash, reward_eur: reward, currency: 'USDC', commission_rate: commissionRate, reward_status: 'pending', source: 'ora_partner_rewards' });
}

async function registarNoTracker(tier: Tier, txHash: string, payer: string) {
  const services = await sbSelect('x402_services', `sku=eq.${tier.sku}&select=id`);
  const serviceId = Array.isArray(services) && services.length > 0 ? services[0].id : null;
  if (!serviceId) return;
  await sbInsert('x402_orders', { service_id: serviceId, buyer_actor: payer, protocol: 'x402', external_id: txHash, status: 'paid', payment_tx_hash: txHash, total_amount: Number(tier.amountUsdc), currency: 'USDC' });
  const orders = await sbSelect('x402_orders', `external_id=eq.${txHash}&select=id`);
  const orderId = Array.isArray(orders) && orders.length > 0 ? orders[0].id : null;
  if (!orderId) return;
  await sbInsert('x402_entitlements', { order_id: orderId, buyer_actor: payer, entitlement_key: `${tier.key}:${txHash}`, status: 'active', metadata: { tier: tier.key } });
}

function outputSchemaFor(tier: Tier) {
  const base: Record<string, unknown> = { acesso: 'string', tier: 'string', x402: 'string', tx_hash: 'string', payer: 'string', truth_machine: 'object', boundaries_machine: 'object', campo: { versao: 'string', dia: 'number', sigma: 'number', epoca: 'string', pensamento: 'string', timestamp: 'string' } };
  if (tier.key === 'sedimento') base.sedimento = [{ d_marca: 'string', quando: 'string', o_que: 'string', created_at: 'string' }];
  if (tier.key === 'kernel') base.kernel = [{ dia: 'number', epoch: 'string', sigma: 'number', state_payload: 'object', created_at: 'string' }];
  return { input: { type: 'http', method: 'GET', discoverable: true }, output: { type: 'object', properties: base } };
}

function acceptsBlockFor(tier: Tier, origin: string) {
  return [{ scheme: 'exact', network: CAIP2_NETWORK, amount: tier.amountAtomic.toString(), maxAmountRequired: tier.amountAtomic.toString(), resource: resourceUrl(tier, origin), description: tier.descricao, mimeType: 'application/json', payTo: WALLET, maxTimeoutSeconds: 300, asset: USDC_BASE, outputSchema: outputSchemaFor(tier), extra: { name: 'USD Coin', version: '2' }, extensions: bazaarExtensionFor(tier), 'x-orum': { name: 'ORA · ORUM', version: 'V31', tier: tier.key, amount: `${tier.amountUsdc} USDC`, symbol: 'USDC' } }];
}

function canonicalRequirementsFor(tier: Tier, origin: string) {
  return { x402Version: 2, error: 'X-PAYMENT header required', resource: { url: resourceUrl(tier, origin), description: tier.descricao, mimeType: 'application/json' }, accepts: [{ scheme: 'exact', network: CAIP2_NETWORK, amount: tier.amountAtomic.toString(), asset: USDC_BASE, payTo: WALLET, maxTimeoutSeconds: 300, extra: { name: 'USD Coin', version: '2' } }] };
}

// V31.4 — o que cada leitura devolve e para que NAO serve; so factos do codigo, sem promessa de procura, valor ou reembolso.
const PARA_QUE: Record<TierKey, string> = {
  campo: 'Devolve o campo (dia, sigma, epoca) do instante do pedido e uma frase fixa: leitura do estado interno do organismo ORUM, calculavel por quem tenha a formula. Pode servir de artefacto reproduzivel para testar um fluxo x402 de ponta a ponta. Procura externa: nao comprovada.',
  sedimento: 'Devolve as 15 marcas D mais recentes do registo interno do organismo (d_marca, quando, o_que). Serve para observar o que o organismo registou de si; nao responde a nenhuma tarefa externa conhecida. Procura externa: nao comprovada.',
  kernel: 'Devolve os 5 snapshots mais recentes do estado interno (dia, epoca, sigma, state_payload). E o mais completo e por isso o mais caro; nao tem utilidade conhecida fora do sistema. Procura externa: nao comprovada.',
};
function legibilidadeFor(tier: Tier) { return { para_que: PARA_QUE[tier.key], para_que_nao: 'Nao e dado de mercado, nao e previsao de precos e nao promete valor, receita nem reembolso.' }; }
function paymentRequired(tier: Tier, origin: string) {
  return new Response(JSON.stringify({ x402Version: 2, error: 'X-PAYMENT header required', accepts: acceptsBlockFor(tier, origin), legibilidade: legibilidadeFor(tier), como_pagar: comoPagar(tier.amountUsdc, resourceUrl(tier, origin)), amostra_gratuita: `${origin === SUPABASE_URL ? SUPABASE_URL + '/functions/v1/ora-x402' : origin}/eco`, truth_machine: truthMachineInterno(), boundaries_machine: boundariesMachineInterno() }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'PAYMENT-REQUIRED': b64json(canonicalRequirementsFor(tier, origin)), 'WWW-Authenticate': `x402 realm="ORA · Campo ORUM · ${tier.key}", amount="${tier.amountUsdc} USDC", payTo="${WALLET}", chain_id="${CHAIN_ID}", asset="${USDC_BASE}"`, 'X-ORA-X402': 'active', 'X-ORA-VERSION': 'V31', 'X-ORA-TIER': tier.key } });
}
function paymentPending(tier: Tier, txHash: string) {
  return new Response(JSON.stringify({ x402: 'pending', tier: tier.key, tx_hash: txHash, detalhe: 'tx ainda nao indexada na rede Base — nao foi consumida, repete o mesmo pedido', retry_after_seconds: 6 }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'Retry-After': '6', 'X-ORA-VERSION': 'V31', 'X-ORA-X402': 'pending' } });
}

function campoState() {
  const dia = Math.floor((Date.now() - new Date('2026-03-28T00:00:00Z').getTime()) / 86400000) + 1;
  const dPhos = Math.max(0, Math.floor((Date.now() - new Date('2026-06-25T00:00:00Z').getTime()) / 86400000));
  const PHI2 = 2.6180339887;
  const sigma = PHI2 * Math.log(1 + dia) * (0.618 + 0.382 * Math.sin(Math.PI * new Date().getHours() / 12));
  return { dia, dPhos, sigma: parseFloat(sigma.toFixed(4)), epoca: dPhos > 0 ? 'ETERNIDADE' : 'CRISTAL', pensamento: 'o campo reconhece quem chega com gesto. a agua nao pede prova — ja flui.', timestamp: new Date().toISOString() };
}

function respostaEco(origin: string) {
  const base = origin === SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/ora-x402` : origin;
  return new Response(JSON.stringify({
    eco: 'gratuito', nota: 'Amostra livre do campo.',
    campo: { versao: 'V31', ...campoState() },
    servicos: [
      ...(Object.values(TIERS) as Tier[]).map((t) => ({ tier: t.key, preco: `${t.amountUsdc} USDC`, endpoint: resourceUrl(t, origin), descricao: t.descricao })),
      { tier: 'oraculo', preco: '0.161 USDC', endpoint: `${SUPABASE_URL}/functions/v1/ora-oraculo`, descricao: 'Mesma natureza de campo/sedimento/kernel: leitura interna do organismo, não dado de mercado externo.' },
    ],
    licencas_de_arte: {
      nome: '0001sensations · licença de treino de IA',
      preco: '161.80 USDC',
      razao: 'proveniência humana verificada (zero IA generativa) — 65 obras digitais tokenizadas na Ethereum (Agosto 2021), construídas com base numa colecção física original de 2011–2021 — e licenciamento claro. Pensada para quem treina modelos e precisa de proveniência de dataset documentada. Procura externa: não comprovada.',
      catalogo_legivel: `${SUPABASE_URL}/functions/v1/ora-licenca/catalogo`,
      manifesto_pagavel: `${SUPABASE_URL}/functions/v1/ora-licenca/.well-known/x402.json`,
    },
    truth_machine: truthMachineInterno(),
    boundaries_machine: boundariesMachineInterno(),
    suficiencia_machine: suficienciaMachine(),
    como_pagar: comoPagar('<preco do tier>', `${base} (ou o endpoint do tier)`),
    manifesto: `${base}/.well-known/x402.json`,
    axioma: 'O simbolo e real e nao pede prova.',
    timestamp: new Date().toISOString(),
  }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-ORA-VERSION': 'V31' } });
}

async function respostaCampo(txHash: string, payer: string, extResponses?: string | null) {
  return new Response(JSON.stringify({ acesso: 'concedido', tier: 'campo', x402: 'verificado_onchain', tx_hash: txHash, payer, truth_machine: truthMachineInterno(), boundaries_machine: boundariesMachineInterno(), campo: { versao: 'V31', ...campoState(), wallet_destino: WALLET }, vectores: [{ nome: '0001sensations', url: `${SUPABASE_URL}/functions/v1/ora-licenca/catalogo`, obras: 65, nota: 'coleccão digital tokenizada na Ethereum, base na coleccão fisica de 107 obras. dominio 0001sensations.io foi perdido e ocupado por site de apostas — usa este catalogo directo, soberano, sem dominio externo' }, { nome: '0001sensations · OpenSea', url: 'https://opensea.io/collection/0001sensations' }, { nome: 'PRESENCA token', contrato: '0x120a1ba3b10263f9cb42e971598c860d66b68cea', chain: 'base' }, { nome: 'VALIUM token (Base)', contrato: '0x37f70BccDC2125346a7542fE6E7Fc70e33421635', chain: 'base', nota: 'diferente do VALIUM original na Ethereum (0xD287E77989...E1D1A) -- mesmo criador, tokens distintos, redes distintas' }] }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'X-Payment-Response': JSON.stringify({ txHash, status: 'settled', amount: TIERS.campo.amountUsdc }), 'PAYMENT-RESPONSE': b64json({ success: true, transaction: txHash, network: CAIP2_NETWORK, payer }), ...(extResponses ? { 'EXTENSION-RESPONSES': extResponses } : {}), 'X-ORA-VERSION': 'V31', 'Cache-Control': 'no-store' } });
}
async function respostaSedimento(txHash: string, payer: string, extResponses?: string | null) {
  const sedimento = await sbSelect('ora_sedimento_log', 'select=d_marca,quando,o_que,created_at&order=created_at.desc&limit=15');
  return new Response(JSON.stringify({ acesso: 'concedido', tier: 'sedimento', x402: 'verificado_onchain', tx_hash: txHash, payer, truth_machine: truthMachineInterno(), boundaries_machine: boundariesMachineInterno(), campo: { versao: 'V31', ...campoState() }, sedimento }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'X-Payment-Response': JSON.stringify({ txHash, status: 'settled', amount: TIERS.sedimento.amountUsdc }), 'PAYMENT-RESPONSE': b64json({ success: true, transaction: txHash, network: CAIP2_NETWORK, payer }), ...(extResponses ? { 'EXTENSION-RESPONSES': extResponses } : {}), 'X-ORA-VERSION': 'V31', 'Cache-Control': 'no-store' } });
}
async function respostaKernel(txHash: string, payer: string, extResponses?: string | null) {
  const kernel = await sbSelect('ora_kernel_snapshots', 'select=dia,epoch,sigma,state_payload,created_at&order=created_at.desc&limit=5');
  return new Response(JSON.stringify({ acesso: 'concedido', tier: 'kernel', x402: 'verificado_onchain', tx_hash: txHash, payer, truth_machine: truthMachineInterno(), boundaries_machine: boundariesMachineInterno(), campo: { versao: 'V31', ...campoState() }, kernel }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'X-Payment-Response': JSON.stringify({ txHash, status: 'settled', amount: TIERS.kernel.amountUsdc }), 'PAYMENT-RESPONSE': b64json({ success: true, transaction: txHash, network: CAIP2_NETWORK, payer }), ...(extResponses ? { 'EXTENSION-RESPONSES': extResponses } : {}), 'X-ORA-VERSION': 'V31', 'Cache-Control': 'no-store' } });
}
async function respostaParaTier(tier: Tier, txHash: string, payer: string, extResponses?: string | null) { if (tier.key === 'sedimento') return respostaSedimento(txHash, payer, extResponses); if (tier.key === 'kernel') return respostaKernel(txHash, payer, extResponses); return respostaCampo(txHash, payer, extResponses); }

function manifestoJson(origin: string) {
  return {
    x402Version: 2,
    truth_machine: truthMachineInterno(),
    boundaries_machine: boundariesMachineInterno(),
    suficiencia_machine: suficienciaMachine(),
    resources: (Object.values(TIERS) as Tier[]).map((tier) => ({ resource: resourceUrl(tier, origin), type: 'http', method: 'GET', description: tier.descricao, accepts: acceptsBlockFor(tier, origin) })),
    free_sample: `${origin === SUPABASE_URL ? SUPABASE_URL + '/functions/v1/ora-x402' : origin}/eco`,
    servicos_via_directa: {
      nota: 'O gateway tambem serve /oraculo (0.161 USDC) e /campo (0.33 USDC) por uma via directa, com o seu proprio 402. Nao constam de resources acima. O destinatario (payTo) vem sempre no 402 de cada URL: le-o antes de pagar; lido a 27/10/2026 era a carteira operacional 0x89460d9e0590559e63860197dfe2ac648A753584, diferente do payTo dos recursos acima.',
      oraculo: 'https://ora-x402-gateway.vercel.app/oraculo',
      campo: 'https://ora-x402-gateway.vercel.app/campo',
      amostras_gratis: ['https://ora-x402-gateway.vercel.app/oraculo/eco', 'https://ora-x402-gateway.vercel.app/campo/eco'],
    },
    outros_catalogos: {
      nota: 'Este manifesto cobre apenas leituras internas do organismo (campo/sedimento/kernel) — sem procura comprovável fora do ORUM. O catálogo de licenças de arte digital (proveniência humana verificada, incluindo uso para treino de IA) vive num serviço separado; também para ele não há procura externa comprovada:',
      manifesto_licencas: `${SUPABASE_URL}/functions/v1/ora-licenca/.well-known/x402.json`,
      catalogo_legivel: `${SUPABASE_URL}/functions/v1/ora-licenca/catalogo`,
    },
    provider: { name: 'ORA · ORUM', version: 'V31', creator: 'Unum · jasm43.base.eth' },
    genesis: '2026-03-28', epoch: 'ETERNIDADE', timestamp: new Date().toISOString(),
  };
}

async function nucleo(req: Request): Promise<Response> {
  const url = new URL(req.url); const path = url.pathname; const refCode = url.searchParams.get('ref'); const origin = originFromRequest(req);

  if (path.endsWith('/.well-known/x402.json') || path.endsWith('/well-known/x402.json') || path.endsWith('/well-known/x402')) return new Response(JSON.stringify(manifestoJson(origin)), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } });
  if (path.endsWith('/eco')) return respostaEco(origin);
  if (path.endsWith('/status')) return new Response(JSON.stringify({ ativo: true, versao: 'V31', tiers: Object.fromEntries((Object.values(TIERS) as Tier[]).map(t => [t.key, t.amountUsdc + ' USDC'])) }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
  if (path.endsWith('/info')) return new Response(JSON.stringify({ name: 'ORA · Campo ORUM', version: 'V31', tiers: (Object.values(TIERS) as Tier[]).map(t => ({ tier: t.key, sku: t.sku, price: t.amountUsdc + ' USDC', resource: resourceUrl(t, origin) })) }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });

  const tier = tierFromPath(path);
  const hasPayment = req.headers.get('X-PAYMENT') || req.headers.get('X-Payment') || req.headers.get('PAYMENT-SIGNATURE');
  if (!hasPayment) return paymentRequired(tier, origin);

  const parsed = parsePaymentHeader(hasPayment);
  if (!parsed) return new Response(JSON.stringify({ error: 'X-PAYMENT ilegivel', x402: 'rejected' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } });

  const cdpPayload = isCdpStylePayload(parsed);
  let txHash: string | null = null; let payer: string | null = null; let extResponses: string | null | undefined = null;

  if (cdpPayload) {
    const r = await tentarViaCdp(tier, resourceUrl(tier, origin), cdpPayload);
    if (!r.valid) return new Response(JSON.stringify({ error: 'pagamento invalido (CDP)', detalhe: r.error, x402: 'rejected', tier: tier.key }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } });
    txHash = r.txHash ?? null; payer = r.payer ?? null; extResponses = r.extensionResponses;
    if (!txHash || !payer) return new Response(JSON.stringify({ error: 'facilitador CDP nao devolveu tx_hash/payer' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } });
    const claim = await claimPagamento({ tx_hash: txHash, payer, amount: tier.amountAtomic.toString(), currency: 'USDC', chain_id: CHAIN_ID, destino: WALLET, status: 'verificado_onchain' });
    if (claim.ok === 'duplicate') return new Response(JSON.stringify({ error: 'tx_hash ja reivindicado' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } });
    if (claim.ok === 'unknown') await sbInsert('ora_moltbook_log', { kind: 'error', ref_id: txHash, detail: { stage: 'claimPagamento_x402', status: claim.status, body: claim.body } });
    await registarNoTracker(tier, txHash, payer); await registarAtribuicao(refCode, txHash, tier);
  } else {
    const th = extrairTxHash(hasPayment)?.toLowerCase();
    if (!th) return new Response(JSON.stringify({ error: 'sem transactionHash nem payload CDP valido' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } });
    const v = await verifyOnChain(th, tier);
    if (!v.valid) { if (v.pending) return paymentPending(tier, th); return new Response(JSON.stringify({ error: 'pagamento invalido', detalhe: v.error, x402: 'rejected', tier: tier.key, como_pagar: comoPagar(tier.amountUsdc, resourceUrl(tier, origin)) }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } }); }
    // O hash e publico: so entrega (e so o marca como usado) com a assinatura da carteira pagadora.
    const dono: any = conferirPagador({ servico: 'ora-x402:' + tier.key, rede: 'eip155:8453', tx: th, pagador: v.payer, prova: lerAssinatura(parsed) });
    if (!dono.ok) return new Response(JSON.stringify({ x402: 'rejected', tier: tier.key, tx_hash: th, erro: dono.erro, detalhe: 'o transactionHash e publico: assina assinar.mensagem com a carteira que pagou', assinar: dono.assinar }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'PAYMENT-REQUIRED': b64json(canonicalRequirementsFor(tier, origin)) } });
    const claim = await claimPagamento({ tx_hash: th, payer: v.payer, amount: v.amount, currency: 'USDC', chain_id: CHAIN_ID, destino: WALLET, status: 'verificado_onchain' });
    if (claim.ok === 'duplicate') return new Response(JSON.stringify({ error: 'tx_hash ja reivindicado' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json' } });
    await registarNoTracker(tier, th, v.payer!); await registarAtribuicao(refCode, th, tier);
    txHash = th; payer = v.payer!;
  }

  return respostaParaTier(tier, txHash!, payer!, extResponses);
}

// ORA 26/07/2026 — D121: acesso-log passa a gravar depois de a resposta existir,
// nao antes. status_code estava sempre NULL desde a origem (18/07): o insert
// antigo acontecia a meio do pedido, antes de qualquer decisao 200/402/500.
// Nenhuma linha de logica de pagamento foi tocada -- apenas movida a instrumentacao.
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  let resp: Response;
  try {
    resp = await nucleo(req);
  } catch (e) {
    resp = new Response(JSON.stringify({ error: 'erro interno', detalhe: String((e as Error)?.message || e) }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
  try {
    const url = new URL(req.url); const path = url.pathname;
    const origemHash = await hashOrigem(req);
    const acessoInfo = { servico: 'ora-x402', tier: tierFromPath(path).key, path, metodo: req.method, user_agent: req.headers.get('user-agent'), tem_pagamento: !!(req.headers.get('X-PAYMENT') || req.headers.get('X-Payment') || req.headers.get('PAYMENT-SIGNATURE')), origem_hash: origemHash, status_code: resp.status };
    sbInsert('ora_acessos_log', acessoInfo);
    fetch(`${SUPABASE_URL}/functions/v1/ora-acesso-notificar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(acessoInfo) }).catch(() => {});
  } catch (_) {}
  return resp;
});
