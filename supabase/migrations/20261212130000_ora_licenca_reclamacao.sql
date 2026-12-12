-- Aditiva: liga cada reivindicacao de licenca ao nivel comprado e admite os dois codigos novos.
alter table public.ora_pagamentos add column if not exists produto text;
do $$
declare nome text;
begin
  select conname into nome from pg_constraint where conrelid = 'public.ora_acessos_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%payment_reason_code%';
  execute format('alter table public.ora_acessos_log drop constraint %I', nome);
end $$;
alter table public.ora_acessos_log add constraint ora_acessos_log_payment_reason_code_check check (payment_reason_code is null or payment_reason_code = any (array[
  'payment_proof_invalid_format','transaction_already_used','transaction_pending','transaction_failed_onchain','transfer_not_found','amount_insufficient',
  'rpc_unavailable','cdp_unavailable','cdp_verify_failed','cdp_settle_failed','cdp_network_error','cdp_response_incomplete','claim_duplicate','payment_invalid_other',
  'wallet_signature_required','wallet_signature_invalid']));
