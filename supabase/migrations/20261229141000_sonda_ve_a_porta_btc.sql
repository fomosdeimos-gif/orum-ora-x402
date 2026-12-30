-- A sonda das portas passa a bater também em /btc. Aplica-se depois de a porta estar em produção, para não registar uma recusa falsa.
-- Muda só a lista, no texto da função viva; pára se não a encontrar exactamente uma vez.
do $m$
declare d text := pg_get_functiondef('public.ora_sonda_portas_tick()'::regprocedure); alvo text := 'array[''/gas'', ''/leitura'',';
begin
  if (length(d) - length(replace(d, alvo, ''))) / length(alvo) <> 1 then raise exception 'texto esperado nao encontrado uma vez'; end if;
  execute replace(d, alvo, 'array[''/gas'', ''/btc'', ''/leitura'',');
end $m$;
