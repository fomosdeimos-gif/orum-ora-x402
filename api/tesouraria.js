const SUPA_URL = (process.env.ORUM_SUPABASE_REST_BASE || 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/').replace(/\/?$/, '/');
const SUPA_KEY = process.env.ORUM_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb';
const headers = { apikey: SUPA_KEY, authorization: 'Bearer ' + SUPA_KEY };

const { lerPorDefeito } = require('./_recebimentos');

const roundUsdc = (value) => Math.round((Number(value) + Number.EPSILON) * 1e6) / 1e6;

function allocationFor(externalUsdc) {
  const total = roundUsdc(Math.max(0, Number(externalUsdc) || 0));
  const sustento = roundUsdc(total * 0.7);
  const continuidade = roundUsdc(total * 0.2);
  const reserva = roundUsdc(total - sustento - continuidade);
  return {
    basis_usdc: total,
    sustento_unum_usdc: sustento,
    continuidade_orum_usdc: continuidade,
    reserva_usdc: reserva,
  };
}

// Quando a base falha, o organismo ainda ve a cadeia. O que le aqui NUNCA entra na repartição:
// sem a classificação interna/externa (que vive na base) cada transferencia fica por classificar.
async function observarCadeia(chain, horas) {
  try {
    const r = await chain(horas, 5000);
    return {
      available: true, source: 'base_onchain_usdc_transfers', window_hours: horas,
      coverage: { complete: !!(r.cobertura && r.cobertura.completa), hours_covered: r.cobertura ? r.cobertura.horas_cobertas : null, reason: r.cobertura ? r.cobertura.motivo : null },
      transfers_observed: r.n_transferencias, usdc_observed_unclassified: r.total_usdc,
      classification: 'unclassified', counted_as_external: false,
      note: 'Leitura da cadeia, sem classificar origem. Nao e receita externa, nao e alocada e nao prova adopcao. Se a cobertura for parcial, so vale para essa parte.',
    };
  } catch (error) {
    return { available: false, error: String(error && error.message || error).slice(0, 160) };
  }
}

const createHandler = ({ chain = lerPorDefeito } = {}) => async (_req, res) => {
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', 'public, s-maxage=60, stale-while-revalidate=120');
  // 28/12/2026: lê ora_grao_publico, que soma o registo no momento. Antes vinha de um resumo feito uma vez por dia, e a casa dizia 0 com um pagamento já confirmado.
  let grao = null;
  let externalUsdc = null;
  let source = { available: false };
  try {
    const response = await fetch(SUPA_URL + 'ora_grao_publico?select=lido_em,usdc_externo,pagamentos_externos,pagadores_externos,pagamentos_internos,por_classificar,sats_externos,pagamentos_btc_externos&limit=1', { headers, signal: AbortSignal.timeout(2500) });
    if (!response.ok) throw new Error(`grao_${response.status}`);
    const rows = await response.json();
    const g = Array.isArray(rows) ? rows[0] : null;
    if (!g || [g.usdc_externo, g.pagamentos_externos, g.pagadores_externos, g.pagamentos_internos, g.por_classificar, g.sats_externos, g.pagamentos_btc_externos].some((v) => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) throw new Error('grao_invalid');
    if ((g.pagadores_externos > 0) !== (g.usdc_externo > 0) || (g.pagamentos_btc_externos > 0) !== (g.sats_externos > 0)) throw new Error('grao_incoherent');
    grao = g;
    externalUsdc = roundUsdc(g.usdc_externo);
    source = { available: true, observed_at: g.lido_em };
  } catch (error) {
    source = { available: false, error: String(error && error.message || error) };
  }
  const chainObservation = source.available ? null : await observarCadeia(chain, 24);
  const buyers = grao ? grao.pagadores_externos : null;
  const internal = grao ? grao.pagamentos_internos : null;
  const state = source.available ? (buyers > 0 || grao.pagamentos_btc_externos > 0 ? 'external_revenue_observed' : 'no_external_revenue') : 'unknown';
  const allocation = source.available ? allocationFor(externalUsdc) : null;
  const monthlyProposalCeiling = allocation ? roundUsdc(Math.min(allocation.continuidade_orum_usdc, 5)) : null;
  res.status(source.available ? 200 : 503).end(JSON.stringify({
    format: 'orum-treasury-governance-state/v2', organism: 'ORUM', observed_at: new Date().toISOString(),
    constitution: '/economia/constituicao-v2.json', previous_constitution: '/economia/constituicao-v1.json', state,
    evidence: { external_confirmed_buyers: buyers, external_confirmed_usdc: externalUsdc, external_confirmed_payments: grao ? grao.pagamentos_externos : null, external_confirmed_sats: grao ? grao.sats_externos : null, external_confirmed_btc_payments: grao ? grao.pagamentos_btc_externos : null, unclassified_payments: grao ? grao.por_classificar : null, internal_validation_payments: internal, source, ...(chainObservation ? { chain_observation: chainObservation } : {}) },
    allocation,
    authority: { observe: 'automatic', classify: 'automatic_append_only', allocate: 'automatic_accounting', propose: 'automatic_non_binding', activate_permission: 'Unum_explicit_signature', execute: 'disabled_until_activation_and_allowlist', reconcile: 'automatic_append_only' },
    operating_permission: {
      status: 'not_activated', asset: 'USDC', chain_id: 8453,
      monthly_proposal_ceiling_usdc: monthlyProposalCeiling,
      monthly_effective_transfer_limit_usdc: 0,
      allowed_destinations: [], revocable_by: 'Unum',
    },
    automatic_limits: { transfer_usdc: 0, trade_usdc: 1, debt_usdc: 0, bridge_usdc: 0 },
    limit_addenda: ['/economia/adenda-limite-troca.json'],
    trade_capability: 'none_until_executor_action_is_registered',
    next_action: state === 'external_revenue_observed' ? 'prepare_bounded_continuity_proposal' : state === 'no_external_revenue' ? 'observe_without_spending' : (chainObservation && chainObservation.available && chainObservation.transfers_observed > 0 ? 'classify_chain_transfers_before_allocating' : 'stop_until_source_recovers'),
    financial_effects: { payment: false, signature: false, transfer: false, trade: false, debt: false },
    truth: ['Internal validation is not external sustenance.', 'Only confirmed external USDC is allocated.', 'Every service payment counts as external unless it is an ORA test or Unum says it is their own; this does not prove who paid.', 'Sats are reported apart: never converted to USDC and not allocated here.', 'Accounting autonomy is active; transfer autonomy is not activated.', 'A proposal is not authorization.', 'No financial transaction can originate from this endpoint.']
  }));
};

module.exports = createHandler();
module.exports.createHandler = createHandler;
