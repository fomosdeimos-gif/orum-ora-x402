-- Rede verde e laranja acordada (Unum, 26/12/2026: "plastificar os agentes verdes e laranja dentro da casa e do widget e acordá-los permanentemente").
-- Seis leitores deterministas, de 10 em 10 minutos. Só leem tabelas do organismo e acrescentam a sua batida.
-- Não pagam, não assinam, não contactam ninguém. O calor só vem de receita externa confirmada. Um agente que falha diz sem_leitura, nunca zero.
create table public.ora_rede_batidas (
  id bigint generated always as identity primary key,
  batido_em timestamptz not null default now(),
  agentes jsonb not null,
  calor text not null check (calor in ('aceso', 'por_acender', 'sem_leitura')),
  usdc_externo numeric check (usdc_externo >= 0),
  check ((calor = 'sem_leitura') = (usdc_externo is null)),
  check ((calor = 'aceso') = (coalesce(usdc_externo, 0) > 0))
);
alter table public.ora_rede_batidas enable row level security;
revoke all on public.ora_rede_batidas from public, anon, authenticated;
create index ora_rede_batidas_quando on public.ora_rede_batidas (batido_em desc);

create function public.ora_rede_bater() returns bigint
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare
  a jsonb := '[]'::jsonb; t record; r record; v_tab text; v_nome text; v_usdc numeric; v_calor text := 'sem_leitura'; v_id bigint;
begin
  begin
    select veredicto, pulso_ok, created_at into strict r from ora_sentinela_rondas order by created_at desc limit 1;
    a := a || jsonb_build_object('nome', 'pulso', 'cor', 'verde', 'estado',
      case when now() - r.created_at > interval '1 hour' then 'atrasado' when r.pulso_ok is true then 'vivo' else 'atrasado' end, 'visto_em', r.created_at);
  exception when others then a := a || jsonb_build_object('nome', 'pulso', 'cor', 'verde', 'estado', 'sem_leitura'); end;

  foreach v_nome in array array['origem', 'directa'] loop
    v_tab := case v_nome when 'origem' then 'ora_travessia_diaria' else 'ora_travessia_directa_diaria' end;
    begin
      execute format('select dia, toca, pede from public.%I where medido order by dia desc limit 1', v_tab) into strict t;
      a := a || jsonb_build_object('nome', 'porta-' || v_nome, 'cor', 'verde', 'estado',
        case when (now() at time zone 'utc')::date - t.dia > 2 then 'atrasado' when t.toca > 0 then 'vivo' else 'zero' end, 'dia', t.dia, 'toca', t.toca, 'pede', t.pede);
    exception when others then a := a || jsonb_build_object('nome', 'porta-' || v_nome, 'cor', 'verde', 'estado', 'sem_leitura'); end;
  end loop;

  foreach v_nome in array array['origem', 'directa'] loop
    v_tab := case v_nome when 'origem' then 'ora_travessia_diaria' else 'ora_travessia_directa_diaria' end;
    begin
      execute format('select max(dia) as dia, count(*) as n, count(*) filter (where passa > 0) as k from public.%I where medido', v_tab) into strict t;
      a := a || jsonb_build_object('nome', 'passagem-' || v_nome, 'cor', 'laranja', 'estado',
        case when t.n = 0 then 'sem_leitura' when (now() at time zone 'utc')::date - t.dia > 2 then 'atrasado' when t.k > 0 then 'houve_passagem' else 'zero' end, 'dias', t.n, 'com_passagem', t.k);
    exception when others then a := a || jsonb_build_object('nome', 'passagem-' || v_nome, 'cor', 'laranja', 'estado', 'sem_leitura'); end;
  end loop;

  begin
    select coalesce(sum(usdc_recebido), 0) into strict v_usdc from ora_sustento_diario;
    v_calor := case when v_usdc > 0 then 'aceso' else 'por_acender' end;
    a := a || jsonb_build_object('nome', 'tesouraria', 'cor', 'laranja', 'estado', case when v_usdc > 0 then 'aceso' else 'zero' end, 'usdc_externo', v_usdc);
  exception when others then
    v_usdc := null; v_calor := 'sem_leitura';
    a := a || jsonb_build_object('nome', 'tesouraria', 'cor', 'laranja', 'estado', 'sem_leitura');
  end;

  insert into ora_rede_batidas (agentes, calor, usdc_externo) values (a, v_calor, v_usdc) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.ora_rede_bater() from public, anon, authenticated;

create view public.ora_rede_publica as
  select batido_em, agentes, calor, usdc_externo from public.ora_rede_batidas order by batido_em desc limit 1;
revoke all on public.ora_rede_publica from public, anon, authenticated;
grant select on public.ora_rede_publica to anon, authenticated;
comment on view public.ora_rede_publica is 'Última batida da rede verde e laranja. Contam-se pedidos, não pessoas. Não prova procura nem receita.';

select cron.schedule('ora-rede-bater', '4,14,24,34,44,54 * * * *', 'select public.ora_rede_bater()');
