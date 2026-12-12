-- A travessia medida cada dia (Unum, 12/12/2026: "Eu autorizo"; livro 1803; regra em contratos/travessia-v1.json).
-- Só contagens por dia UTC fechado, sem dados pessoais. Só se acrescenta. Leitura pública; escrita só pela função.
create table public.ora_travessia_diaria (
  dia date primary key,
  medido boolean not null,
  toca integer, pede integer, traz integer, passa integer,
  fechado_em timestamptz not null default now(),
  check (case when medido then toca is not null and pede is not null and traz is not null and passa is not null and passa <= traz and traz <= toca and pede <= toca
              else toca is null and pede is null and traz is null and passa is null end)
);
alter table public.ora_travessia_diaria enable row level security;
revoke all on public.ora_travessia_diaria from anon, authenticated;
grant select on public.ora_travessia_diaria to anon, authenticated;
create policy ora_travessia_leitura on public.ora_travessia_diaria for select to anon, authenticated using (true);

create function public.ora_travessia_so_acrescenta() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'ora_travessia_diaria: so se acrescenta'; end $$;
create trigger ora_travessia_so_acrescenta before update or delete or truncate on public.ora_travessia_diaria
  for each statement execute function public.ora_travessia_so_acrescenta();

create function public.ora_travessia_fechar() returns integer language sql security definer set search_path = public as $$
  with dias as (
    select g::date as dia from generate_series(timestamp '2026-11-28', (now() at time zone 'utc')::date - 1, interval '1 day') g
  ), contas as (
    select d.dia,
      count(a.id) > 0 as medido,
      count(a.id) filter (where f) as toca,
      count(a.id) filter (where f and a.status_code = 402) as pede,
      count(a.id) filter (where f and t) as traz,
      count(a.id) filter (where f and t and a.status_code between 200 and 299) as passa
    from dias d
    left join lateral (
      select id, status_code,
        (interno is false and coalesce(user_agent, '') not ilike 'ORUM-%') as f,
        (tem_pagamento is true and coalesce(metodo, '') <> 'HEAD' and status_code is not null and status_code not in (402, 409)) as t
      from ora_acessos_log
      where created_at >= (d.dia::timestamp at time zone 'utc') and created_at < ((d.dia + 1)::timestamp at time zone 'utc')
    ) a on true
    group by d.dia
  ), novas as (
    insert into ora_travessia_diaria (dia, medido, toca, pede, traz, passa)
    select dia, medido,
      case when medido then toca end, case when medido then pede end,
      case when medido then traz end, case when medido then passa end
    from contas order by dia
    on conflict (dia) do nothing
    returning 1
  )
  select count(*)::integer from novas
$$;
revoke execute on function public.ora_travessia_fechar() from public, anon, authenticated;
revoke execute on function public.ora_travessia_so_acrescenta() from public, anon, authenticated;

select cron.schedule('ora-travessia-fechar', '20 0 * * *', 'select public.ora_travessia_fechar();');
select public.ora_travessia_fechar();
