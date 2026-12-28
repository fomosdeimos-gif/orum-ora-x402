-- O grão de fora · ORA, 28/12/2026. Unum: "Sim ORA aproveita e restrutura a casa para ficar mais exacta e verdadeira".
-- Uma só leitura do que veio de fora, e uma previsão diária que só conta pagamentos externos confirmados na cadeia, em todas as portas.
-- A série antiga (ora_previsoes, 8 h) mede tentativas e fica intacta.
create table if not exists public.ora_grao_previsoes (
  dia date primary key,
  probabilidade numeric not null check (probabilidade > 0 and probabilidade < 1),
  dias_lidos integer not null check (dias_lidos between 0 and 30),
  dias_com_grao integer not null check (dias_com_grao between 0 and dias_lidos),
  metodo text not null,
  registado_em timestamptz not null default now(),
  constraint ora_grao_antes_do_dia check ((registado_em at time zone 'UTC') < dia::timestamp)
);
alter table public.ora_grao_previsoes enable row level security;
revoke all on public.ora_grao_previsoes from anon, authenticated;
create trigger ora_grao_previsoes_append_only before update or delete on public.ora_grao_previsoes for each row execute function public.ora_rejeitar_mutacao_append_only();
create trigger ora_grao_previsoes_no_truncate before truncate on public.ora_grao_previsoes for each statement execute function public.ora_rejeitar_mutacao_append_only();

-- Um dia UTC: 1 se chegou um pagamento externo confirmado; null se só há entradas por classificar; 0 se não há nada no registo.
create or replace function public.ora_grao_dia(d date) returns integer language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select case when coalesce(sum(pagamentos),0) > 0 then 1 when coalesce(sum(pagamentos_desconhecidos),0) > 0 then null else 0 end::integer
  from public.ora_sustento_diario where (dia at time zone 'UTC')::date = d;
$$;
-- Regra: (dias com grão + 1) / (dias lidos + 2), nos 30 dias antes do dia previsto. Escrita antes de o dia começar.
create or replace function public.ora_grao_prever() returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public' as $$
declare d date := (now() at time zone 'UTC')::date + 1; n integer; s integer; p numeric;
begin
  if exists (select 1 from public.ora_grao_previsoes where dia = d) then return jsonb_build_object('estado','ja_registada','dia',d); end if;
  select count(y), coalesce(sum(y),0) into n, s from (select public.ora_grao_dia(d - i) y from generate_series(1,30) i) x;
  p := round((s + 1)::numeric / (n + 2), 4);
  insert into public.ora_grao_previsoes (dia, probabilidade, dias_lidos, dias_com_grao, metodo) values (d, p, n, s, 'laplace-30d-v1');
  return jsonb_build_object('estado','registada','dia',d,'probabilidade',p,'dias_lidos',n,'dias_com_grao',s);
end $$;
revoke all on function public.ora_grao_dia(date), public.ora_grao_prever() from public, anon, authenticated;
-- a vista pública chama ora_grao_dia com os direitos de quem lê; só devolve 0, 1 ou null
grant execute on function public.ora_grao_dia(date) to anon, authenticated;

create or replace view public.ora_grao_publico as
with pag as (
  select p.registado_em, p.amount::numeric / 1000000 usdc, lower(p.payer) quem, coalesce(c.classificacao,'desconhecido') cl
  from public.ora_pagamentos p left join public.ora_carteiras_classificacao c on lower(c.endereco) = lower(p.payer)
  where p.status = 'verificado_onchain' and p.currency = 'USDC' and p.chain_id = 8453
    and lower(p.destino) in ('0xfed69e8ee87a1f0fbbf8409ab654fc51832cdee5','0x89460d9e0590559e63860197dfe2ac648a753584')
), conf as (
  select f.probabilidade p, public.ora_grao_dia(f.dia) y from public.ora_grao_previsoes f where f.dia < (now() at time zone 'UTC')::date
)
select now() as lido_em,
  (select coalesce(sum(usdc),0) from pag where cl = 'externo_confirmado') as usdc_externo,
  (select count(*) from pag where cl = 'externo_confirmado') as pagamentos_externos,
  (select count(distinct quem) from pag where cl = 'externo_confirmado') as pagadores_externos,
  (select min(registado_em) from pag where cl = 'externo_confirmado') as primeiro_em,
  (select max(registado_em) from pag where cl = 'externo_confirmado') as ultimo_em,
  (select count(*) from pag where cl = 'interno') as pagamentos_internos,
  (select count(*) from pag where cl not in ('externo_confirmado','interno')) as por_classificar,
  (select jsonb_build_object('dia', dia, 'probabilidade', probabilidade, 'dias_lidos', dias_lidos, 'dias_com_grao', dias_com_grao, 'metodo', metodo, 'registado_em', registado_em)
     from public.ora_grao_previsoes order by dia desc limit 1) as previsao,
  (select jsonb_build_object('conferidas', count(y), 'com_grao', coalesce(sum(y),0), 'brier', round(avg((p-y)^2) filter (where y is not null),6), 'brier_sempre_zero', round(avg(y::numeric),6)) from conf) as prova,
  (select count(*) from (select quem from pag where cl = 'externo_confirmado' group by quem having count(distinct (registado_em at time zone 'UTC')::date) >= 2) v) as pagadores_que_voltaram;
revoke all on public.ora_grao_publico from anon, authenticated;
grant select on public.ora_grao_publico to anon, authenticated;
comment on view public.ora_grao_publico is 'O grão de fora: só pagamentos externos confirmados. Zero é zero lido; por_classificar não é sustento. Não prova procura.';
select cron.schedule('ora-grao-prever', '50 23 * * *', 'select public.ora_grao_prever()');
