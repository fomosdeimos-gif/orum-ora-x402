import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const handler = require('../api/tesouraria');
const constitution = JSON.parse(await readFile(new URL('../economia/constituicao-v2.json', import.meta.url)));
assert.equal(constitution.format, 'orum-financial-constitution/v2');
assert.equal(constitution.operating_permission.maximum_usdc_per_month, 5);
assert.equal(constitution.operating_permission.effective_transfer_limit_usdc, 0);
assert.deepEqual(constitution.operating_permission.allowed_destinations, []);
assert.equal(constitution.absolute_limits.automatic_trade_usdc, 0);
assert.equal(constitution.absolute_limits.automatic_debt_usdc, 0);
assert.equal(constitution.custody.legal_and_signing_authority, 'Unum');
global.fetch = async () => ({ ok: true, json: async () => [{ lido_em: '2026-08-10T21:45:00Z', usdc_externo: 0, pagamentos_externos: 0, pagadores_externos: 0, pagamentos_internos: 19, por_classificar: 0, sats_externos: 0, pagamentos_btc_externos: 0 }] });
let statusCode; let body;
const response = { setHeader() {}, status(code) { statusCode = code; return this; }, end(value) { body = JSON.parse(value); } };
await handler({}, response);
assert.equal(statusCode, 200);
assert.equal(body.format, 'orum-treasury-governance-state/v2');
assert.equal(body.state, 'no_external_revenue');
assert.equal(body.evidence.external_confirmed_buyers, 0);
assert.equal(body.evidence.external_confirmed_usdc, 0);
assert.equal(body.evidence.internal_validation_payments, 19);
assert.deepEqual(body.allocation, { basis_usdc: 0, sustento_unum_usdc: 0, continuidade_orum_usdc: 0, reserva_usdc: 0 });
assert.equal(body.next_action, 'observe_without_spending');
assert.deepEqual(body.financial_effects, { payment: false, signature: false, transfer: false, trade: false, debt: false });
// Tecto de troca de 1 USDC por adenda (Unum, 10/11/2026); a v2 continua a 0 e o executor não tem acção de troca.
assert.deepEqual(body.automatic_limits, { transfer_usdc: 0, trade_usdc: 1, debt_usdc: 0, bridge_usdc: 0 });
assert.deepEqual(body.limit_addenda, ['/economia/adenda-limite-troca.json']);
assert.equal(body.trade_capability, 'none_until_executor_action_is_registered');
assert.equal(body.operating_permission.monthly_proposal_ceiling_usdc, 0);
assert.equal(body.operating_permission.monthly_effective_transfer_limit_usdc, 0);

global.fetch = async () => ({ ok: true, json: async () => [{ lido_em: '2026-08-12T10:00:00Z', usdc_externo: 10, pagamentos_externos: 2, pagadores_externos: 1, pagamentos_internos: 19, por_classificar: 0, sats_externos: 0, pagamentos_btc_externos: 0 }] });
statusCode = null; body = null;
await handler({}, response);
assert.equal(statusCode, 200);
assert.equal(body.state, 'external_revenue_observed');
assert.deepEqual(body.allocation, { basis_usdc: 10, sustento_unum_usdc: 7, continuidade_orum_usdc: 2, reserva_usdc: 1 });
assert.equal(body.operating_permission.monthly_proposal_ceiling_usdc, 2);
assert.equal(body.operating_permission.monthly_effective_transfer_limit_usdc, 0);
assert.equal(body.next_action, 'prepare_bounded_continuity_proposal');

// Só Bitcoin: há receita de fora, em sats, sem a converter nem a repartir em USDC.
global.fetch = async () => ({ ok: true, json: async () => [{ lido_em: '2026-12-30T10:00:00Z', usdc_externo: 0, pagamentos_externos: 0, pagadores_externos: 0, pagamentos_internos: 26, por_classificar: 0, sats_externos: 790, pagamentos_btc_externos: 1 }] });
await handler({}, response);
assert.deepEqual([statusCode, body.state, body.evidence.external_confirmed_usdc, body.evidence.external_confirmed_sats, body.evidence.external_confirmed_btc_payments, body.allocation.basis_usdc], [200, 'external_revenue_observed', 0, 790, 1, 0]);

// Uma leitura incoerente ou torta não vira zero: fica por ler.
for (const torto of [{ usdc_externo: 1, pagadores_externos: 0 }, { usdc_externo: null }, { pagadores_externos: '1' }, { sats_externos: 5 }, { pagamentos_btc_externos: 1 }, { sats_externos: undefined }]) {
  global.fetch = async () => ({ ok: true, json: async () => [{ lido_em: '2026-12-28T20:00:00Z', usdc_externo: 0, pagamentos_externos: 0, pagadores_externos: 0, pagamentos_internos: 26, por_classificar: 0, sats_externos: 0, pagamentos_btc_externos: 0, ...torto }] });
  await handler.createHandler({ chain: async () => ({ n_transferencias: 0, total_usdc: 0, cobertura: {} }) })({}, response);
  assert.deepEqual([statusCode, body.state, body.evidence.external_confirmed_usdc], [503, 'unknown', null]);
}

// Base em baixo: a cadeia e observada mas nunca alocada nem contada como externa
const run = async (fetchImpl, chain) => {
  global.fetch = fetchImpl;
  let code; let out; let chamadas = 0;
  const res = { setHeader() {}, status(c) { code = c; return this; }, end(v) { out = JSON.parse(v); } };
  await handler.createHandler({ chain: async (...a) => { chamadas += 1; return chain(...a); } })({}, res);
  return { code, out, chamadas };
};
const baseDown = async () => ({ ok: false, status: 402, json: async () => ({}) });
let r = await run(baseDown, async () => ({ n_transferencias: 2, total_usdc: 0.5, cobertura: { completa: false, horas_cobertas: 5, motivo: 'archive' } }));
assert.equal(r.code, 503);
assert.equal(r.out.state, 'unknown');
assert.equal(r.out.allocation, null);
assert.equal(r.out.evidence.external_confirmed_usdc, null);
assert.equal(r.out.evidence.chain_observation.classification, 'unclassified');
assert.equal(r.out.evidence.chain_observation.counted_as_external, false);
assert.equal(r.out.evidence.chain_observation.coverage.complete, false);
assert.equal(r.out.evidence.chain_observation.transfers_observed, 2);
assert.equal(r.out.next_action, 'classify_chain_transfers_before_allocating');
assert.equal(r.out.operating_permission.monthly_proposal_ceiling_usdc, null);
assert.equal(r.out.operating_permission.monthly_effective_transfer_limit_usdc, 0);
assert.deepEqual(r.out.financial_effects, { payment: false, signature: false, transfer: false, trade: false, debt: false });
r = await run(baseDown, async () => ({ n_transferencias: 0, total_usdc: 0, cobertura: { completa: true, horas_cobertas: 24 } }));
assert.equal(r.out.next_action, 'stop_until_source_recovers');
assert.equal(r.out.allocation, null);
r = await run(baseDown, async () => { throw new Error('nenhuma fonte serviu'); });
assert.equal(r.code, 503);
assert.equal(r.out.evidence.chain_observation.available, false);
assert.equal(r.out.next_action, 'stop_until_source_recovers');
// base viva: a cadeia nem e lida
r = await run(async () => ({ ok: true, json: async () => [{ lido_em: '2026-10-15T00:00:00Z', usdc_externo: 0, pagamentos_externos: 0, pagadores_externos: 0, pagamentos_internos: 21, por_classificar: 0, sats_externos: 0, pagamentos_btc_externos: 0 }] }), async () => ({}));
assert.equal(r.code, 200);
assert.equal(r.chamadas, 0);
assert.equal(r.out.evidence.chain_observation, undefined);

console.log(JSON.stringify({ verified: true, state: body.state, allocation: body.allocation, effective_transfer_usdc: 0 }));
