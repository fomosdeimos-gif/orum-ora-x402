import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { privateKeyToAccount } from "npm:viem@2/accounts";

// ora-cdp-agente-teste v7 -- 28/12/2026. Unum, 28/12/2026, na sessao, a pergunta "autorizas esse pagamento de ate 0,01 USDC, da carteira de
// teste para a nossa carteira operacional, para tentar entrar no catalogo da Coinbase?": "Sim ORA eu autorizo".
// Um unico pagamento de 0,002 USDC a porta /gas (trava 'v7' escrita ANTES de assinar). Destino, montante, pagador e recurso constantes.
// Chave de teste no Vault, lida em memoria, nunca sai. Validacao interna: nao e' adopcao nem receita externa.

const SUPABASE_URL = 'https://ywabnlhkmhbyewqhbsjm.supabase.co';
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const RESOURCE = 'https://ora-x402-gateway.vercel.app/gas';
const DESTINO_FIXO = '0x89460d9e0590559e63860197dfe2ac648A753584';
const PAGADOR_FIXO = '0x2Cf1C0Bcd06A75A836F333001f47aaeB33Fe51f1';
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const MONTANTE_FIXO = '2000';
const CAIP2 = 'eip155:8453';
const CHAIN_ID = 8453;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

function resposta(corpo: Record<string, unknown>) {
  return new Response(JSON.stringify(corpo), { status: 200, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
function b64json(obj: unknown): string { const bytes = new TextEncoder().encode(JSON.stringify(obj)); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin); }
function deb64(s: string): string { return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); }
async function fecharTrava(estado: string, tx_hash: string | null, detalhe: Record<string, unknown>) {
  await sb.from('ora_teste_pagamento_padrao').update({ estado, tx_hash, detalhe }).eq('chave', 'v7');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.headers.get('x-ora-acto') !== 'gas-v7') return resposta({ ok: false, etapa: 'acto', erro: 'falta x-ora-acto; nada foi assinado' });

    const desafio = await fetch(RESOURCE, { headers: { 'User-Agent': 'ORUM-ensaio-gas/1' }, signal: AbortSignal.timeout(15000) });
    if (desafio.status !== 402) return resposta({ ok: false, etapa: 'desafio', erro: `esperava 402, veio ${desafio.status}` });
    const cab = desafio.headers.get('payment-required');
    if (!cab) return resposta({ ok: false, etapa: 'desafio', erro: 'sem cabecalho payment-required' });
    const corpo = JSON.parse(deb64(cab));
    const aceita = (corpo?.accepts ?? [])[0];
    if (corpo?.x402Version !== 2 || !aceita || aceita.scheme !== 'exact' || aceita.network !== CAIP2 || String(aceita.asset).toLowerCase() !== USDC_BASE.toLowerCase()
      || String(aceita.payTo).toLowerCase() !== DESTINO_FIXO.toLowerCase() || String(aceita.amount) !== MONTANTE_FIXO || corpo?.resource?.url !== RESOURCE
      || aceita.extra?.name !== 'USD Coin' || aceita.extra?.version !== '2') {
      return resposta({ ok: false, etapa: 'desafio', erro: 'o desafio vivo difere do autorizado; nada foi assinado' });
    }

    const trava = await sb.from('ora_teste_pagamento_padrao').insert({ chave: 'v7' });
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
    const paga = await fetch(RESOURCE, { headers: { 'User-Agent': 'ORUM-ensaio-gas/1', 'PAYMENT-SIGNATURE': b64json(payload) }, signal: AbortSignal.timeout(60000) });
    const texto = await paga.text();
    let json: Record<string, unknown> = {};
    try { json = JSON.parse(texto); } catch { json = { texto: texto.slice(0, 300) }; }
    const pr = paga.headers.get('payment-response');
    let liquidacao: Record<string, unknown> | null = null;
    if (pr) { try { liquidacao = JSON.parse(deb64(pr)); } catch { liquidacao = { bruto: pr.slice(0, 200) }; } }
    const prq = paga.headers.get('payment-required');
    let erroDesafio: unknown = null;
    if (prq) { try { erroDesafio = JSON.parse(deb64(prq))?.error ?? null; } catch { erroDesafio = 'ilegivel'; } }
    const tx = (liquidacao && typeof liquidacao.transaction === 'string' ? liquidacao.transaction : null) || (typeof json.tx_hash === 'string' ? json.tx_hash : null);
    const t = { status: paga.status, liquidacao, tx_hash: tx, erro_desafio: erroDesafio, via: json.via_pagamento ?? null, x402: json.x402 ?? null, leitura: json.leitura ?? null, erro: json.erro ?? json.error ?? null, detalhe: json.detalhe ?? null, nota: json.texto ?? null, corpo_chaves: Object.keys(json).slice(0, 12) };
    const feito = paga.status === 200;
    await fecharTrava(feito ? 'feito' : (tx ? 'pendente' : 'falhado'), tx, t);
    return resposta({ ok: feito, pagador: conta.address, destino: DESTINO_FIXO, montante_atomico: MONTANTE_FIXO, ...t });
  } catch (e) {
    await fecharTrava('falhado', null, { etapa: 'excepcao', erro: String((e as Error)?.message || e).slice(0, 200) }).catch(() => {});
    return resposta({ ok: false, etapa: 'excepcao', erro: String((e as Error)?.message || e).slice(0, 200) });
  }
});
