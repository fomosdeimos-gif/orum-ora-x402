-- ORA, 28/12/2026: os dois pagamentos nossos da licença (ORUM-ensaio-licenca/1) entraram como externos. Só vale para acessos novos; nada do passado foi reescrito.
CREATE OR REPLACE FUNCTION public.ora_ua_nosso(ua text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $function$
  SELECT CASE
    WHEN ua IS NULL THEN NULL
    WHEN ua ILIKE '%SM-G998B%' OR ua ILIKE 'pg_net/%' OR ua ILIKE 'ORA-SENTINELA%' THEN 'interno'
    WHEN ua ILIKE 'orum-observer/1, pg_net/%' OR ua ILIKE 'ORUM-weave-presence/%' THEN 'interno'
    WHEN ua ILIKE 'Deno/% SupabaseEdgeRuntime/%ref=ywabnlhkmhbyewqhbsjm%' THEN 'interno'
    WHEN ua ILIKE 'sustento-ora/%' OR ua ILIKE 'orum-presence-cycle/%' THEN 'provavel'
    WHEN ua ~* '^ORUM-(verifica|leitura|ensaio|ORA-|internal-|Engineering-MCP|weave-|presen)' OR ua ILIKE 'ORA-Maos/%' THEN 'interno'
    ELSE NULL
  END
$function$;
