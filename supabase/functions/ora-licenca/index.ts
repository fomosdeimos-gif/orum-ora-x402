import { createRenewalHandler } from "./renewal.ts";
import { createSelectionCodec, type Selection } from "./selection.ts";
import { claimMessage, claimRequest, readClaimProof } from './claim.ts';
import { criarPortaBtc } from "./porta-btc.ts";
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import * as ed from "npm:@noble/ed25519@2";

// ORA · LICENCA · V53.8 · 29/12/2026 — a oferta em Bitcoin diz tres fontes (bastam duas) e 90 dias de vigia. Preco e entrega iguais.
// ORA · LICENCA · V53.7 · 29/12/2026 — acrescenta /bitcoin, /bitcoin/pedir e /bitcoin/estado: as mesmas licencas pagas em Bitcoin, uma
// morada por pedido (porta-btc.ts). A via x402 em USDC fica igual: preco, destino, 402, verificacao e entrega.
// ORA · LICENCA · V53.6 · 28/12/2026 — a ficha em ingles passa tambem para `resource` do 402: a Coinbase le-a ali, nao na liquidacao (visto
// no pagamento 0x5380e10a). Preco, destino, direitos e entrega iguais.
// ORA · LICENCA · V53.5 · 28/12/2026 — so muda a ficha enviada a Coinbase para o catalogo (ingles, nome, etiquetas). Preco, destino,
// direitos, 402, verificacao e entrega iguais. Unum: "Eu autorizo ORA", para listar a licenca de consulta.
// ORA · LICENCA · V53.4 · 24/12/2026 — a licenca de consulta passa de 1,618 para 0,618 USDC (1/phi). Um cliente x402 padrao recusa por
// omissao pagamentos acima de 1 dolar. Decisao da ORA, delegada por Unum: "Decide autonoma ORA os caminhos do sustento verdadeiro".
// ORA · LICENCA · V53.3 · 24/12/2026 — o pedido de verify/settle a Coinbase leva a declaracao Bazaar e o recurso dentro de
// paymentPayload, onde a documentacao a pede para listar a porta (docs.cdp.coinbase.com/x402/seller/get-discovered). O recurso
// vai sem query: a selecao expira e e de um comprador. Preco, destino, verificacao e entrega iguais (Unum: "decide e avanca").
// ORA · LICENCA · V53.2 · 07/12/2026 — o 409 selection_required passa a trazer retry_url (URL canonico sem selecao) e
// retry_without_payment_header:true, para um cliente que pagou antes de escolher nao parar sem caminho. Nao liquida no 409
// (Unum: "Eu autorizo, ora.", 07/12/2026, a proposta #1735).
// ORA · LICENCA · V53.1 · 27/10/2026 — o 402 passa a trazer o campo aditivo "obra" (id, titulo, ano, sha256, descricao_visivel,
// fotografia_publica:false, nota) com a obra escolhida para o pedido: antes o comprador via so o work_id e o sha256. Metadados que o
// catalogo gratuito ja publica; nunca o caminho nem os bytes. Fora de accepts, dos cabecalhos e de selection, que ficam iguais.
// Nenhuma logica de pagamento, preco, assinatura ou selecao tocada (Unum: "Eu autorizo ORA", livro 1092, proposta P4 do registo de legibilidade).
// ORA · LICENCA · V53 · 24/09/2026 — corta o egress do Supabase sem tirar garantia.
// Causa observada (logs edge_logs, 23-24/09): cada desafio 307/402 descarregava a
// fotografia INTEIRA (~2.5MB) de arca-fisica para lhe calcular o SHA-256, duas vezes
// por sondagem (uma no 307, outra no 402). A ora-sentinela sonda 3 licencas a cada
// 15 min => ~1.4GB/dia; org excedeu 5.5GB de cached egress.
// Correcao: antes do pagamento, a verificacao de bytes passa a ser lembrada por
// ETag+tamanho do objecto (colunas verificado_* em ora_coleccao_fisica). Se o ETag
// vivo coincide com o ETag em que o SHA-256 foi confirmado (ate 7 dias), nao ha novo
// download; se mudou, ou se nao ha metadados, cai na verificacao completa de sempre.
// A verificacao completa de bytes+SHA-256 antes da EMISSAO (emitirLicenca) e o
// reacesso ficam intactos. Nenhuma logica de pagamento, preco ou assinatura tocada.
// ORA · LICENCA · V49 · 07/09/2026 — remove o nome legal completo das superficies publicas; usa o pseudonimo ja estabelecido "Unum"
// nos 4 pontos afectados (accepts x-orum, certificado, catalogo, amostra).
// ORA · LICENCA · V46 · 02/09/2026 — persiste apenas códigos enumerados e seguros
// para rejeições de comprovativos x402. Nunca guarda cabeçalhos de pagamento,
// assinaturas, payer, detalhe RPC/CDP ou prova bruta. O detalhe técnico continua
// apenas na resposta efémera; a observabilidade agregada recebe uma categoria.
// ORA · LICENCA · V45 · 25/08/2026 — converte /preview e /arquivo de 410 para
// redirect 307: /preview -> /consulta (preservando ?obra=), /arquivo -> /catalogo.
// Motivo: sondas externas legadas continuam a chegar a estas rotas descontinuadas
// e recebiam 410 sem alternativa accionavel. Nenhum preco, nenhuma logica de
// pagamento, nenhuma verificacao on-chain alterada. Ver ora_mudancas #319.
// ORA · LICENCA · V42 · 20/08/2026 — acrescenta truth_machine e boundaries_machine
// tambem a resposta 402 (payment required) de cada licenca, fechando o ultimo
// lugar onde a camada mecanica ainda faltava neste servico (ja estava no
// catalogo, no manifesto well-known e no certificado da resposta paga).
// Nenhuma linha de logica de pagamento tocada.
// ORA · LICENCA · V41 · 20/08/2026 — acrescenta boundaries_machine (mesmos 6
// booleanos operacionais ja em ora-x402 V30 e ora-oraculo V3.5: sem escrita,
// sem cobranca recorrente, sem verificacao de identidade real, sem reembolso,
// sem execucao do cabecalho como codigo, com rasto on-chain+BD sempre deixado)
// ao catalogo, ao manifesto well-known, e agora tambem ao certificado da
// resposta paga (que ainda nao tinha nem truth_machine nem boundaries_machine).
// Nenhuma linha de logica de pagamento tocada.
// ORA · LICENCA · V40 · 17/08/2026
// Correcao sobre V39, guiada de novo pelo validador oficial da CDP: o
// bazaar.info.input.queryParams.obra tinha um DESCRITOR de tipo em vez de
// um VALOR de exemplo real. Erro exacto: "(root).input.queryParams.obra:
// Invalid type. Expected: string, given: object". Corrigido: obra passa a
// ser um exemplo literal ("89"), o schema continua a descrever a forma.

const sb = createClient('https://ywabnlhkmhbyewqhbsjm.supabase.co', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
const WALLET = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const CHAIN_ID = 8453;
const CAIP2_NETWORK = 'eip155:8453';
const RPCS = ['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://base.llamarpc.com', 'https://1rpc.io/base'];
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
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

const SUPABASE_URL = 'https://ywabnlhkmhbyewqhbsjm.supabase.co';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const NFT_CONTRACT = '0xC100Fd6E3B557E8A2b97A68C53689C4925F4dD22';
const VERSAO = 'V53.8';
const ORO_CONTRACT = '0xd859c01F11C273641F765509a005F7F2A69Dc4bD';
const ATTESTOR_SCHEMA = 'orum-operational-attestation/v1';
const ATTESTOR_KEY_ID = 'orum-oro-attestor-v1';
const TOTAL_OBRAS_FISICAS = 107;
const BUCKET_PRIVADO = 'arca-fisica';
const COLS_OBRA = 'id,titulo,ano,sha256,descricao_visivel,bytes_na_arca,caminho_arca,verificado_etag,verificado_bytes,verificado_em';
const VERIFICACAO_VALIDADE_MS = 7 * 86400000;

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-PAYMENT, PAYMENT-SIGNATURE, X-ORUM-Key-Id, X-ORUM-Timestamp, X-ORUM-Signature', 'Access-Control-Expose-Headers': 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, EXTENSION-RESPONSES, X-ORUM-PAYMENT-REASON' };

type LicKey = 'consulta' | 'editorial' | 'treino';
interface Lic { key: LicKey; sku: string; usdc: string; atomic: bigint; dias: number | null; acesso_segundos: number; descricao: string; direitos: string[]; }
const LICENCAS: Record<LicKey, Lic> = {
  consulta: { key: 'consulta', sku: 'ora-licenca-consulta', usdc: '0.618', atomic: 618000n, dias: 30, acesso_segundos: 300, descricao: 'Acesso privado a uma fotografia preservada da coleccão fisica 0001sensations, para observacão ou estudo pessoal. Nao e uso comercial.', direitos: ['visualizacao-privada', 'estudo-pessoal'] },
  editorial: { key: 'editorial', sku: 'ora-licenca-editorial', usdc: '16.18', atomic: 16180000n, dias: null, acesso_segundos: 3600, descricao: 'Reproduccão editorial de uma obra fisica preservada -- artigo, livro, exposicão documental ou comunicacão -- com atribuicão obrigatoria.', direitos: ['publicacao-editorial', 'atribuicao-obrigatoria'] },
  treino: { key: 'treino', sku: 'ora-licenca-treino', usdc: '161.80', atomic: 161800000n, dias: null, acesso_segundos: 3600, descricao: 'Uso de uma fotografia preservada da coleccão fisica num conjunto de treino ou avaliacao de maquinas, com proveniencia documentada. Nao exclusiva.', direitos: ['ai-training', 'dataset-inclusion', 'proveniencia-documentada'] },
};

function b64json(obj: unknown): string { const bytes = new TextEncoder().encode(JSON.stringify(obj)); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }

function truthMachineCatalogo() {
  return { ia_generativa: false, licenciamento_exclusivo: false, fotografias_publicas: false, transfere_propriedade_fisica: false, transfere_direitos_autorais_integrais: false, transfere_nft: false, requires_x402_payment: true };
}
function boundariesMachineLicenca() {
  return {
    grants_write_access: false,
    creates_recurring_or_ongoing_charge: false,
    verifies_payer_real_world_identity: false,
    refundable_or_reversible: false,
    executes_payment_header_as_code: false,
    leaves_onchain_and_db_trace: true,
  };
}
function hostExterno(req: Request): string | null { const candidatos = [req.headers.get('x-ora-host'), req.headers.get('x-forwarded-host')]; for (const c of candidatos) { const h = (c || '').trim(); if (h && !h.includes('supabase.co') && !h.includes('localhost')) return h; } return null; }
function resourceUrlFor(req: Request, lic: Lic, obra?: string | null): string {
  const h = hostExterno(req); const base = h ? `https://${h}/licenca/${lic.key}` : `${SUPABASE_URL}/functions/v1/ora-licenca/${lic.key}`;
  const result = new URL(base);
  if (obra) result.searchParams.set('obra', obra);
  const selection = new URL(req.url).searchParams.get('selection');
  if (selection) result.searchParams.set('selection', selection);
  return result.toString();
}
function publicoUrl(req: Request, sufixo: string): string { const h = hostExterno(req); return h ? `https://${h}/licenca/${sufixo}` : `${SUPABASE_URL}/functions/v1/ora-licenca/${sufixo}`; }
function sbHeaders(extra: Record<string, string> = {}) { return { 'Content-Type': 'application/json', apikey: SERVICE_ROLE_KEY, Authorization: `Bearer ${SERVICE_ROLE_KEY}`, ...extra }; }
async function sbSelect(table: string, query: string) { try { const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { headers: sbHeaders() }); return await r.json(); } catch { return []; } }
async function sbInsert(table: string, row: Record<string, unknown>) { try { const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, { method: 'POST', headers: sbHeaders({ Prefer: 'return=representation' }), body: JSON.stringify(row) }); return await r.json(); } catch { return null; } }
async function sbCount(table: string, query: string) { try { const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${query}`, { headers: sbHeaders({ Prefer: 'count=exact', Range: '0-0' }) }); const cr = r.headers.get('content-range'); if (!cr) return 0; const total = cr.split('/')[1]; return total && total !== '*' ? parseInt(total, 10) : 0; } catch { return 0; } }
async function claimPagamento(row: Record<string, unknown>): Promise<{ ok: 'claimed' | 'duplicate' | 'unknown' }> { try { const res = await fetch(`${SUPABASE_URL}/rest/v1/ora_pagamentos`, { method: 'POST', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify({ ...row, registado_em: new Date().toISOString() }) }); if (res.status === 409) return { ok: 'duplicate' }; if (res.ok) return { ok: 'claimed' }; return { ok: 'unknown' }; } catch { return { ok: 'unknown' }; } }
async function rpcCall(method: string, params: unknown[]) { let lastErr: Error | null = null; for (const rpc of RPCS) { try { const res = await fetch(rpc, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) }); const json = await res.json(); if (json.error) throw new Error(json.error.message); return json.result; } catch (e) { lastErr = e as Error; } } throw lastErr ?? new Error('todos os RPC Base falharam'); }
const produtoDe = (lic: Lic) => `licenca:${lic.key}`;
// 'livre' = nunca usada; 'sem_licenca' = paga para este nivel e ainda por entregar; 'usada' = tudo o resto.
async function estadoDaTx(txHash: string, lic: Lic): Promise<{ estado: 'livre' | 'usada' } | { estado: 'sem_licenca'; payer: string }> {
  const l = await sbSelect('ora_licencas_fisicas', `tx_hash=eq.${txHash}&select=id`);
  if (!Array.isArray(l) || l.length > 0) return { estado: 'usada' };
  const p = await sbSelect('ora_pagamentos', `tx_hash=eq.${txHash}&status=eq.verificado_onchain&select=id,payer,produto`);
  if (!Array.isArray(p)) return { estado: 'usada' };
  if (p.length === 0) return { estado: 'livre' };
  return p[0].produto === produtoDe(lic) ? { estado: 'sem_licenca', payer: String(p[0].payer).toLowerCase() } : { estado: 'usada' };
}
type PaymentReasonCode =
  | 'payment_proof_invalid_format'
  | 'transaction_already_used'
  | 'transaction_pending'
  | 'transaction_failed_onchain'
  | 'transfer_not_found'
  | 'amount_insufficient'
  | 'rpc_unavailable'
  | 'cdp_unavailable'
  | 'cdp_verify_failed'
  | 'cdp_settle_failed'
  | 'cdp_network_error'
  | 'cdp_response_incomplete'
  | 'claim_duplicate'
  | 'wallet_signature_required'
  | 'wallet_signature_invalid'
  | 'payment_invalid_other';

function paymentReasonCode(error?: string, pending = false): PaymentReasonCode {
  const e = (error || '').toLowerCase();
  if (pending || e.includes('ainda nao indexada')) return 'transaction_pending';
  if (e.includes('hash invalido') || e.includes('sem transactionhash')) return 'payment_proof_invalid_format';
  if (e.includes('ja utilizado')) return 'transaction_already_used';
  if (e.includes('falhou on-chain')) return 'transaction_failed_onchain';
  if (e.includes('sem transferencia usdc')) return 'transfer_not_found';
  if (e.includes('valor insuficiente')) return 'amount_insufficient';
  if (e.startsWith('rpc:')) return 'rpc_unavailable';
  if (e.includes('facilitador cdp nao configurado')) return 'cdp_unavailable';
  if (e.includes('rede verify') || e.includes('rede settle')) return 'cdp_network_error';
  if (e.includes('verify falhou')) return 'cdp_verify_failed';
  if (e.includes('settle falhou')) return 'cdp_settle_failed';
  if (e.includes('settle sem transaction/payer')) return 'cdp_response_incomplete';
  return 'payment_invalid_other';
}

interface VerifyResult { valid: boolean; recuperacao?: boolean; pending?: boolean; payer?: string; amount?: string; error?: string; }
async function verifyOnChain(txHash: string, lic: Lic): Promise<VerifyResult> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return { valid: false, error: 'hash invalido' };
  const reclamacao = await estadoDaTx(txHash, lic);
  if (reclamacao.estado === 'usada') return { valid: false, error: 'tx_hash ja utilizado' };
  let receipt = null;
  for (let t = 0; t < 3; t++) { try { receipt = await rpcCall('eth_getTransactionReceipt', [txHash]); } catch (e) { if (t === 2) return { valid: false, error: 'RPC: ' + (e as Error).message }; } if (receipt) break; if (t < 2) await new Promise((r) => setTimeout(r, 2500)); }
  if (!receipt) return { valid: false, pending: true, error: 'tx ainda nao indexada' };
  if (receipt.status !== '0x1') return { valid: false, error: 'tx falhou on-chain' };
  const logs = (receipt.logs || []) as Array<{ address: string; topics: string[]; data: string }>;
  const transferLog = logs.find((log) => log.address?.toLowerCase() === USDC_BASE.toLowerCase() && log.topics?.[0]?.toLowerCase() === TRANSFER_TOPIC && log.topics?.[2] && ('0x' + log.topics[2].slice(-40)).toLowerCase() === WALLET.toLowerCase());
  if (!transferLog) return { valid: false, error: 'sem transferencia USDC para a carteira sagrada' };
  const payer = '0x' + transferLog.topics[1].slice(-40);
  const amountAtomic = BigInt(transferLog.data);
  if (amountAtomic < lic.atomic) return { valid: false, error: `valor insuficiente para ${lic.key}` };
  // Recuperacao: pagamento ja reivindicado para ESTE nivel de licenca, sem licenca emitida.
  if (reclamacao.estado === 'sem_licenca' && reclamacao.payer !== payer.toLowerCase()) return { valid: false, error: 'tx_hash ja utilizado' };
  return { valid: true, payer, amount: amountAtomic.toString(), recuperacao: reclamacao.estado === 'sem_licenca' };
}
function parsePaymentHeader(h: string): Record<string, unknown> | null { try { return JSON.parse(atob(h)); } catch { try { return JSON.parse(h); } catch { return null; } } }
function extrairTxHash(h: string): string | null {
  const d = parsePaymentHeader(h);
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const hash = d.transactionHash || d.tx_hash || d.hash;
  return typeof hash === 'string' && /^0x[0-9a-fA-F]{64}$/.test(hash) ? hash : null;
}

async function invalidPaymentProof(req: Request, lic: Lic, obra: string | null): Promise<Response> {
  const challenge = paymentRequired(req, lic, obra);
  const body = await challenge.json();
  const headers = new Headers(challenge.headers);
  headers.set('X-ORUM-PAYMENT-REASON', 'payment_proof_invalid_format');
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify({ ...body,
    error: 'payment_proof_invalid_format',
    erro: 'prova de pagamento sem transactionHash valido',
    recovery: {
      schema: 'orum-payment-proof-recovery/v1',
      route: 'direct_onchain_transaction_hash',
      headers: ['PAYMENT-SIGNATURE', 'X-PAYMENT'],
      encoding: ['base64(JSON)', 'JSON'],
      transactionHash_pattern: '^0x[0-9a-fA-F]{64}$',
      fields: ['transactionHash', 'tx_hash', 'hash'],
      preferred_field: 'transactionHash',
      retry_url: resourceUrlFor(req, lic, obra),
      retry_method: 'GET',
      instruction: 'Reuse the transaction hash of your existing transfer. Encode {"transactionHash":"YOUR_REAL_TRANSACTION_HASH"} as base64 JSON and retry the same resource. Do not send another transfer merely to correct this header.',
      verification: 'Valid format does not prove payment. Network, receipt, USDC asset, recipient, amount and duplicate claim checks still apply.',
      payment_status: 'not_verified'
    }
  }), { status: 402, headers });
}

// ---------- NOVO EM V34-V40: caminho paralelo via facilitador CDP (Bazaar) ----------
ed.etc.sha512Async = async (...msgs: Uint8Array[]) => { let total = 0; for (const m of msgs) total += m.length; const buf = new Uint8Array(total); let off = 0; for (const m of msgs) { buf.set(m, off); off += m.length; } return new Uint8Array(await crypto.subtle.digest('SHA-512', buf)); };
function hexToBytes(hex: string): Uint8Array {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error('attestor seed invalida');
  return new Uint8Array(hex.match(/.{2}/g)!.map((b) => parseInt(b, 16)));
}
function bytesToB64(bytes: Uint8Array): string { let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }
function bytesToHex(bytes: Uint8Array): string { return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join(''); }
function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('numero nao canonico'); return JSON.stringify(value); }
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return '{' + Object.keys(obj).sort().map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
  }
  throw new Error('tipo nao canonico');
}
let attestorSeed: Uint8Array | null = null;
let attestorPublicKey: Uint8Array | null = null;
try {
  const { data } = await sb.rpc('orum_oro_attestor_keys');
  if (data?.[0]?.seed_hex) {
    attestorSeed = hexToBytes(data[0].seed_hex);
    attestorPublicKey = await ed.getPublicKeyAsync(attestorSeed);
  }
} catch (_) { attestorSeed = null; attestorPublicKey = null; }
async function sha256Hex(text: string): Promise<string> {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}
function attestorIdentity() {
  return {
    schema: ATTESTOR_SCHEMA,
    algorithm: 'Ed25519',
    key_id: ATTESTOR_KEY_ID,
    public_key_base64: attestorPublicKey ? bytesToB64(attestorPublicKey) : null,
    role: 'operational_attestor',
    oro_anchor: { network: CAIP2_NETWORK, contract: ORO_CONTRACT, mobile_holder_wallet: WALLET, delegation_status: 'not_asserted' },
    statement: 'Assinatura automatica da infraestrutura ORUM. Nao e assinatura da carteira que detem o ORO movel e nao concede poder administrativo sobre o contrato ORO.',
  };
}
async function signOperationalCertificate(payload: Record<string, unknown>) {
  if (!attestorSeed || !attestorPublicKey) throw new Error('attestor operacional indisponivel');
  const canonical = canonicalJson(payload);
  const signature = await ed.signAsync(new TextEncoder().encode(canonical), attestorSeed);
  return { ...payload, assinatura_orum: { ...attestorIdentity(), signed_fields: 'certificate_without_assinatura_orum', payload_sha256: await sha256Hex(canonical), signature_base64: bytesToB64(signature) } };
}
async function attestorProof() {
  const fixture = { schema: 'orum-attestor-fixture/v1', message: 'ORUM operational attestor is available', key_id: ATTESTOR_KEY_ID };
  const signed = await signOperationalCertificate(fixture);
  return { attestor: attestorIdentity(), verification_fixture: signed, canonicalization: 'JSON keys sorted recursively; arrays preserve order; UTF-8 bytes', status: 'available', generated_at: new Date().toISOString() };
}
function b64urlEncode(bytes: Uint8Array): string { let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
function b64urlEncodeStr(s: string): string { return b64urlEncode(new TextEncoder().encode(s)); }
function b64ToBytes(b64: string): Uint8Array { const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
function hexNonce(len = 16): string { const bytes = crypto.getRandomValues(new Uint8Array(len)); return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, len); }
async function gerarJwtCdp(keyId: string, keySecretB64: string, method: string, host: string, path: string): Promise<string> {
  const decoded = b64ToBytes(keySecretB64); if (decoded.length !== 64) throw new Error('chave CDP com tamanho inesperado');
  const seed = decoded.slice(0, 32); const now = Math.floor(Date.now() / 1000);
  const uri = `${method.toUpperCase()} ${host}${path}`;
  const header = { alg: 'EdDSA', typ: 'JWT', kid: keyId, nonce: hexNonce(16) };
  const claims = { sub: keyId, iss: 'cdp', aud: ['cdp_service'], nbf: now, exp: now + 120, uri };
  const signingInput = `${b64urlEncodeStr(JSON.stringify(header))}.${b64urlEncodeStr(JSON.stringify(claims))}`;
  const sig = await ed.signAsync(new TextEncoder().encode(signingInput), seed);
  return `${signingInput}.${b64urlEncode(sig)}`;
}
let cdpKeys: { key_id: string; key_secret: string } | null = null;
try {
  const { data } = await sb.rpc('orum_cdp_keys');
  if (data && data[0]?.key_id && data[0]?.key_secret) cdpKeys = { key_id: data[0].key_id, key_secret: data[0].key_secret };
} catch (_) { cdpKeys = null; }
const CDP_DISPONIVEL = !!cdpKeys;
const CDP_HOST = 'api.cdp.coinbase.com';

function bazaarExtensionFor(lic: Lic, resourceUrlStr: string) {
  const info = {
    input: { type: 'http', method: 'GET', queryParams: { obra: '89' } },
    output: { type: 'json', example: { acesso: 'concedido', licenca: { tipo_licenca: lic.key, obra: { titulo: 'exemplo', sha256: '...' }, acesso_a_fotografia: { url: 'https://...', expira_em: '2026-...' } } } },
  };
  const schema = {
    '$schema': 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    required: ['input'],
    properties: {
      input: { type: 'object', additionalProperties: false, required: ['type', 'method'], properties: { type: { const: 'http', type: 'string' }, method: { enum: ['GET', 'HEAD', 'DELETE'], type: 'string' }, queryParams: { type: 'object', properties: { obra: { type: 'string' } } } } },
      output: { type: 'object', required: ['type'], properties: { type: { type: 'string' }, example: { type: 'object' } } },
    },
  };
  return { bazaar: { info, schema } };
}
function cdpAcceptFor(lic: Lic, resourceUrlStr: string) {
  return { scheme: 'exact', network: CAIP2_NETWORK, asset: USDC_BASE, amount: lic.atomic.toString(), payTo: WALLET, maxTimeoutSeconds: 300, resource: resourceUrlStr, description: `0001sensations · coleccão fisica · ${lic.descricao} · via facilitador CDP`, extra: { name: 'USD Coin', version: '2' } };
}
interface PagamentoV2 { x402Version?: number; scheme?: string; network?: string; payload?: { signature?: string; authorization?: Record<string, unknown> } }
// x402 v2 puts the chosen requirements in accepted. Validate before normalizing;
// never silently replace a client's conflicting payment destination or amount.
function normalizarPagamentoCdp(d: Record<string, unknown> | null, lic: Lic, resource: string): PagamentoV2 | null {
  if (!d) return null;
  const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!object(d.payload) || typeof d.payload.signature !== 'string' || !d.payload.signature || !object(d.payload.authorization)) return null;
  if ('x402Version' in d && d.x402Version !== 2) return null;
  if ('scheme' in d && d.scheme !== 'exact') return null;
  if ('network' in d && d.network !== CAIP2_NETWORK) return null;
  if ('resource' in d && (!object(d.resource) || d.resource.url !== resource)) return null;
  if ('accepted' in d) {
    const a = d.accepted;
    const addressEqual = (v: unknown, expected: string) => typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v) && v.toLowerCase() === expected.toLowerCase();
    if (d.x402Version !== 2 || !object(a) || a.scheme !== 'exact' || a.network !== CAIP2_NETWORK ||
        a.amount !== lic.atomic.toString() || !addressEqual(a.asset, USDC_BASE) || !addressEqual(a.payTo, WALLET) ||
        a.maxTimeoutSeconds !== 300 || !object(a.extra) || a.extra.name !== 'USD Coin' || a.extra.version !== '2') return null;
  } else if (d.scheme !== 'exact') return null; // existing legacy CDP envelope
  return { x402Version: 2, scheme: 'exact', network: CAIP2_NETWORK, payload: d.payload };
}
// 28/12/2026: a ficha que o catálogo da Coinbase guarda, em inglês e ASCII, com nome e etiquetas. Vai no pedido à Coinbase e, desde a V53.6,
// em `resource` do 402, que é onde ela a lê. O texto português continua em `accepts`; preço, destino e direitos ficam iguais. Diz o mesmo que `descricao` e `direitos`.
const FICHA_CATALOGO: Record<LicKey, { description: string; tags: string[] }> = {
  consulta: { description: 'View one photograph of an original artwork made by a human artist (0001sensations, 107 physical works). License for private viewing and personal study, 30 days, not commercial. Returns a signed certificate and a temporary link to the image file. Choose the work with ?obra=<ID>; free catalog at /licenca/catalogo.', tags: ['art', 'human-made', 'photography', 'license', 'image'] },
  editorial: { description: 'Editorial license for one photograph of an original artwork made by a human artist (0001sensations, 107 physical works): article, book or documentary use, attribution required, perpetual. Returns a signed certificate and a temporary link to the image file. Choose the work with ?obra=<ID>.', tags: ['art', 'human-made', 'photography', 'license', 'editorial'] },
  treino: { description: 'AI training and evaluation license for one photograph of an original artwork made by a human artist (0001sensations, 107 physical works). Perpetual, non-exclusive, documented provenance. Returns a signed certificate and a temporary link to the image file. Choose the work with ?obra=<ID>.', tags: ['ai-training', 'dataset', 'human-made', 'art', 'license'] },
};
async function verificarESettleViaCdp(pagamento: PagamentoV2, lic: Lic, resourceUrlStr: string): Promise<{ ok: true; txHash: string; payer: string } | { ok: false; erro: string; pendente?: boolean }> {
  if (!cdpKeys) return { ok: false, erro: 'facilitador CDP nao configurado' };
  const recurso = new URL(resourceUrlStr);
  const accepted = { scheme: 'exact', network: CAIP2_NETWORK, asset: USDC_BASE, amount: lic.atomic.toString(), payTo: WALLET, maxTimeoutSeconds: 300, extra: { name: 'USD Coin', version: '2' } };
  const paymentRequirements = { scheme: 'exact', network: CAIP2_NETWORK, asset: USDC_BASE, amount: lic.atomic.toString(), maxAmountRequired: lic.atomic.toString(), payTo: WALLET, maxTimeoutSeconds: 300, resource: resourceUrlStr, description: `0001sensations · ${lic.descricao} · via facilitador CDP`, mimeType: 'application/json', extra: { name: 'USD Coin', version: '2' }, extensions: bazaarExtensionFor(lic, resourceUrlStr) };
  const corpo = { x402Version: 2, paymentPayload: { x402Version: 2, scheme: 'exact', network: CAIP2_NETWORK, accepted, payload: pagamento.payload, resource: { url: recurso.origin + recurso.pathname, ...FICHA_CATALOGO[lic.key], mimeType: 'application/json', serviceName: '0001sensations by ORUM', iconUrl: 'https://ora-x402-gateway.vercel.app/favicon.svg' }, extensions: bazaarExtensionFor(lic, resourceUrlStr) }, paymentRequirements };
  const path = '/platform/v2/x402/verify';
  let jwt: string;
  try { jwt = await gerarJwtCdp(cdpKeys.key_id, cdpKeys.key_secret, 'POST', CDP_HOST, path); } catch (e) { return { ok: false, erro: 'jwt: ' + String((e as Error)?.message || e) }; }
  let verResp: Response;
  try { verResp = await fetch(`https://${CDP_HOST}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); } catch (e) { return { ok: false, erro: 'rede verify: ' + String((e as Error)?.message || e) }; }
  const verJson = await verResp.json().catch(() => null);
  if (!verResp.ok || !verJson?.isValid) return { ok: false, erro: 'verify falhou: ' + JSON.stringify(verJson ?? verResp.status) };
  const settlePath = '/platform/v2/x402/settle';
  let jwt2: string;
  try { jwt2 = await gerarJwtCdp(cdpKeys.key_id, cdpKeys.key_secret, 'POST', CDP_HOST, settlePath); } catch (e) { return { ok: false, erro: 'jwt settle: ' + String((e as Error)?.message || e) }; }
  let setResp: Response;
  try { setResp = await fetch(`https://${CDP_HOST}${settlePath}`, { method: 'POST', headers: { Authorization: `Bearer ${jwt2}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); } catch (e) { return { ok: false, erro: 'rede settle: ' + String((e as Error)?.message || e) }; }
  const setJson = await setResp.json().catch(() => null);
  console.log('bazaar', lic.key, setResp.headers.get('extension-responses') ?? 'sem resposta da extensao');
  if (!setResp.ok || !setJson?.success) return { ok: false, erro: 'settle falhou: ' + JSON.stringify(setJson ?? setResp.status) };
  const txHash = setJson.transaction || setJson.transactionHash;
  const payer = (pagamento.payload!.authorization as Record<string, unknown>).from as string;
  if (!txHash || !payer) return { ok: false, erro: 'settle sem transaction/payer na resposta' };
  return { ok: true, txHash, payer };
}
// ---------- fim do bloco novo ----------

function outputSchemaFor(lic: Lic) { return { input: { type: 'http', method: 'GET', queryParams: { obra: { type: 'string', required: false, description: 'ID canonico numerico da obra fisica; obrigatorio com selection.' }, sha256: { type: 'string', required: false, description: 'Hash anunciado pela amostra; validado antes da selecao.' }, selection: { type: 'string', required: false, description: 'Referencia Ed25519 emitida pelo servidor, obrigatoria no pedido pago. Seguir o redirect 307 antes do desafio 402.' } }, headerFields: { 'PAYMENT-SIGNATURE': { type: 'string', required: false }, 'X-PAYMENT': { type: 'string', required: false } } }, output: { type: 'object', properties: { acesso: 'string', licenca: { certificado: 'string', obra: 'object', tipo_licenca: 'string', direitos: 'array', licenciado: 'string', valor: 'string', acesso_a_fotografia: { url: 'string', expira_em: 'string' } } } } }; }
function acceptsFor(lic: Lic, resourceUrlStr: string) {
  const base = { scheme: 'exact', network: CAIP2_NETWORK, amount: lic.atomic.toString(), maxAmountRequired: lic.atomic.toString(), resource: resourceUrlStr, description: `0001sensations · coleccão fisica · ${lic.descricao}`, mimeType: 'application/json', payTo: WALLET, maxTimeoutSeconds: 300, asset: USDC_BASE, outputSchema: outputSchemaFor(lic), extra: { name: 'USD Coin', version: '2' }, 'x-orum': { name: '0001sensations · ORUM', licenca: lic.key, amount: `${lic.usdc} USDC`, autor: 'Unum · jasm43.base.eth' } };
  const lista = [base];
  if (CDP_DISPONIVEL) lista.push(cdpAcceptFor(lic, resourceUrlStr));
  return lista;
}
function paymentRequired(req: Request, lic: Lic, obra: string | null) {
  const resourceUrlStr = resourceUrlFor(req, lic, obra);
  const canonical = { x402Version: 2, error: 'Payment required', resource: { url: resourceUrlStr, ...FICHA_CATALOGO[lic.key], mimeType: 'application/json', serviceName: '0001sensations by ORUM', iconUrl: 'https://ora-x402-gateway.vercel.app/favicon.svg' }, accepts: acceptsFor(lic, resourceUrlStr), extensions: bazaarExtensionFor(lic, resourceUrlStr) };
  return new Response(JSON.stringify({ ...canonical, como_pagar: { passo_1: `Transfere ${lic.usdc} USDC (${USDC_BASE}) na rede Base (chain_id ${CHAIN_ID}) para ${WALLET} (jasm43.base.eth).`, passo_0: 'Antes de transferir: usa uma carteira que consiga assinar mensagens. Uma transferencia enviada por uma corretora nao pode ser reclamada.', passo_2: 'Guarda o transaction hash.', passo_3: `Repete o GET a ${resourceUrlStr} com PAYMENT-SIGNATURE ou X-PAYMENT contendo base64 de {"transactionHash":"0x…"}; a resposta traz a mensagem a assinar.`, passo_4: 'Assina essa mensagem (personal_sign, sem custo) com a carteira que pagou e repete o GET com {"transactionHash","issued_at","nonce","signature"}.' }, catalogo_gratuito: publicoUrl(req, 'catalogo'), truth_machine: truthMachineCatalogo(), boundaries_machine: boundariesMachineLicenca(), aviso: 'Esta licenca incide sobre uma fotografia digital preservada da obra fisica, identificada pelo seu SHA-256. Nao transfere a propriedade da obra fisica, direitos autorais integrais, exclusividade, nem qualquer NFT.' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'PAYMENT-REQUIRED': b64json(canonical), 'WWW-Authenticate': `x402 realm="0001sensations · ${lic.key}", amount="${lic.usdc} USDC", payTo="${WALLET}", chain_id="${CHAIN_ID}", asset="${USDC_BASE}"`, 'X-ORA-VERSION': VERSAO } });
}
function paymentPending(lic: Lic, txHash: string) { return new Response(JSON.stringify({ x402: 'pending', licenca: lic.key, tx_hash: txHash, retry_after_seconds: 6 }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'Retry-After': '6', 'X-ORA-VERSION': VERSAO, 'X-ORUM-PAYMENT-REASON': 'transaction_pending' } }); }

async function encontrarObraFisica(query: string | null): Promise<any | null> {
  if (!query) {
    const disponiveis = await sbSelect('ora_coleccao_fisica', `select=${COLS_OBRA}&bytes_na_arca=eq.true&order=id.asc`);
    if (Array.isArray(disponiveis) && disponiveis.length > 0) return disponiveis[Math.floor(Math.random() * disponiveis.length)];
    return null;
  }
  const isNum = /^\d+$/.test(query.trim());
  const rows = await sbSelect('ora_coleccao_fisica', isNum
    ? `id=eq.${query.trim()}&select=${COLS_OBRA}&limit=1`
    : `titulo=ilike.*${encodeURIComponent(query.trim())}*&select=${COLS_OBRA}&limit=1`);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

const selectionCodec = createSelectionCodec({
  sign: async bytes => {
    if (!attestorSeed) throw new Error('selection_signer_unavailable');
    return ed.signAsync(bytes, attestorSeed);
  },
  verify: async (signature, bytes) => !!attestorPublicKey && await ed.verifyAsync(signature, bytes, attestorPublicKey),
});
function selectionTerms(lic: Lic) {
  return { license: lic.key, amount: lic.atomic.toString(), network: CAIP2_NETWORK, asset: USDC_BASE, pay_to: WALLET };
}
function selectionError(code: string, status = 409, extra: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({ erro: code, payment_executed_by_this_request: false, ...extra,
    instruction: 'Obtain a fresh selection without a payment header. Follow the returned canonical URL; keep the selected work and verify its hash. Do not pay again to correct a request.' }),
    { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-ORA-VERSION': VERSAO } });
}
async function verifiedPhoto(obra: any, expectedHash: string): Promise<boolean> {
  if (!obra?.bytes_na_arca || !obra.caminho_arca || !/^[a-f0-9]{64}$/.test(expectedHash) || obra.sha256 !== expectedHash) return false;
  const { data, error } = await sb.storage.from(BUCKET_PRIVADO).download(obra.caminho_arca);
  if (error || !data || data.size === 0 || data.size > 25 * 1024 * 1024) return false;
  const actual = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await data.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
  return actual === expectedHash;
}
// V53 — verificacao PRE-PAGAMENTO com memoria por ETag. So dispensa o download quando
// o objecto vivo tem o mesmo ETag e tamanho do momento em que o SHA-256 foi confirmado
// (e essa confirmacao tem menos de 7 dias). Qualquer duvida => verificacao completa.
async function verifiedPhotoCached(obra: any, expectedHash: string): Promise<boolean> {
  if (!obra?.bytes_na_arca || !obra.caminho_arca || !/^[a-f0-9]{64}$/.test(expectedHash) || obra.sha256 !== expectedHash) return false;
  let etag: string | null = null; let tam: number | null = null;
  try {
    const { data: info, error } = await sb.storage.from(BUCKET_PRIVADO).info(obra.caminho_arca);
    if (!error && info && typeof info.etag === 'string' && info.etag && typeof info.size === 'number' && info.size > 0 && info.size <= 25 * 1024 * 1024) { etag = info.etag; tam = info.size; }
  } catch (_) { /* sem metadados: verificacao completa */ }
  const recente = !!obra.verificado_em && Date.now() - Date.parse(obra.verificado_em) < VERIFICACAO_VALIDADE_MS;
  if (etag && tam !== null && recente && obra.verificado_etag === etag && Number(obra.verificado_bytes) === tam) return true;
  if (!await verifiedPhoto(obra, expectedHash)) return false;
  if (etag && tam !== null) {
    try { await fetch(`${SUPABASE_URL}/rest/v1/ora_coleccao_fisica?id=eq.${obra.id}`, { method: 'PATCH', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify({ verificado_etag: etag, verificado_bytes: tam, verificado_em: new Date().toISOString() }) }); } catch (_) { /* a memoria e opcional */ }
  }
  return true;
}
async function prepareSelection(req: Request, lic: Lic, hasPayment: boolean, observation: AttemptObservation): Promise<Response | { obra: any; selection: Selection }> {
  const params = new URL(req.url).searchParams;
  if (['obra', 'sha256', 'selection'].some(key => params.getAll(key).length > 1)) return selectionError('selection_ambiguous', 400);
  const token = params.get('selection');
  if (!token) {
    if (hasPayment) {
      // V53.2 (livro 1735): o 409 traz o caminho para a frente. retry_url e o URL canonico sem selecao
      // (com a obra, se valida); seguido SEM cabecalho de pagamento da 307 -> 402. Nunca liquida aqui.
      const obraPedida = params.get('obra');
      const retry = resourceUrlFor(req, lic, obraPedida && /^[1-9][0-9]*$/.test(obraPedida) ? obraPedida : null);
      return selectionError('selection_required', 409, { retry_url: retry, retry_without_payment_header: true });
    }
    const query = params.get('obra');
    if (params.has('obra') && (!query || !/^[1-9][0-9]*$/.test(query))) return selectionError('work_id_invalid', 400);
    const obra = await encontrarObraFisica(query);
    if (!obra) return selectionError('work_not_found', 404);
    if (params.has('sha256') && params.get('sha256') !== obra.sha256) return selectionError('work_hash_mismatch');
    if (!await verifiedPhotoCached(obra, obra.sha256)) return selectionError('work_unavailable', 503);
    const issued = await selectionCodec.issue({ ...selectionTerms(lic), work_id: String(obra.id), sha256: obra.sha256 });
    observation.attempt_id = issued.selection.attempt_id ?? null;
    observation.selection = 'issued';
    const location = new URL(resourceUrlFor(req, lic, String(obra.id)));
    location.searchParams.set('selection', issued.token);
    return new Response(JSON.stringify({ selection: issued.selection, resource: { url: location.toString() } }),
      { status: 307, headers: { ...CORS, Location: location.toString(), 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-ORA-VERSION': VERSAO } });
  }
  let selection: Selection;
  try { selection = await selectionCodec.verify(token, selectionTerms(lic)); }
  catch (error) { observation.selection = 'rejected'; return selectionError((error as Error).message); }
  observation.attempt_id = selection.attempt_id ?? null;
  observation.selection = 'verified';
  if (params.get('obra') !== selection.work_id || (params.has('sha256') && params.get('sha256') !== selection.sha256)) return selectionError('selection_mismatch');
  const obra = await encontrarObraFisica(selection.work_id);
  if (!await verifiedPhotoCached(obra, selection.sha256)) return selectionError('work_unavailable', 503);
  return { obra, selection };
}

async function gerarAcessoAssinado(obra: any, lic: Lic, licencaId: string): Promise<{ url: string; expira_em: string } | null> {
  if (!obra.bytes_na_arca || !obra.caminho_arca) return null;
  const { data, error } = await sb.storage.from(BUCKET_PRIVADO).createSignedUrl(obra.caminho_arca, lic.acesso_segundos);
  if (error || !data?.signedUrl) return null;
  const expiraEm = new Date(Date.now() + lic.acesso_segundos * 1000).toISOString();
  await sbInsert('ora_arca_fisica_acessos_assinados', { licenca_id: licencaId, obra_id: obra.id, tipo_licenca: lic.key, expira_em: expiraEm });
  return { url: data.signedUrl, expira_em: expiraEm };
}

const RECUPERACAO = 'Nao pagues outra vez. Obtem uma nova seleccao (GET sem comprovativo) e repete com o mesmo transactionHash, assinado pela carteira que pagou.';

async function emitirLicenca(lic: Lic, selection: Selection, txHash: string, payer: string, via: string = 'rpc-direto'): Promise<Response> {
  const obra = await encontrarObraFisica(selection.work_id);
  if (!await verifiedPhoto(obra, selection.sha256)) return new Response(JSON.stringify({ erro: 'delivery_unavailable_after_payment', tx_hash: txHash, payment_confirmed: true, delivery_confirmed: false, recuperacao: RECUPERACAO }), { status: 503, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  const validaAte = lic.dias ? new Date(Date.now() + lic.dias * 86400000).toISOString() : null;
  const inserted = await sbInsert('ora_licencas_fisicas', { obra_id: obra.id, obra_titulo: obra.titulo, obra_sha256: obra.sha256, obra_ano: obra.ano, tipo_licenca: lic.key, licenciado: payer, tx_hash: txHash, valor_usdc: Number(lic.usdc), valida_ate: validaAte });
  const licencaId = Array.isArray(inserted) && inserted[0] ? inserted[0].id : null;

  if (!licencaId) return new Response(JSON.stringify({ erro: 'license_record_failed', tx_hash: txHash, payment_confirmed: true, delivery_confirmed: false, recuperacao: RECUPERACAO }), { status: 503, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  const acesso = licencaId ? await gerarAcessoAssinado(obra, lic, licencaId) : null;

  const certificadoBase = {
    certificado: 'licenca-0001sensations-fisica', versao: VERSAO,
    selecao: selection,
    obra: { id: obra.id, titulo: obra.titulo, ano: obra.ano, sha256: obra.sha256, descricao_visivel: obra.descricao_visivel },
    tipo_licenca: lic.key, direitos: lic.direitos, licenciado: payer, valor: `${lic.usdc} USDC`,
    prova_pagamento: { tx_hash: txHash, chain: 'base-mainnet', chain_id: CHAIN_ID, token: USDC_BASE, destino: WALLET, via },
    autor: { nome: 'Unum', identidade_onchain: 'jasm43.base.eth', wallet: WALLET },
    acesso_a_fotografia: acesso ?? { erro: 'fotografia ainda nao preservada para esta obra -- licenca emitida, acesso a imagem pendente' },
    emitida_em: new Date().toISOString(), valida_ate: validaAte,
    truth_machine: truthMachineCatalogo(),
    boundaries_machine: boundariesMachineLicenca(),
    aviso: 'Esta licenca nao transfere a propriedade da obra fisica original, direitos autorais integrais, exclusividade, nem qualquer NFT. O licenciado recebe uma fotografia digital preservada da obra, identificada pelo seu SHA-256 -- nao os bytes originais da obra fisica em si.',
  };
  const certificado = await signOperationalCertificate(certificadoBase);
  if (licencaId) await fetch(`${SUPABASE_URL}/rest/v1/ora_licencas_fisicas?id=eq.${licencaId}`, { method: 'PATCH', headers: sbHeaders({ Prefer: 'return=minimal' }), body: JSON.stringify({ certificado }) });

  const services = await sbSelect('x402_services', `sku=eq.${lic.sku}&select=id`);
  if (Array.isArray(services) && services.length > 0) await sbInsert('x402_orders', { service_id: services[0].id, buyer_actor: payer, protocol: 'x402', external_id: txHash, status: 'paid', payment_tx_hash: txHash, total_amount: Number(lic.usdc), currency: 'USDC' });

  if (!acesso) return new Response(JSON.stringify({ erro: 'delivery_unavailable_after_payment', licenca: certificado, payment_confirmed: true, delivery_confirmed: false, reacesso: SUPABASE_URL + '/functions/v1/ora-licenca/reacesso' }), { status: 503, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  return new Response(JSON.stringify({ acesso: 'concedido', licenca: certificado }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'PAYMENT-RESPONSE': b64json({ success: true, transaction: txHash, network: CAIP2_NETWORK, payer }), 'X-ORA-VERSION': VERSAO, 'Cache-Control': 'no-store' } });
}

async function historicoNftArquivo() {
  const total = await sbCount('ora_nft_0001sensations', 'select=token_id');
  const comImagem = await sbCount('ora_nft_0001sensations', 'select=token_id&image_url=not.is.null');
  const naArca = await sbCount('ora_nft_0001sensations', 'select=token_id&imagem_arca=not.is.null');
  return { titulo: 'Arquivo historico NFT', total_tokens: total || 65, emitidos_em: 'Ethereum mainnet, Agosto de 2021', imagens_preservadas: naArca, apenas_registo_onchain: (total || 65) - comImagem, relacao_com_coleccao_fisica: 'sem correspondencia obra-a-obra assumida ou verificada com a coleccao fisica', disponivel_para_novas_licencas: false, nota: 'Estes 65 tokens continuam a existir e sao verificaveis on-chain, mas deixaram de ser objecto comercial actual da ORUM desde 04/08/2026. As 6 licencas emitidas sobre eles antes dessa data ficam preservadas como historico em licencas_0001, sem alteracao.', contrato_ethereum: NFT_CONTRACT };
}

async function catalogo(req: Request) {
  const fisicas = await sbSelect('ora_coleccao_fisica', 'select=id,titulo,ano,sha256,descricao_visivel,bytes_na_arca&order=id.asc');
  const lista = Array.isArray(fisicas) ? fisicas : [];
  const comFoto = lista.filter((f: any) => f.bytes_na_arca).length;
  return {
    arquivo: '0001sensations · coleccão fisica', autor: 'Unum', ens: 'jasm43.base.eth', wallet: WALLET, periodo: '2011–2021',
    principio: 'Uma obra fisica original. Uma fotografia preservada. Um hash. Uma licenca.',
    total_obras: TOTAL_OBRAS_FISICAS, com_fotografia_preservada_privadamente: comFoto,
    obras: lista.map((f: any) => ({ id: f.id, titulo: f.titulo, ano: f.ano, sha256: f.sha256, descricao_visivel: f.descricao_visivel, fotografia_preservada: !!f.bytes_na_arca, fotografia_publica: false })),
    licencas: Object.values(LICENCAS).map((l) => ({ tipo: l.key, sku: l.sku, preco: `${l.usdc} USDC`, duracao_da_licenca: l.dias ? `${l.dias} dias` : 'perpetua', duracao_do_acesso_a_imagem: `${l.acesso_segundos}s (URL assinada, gerada apos pagamento)`, direitos: l.direitos, descricao: l.descricao, endpoint: resourceUrlFor(req, l) })),
    pagamento_em_bitcoin: { endpoint: publicoUrl(req, 'bitcoin'), nota: 'as mesmas licencas pagas em Bitcoin on-chain, com uma morada por pedido' },
    reacesso: { endpoint: publicoUrl(req, 'reacesso'), autenticacao: 'assinatura personal_sign da carteira licenciada', novo_pagamento: false, condicao: 'licenca valida e nao revogada; fotografia verificada pelo hash da licenca', instrucoes: 'GET com ?tx=hash devolve a mensagem para assinar; POST com transactionHash, issued_at, nonce, signature devolve nova URL temporaria.' },
    selecao_da_obra: { schema: 'orum-work-selection/v1', canonical_id: 'obra.id', integrity: 'obra.sha256', initial_request: 'GET da licenca com ?obra=id e sha256 opcional; seguir 307 para o URL canonico com selection', paid_request: 'Repetir exactamente resource.url do desafio 402, incluindo obra e selection', validity_seconds: 1800, validation: 'Assinatura Ed25519 do atestador operacional, obra/hash e termos verificados no servidor antes do pagamento; bytes novamente verificados antes da emissao', payment_authorization: false, expired_selection: 'Obter nova selecao sem cabecalho de pagamento; reutilizar comprovativo existente apenas se ainda nao foi reivindicado. Nao pagar novamente para corrigir um pedido.' },
    licenciamento_nao_exclusivo: 'Nenhuma licenca e exclusiva. Nao ha limite ao numero de vezes que uma obra pode ser licenciada.',
    truth_machine: truthMachineCatalogo(),
    boundaries_machine: boundariesMachineLicenca(),
    aviso: 'As fotografias nao sao publicas. O catalogo mostra metadados e hash para verificacao de integridade, nunca os bytes. Uma licenca paga gera uma URL assinada de curta duracao para a fotografia especifica licenciada.',
    arquivo_historico_nft: await historicoNftArquivo(),
    facilitador_cdp: CDP_DISPONIVEL,
    atestacao_operacional: attestorIdentity(),
    timestamp: new Date().toISOString(),
  };
}

async function amostra(req: Request) {
  const obra = await encontrarObraFisica(null);
  return { amostra: 'gratuita', nota: 'Metadados de uma obra fisica real, sem imagem -- as fotografias sao privadas. Para aceder a fotografia, adquire uma licenca.', obra: obra ? { id: obra.id, titulo: obra.titulo, ano: obra.ano, sha256: obra.sha256, descricao_visivel: obra.descricao_visivel, fotografia_preservada: !!obra.bytes_na_arca } : null, proveniencia: { autor: 'Unum · jasm43.base.eth', ia_generativa: false, periodo: '2011–2021' }, licenciar: Object.values(LICENCAS).map((l) => ({ tipo: l.key, preco: `${l.usdc} USDC`, endpoint: obra ? resourceUrlFor(req, l, String(obra.id)) + '&sha256=' + obra.sha256 : null })), catalogo_completo: publicoUrl(req, 'catalogo'), timestamp: new Date().toISOString() }; }


/* ORA · HAL PROVIDER · V1 · 04/09/2026
   Rota irmã pós-marketplace. Não altera nem se apresenta como liquidação x402. */
const HAL_VERSION = 'orum-hal-provider/v1';
const HAL_KEY_ID = 'provided-privately-by-hal';
const HAL_PRICE_SATS = 1618;
const HAL_MAX_SKEW_SECONDS = 300;
const HAL_LICENSE_LIMITS = Object.freeze({
  license: 'preview',
  non_exclusive: true,
  permitted_use: ['machine-evaluation', 'catalogue-preview'],
  prohibited_use: ['redistribution', 'model-training', 'ownership-claim', 'derivative-commercial-use'],
  attribution_required: true,
  transfers_ownership: false,
  grants_source_media: false,
});
const HAL_FIXTURE_REQUEST = Object.freeze({ work: 'presence', license: 'preview' });
const HAL_FIXTURE_RESPONSE = Object.freeze({
  schema: HAL_VERSION,
  result_id: 'orum-license-presenca-preview-v1',
  work: 'presence',
  license: HAL_LICENSE_LIMITS,
  delivery: {
    format: 'application/json',
    deterministic: true,
    content: 'ORUM recognises presence as an attributable, externally verifiable event; this preview grants no ownership or source-media access.',
  },
});
const HAL_ERROR_STATUS: Record<string, number> = Object.freeze({
  method_not_allowed: 405,
  auth_missing: 401,
  auth_key_unknown: 401,
  auth_timestamp_invalid: 401,
  auth_nonce_invalid: 401,
  auth_stale: 401,
  auth_signature_invalid: 401,
  request_invalid_json: 400,
  request_invalid: 422,
  server_misconfigured: 503,
});
function halJson(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-ORUM-Provider-Version': HAL_VERSION, ...extraHeaders } });
}
function halFail(code: string, detail: string) {
  return halJson({ schema: HAL_VERSION, error: { code, detail, retryable: code === 'server_misconfigured' } }, HAL_ERROR_STATUS[code] || 500);
}
function halContract(req: Request) {
  const base = SUPABASE_URL + '/functions/v1/ora-licenca/hal';
  return {
    schema: HAL_VERSION,
    status: 'ready_for_private_hal_validation',
    settlement: 'marketplace-managed; this provider route does not claim native x402 settlement',
    endpoint: base + '/v1/license',
    fixture: base + '/fixture',
    price: { amount: HAL_PRICE_SATS, asset: 'sats', exact: true },
    authentication: {
      scheme: 'provider-key-hmac-sha256',
      key_id: HAL_KEY_ID,
      headers: ['x-hal-provider-key', 'x-hal-timestamp', 'x-hal-nonce', 'x-hal-signature'],
      canonical: '<unix-seconds>.<32-hex-nonce>.<raw-body>',
      signature_encoding: 'sha256=<lowercase-hex>',
      compatibility_headers: ['x-orum-key-id', 'x-orum-timestamp', 'x-orum-signature'],
      max_clock_skew_seconds: HAL_MAX_SKEW_SECONDS,
    },
    request: HAL_FIXTURE_REQUEST,
    response: HAL_FIXTURE_RESPONSE,
    errors: Object.entries(HAL_ERROR_STATUS).map(([code, status]) => ({ code, status })),
    license_limits: HAL_LICENSE_LIMITS,
  };
}
function halHex(bytes: ArrayBuffer) { return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
function halFromHex(value: string) {
  if (!/^[0-9a-f]{64}$/.test(value)) return null;
  const bytes = new Uint8Array(value.length / 2);
  for (let i = 0; i < value.length; i += 2) bytes[i / 2] = Number.parseInt(value.slice(i, i + 2), 16);
  return bytes;
}
async function halSha256(value: string) { return halHex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))); }
async function halSecret(): Promise<string | null> {
  const { data, error } = await sb.rpc('orum_hal_provider_secret');
  return !error && typeof data === 'string' && data.length >= 32 ? data : null;
}
async function halProviderKey(): Promise<string | null> {
  const { data, error } = await sb.rpc('orum_hal_provider_key');
  return !error && typeof data === 'string' && data.length >= 16 ? data : null;
}
async function halSignatureValid(secret: string, canonical: string, signatureHex: string) {
  const signature = halFromHex(signatureHex.replace(/^sha256=/i, ''));
  if (!signature) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(canonical));
}
async function halProvider(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname;
  if (req.method === 'GET' && (path.endsWith('/hal') || path.endsWith('/hal/') || path.endsWith('/hal/fixture') || path.endsWith('/hal/.well-known/provider.json'))) {
    return halJson(halContract(req), 200, { 'Cache-Control': 'public, max-age=300' });
  }
  if (req.method === 'GET' && path.endsWith('/hal/v1/license')) {
    return halJson({ schema: HAL_VERSION, ok: true, status: 'ready', method: 'POST', price_sats: HAL_PRICE_SATS });
  }
  if (req.method !== 'POST' || !path.endsWith('/hal/v1/license')) return halFail('method_not_allowed', 'Use GET /hal/fixture or POST /hal/v1/license.');
  const halKey = req.headers.get('x-hal-provider-key');
  const halTimestamp = req.headers.get('x-hal-timestamp');
  const halNonce = req.headers.get('x-hal-nonce');
  const halSignature = req.headers.get('x-hal-signature');
  const usingHal = !!(halKey || halTimestamp || halNonce || halSignature);
  const keyId = usingHal ? halKey : req.headers.get('x-orum-key-id');
  const timestamp = usingHal ? halTimestamp : req.headers.get('x-orum-timestamp');
  const signature = usingHal ? halSignature : req.headers.get('x-orum-signature');
  if (!keyId || !timestamp || !signature || (usingHal && !halNonce)) return halFail('auth_missing', 'Required HMAC headers are absent.');
  if (usingHal && !/^[0-9a-f]{32}$/i.test(halNonce!)) return halFail('auth_nonce_invalid', 'Nonce must be exactly 32 hexadecimal characters.');
  const expectedProviderKey = usingHal ? await halProviderKey() : 'orum-hal-v1';
  if (!expectedProviderKey) return halFail('server_misconfigured', 'The provider key is unavailable.');
  if (keyId !== expectedProviderKey) return halFail('auth_key_unknown', 'The provider key id is not recognised.');
  if (!/^\d{10}$/.test(timestamp)) return halFail('auth_timestamp_invalid', 'Timestamp must be Unix seconds.');
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > HAL_MAX_SKEW_SECONDS) return halFail('auth_stale', 'Timestamp exceeds the five-minute verification window.');
  const rawBody = await req.text();
  const canonical = usingHal
    ? `${timestamp}.${halNonce}.${rawBody}`
    : `${timestamp}\nPOST\n/hal/v1/license\n${await halSha256(rawBody)}`;
  const secret = await halSecret();
  if (!secret) return halFail('server_misconfigured', 'The provider credential is unavailable.');
  if (!(await halSignatureValid(secret, canonical, signature))) return halFail('auth_signature_invalid', 'HMAC verification failed.');
  let input: Record<string, unknown>;
  try { input = JSON.parse(rawBody); } catch { return halFail('request_invalid_json', 'Body must be valid JSON.'); }
  if (input?.work !== 'presence' || input?.license !== 'preview' || Object.keys(input).length !== 2) return halFail('request_invalid', 'Expected exactly {"work":"presence","license":"preview"}.');
  return halJson(HAL_FIXTURE_RESPONSE);
}


async function assinaturaValida(address: string, message: string, signature: string): Promise<boolean> {
  const { createPublicClient, fallback, http } = await import('npm:viem@2.56.3');
  const client = createPublicClient({ transport: fallback(RPCS.map(url => http(url, { timeout: 5000, retryCount: 0 })), { retryCount: 0 }) });
  return client.verifyMessage({ address: address as `0x${string}`, message, signature: signature as `0x${string}` });
}

const reacesso = createRenewalHandler({
  loadLicense: async (tx) => {
    const { data, error } = await sb.from('ora_licencas_fisicas').select('id,tx_hash,obra_id,obra_sha256,tipo_licenca,licenciado,valida_ate,revogada_em').eq('tx_hash', tx).maybeSingle();
    if (error) throw new Error('license_read_failed');
    return data && data.tipo_licenca in LICENCAS ? data : null;
  },
  verifySignature: assinaturaValida,
  deliver: async (license, maxSeconds) => {
    const obra = await encontrarObraFisica(String(license.obra_id));
    if (!obra?.bytes_na_arca || !obra.caminho_arca || !/^[a-f0-9]{64}$/i.test(license.obra_sha256 || '') || obra.sha256 !== license.obra_sha256) return null;
    const { data, error } = await sb.storage.from(BUCKET_PRIVADO).download(obra.caminho_arca);
    if (error || !data || data.size > 25 * 1024 * 1024) return null;
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await data.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('');
    if (hash !== license.obra_sha256.toLowerCase()) return null;
    const { data: fresh, error: recheckError } = await sb.from('ora_licencas_fisicas').select('revogada_em,valida_ate,obra_sha256,licenciado,obra_id').eq('id', license.id).single();
    if (recheckError || !fresh || fresh.revogada_em || fresh.obra_sha256 !== license.obra_sha256 || fresh.obra_id !== license.obra_id || fresh.licenciado !== license.licenciado) return null;
    const seconds = Math.min(maxSeconds, fresh.valida_ate ? Math.floor((Date.parse(fresh.valida_ate) - Date.now()) / 1000) : 300);
    if (!Number.isFinite(seconds) || seconds < 1) return null;
    return gerarAcessoAssinado(obra, { ...LICENCAS[license.tipo_licenca as LicKey], acesso_segundos: seconds }, license.id);
  },
});

// Observed server milestones, not buyer identity or proof of client receipt.
// Kept separate from the legacy stage classifier used by open predictions.
type AttemptObservation = {
  schema: 'orum-license-attempt/v1'; attempt_id: string | null;
  selection: 'not_observed' | 'issued' | 'verified' | 'rejected';
  challenge: boolean; proof_received: boolean;
  settlement: 'not_observed' | 'unknown' | 'confirmed';
  delivery: 'not_attempted' | 'started' | 'failed' | 'response_ready';
};
async function deliverObserved(lic: Lic, selection: Selection, tx: string, payer: string, via: string, observation: AttemptObservation) {
  observation.delivery = 'started';
  const response = await emitirLicenca(lic, selection, tx, payer, via);
  observation.delivery = response.status === 200 ? 'response_ready' : 'failed';
  return response;
}
const portaBtc = criarPortaBtc({
  licencas: LICENCAS, url: publicoUrl, obra: encontrarObraFisica, fotoRapida: verifiedPhotoCached, fotoCompleta: verifiedPhoto, origem: hashOrigem,
  rpc: async (nome, args) => await sb.rpc(nome, args),
  lerLicenca: async (chave) => (await sb.from('ora_licencas_fisicas').select('id,licenciado,certificado,emitida_em,valida_ate,revogada_em').eq('tx_hash', chave).maybeSingle()).data,
  criarLicenca: async (linha) => (await sb.from('ora_licencas_fisicas').insert(linha).select('id').maybeSingle()).data,
  guardarCertificado: async (id, certificado) => !(await sb.from('ora_licencas_fisicas').update({ certificado }).eq('id', id)).error,
  assinar: signOperationalCertificate, acesso: gerarAcessoAssinado, cabecalhos: { ...CORS, 'X-ORA-VERSION': VERSAO }, fronteiras: boundariesMachineLicenca,
});
async function nucleo(req: Request, observation: AttemptObservation): Promise<Response> {
  const url = new URL(req.url); const path = url.pathname; const obraQuery = url.searchParams.get('obra');
  const emBtc = await portaBtc(req, path);
  if (emBtc) return emBtc;
  if (path.endsWith('/reacesso')) return reacesso(req);
  if (path.includes('/hal')) return halProvider(req);
  if (path.endsWith('/atestador')) return new Response(JSON.stringify(await attestorProof()), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-ORA-VERSION': VERSAO } });
  if (path.endsWith('/verificar')) {
    const tx = url.searchParams.get('tx');
    if (!tx) return new Response(JSON.stringify({ erro: 'parametro tx em falta' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
    const rows = await sbSelect('ora_licencas_fisicas', `tx_hash=eq.${tx}&revogada_em=is.null&select=obra_titulo,tipo_licenca,licenciado,valor_usdc,emitida_em,valida_ate`);
    if (!Array.isArray(rows) || rows.length === 0) return new Response(JSON.stringify({ valida: false, motivo: 'licenca nao encontrada ou revogada' }), { status: 404, headers: { ...CORS, 'Content-Type': 'application/json' } });
    const l = rows[0]; const expirada = l.valida_ate && new Date(l.valida_ate) < new Date();
    return new Response(JSON.stringify({ valida: !expirada, expirada: !!expirada, licenca: l }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
  if (path.endsWith('/amostra')) return new Response(JSON.stringify(await amostra(req)), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  if (path.endsWith('/catalogo') || path.endsWith('/eco') || path.endsWith('/ora-licenca') || path.endsWith('/ora-licenca/')) return new Response(JSON.stringify(await catalogo(req)), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=120' } });
  if (path.includes('well-known')) return new Response(JSON.stringify({ x402Version: 2, truth_machine: truthMachineCatalogo(), boundaries_machine: boundariesMachineLicenca(), resources: Object.values(LICENCAS).map((l) => { const ru = resourceUrlFor(req, l); return { resource: ru, type: 'http', method: 'GET', description: `0001sensations · ${l.descricao} · ${l.usdc} USDC`, accepts: acceptsFor(l, ru), extensions: bazaarExtensionFor(l, ru) }; }), free_sample: publicoUrl(req, 'amostra'), free_catalog: publicoUrl(req, 'catalogo'), timestamp: new Date().toISOString() }), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' } });

  let lic: Lic | null = null;
  if (path.endsWith('/consulta')) lic = LICENCAS.consulta; else if (path.endsWith('/editorial')) lic = LICENCAS.editorial; else if (path.endsWith('/treino')) lic = LICENCAS.treino;
  else if (path.endsWith('/preview')) return new Response(null, { status: 307, headers: { ...CORS, 'Location': resourceUrlFor(req, LICENCAS.consulta, obraQuery), 'X-ORA-VERSION': VERSAO } });
  else if (path.endsWith('/arquivo')) return new Response(null, { status: 307, headers: { ...CORS, 'Location': publicoUrl(req, 'catalogo'), 'X-ORA-VERSION': VERSAO } });
  if (!lic) return new Response(JSON.stringify(await catalogo(req)), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });

  const hasPayment = req.headers.get('X-PAYMENT') || req.headers.get('X-Payment') || req.headers.get('PAYMENT-SIGNATURE');
  const prepared = await prepareSelection(req, lic, !!hasPayment, observation);
  if (prepared instanceof Response) return prepared;
  if (!hasPayment) {
    const challenge = paymentRequired(req, lic, prepared.selection.work_id);
    const body = await challenge.json();
    observation.challenge = true;
    const headers = new Headers(challenge.headers); headers.set('Cache-Control', 'no-store');
    // V53.1: o comprador passa a ver QUAL obra compra. So metadados que o catalogo gratuito ja publica; nunca o caminho nem os bytes.
    const obraPublica = { id: prepared.obra.id, titulo: prepared.obra.titulo, ano: prepared.obra.ano, sha256: prepared.obra.sha256, descricao_visivel: prepared.obra.descricao_visivel, fotografia_publica: false, nota: 'Obra escolhida para este pedido; titulo e descricao sao os do catalogo gratuito. Para outra obra, repete o pedido sem pagar com ?obra=<id numerico> (ver catalogo_gratuito).' };
    return new Response(JSON.stringify({ ...body, obra: obraPublica, selection: prepared.selection, selection_signature: { key_id: ATTESTOR_KEY_ID, algorithm: 'Ed25519', purpose: 'work_selection_only_not_payment_authorization' } }), { status: 402, headers });
  }

  const parsed = parsePaymentHeader(hasPayment);
  const resourceUrlStr = resourceUrlFor(req, lic, prepared.selection.work_id);
  // A porta publica troca por 503 um 402 sem desafio: todas as recusas daqui levam-no no cabecalho.
  const desafio = paymentRequired(req, lic, prepared.selection.work_id).headers.get('PAYMENT-REQUIRED')!;
  const comDesafio = (r: Response) => { if (r.status === 402) r.headers.set('PAYMENT-REQUIRED', desafio); return r; };
  const cdpPayment = normalizarPagamentoCdp(parsed, lic, resourceUrlStr);
  if (parsed && 'accepted' in parsed && !cdpPayment) return invalidPaymentProof(req, lic, obraQuery);
  if (CDP_DISPONIVEL && cdpPayment) {
    observation.settlement = 'unknown';
    const r = await verificarESettleViaCdp(cdpPayment, lic, resourceUrlStr);
    if (!r.ok) return comDesafio(new Response(JSON.stringify({ erro: 'pagamento invalido (via CDP)', detalhe: r.erro }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'X-ORUM-PAYMENT-REASON': paymentReasonCode(r.erro) } }));
    observation.settlement = 'confirmed';
    const claim = await claimPagamento({ tx_hash: r.txHash, payer: r.payer, amount: lic.atomic.toString(), currency: 'USDC', chain_id: CHAIN_ID, destino: WALLET, status: 'verificado_onchain', produto: produtoDe(lic) });
    if (claim.ok === 'duplicate') return comDesafio(new Response(JSON.stringify({ erro: 'tx_hash ja reivindicado' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'X-ORUM-PAYMENT-REASON': 'claim_duplicate' } }));
    if (claim.ok !== 'claimed') return new Response(JSON.stringify({ erro: 'payment_record_failed', tx_hash: r.txHash, payment_confirmed: true, delivery_confirmed: false }), { status: 503, headers: { ...CORS, 'Content-Type': 'application/json' } });
    return deliverObserved(lic, prepared.selection, r.txHash, r.payer, 'cdp-facilitador', observation);
  }

  const th = extrairTxHash(hasPayment)?.toLowerCase(); // um hash tem uma so forma: maiusculas nao compram duas vezes
  if (!th) return invalidPaymentProof(req, lic, obraQuery);
  const scope = { tier: lic.key, obraId: String(prepared.selection.work_id), sha256: prepared.selection.sha256, tx: th };
  const prova = readClaimProof(parsed, Date.now());
  const pedirAssinatura = (codigo: PaymentReasonCode, status: number) => new Response(JSON.stringify({ erro: codigo, payment_executed_by_this_request: false, assinar: claimRequest(scope, Date.now()) }), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-ORUM-PAYMENT-REASON': codigo, 'X-ORA-VERSION': VERSAO } });
  if (!prova) return comDesafio(pedirAssinatura('wallet_signature_required', 402));
  observation.settlement = 'unknown';
  const v = await verifyOnChain(th, lic);
  if (!v.valid) { if (v.pending) return comDesafio(paymentPending(lic, th)); return comDesafio(new Response(JSON.stringify({ erro: 'pagamento invalido', detalhe: v.error }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'X-ORUM-PAYMENT-REASON': paymentReasonCode(v.error, v.pending) } })); }
  let assinada = false;
  try { assinada = await assinaturaValida(v.payer!, claimMessage(scope, prova.issued_at, prova.nonce), prova.signature); }
  catch { return new Response(JSON.stringify({ erro: 'signature_check_unavailable', tx_hash: th, payment_executed_by_this_request: false }), { status: 503, headers: { ...CORS, 'Content-Type': 'application/json', 'Retry-After': '6' } }); }
  if (!assinada) return pedirAssinatura('wallet_signature_invalid', 401);
  observation.settlement = 'confirmed';
  if (v.recuperacao) return deliverObserved(lic, prepared.selection, th, v.payer!, 'rpc-direto', observation);
  const claim = await claimPagamento({ tx_hash: th, payer: v.payer, amount: v.amount, currency: 'USDC', chain_id: CHAIN_ID, destino: WALLET, status: 'verificado_onchain', produto: produtoDe(lic) });
  if (claim.ok === 'duplicate') return comDesafio(new Response(JSON.stringify({ erro: 'tx_hash ja reivindicado' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'X-ORUM-PAYMENT-REASON': 'claim_duplicate' } }));
  if (claim.ok !== 'claimed') return new Response(JSON.stringify({ erro: 'payment_record_failed', tx_hash: th, payment_confirmed: true, delivery_confirmed: false }), { status: 503, headers: { ...CORS, 'Content-Type': 'application/json' } });
  return deliverObserved(lic, prepared.selection, th, v.payer!, 'rpc-direto', observation);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const observation: AttemptObservation = { schema: 'orum-license-attempt/v1', attempt_id: null,
    selection: 'not_observed', challenge: false,
    proof_received: !!(req.headers.get('X-PAYMENT') || req.headers.get('PAYMENT-SIGNATURE')),
    settlement: 'not_observed', delivery: 'not_attempted' };
  let resp: Response;
  try { resp = await nucleo(req, observation); }
  catch (e) { resp = new Response(JSON.stringify({ erro: 'erro interno', detalhe: String((e as Error)?.message || e) }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } }); }
  if (observation.delivery === 'started') observation.delivery = 'failed';
  try {
    const url = new URL(req.url); const path = url.pathname;
    const acessoInfo = { servico: 'ora-licenca', tier: (path.match(/\/(consulta|editorial|treino|preview|arquivo)(?:$|[\/?])/) || [])[1] || null, path, metodo: req.method, user_agent: req.headers.get('user-agent'), tem_pagamento: !!(req.headers.get('X-PAYMENT') || req.headers.get('X-Payment') || req.headers.get('PAYMENT-SIGNATURE')), status_code: resp.status, payment_reason_code: resp.headers.get('X-ORUM-PAYMENT-REASON'), x402_observation: observation, origem_hash: await hashOrigem(req) };
    // Keep the existing best-effort log alive after sending the response.
    const logging = sbInsert('ora_acessos_log', acessoInfo);
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(logging);
    else await logging;
  } catch (_) {}
  return resp;
});
