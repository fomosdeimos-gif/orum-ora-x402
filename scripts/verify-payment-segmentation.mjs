import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { paymentQueries, paymentSegmentation } from '../supabase/functions/ora-ferramentas/payment-segmentation.ts';
const queries = paymentQueries('ora_x402_tentativas?observed_at=gte.2026-11-29');
assert.equal(queries.length, 6);
for (const query of queries) {
  assert.ok(query.includes('or(internal.is.null,internal.eq.false)'));
  assert.ok(query.includes('select=id'));
}
assert.ok(queries[0].includes('method.in.(HEAD,OPTIONS)'));
assert.ok(queries[1].includes('method.is.null,method.not.in.(HEAD,OPTIONS)'));
assert.ok(queries[1].includes('machine_class.is.null,machine_class.not.in.('));
assert.throws(() => paymentSegmentation([1]));
assert.throws(() => paymentSegmentation([1,-1,0,0,0,0]));
const ctx = {globalThis:{}}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL('../escolha-v0.js', import.meta.url),'utf8'),ctx);
const evaluate = ctx.globalThis.ORUMChoiceV0.evaluate;
const funnel = {attempts:{by_stage:{payment_present:{non_internal_or_unknown:1},payment_rejected:{non_internal_or_unknown:6}},payment_segmentation:paymentSegmentation([1,0,6,0,0,0])},payments:{external_confirmed_count:0}};
let result = evaluate({},funnel);
assert.equal(result.escolha.id,'observar_progressao');
assert.equal(result.sinais.comprovativos_24h,1); // legacy technical signal preserved
assert.equal(result.segmentacao_pagamentos.comprovativos_candidatos,0);
assert.equal(result.segmentacao_pagamentos.sondagens,1);
funnel.attempts.payment_segmentation=paymentSegmentation([1,1,6,0,0,0]);
assert.equal(evaluate({},funnel).escolha.id,'acompanhar_comprovativo');
funnel.attempts.payment_segmentation=paymentSegmentation([1,0,6,1,0,0]);
assert.equal(evaluate({},funnel).escolha.id,'diagnosticar_rejeicao');
funnel.attempts.payment_segmentation=paymentSegmentation([1,0,6,0,0,1]);
assert.equal(evaluate({},funnel).escolha.id,'verificar_liquidacao');
assert.equal(evaluate({},{}).segmentacao_pagamentos,null);
console.log('payment segmentation: probes, candidates, missing data and decision paths pass');
