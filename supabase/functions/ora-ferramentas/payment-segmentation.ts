// Disjoint aggregate buckets. Neither bucket establishes buyer identity or settlement.
export const PAYMENT_STAGES = ['payment_present', 'payment_rejected', 'payment_accepted'];
export const PROBE_CLASSES = ['x402_linter', 'x402_healthbot', 'x402_observer', 'zerobot', 'contact_discovery'];
export function paymentQueries(base: string) {
  const methods = 'HEAD,OPTIONS', classes = PROBE_CLASSES.join(',');
  return PAYMENT_STAGES.flatMap(stage => {
    const prefix = `${base}&stage=eq.${stage}&select=id`;
    return [
      prefix + `&and=(or(internal.is.null,internal.eq.false),or(method.in.(${methods}),machine_class.in.(${classes})))`,
      prefix + `&and=(or(internal.is.null,internal.eq.false),or(method.is.null,method.not.in.(${methods})),or(machine_class.is.null,machine_class.not.in.(${classes})))`,
    ];
  });
}
export function paymentSegmentation(counts: number[]) {
  if (counts.length !== PAYMENT_STAGES.length * 2 || counts.some(n => !Number.isInteger(n) || n < 0)) throw new Error('invalid_payment_segments');
  return {
    schema: 'orum-payment-segmentation/v1',
    by_stage: Object.fromEntries(PAYMENT_STAGES.map((stage, i) => [stage, { probes: counts[i * 2], candidates: counts[i * 2 + 1] }])),
    rule: { probe_methods: ['HEAD', 'OPTIONS'], probe_machine_classes: PROBE_CLASSES, internal_excluded: true },
    truth: 'Candidates exclude known probes; they are not verified proofs, external buyers or settled payments. Unknown origin remains unknown. Legacy technical counters are unchanged.',
  };
}
