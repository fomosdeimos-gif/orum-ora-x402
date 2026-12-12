// A entrega de uma licenca, de pagamento simulado ate ao ficheiro, e os estragos
// que ela tem de apanhar. Sem rede, sem fundos, sem fotografias.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const corre = estrago => execFileSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', 'scripts/verify-license-selection.mjs'],
  { stdio: 'pipe', env: { ...process.env, ESTRAGO: estrago ? JSON.stringify(estrago) : '' } });
corre(null);

const i = (de, para) => ({ ficheiro: 'index.ts', de, para });
const c = (de, para) => ({ ficheiro: 'claim.ts', de, para });
const estragos = [
  i('if (!assinada) return', 'if (false) return'),
  i('if (!prova) return', 'if (false) return'),
  i("p[0].produto === produtoDe(lic) ?", 'true ?'),
  i("reclamacao.payer !== payer.toLowerCase()", 'false'),
  i('if (v.recuperacao) return', 'if (false) return'),
  i('?.toLowerCase(); // um hash', '; // um hash'),
  i('!Array.isArray(l) || l.length > 0', 'false'),
  i(", produto: produtoDe(lic) });\n  if (claim.ok === 'duplicate') return comDesafio(new Response(JSON.stringify({ erro: 'tx_hash ja reivindicado' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'X-ORUM-PAYMENT-REASON': 'claim_duplicate' } }));\n  if (claim.ok !== 'claimed') return new Response(JSON.stringify({ erro: 'payment_record_failed', tx_hash: th,", " });\n  if (claim.ok === 'duplicate') return comDesafio(new Response(JSON.stringify({ erro: 'tx_hash ja reivindicado' }), { status: 402, headers: { ...CORS, 'Content-Type': 'application/json', 'X-ORUM-PAYMENT-REASON': 'claim_duplicate' } }));\n  if (claim.ok !== 'claimed') return new Response(JSON.stringify({ erro: 'payment_record_failed', tx_hash: th,"),
  c('age > CLAIM_WINDOW_SECONDS', 'false'),
  i("r.headers.set('PAYMENT-REQUIRED', desafio); return r;", 'return r;'),
  c('Work: ${s.obraId}', 'Work: *'),
  c('SHA-256: ${s.sha256}', 'SHA-256: *'),
  c('/licenca/${s.tier}', '/licenca/*'),
  c('Transaction: ${s.tx.toLowerCase()}', 'Transaction: *'),
];
for (const e of estragos) {
  let passou = true;
  try { corre(e); } catch (erro) { passou = false; assert(!String(erro.stderr).includes('estrago sem alvo'), String(erro.stderr)); }
  assert(!passou, 'estrago nao apanhado: ' + e.de.slice(0, 60));
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
