-- A porta /gas cobra 0,002 USDC e o vigia só levava à contabilidade entradas a partir de 0,01: um pagamento de fora por /gas não se veria.
-- Muda só o limiar, no texto da função viva; pára se não o encontrar exactamente uma vez.
do $m$
declare d text := pg_get_functiondef('public.ora_onchain_reconciliar_ciclo()'::regprocedure);
begin
  if (length(d) - length(replace(d, 'v_amount >= 10000 then', ''))) / length('v_amount >= 10000 then') <> 1 then
    raise exception 'texto esperado nao encontrado uma vez';
  end if;
  execute replace(d, 'v_amount >= 10000 then', 'v_amount >= 2000 then');
end $m$;
