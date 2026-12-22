create table public.ora_travessia_pede_origem (
  dia date primary key, pede bigint not null, robos_declarados bigint not null, nossos_mal_contados bigint not null, por_identificar bigint not null,
  regra text not null default 'pede-origem-v1', fechado_em timestamptz not null default now(),
  check (pede = robos_declarados + nossos_mal_contados + por_identificar));
comment on table public.ora_travessia_pede_origem is 'Quem faz o pede da travessia, pelo user-agent declarado (não provado). Por identificar não quer dizer pessoa nem comprador. Só acrescenta.';
alter table public.ora_travessia_pede_origem enable row level security;
create policy leitura_publica on public.ora_travessia_pede_origem for select to anon, authenticated using (true);
revoke all on public.ora_travessia_pede_origem from anon, authenticated;
grant select on public.ora_travessia_pede_origem to anon, authenticated;
create function public.ora_travessia_pede_origem_fechar() returns integer language sql security definer set search_path = public, pg_temp as $$
 with c as (
  select t.dia, count(a.id) pede,
   count(a.id) filter (where a.r) robos, count(a.id) filter (where a.nosso and not a.r) nossos
  from ora_travessia_diaria t left join lateral (
   select id, coalesce(user_agent,'') ~* '(bot|probe|crawler|monitor|observer|lint|catalog|harvest|index/|liveness|health|spotcheck)' r,
     coalesce(user_agent,'') ilike 'PostgreSQL %' nosso
   from ora_acessos_log where interno is false and coalesce(user_agent,'') not ilike 'ORUM-%' and status_code = 402
     and created_at >= (t.dia::timestamp at time zone 'utc') and created_at < ((t.dia+1)::timestamp at time zone 'utc')) a on true
  where t.medido and not exists (select 1 from ora_travessia_pede_origem o where o.dia = t.dia)
  group by t.dia
 ), n as (insert into ora_travessia_pede_origem(dia,pede,robos_declarados,nossos_mal_contados,por_identificar)
  select dia,pede,robos,nossos,pede-robos-nossos from c on conflict (dia) do nothing returning 1)
 select count(*)::int from n $$;
revoke all on function public.ora_travessia_pede_origem_fechar() from public, anon, authenticated;
select public.ora_travessia_pede_origem_fechar();
select cron.schedule('ora-travessia-pede-origem','27 0 * * *','select public.ora_travessia_pede_origem_fechar()');
