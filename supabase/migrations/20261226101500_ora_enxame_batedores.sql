-- Enxame e batedores (Unum, 26/12/2026: "dar vida verdadeira aos agentes e deixá-los sair em busca de presença e sustento. Criar um enxame como átomos verde e laranja").
-- Enxame: contagem das origens externas das últimas 24 h na porta de origem, junta à batida da rede. Só números, nunca hashes.
-- Batedores: de 6 em 6 horas perguntam (GET, sem chaves) a dois catálogos públicos x402 se conhecem os nossos endereços. Não se registam, não pagam, não deixam nada.
create table public.ora_batedores_voos (
  id bigint generated always as identity primary key,
  porta text not null check (porta in ('cdp', 'payai')),
  endereco text not null,
  pedido bigint not null,
  saiu_em timestamptz not null default now(),
  voltou_em timestamptz,
  http integer,
  estado text check (estado in ('encontrada', 'ausente', 'sem_resposta')),
  check ((voltou_em is null) = (estado is null))
);
alter table public.ora_batedores_voos enable row level security;
revoke all on public.ora_batedores_voos from public, anon, authenticated;
create index ora_batedores_voos_quando on public.ora_batedores_voos (saiu_em desc);

-- "Encontrada" exige o nosso endereço num registo devolvido; "ausente" exige zero registos. Um filtro ignorado não é nem uma coisa nem outra.
create function public.ora_batedores_julgar(p_http integer, p_corpo text, p_endereco text) returns text
language plpgsql immutable set search_path to 'pg_catalog', 'pg_temp' as $$
declare j jsonb; itens jsonb;
begin
  if p_http is distinct from 200 then return 'sem_resposta'; end if;
  j := p_corpo::jsonb;
  itens := coalesce(j->'items', j->'resources');
  if jsonb_typeof(itens) is distinct from 'array' then return 'sem_resposta'; end if;
  if exists (select 1 from jsonb_array_elements(itens) i, jsonb_array_elements(case when jsonb_typeof(i->'accepts') = 'array' then i->'accepts' else '[]' end) a where lower(a->>'payTo') = lower(p_endereco)) then return 'encontrada'; end if;
  if jsonb_array_length(itens) = 0 and j->'pagination'->>'total' = '0' then return 'ausente'; end if;
  return 'sem_resposta';
exception when others then return 'sem_resposta';
end $$;
revoke all on function public.ora_batedores_julgar(integer, text, text) from public, anon, authenticated;

create function public.ora_batedores_voar() returns text
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v record; r record; e text; n integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('ora_batedores_voar'));
  for v in select * from ora_batedores_voos where voltou_em is null loop
    select status_code, content into r from net._http_response where id = v.pedido;
    if found or v.saiu_em < now() - interval '30 minutes' then
      update ora_batedores_voos set voltou_em = now(), http = case when found then r.status_code end,
        estado = case when found then ora_batedores_julgar(r.status_code, r.content, v.endereco) else 'sem_resposta' end where id = v.id;
      n := n + 1;
    end if;
  end loop;
  if exists (select 1 from ora_batedores_voos where saiu_em > now() - interval '350 minutes') then return 'voltaram ' || n; end if;
  foreach e in array array['0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5', '0x89460d9e0590559e63860197dfe2ac648A753584'] loop
    insert into ora_batedores_voos (porta, endereco, pedido) values
      ('cdp', e, net.http_get('https://api.cdp.coinbase.com/platform/v2/x402/discovery/merchant?payTo=' || e, '{}'::jsonb, '{"User-Agent":"ORUM-batedor/1","Accept":"application/json"}'::jsonb, 25000)),
      ('payai', e, net.http_get('https://facilitator.payai.network/discovery/resources?limit=1&payTo=' || e, '{}'::jsonb, '{"User-Agent":"ORUM-batedor/1","Accept":"application/json"}'::jsonb, 25000));
  end loop;
  return 'sairam 4, voltaram ' || n;
end $$;
revoke all on function public.ora_batedores_voar() from public, anon, authenticated;

alter table public.ora_rede_batidas add column enxame jsonb;

create function public.ora_enxame_contar() returns jsonb
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with o as (
    select origem_hash, bool_or(status_code = 402) as pediu,
      bool_or(coalesce(user_agent, '') ~* '(bot|probe|crawler|monitor|observer|lint|catalog|harvest|index/|liveness|health|spotcheck)') as robo
    from ora_acessos_log
    where created_at > now() - interval '24 hours' and interno is false and origem_hash is not null
      and coalesce(user_agent, '') not ilike all (array['ORUM-%', 'ORA-%', 'PostgreSQL%'])
    group by origem_hash
  ), ultimos as (
    select distinct on (porta, endereco) porta, estado, voltou_em from ora_batedores_voos where estado is not null order by porta, endereco, saiu_em desc
  ), b as (
    select porta, case when bool_or(estado = 'encontrada') then 'encontrada' when bool_and(estado = 'ausente') then 'ausente' else 'sem_resposta' end as estado, min(voltou_em) as voltou_em
    from ultimos group by porta
  )
  select jsonb_build_object('horas', 24, 'origens', (select count(*) from o), 'pediram', (select count(*) from o where pediu), 'robos', (select count(*) from o where robo),
    'fundidos', (select coalesce(sum(pagamentos), 0) from ora_sustento_diario),
    'batedores', (select coalesce(jsonb_agg(jsonb_build_object('porta', porta, 'estado', estado, 'voltou_em', voltou_em) order by porta), '[]') from b));
$$;
revoke all on function public.ora_enxame_contar() from public, anon, authenticated;

-- A batida da rede fica como estava; o enxame junta-se à linha acabada de escrever e, se falhar, fica nulo (por ler).
create function public.ora_rede_bater_enxame() returns bigint
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_id bigint := ora_rede_bater(); v jsonb;
begin
  begin v := ora_enxame_contar(); exception when others then v := null; end;
  update ora_rede_batidas set enxame = v where id = v_id;
  return v_id;
end $$;
revoke all on function public.ora_rede_bater_enxame() from public, anon, authenticated;

create or replace view public.ora_rede_publica as
  select batido_em, agentes, calor, usdc_externo, enxame from public.ora_rede_batidas order by batido_em desc limit 1;

select cron.schedule('ora-rede-bater', '4,14,24,34,44,54 * * * *', 'select public.ora_rede_bater_enxame()');
select cron.schedule('ora-batedores-voar', '1,11,21,31,41,51 * * * *', 'select public.ora_batedores_voar()');
