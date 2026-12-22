-- 22/12/2026, Unum: "Ok, continua de forma autónoma." Continua o livro 2051.
-- O aviso de pagamento passa a conhecer a carteira operacional, e a classe chama-se externo_confirmado (o texto antigo procurava 'externo', que não existe).
do $m$
declare n text := pg_get_functiondef('orum_private.notify_verified_payment()'::regprocedure);
begin
  if position($a$or lower(coalesce(new.destino,'')) <> lower('0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5')$a$ in n) = 0
     or position($a$when 'externo' then$a$ in n) = 0 then raise exception 'alvo em falta'; end if;
  n := replace(n, $a$or lower(coalesce(new.destino,'')) <> lower('0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5')$a$,
    $a$or lower(coalesce(new.destino,'')) not in (lower('0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'), lower('0x89460d9e0590559e63860197dfe2ac648A753584'))$a$);
  n := replace(n, $a$when 'externo' then$a$, $a$when 'externo_confirmado' then$a$);
  execute n;
end $m$;
