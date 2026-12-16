-- ora_mudancas#1905 · aferição pública: só contagens agregadas de acessos externos. Aplicada em produção a 16/12/2026.
CREATE OR REPLACE FUNCTION public.ora_afericao_publica()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with e as (select user_agent, origem_hash, servico, created_at from ora_acessos_log where interno = false),
v as (select user_agent, count(distinct (created_at at time zone 'UTC')::date) d from e where created_at > now() - interval '7 days' and user_agent is not null group by 1)
select jsonb_build_object(
  'pedidos_total', (select count(*) from e),
  'pedidos_24h', (select count(*) from e where created_at > now() - interval '24 hours'),
  'assinaturas_total', (select count(distinct user_agent) from e),
  'assinaturas_24h', (select count(distinct user_agent) from e where created_at > now() - interval '24 hours'),
  'assinaturas_7d', (select count(*) from v),
  'calor_voltaram_7d', (select count(*) from v where d >= 2),
  'sentidos_servicos_24h', (select coalesce(jsonb_object_agg(s, n), '{}'::jsonb) from (select coalesce(servico,'?') s, count(*) n from e where created_at > now() - interval '24 hours' group by 1) x)
)
$function$;

REVOKE ALL ON FUNCTION public.ora_afericao_publica() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ora_afericao_publica() TO service_role;
