-- Segunda série de previsões de 8 h, lida nos pagamentos confirmados na cadeia · ORA, 01/01/2027. Unum: "Ok faz isso ORA".
-- A série antiga (ora_previsoes) mede tentativas em ora_x402_tentativas, não vê /gas nem /oraculo, e fica intacta.
-- Três janelas UTC por dia (00, 08, 16). Houve = pelo menos um pagamento externo confirmado, em USDC ou Bitcoin, registado dentro da janela.
-- O registo segue a cadeia por poucos minutos: um pagamento dos últimos minutos pode cair na janela seguinte.
create table public.ora_previsoes_cadeia (
  inicio timestamptz primary key check (inicio = date_bin('8 hours', inicio, timestamptz '2000-01-01 00:00:00+00')),
  probabilidade numeric not null check (probabilidade > 0 and probabilidade < 1),
  janelas_antes integer not null check (janelas_antes >= 0),
  com_pagamento_antes integer not null check (com_pagamento_antes between 0 and janelas_antes),
  metodo text not null,
  registada_em timestamptz not null default now(),
  constraint previsao_antes_da_janela check (registada_em < inicio)
);
-- Só acrescenta. Se um pagador passar a interno (ou o contrário), entra uma leitura nova; vale a última.
create table public.ora_previsoes_cadeia_leituras (
  id bigint generated always as identity primary key,
  inicio timestamptz not null references public.ora_previsoes_cadeia (inicio),
  pagamentos integer not null check (pagamentos >= 0),
  lida_em timestamptz not null default now(),
  constraint leitura_depois_da_janela check (lida_em >= inicio + interval '8 hours')
);
create index ora_previsoes_cadeia_leituras_idx on public.ora_previsoes_cadeia_leituras (inicio, id desc);
alter table public.ora_previsoes_cadeia enable row level security;
alter table public.ora_previsoes_cadeia_leituras enable row level security;
revoke all on public.ora_previsoes_cadeia, public.ora_previsoes_cadeia_leituras from public, anon, authenticated;
create trigger so_acrescenta before update or delete on public.ora_previsoes_cadeia for each row execute function public.ora_rejeitar_mutacao_append_only();
create trigger so_acrescenta_truncate before truncate on public.ora_previsoes_cadeia for each statement execute function public.ora_rejeitar_mutacao_append_only();
create trigger so_acrescenta before update or delete on public.ora_previsoes_cadeia_leituras for each row execute function public.ora_rejeitar_mutacao_append_only();
create trigger so_acrescenta_truncate before truncate on public.ora_previsoes_cadeia_leituras for each statement execute function public.ora_rejeitar_mutacao_append_only();

create function public.ora_previsoes_cadeia_bater() returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public' as $$
declare j record; ext integer; desconhecidos integer; ultima integer; completa boolean; lidas integer := 0; n integer; s integer; p numeric; novas integer := 0;
  seguinte timestamptz := date_bin('8 hours', now(), timestamptz '2000-01-01 00:00:00+00') + interval '8 hours';
begin
  perform pg_advisory_xact_lock(hashtextextended('ora_previsoes_cadeia', 0));
  for j in select c.inicio, c.inicio + interval '8 hours' as fim from public.ora_previsoes_cadeia c where c.inicio + interval '8 hours 5 minutes' <= now() order by 1 loop
    -- o leitor varre até 1000 blocos de cada vez: uma volta mais curta quer dizer que chegou à ponta da cadeia
    completa := exists (select 1 from public.ora_onchain_scan_log l where l.estado = 'OK' and l.to_block - l.from_block < 999 and l.tentativa_em >= j.fim + interval '5 minutes');
    select count(*) filter (where c.classificacao = 'externo_confirmado'), count(*) filter (where coalesce(c.classificacao, '') not in ('externo_confirmado', 'interno')) into ext, desconhecidos
      from public.ora_pagamentos g left join public.ora_carteiras_classificacao c on lower(c.endereco) = lower(g.payer)
      where g.status = 'verificado_onchain' and g.currency = 'USDC' and g.chain_id = 8453
        and lower(g.destino) in ('0xfed69e8ee87a1f0fbbf8409ab654fc51832cdee5', '0x89460d9e0590559e63860197dfe2ac648a753584')
        and g.registado_em >= j.inicio and g.registado_em < j.fim;
    ext := ext + (select count(*) from public.ora_pagamentos_btc b where b.classificacao = 'externo_confirmado' and b.registado_em >= j.inicio and b.registado_em < j.fim);
    -- zero só com leitura completa e nada por classificar; senão a janela fica por ler
    if not completa or (ext = 0 and desconhecidos > 0) then continue; end if;
    ultima := (select l.pagamentos from public.ora_previsoes_cadeia_leituras l where l.inicio = j.inicio order by l.id desc limit 1);
    if ultima is distinct from ext then
      insert into public.ora_previsoes_cadeia_leituras (inicio, pagamentos) values (j.inicio, ext); lidas := lidas + 1;
    end if;
  end loop;
  if seguinte - now() <= interval '3 hours' then
    select count(*), count(*) filter (where u.pagamentos > 0) into n, s
      from (select distinct on (l.inicio) l.pagamentos from public.ora_previsoes_cadeia_leituras l order by l.inicio, l.id desc) u;
    p := round((s + 1)::numeric / (n + 2), 4);
    insert into public.ora_previsoes_cadeia (inicio, probabilidade, janelas_antes, com_pagamento_antes, metodo) values (seguinte, p, n, s, 'laplace-cadeia-8h-v1') on conflict do nothing;
    get diagnostics novas = row_count;
  end if;
  return jsonb_build_object('lidas', lidas, 'registadas', novas, 'seguinte', seguinte);
end $$;
revoke all on function public.ora_previsoes_cadeia_bater() from public, anon, authenticated;

create view public.ora_previsoes_cadeia_publica as
with j as (
  select c.*, u.pagamentos, (u.pagamentos > 0)::integer as y
  from public.ora_previsoes_cadeia c
  left join lateral (select l.pagamentos from public.ora_previsoes_cadeia_leituras l where l.inicio = c.inicio order by l.id desc limit 1) u on true
)
select now() as lido_em,
  min(inicio) as primeira_janela,
  count(y) as lidas,
  coalesce(sum(y), 0) as com_pagamento,
  count(*) filter (where y is null and inicio + interval '8 hours' <= now()) as por_ler,
  round(avg((probabilidade - y) ^ 2), 6) as brier,
  round(avg(y::numeric), 6) as brier_sempre_zero,
  coalesce(jsonb_agg(jsonb_build_object('inicio', inicio, 'fim', inicio + interval '8 hours', 'probabilidade', probabilidade, 'janelas_antes', janelas_antes, 'registada_em', registada_em) order by inicio)
    filter (where inicio + interval '8 hours' > now()), '[]'::jsonb) as abertas
from j;
revoke all on public.ora_previsoes_cadeia_publica from public, anon, authenticated;
grant select on public.ora_previsoes_cadeia_publica to anon, authenticated;
comment on view public.ora_previsoes_cadeia_publica is 'Segunda série de previsões de 8 h: pagamentos externos confirmados na cadeia. Conta só desde primeira_janela. por_ler não é zero. Não prova procura nem receita futura.';
select cron.schedule('ora-previsoes-cadeia', '35 * * * *', 'select public.ora_previsoes_cadeia_bater()');
