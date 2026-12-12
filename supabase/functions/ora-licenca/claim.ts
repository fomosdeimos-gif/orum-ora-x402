// Prova por transaction hash: so a carteira que pagou pode reclamar a licenca.
// A assinatura e personal_sign (EOA ou ERC-1271); nunca move fundos.
export const CLAIM_WINDOW_SECONDS = 300;
export type ClaimProof = { issued_at: number; nonce: string; signature: string };
export type ClaimScope = { tier: string; obraId: string; sha256: string; tx: string };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function claimMessage(s: ClaimScope, issuedAt: number, nonce: string): string {
  return `ORUM: reclamar licenca paga\nDomain: https://ora-x402-gateway.vercel.app/licenca/${s.tier}\nChain ID: 8453\nTransaction: ${s.tx.toLowerCase()}\nWork: ${s.obraId}\nSHA-256: ${s.sha256}\nIssued At: ${issuedAt}\nNonce: ${nonce}\nScope: issue this licence to the paying wallet only; no payment or asset transfer`;
}

export function readClaimProof(parsed: Record<string, unknown> | null, now: number): ClaimProof | null {
  if (!parsed) return null;
  const { issued_at, nonce, signature } = parsed as Record<string, unknown>;
  if (!Number.isSafeInteger(issued_at) || typeof nonce !== 'string' || !UUID.test(nonce)) return null;
  if (typeof signature !== 'string' || !/^0x(?:[a-fA-F0-9]{2}){1,4096}$/.test(signature)) return null;
  const age = Math.floor(now / 1000) - (issued_at as number);
  if (age < -30 || age > CLAIM_WINDOW_SECONDS) return null;
  return { issued_at: issued_at as number, nonce, signature };
}

export function claimRequest(s: ClaimScope, now: number) {
  const issued_at = Math.floor(now / 1000), nonce = crypto.randomUUID();
  return { schema: 'orum-license-claim/v1', transactionHash: s.tx, issued_at, nonce, message: claimMessage(s, issued_at, nonce),
    signature_valid_seconds: CLAIM_WINDOW_SECONDS, payment_required: false,
    instruction: 'Sign the exact UTF-8 message with the wallet that sent the USDC (personal_sign), then repeat the same GET with X-PAYMENT = base64 of {"transactionHash","issued_at","nonce","signature"}. Do not send another transfer.' };
}
