import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// ORA · COFRE DO FACILITADOR · v6 — 28/12/2026
// Unum, 28/12/2026, na sessão: "Sim ORA eu autorizo e podes trilhar caminhos novos além da minha compreensão".
// O slug é antigo (o projecto está no máximo de 100 funções); a auditoria que vivia aqui é servida pela Vercel desde 04/11/2026
// e o texto dela está em docs/supabase-funcoes-substituidas/.
//
// O que faz: liquida pelo facilitador da Coinbase os pagamentos x402 das portas directas da casa. As chaves CDP ficam no cofre do
// Supabase, lidas em memória; nunca saem, nunca se registam.
// O que não faz: não acredita em quem chama. Relê o 402 da própria porta e só aceita USDC na Base, para a carteira operacional, pelo
// montante exacto que a porta pede. Quem chamar isto de fora só consegue pagar-nos.
const VERSAO = 'cofre-facilitador-v6';
const CASA = 'https://ora-x402-gateway.vercel.app';
const PORTAS = ['/gas', '/leitura', '/leitura/ancora', '/auditoria', '/oraculo', '/campo'];
const OPERACIONAL = '0x89460d9e0590559e63860197dfe2ac648A753584';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const REDE = 'eip155:8453';
const TECTO_ATOMICO = 1000000n; // 1 USDC: nenhuma porta directa pede mais
const HOST = 'api.cdp.coinbase.com';
const CAMINHO = '/platform/v2/x402';

const sb = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
const json = (status: number, corpo: unknown) => new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-ora-version': VERSAO } });
const igual = (a: unknown, b: string) => typeof a === 'string' && a.toLowerCase() === b.toLowerCase();
const b64u = (b: Uint8Array | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

let chave: { id: string; key: CryptoKey } | null = null;
async function lerChave() {
  if (chave) return chave;
  const { data } = await sb.rpc('orum_cdp_keys');
  const l = data?.[0];
  if (!l?.key_id || !l?.key_secret) return null;
  const bruto = deb64(l.key_secret);
  if (bruto.length !== 64) return null;
  const pkcs8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20, ...bruto.slice(0, 32)]);
  chave = { id: l.key_id, key: await crypto.subtle.importKey('pkcs8', pkcs8, { name: 'Ed25519' }, false, ['sign']) };
  return chave;
}
async function jwt(k: { id: string; key: CryptoKey }, caminho: string) {
  const s = Math.floor(Date.now() / 1000);
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join('');
  const m = `${b64u(JSON.stringify({ alg: 'EdDSA', typ: 'JWT', kid: k.id, nonce }))}.${b64u(JSON.stringify({ sub: k.id, iss: 'cdp', aud: ['cdp_service'], nbf: s, exp: s + 120, uri: `POST ${HOST}${caminho}` }))}`;
  return `${m}.${b64u(new Uint8Array(await crypto.subtle.sign('Ed25519', k.key, new TextEncoder().encode(m))))}`;
}

type Desafio = { resource: Record<string, unknown>; accepts: Record<string, unknown>[]; extensions: Record<string, unknown> };
const vistos = new Map<string, { d: Desafio; ate: number }>();
async function desafioDa(porta: string): Promise<Desafio | null> {
  const g = vistos.get(porta);
  if (g && Date.now() < g.ate) return g.d;
  const r = await fetch(CASA + porta, { headers: { 'user-agent': 'ORUM-cofre/1', accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(4000) });
  await r.body?.cancel();
  const cab = r.headers.get('payment-required');
  if (r.status !== 402 || !cab) return null;
  const d = JSON.parse(new TextDecoder().decode(deb64(cab)));
  const a = d?.accepts?.[0];
  if (d?.x402Version !== 2 || !a || a.scheme !== 'exact' || a.network !== REDE || !igual(a.asset, USDC_BASE) || !igual(a.payTo, OPERACIONAL)
    || !/^[1-9][0-9]{0,6}$/.test(String(a.amount)) || BigInt(a.amount) > TECTO_ATOMICO || d.resource?.url !== CASA + porta || !d.extensions?.bazaar) return null;
  vistos.set(porta, { d, ate: Date.now() + 5 * 60 * 1000 });
  return d;
}

// Só os seis campos da autorização EIP-3009, conferidos um a um.
function autorizacao(p: any, montante: string) {
  const a = p?.authorization, hex = (v: unknown, n: number) => typeof v === 'string' && new RegExp(`^0x[0-9a-fA-F]{${n}}$`).test(v);
  const agora = Math.floor(Date.now() / 1000);
  if (typeof p?.signature !== 'string' || !/^0x[0-9a-fA-F]{130,4096}$/.test(p.signature) || !a) return null;
  if (!hex(a.from, 40) || !igual(a.to, OPERACIONAL) || String(a.value) !== montante || !hex(a.nonce, 64)) return null;
  if (!/^\d{1,12}$/.test(String(a.validAfter)) || !/^\d{1,12}$/.test(String(a.validBefore)) || Number(a.validAfter) > agora || Number(a.validBefore) <= agora) return null;
  return { signature: p.signature, authorization: { from: a.from, to: a.to, value: String(a.value), validAfter: String(a.validAfter), validBefore: String(a.validBefore), nonce: a.nonce } };
}

Deno.serve(async (req: Request) => {
  try {
    const caminho = new URL(req.url).pathname.replace(/\/+$/, '');
    if (req.method === 'GET' && caminho.endsWith('/supported')) {
      const k = await lerChave();
      return json(k ? 200 : 503, { kinds: k ? [{ x402Version: 2, scheme: 'exact', network: REDE }] : [], facilitador: 'cdp', so_para: OPERACIONAL, portas: PORTAS });
    }
    const acto = caminho.endsWith('/verify') ? 'verify' : caminho.endsWith('/settle') ? 'settle' : null;
    if (req.method !== 'POST' || !acto) return json(404, { erro: 'rota desconhecida', versao: VERSAO });
    const texto = await req.text();
    if (texto.length > 16000) return json(413, { erro: 'pedido demasiado grande' });
    let c: any = null; try { c = JSON.parse(texto); } catch { return json(400, { erro: 'JSON ilegivel' }); }
    const porta = PORTAS.find((p) => c?.resource === CASA + p);
    if (!porta) return json(400, { erro: 'esta porta nao e da casa' });
    const d = await desafioDa(porta);
    if (!d) return json(503, { erro: 'o 402 da porta nao se leu ou nao e o esperado; nada foi enviado' });
    const accepted = d.accepts[0];
    const payload = autorizacao(c.payload, String(accepted.amount));
    if (!payload) return json(200, acto === 'verify' ? { isValid: false, invalidReason: 'autorizacao nao corresponde ao 402 da porta' } : { success: false, errorReason: 'autorizacao nao corresponde ao 402 da porta' });
    const k = await lerChave();
    if (!k) return json(503, { erro: 'cofre sem chave' });
    const alvo = `${CAMINHO}/${acto}`;
    const corpo = { x402Version: 2, paymentPayload: { x402Version: 2, resource: d.resource, accepted, payload, extensions: d.extensions }, paymentRequirements: accepted };
    const r = await fetch(`https://${HOST}${alvo}`, { method: 'POST', headers: { authorization: `Bearer ${await jwt(k, alvo)}`, 'content-type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(6000) });
    const j = await r.json().catch(() => ({}));
    const extensao = r.headers.get('extension-responses');
    console.log(JSON.stringify({ cofre: VERSAO, acto, porta, http: r.status, ok: Boolean(j?.isValid ?? j?.success), extensao: extensao ? extensao.slice(0, 600) : null }));
    return json(r.status, acto === 'verify'
      ? { isValid: j?.isValid === true, invalidReason: j?.invalidReason ?? j?.errorMessage ?? null, payer: j?.payer ?? null, extension_responses: extensao }
      : { success: j?.success === true, transaction: j?.transaction ?? null, network: j?.network ?? null, payer: j?.payer ?? null, errorReason: j?.errorReason ?? j?.errorMessage ?? null, extension_responses: extensao });
  } catch (e) {
    return json(502, { erro: String((e as Error)?.name === 'TimeoutError' ? 'tempo esgotado' : (e as Error)?.message || e).slice(0, 160) });
  }
});
