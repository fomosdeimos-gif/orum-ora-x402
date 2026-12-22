-- 22/12/2026: ora_afericao_publica demorava 4,6 s em média e tocava no corte de 8 s; então o /pulso dizia afericao=null.
-- Mesmos campos e mesmas definições; muda só a forma de contar. A migração falha se o resultado não for igual ao anterior.
do $m$
declare antigo jsonb; novo jsonb;
begin
  antigo := public.ora_afericao_publica();
  execute $f$
create or replace function public.ora_afericao_publica()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
with total as (
  select count(*)::bigint as n, count(user_agent) filter (where user_agent is not null) as com_ua, sum(n)::bigint as pedidos
  from (select user_agent, count(*) as n from ora_acessos_log where interno = false group by user_agent) a
),
dia as materialized (select user_agent, servico from ora_acessos_log where interno = false and created_at > now() - interval '24 hours'),
v as (
  select user_agent, count(*) as d
  from (select distinct user_agent, (created_at at time zone 'UTC')::date as dd from ora_acessos_log
        where interno = false and created_at > now() - interval '7 days' and user_agent is not null) b
  group by user_agent
)
select jsonb_build_object(
  'pedidos_total', (select coalesce(pedidos, 0) from total),
  'pedidos_24h', (select count(*) from dia),
  'assinaturas_total', (select com_ua from total),
  'assinaturas_24h', (select count(distinct user_agent) from dia),
  'assinaturas_7d', (select count(*) from v),
  'calor_voltaram_7d', (select count(*) from v where d >= 2),
  'sentidos_servicos_24h', (select coalesce(jsonb_object_agg(s, n), '{}'::jsonb) from (select coalesce(servico, '?') as s, count(*) as n from dia group by 1) x)
)
$function$
$f$;
  novo := public.ora_afericao_publica();
  if novo is distinct from antigo then raise exception 'resultado diferente: % vs %', antigo, novo; end if;
end $m$;
