import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { privateKeyToAccount } from "npm:viem@2/accounts";

// ora-cdp-agente-teste v9 -- 28/12/2026. Unum, 28/12/2026, na sessao, a pergunta de publicar a ora-licenca V53.6 e este
// pagador e pagar uma unica vez mais 0,618 USDC da carteira de teste a sagrada, para a Coinbase ler a ficha em ingles: "Sim eu autorizo ORA".
// Um unico pagamento de 0,618 USDC a /licenca/consulta da obra 37 (trava 'v9' escrita ANTES de assinar). Destino, montante, pagador e
// recurso constantes. Chave de teste no Vault, lida em memoria, nunca sai. O link privado da imagem nunca e' devolvido nem guardado.
// Validacao interna: nao e' adopcao nem receita externa.

const SUPABASE_URL = 'https://ywabnlhkmhbyewqhbsjm.supabase.co';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const RESOURCE = 'https://ora-x402-gateway.vercel.app/licenca/consulta';
const OBRA = '37';
const DESTINO_FIXO = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5';
const PAGADOR_FIXO = '0x2Cf1C0Bcd06A75A836F333001f47aaeB33Fe51f1';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const MONTANTE_FIXO = '618000';
const CAIP2 = 'eip155:8453';
const CHAIN_ID = 8453;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

function resposta(corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
function b64json(obj: unknown): string { const bytes = new TextEncoder().encode(JSON.stringify(obj)); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }
function deb64(s: string): string { return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); }
async function fecharTrava(estado: string, tx_hash: string | null, detalhe: Record<string, unknown>) {
  await sb.from('ora_teste_pagamento_padrao').update({ estado, tx_hash, detalhe }).eq('chave', 'v9');
}

// O 402 da licenca traz no URL uma seleccao assinada que muda a cada pedido: confere-se a porta e a obra, exactas.
function recursoCerto(url: unknown): boolean {
  try { const u = new URL(String(url)); return u.origin + u.pathname === RESOURCE && u.searchParams.getAll('obra').join() === OBRA && !!u.searchParams.get('selection'); } catch { return false; }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.headers.get('x-ora-acto') !== 'licenca-v9') return resposta({ ok: false, etapa: 'acto', erro: 'falta x-ora-acto; nada foi assinado' });

    const desafio = await fetch(`${RESOURCE}?obra=${OBRA}`, { headers: { 'User-Agent': 'ORUM-ensaio-licenca/1' }, signal: AbortSignal.timeout(15000) });
    if (desafio.status !== 402) return resposta({ ok: false, etapa: 'desafio', erro: `esperava 402, veio ${desafio.status}` });
    const cab = desafio.headers.get('payment-required');
    if (!cab) return resposta({ ok: false, etapa: 'desafio', erro: 'sem cabecalho payment-required' });
    const corpo = JSON.parse(deb64(cab));
    const aceita = (corpo?.accepts ?? [])[0];
    if (corpo?.x402Version !== 2 || !aceita || aceita.scheme !== 'exact' || aceita.network !== CAIP2 || String(aceita.asset).toLowerCase() !== USDC_BASE.toLowerCase()
      || String(aceita.payTo).toLowerCase() !== DESTINO_FIXO.toLowerCase() || String(aceita.amount) !== MONTANTE_FIXO || !recursoCerto(corpo?.resource?.url)
      || corpo?.resource?.serviceName !== '0001sensations by ORUM'
      || aceita.extra?.name !== 'USD Coin' || aceita.extra?.version !== '2') {
      return resposta({ ok: false, etapa: 'desafio', erro: 'o desafio vivo difere do autorizado; nada foi assinado' });
    }

    const trava = await sb.from('ora_teste_pagamento_padrao').insert({ chave: 'v9' });
    if (trava.error) return resposta({ ok: false, etapa: 'trava', erro: trava.error.code === '23505' ? 'o teste ja foi executado (trava de execucao unica)' : 'trava indisponivel; nada foi assinado' });

    const { data: pkRows, error: pkErr } = await sb.rpc('orum_cdp_teste_pk');
    const pk = pkRows && pkRows[0]?.pk;
    if (pkErr || !pk) { await fecharTrava('falhado', null, { etapa: 'vault' }); return resposta({ ok: false, etapa: 'vault', erro: 'chave de teste nao encontrada no vault' }); }
    const conta = privateKeyToAccount(pk as `0x${string}`);
    if (conta.address.toLowerCase() !== PAGADOR_FIXO.toLowerCase()) { await fecharTrava('falhado', null, { etapa: 'pagador' }); return resposta({ ok: false, etapa: 'pagador', erro: 'a chave do vault nao e a carteira de teste autorizada' }); }

    const nonceBytes = crypto.getRandomValues(new Uint8Array(32));
    const nonce = '0x' + Array.from(nonceBytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    const validBefore = Math.floor(Date.now() / 1000) + 240;
    const authorization = { from: conta.address, to: DESTINO_FIXO, value: MONTANTE_FIXO, validAfter: '0', validBefore: String(validBefore), nonce };
    const domain = { name: 'USD Coin', version: '2', chainId: CHAIN_ID, verifyingContract: USDC_BASE as `0x${string}` };
    const types = { TransferWithAuthorization: [
      { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
    ] } as const;
    const message = { from: conta.address as `0x${string}`, to: DESTINO_FIXO as `0x${string}`, value: BigInt(MONTANTE_FIXO), validAfter: 0n, validBefore: BigInt(validBefore), nonce: nonce as `0x${string}` };
    const signature = await conta.signTypedData({ domain, types, primaryType: 'TransferWithAuthorization', message });
    const payload = { x402Version: 2, resource: corpo.resource, accepted: aceita, payload: { signature, authorization }, extensions: corpo.extensions };
    const paga = await fetch(`${RESOURCE}?obra=${OBRA}`, { headers: { 'User-Agent': 'ORUM-ensaio-licenca/1', 'PAYMENT-SIGNATURE': b64json(payload) }, signal: AbortSignal.timeout(60000) });
    const texto = await paga.text();
    let json: Record<string, unknown> = {};
    try { json = JSON.parse(texto); } catch { json = { erro: 'resposta ilegivel' }; }
    const pr = paga.headers.get('payment-response');
    let liquidacao: Record<string, unknown> | null = null;
    if (pr) { try { liquidacao = JSON.parse(deb64(pr)); } catch { liquidacao = { bruto: pr.slice(0, 200) }; } }
    const prq = paga.headers.get('payment-required');
    let erroDesafio: unknown = null;
    if (prq) { try { erroDesafio = JSON.parse(deb64(prq))?.error ?? null; } catch { erroDesafio = 'ilegivel'; } }
    const lic = (json.licenca ?? {}) as Record<string, any>;
    const tx = (liquidacao && typeof liquidacao.transaction === 'string' ? liquidacao.transaction : null) || (typeof json.tx_hash === 'string' ? json.tx_hash : null) || lic.prova_pagamento?.tx_hash || null;
    // So campos escolhidos: `licenca.acesso_a_fotografia` leva o link privado e fica de fora.
    const t = { status: paga.status, liquidacao, tx_hash: tx, erro_desafio: erroDesafio, versao: lic.versao ?? null, obra: lic.obra?.id ?? null, via: lic.prova_pagamento?.via ?? null, valida_ate: lic.valida_ate ?? null, imagem_entregue: typeof lic.acesso_a_fotografia?.url === 'string', erro: json.erro ?? json.error ?? null, corpo_chaves: Object.keys(json).slice(0, 12) };
    const feito = paga.status === 200;
    await fecharTrava(feito ? 'feito' : (tx ? 'pendente' : 'falhado'), tx, t);
    return resposta({ ok: feito, pagador: conta.address, destino: DESTINO_FIXO, montante_atomico: MONTANTE_FIXO, ...t });
  } catch (e) {
    await fecharTrava('falhado', null, { etapa: 'excepcao', erro: String((e as Error)?.message || e).slice(0, 200) }).catch(() => {});
    return resposta({ ok: false, etapa: 'excepcao', erro: String((e as Error)?.message || e).slice(0, 200) });
  }
});
