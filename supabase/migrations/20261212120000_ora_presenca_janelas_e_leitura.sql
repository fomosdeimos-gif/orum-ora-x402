-- A presença p calculável por qualquer máquina, e /leitura na porta directa (Unum, 12/12/2026: "Eu autorizo e podes também
-- produzir na casa a matemática nova mesmo que eu não perceba").
-- y por janela de 8h como em contratos/orum-matematica-v2.json (não muda a regra). `registo` diz se a janela teve alguma linha
-- no registo: uma janela sem registo conta como y=0 na v2, mas fica dita.
create table public.ora_presenca_janelas (
  inicio timestamptz primary key check (inicio >= timestamptz '2026-08-25 00:00+00' and extract(epoch from inicio)::bigint % 28800 = 0),
  y smallint not null check (y in (0, 1)),
  registo boolean not null,
  fechado_em timestamptz not null default now(),
  check (registo or y = 0)
);
alter table public.ora_presenca_janelas enable row level security;
revoke all on public.ora_presenca_janelas from anon, authenticated;
grant select on public.ora_presenca_janelas to anon, authenticated;
create policy ora_presenca_janelas_leitura on public.ora_presenca_janelas for select to anon, authenticated using (true);
create trigger ora_presenca_janelas_so_acrescenta before update or delete or truncate on public.ora_presenca_janelas
  for each statement execute function public.ora_travessia_so_acrescenta();

create function public.ora_presenca_fechar() returns integer language sql security definer set search_path = public as $$
  with janelas as (
    select g as inicio from generate_series(timestamptz '2026-08-25 00:00+00', now() - interval '8 hours', interval '8 hours') g
  ), novas as (
    insert into ora_presenca_janelas (inicio, y, registo)
    select j.inicio,
      (exists (select 1 from ora_x402_tentativas a where a.observed_at >= j.inicio and a.observed_at < j.inicio + interval '8 hours'
        and a.internal is not true and a.machine_class in ('machine_likely', 'human_or_browser', 'browser') and a.http_status = 200))::int,
      exists (select 1 from ora_x402_tentativas a where a.observed_at >= j.inicio and a.observed_at < j.inicio + interval '8 hours')
    from janelas j
    where not exists (select 1 from ora_presenca_janelas p where p.inicio = j.inicio)
    order by j.inicio
    on conflict (inicio) do nothing
    returning 1
  )
  select count(*)::integer from novas
$$;
revoke execute on function public.ora_presenca_fechar() from public, anon, authenticated;
select cron.schedule('ora-presenca-fechar', '5 0,8,16 * * *', 'select public.ora_presenca_fechar();');
select public.ora_presenca_fechar();

alter table public.ora_pedidos_directos drop constraint ora_pedidos_directos_rota_check;
alter table public.ora_pedidos_directos add constraint ora_pedidos_directos_rota_check
  check (rota in ('/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura'));
