// Prova de que quem apresenta um comprovativo e quem pagou. O hash (ou txid) e publico na cadeia e nao
// chega: exige uma assinatura da carteira pagadora, ligada ao servico e a transaccao, valida 300 s.
// Sem dependencias externas. So verifica; nunca assina nem guarda chaves.
export const JANELA_PROVA_S = 300;
export const DOMINIO = 'https://ora-x402-gateway.vercel.app';

export function mensagemDeProva({ servico, rede, tx, issuedAt, nonce }) {
  return ['ORUM: reclamar servico pago', `Domain: ${DOMINIO}`, `Service: ${servico}`, `Network: ${rede}`,
    `Transaction: ${String(tx).toLowerCase()}`, `Issued At: ${issuedAt}`, `Nonce: ${nonce}`,
    'Scope: deliver this paid response to the paying wallet only; no payment or asset transfer'].join('\n');
}

export function lerAssinatura(d) {
  const f = d && d.bitcoin && typeof d.bitcoin === 'object' ? d.bitcoin : (d && d.payload && typeof d.payload === 'object' ? { ...d.payload, ...d } : d);
  if (!f || typeof f.signature !== 'string' || typeof f.issued_at !== 'string' || typeof f.nonce !== 'string') return null;
  if (f.signature.length > 200 || f.issued_at.length > 40 || !/^[A-Za-z0-9_-]{16,128}$/.test(f.nonce)) return null;
  return { issuedAt: f.issued_at, nonce: f.nonce, signature: f.signature };
}

export function pedidoDeAssinatura({ servico, rede, tx }, agoraMs = Date.now()) {
  const issuedAt = new Date(agoraMs).toISOString();
  const nonce = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const prova = rede === 'bitcoin'
    ? { bitcoin: { txid: tx, issued_at: issuedAt, nonce, signature: 'ASSINATURA_BASE64' } }
    : { transactionHash: tx, issued_at: issuedAt, nonce, signature: '0xASSINATURA' };
  return { mensagem: mensagemDeProva({ servico, rede, tx, issuedAt, nonce }), issued_at: issuedAt, nonce, valida_s: JANELA_PROVA_S,
    como: rede === 'bitcoin' ? 'Assina a mensagem com o endereco P2WPKH (bc1q) que pagou (BIP-322 simple ou signmessage) e repete o pedido com X-PAYMENT = base64 da prova.'
      : 'Assina a mensagem (personal_sign) com a carteira que pagou e repete o pedido com X-PAYMENT = base64 da prova. Carteiras de contrato: usa a via EIP-3009 do x402.',
    prova };
}

// { ok:true } ou { ok:false, erro, assinar }. `pagador` vem sempre da cadeia, nunca do pedido.
export function conferirPagador({ servico, rede, tx, pagador, prova, agoraMs = Date.now() }) {
  const falha = (erro) => ({ ok: false, erro, assinar: pedidoDeAssinatura({ servico, rede, tx }, agoraMs) });
  if (!pagador) return falha('payer_unknown');
  if (!prova) return falha('wallet_signature_required');
  const t = Date.parse(prova.issuedAt);
  if (!Number.isFinite(t) || agoraMs - t > JANELA_PROVA_S * 1000 || t - agoraMs > 60000) return falha('signature_expired');
  const mensagem = mensagemDeProva({ servico, rede, tx, issuedAt: prova.issuedAt, nonce: prova.nonce });
  let certa = false;
  try {
    certa = rede === 'bitcoin' ? verificarBitcoin(pagador, mensagem, prova.signature)
      : recuperarEndereco(mensagem, prova.signature).toLowerCase() === String(pagador).toLowerCase();
  } catch { certa = false; }
  return certa ? { ok: true } : falha('wallet_signature_invalid');
}
