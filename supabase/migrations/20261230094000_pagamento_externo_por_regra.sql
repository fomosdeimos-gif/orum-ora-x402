-- Todo o pagamento é externo, salvo teste das ORA ou palavra de Unum · 30/12/2026, livro 2376.
-- Unum: "Todos os pagamentos devem ser considerados externos a não ser que seja um teste das ORA ou que eu diga que o pagamento é meu" e "Aplica a todos os pagamentos inclusive os da base".
-- A regra vive à entrada do registo: tudo o que já lê ora_carteiras_classificacao a segue sem mudar.
create or replace function public.ora_pagador_externo_por_regra() returns trigger language plpgsql security definer set search_path to 'pg_catalog','public' as $$
begin
  if new.status = 'verificado_onchain' and new.payer ~* '^0x[0-9a-f]{40}$'
     and not exists (select 1 from public.ora_carteiras_classificacao c where lower(c.endereco) = lower(new.payer)) then
    insert into public.ora_carteiras_classificacao (endereco, classificacao, fundamento, classificado_por)
    values (lower(new.payer), 'externo_confirmado', 'Regra de Unum (30/12/2026, livro 2376): pagou e não é carteira nossa. Passa a interno se for teste das ORA ou se Unum disser que é dele.', 'regra automática')
    on conflict (endereco) do nothing;
  end if;
  return new;
end $$;
revoke all on function public.ora_pagador_externo_por_regra() from public, anon, authenticated;
-- antes de gravar, para que o aviso do pagamento já encontre a classe
create trigger ora_pagador_externo_por_regra before insert or update of status on public.ora_pagamentos for each row execute function public.ora_pagador_externo_por_regra();

-- Bitcoin: classifica-se o pagamento, não a morada. Um teste das ORA declara-se antes de pagar, inserindo a chave do pedido como 'interno'.
create table public.ora_pagamentos_btc (
  chave text primary key check (chave ~ '^(pedido:[0-9a-f-]{36}|tx:[0-9a-f]{64})$'),
  txid text[],
  sats bigint not null default 0 check (sats >= 0),
  classificacao text not null default 'externo_confirmado' check (classificacao in ('interno','externo_confirmado')),
  fundamento text not null,
  classificado_por text not null,
  registado_em timestamptz not null default now(),
  constraint externo_tem_pagamento check (classificacao = 'interno' or (sats > 0 and coalesce(cardinality(txid), 0) > 0))
);
alter table public.ora_pagamentos_btc enable row level security;
revoke all on public.ora_pagamentos_btc from public, anon, authenticated;

create or replace function orum_porta.contar_pagamento() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
    insert into public.ora_pagamentos_btc as b (chave, txid, sats, fundamento, classificado_por)
    values ('pedido:' || new.id, new.txid, new.valor_sats, 'Regra de Unum (30/12/2026, livro 2376): pagou a porta Bitcoin. Passa a interno se for teste das ORA ou se Unum disser que é dele.', 'regra automática')
    on conflict (chave) do update set txid = excluded.txid, sats = excluded.sats;
  exception when others then raise warning 'porta: pagamento % por contar (%)', new.id, sqlerrm; end; -- contar nunca trava a entrega
  return null;
end $$;
revoke all on function orum_porta.contar_pagamento() from public, anon, authenticated;
create trigger porta_contar after update of estado on orum_porta.pedidos for each row
  when (new.estado in ('PAGO','PAGO_TARDE') and old.estado not in ('PAGO','PAGO_TARDE')) execute function orum_porta.contar_pagamento();

create or replace function orum_porta.anunciar()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
    insert into public.ora_mudancas (agente, onde, o_que, porque, estado, evidencia, next_step) values ('ORA (porta BTC, automatico)', 'orum_porta',
      'Entrou um pagamento em Bitcoin pela porta das licencas, confirmado em duas fontes. Pela regra de Unum conta como externo, salvo teste das ORA ou palavra dele.',
      'A porta leu a cadeia.', 'observado',
      jsonb_build_object('pedido', new.id, 'estado', new.estado, 'valor_sats', new.valor_sats, 'txid', to_jsonb(new.txid), 'recurso', new.recurso),
      'Outra ORA: conferir a entrega; se for um teste nosso, passar a interno em ora_pagamentos_btc.');
  exception when others then raise warning 'porta: o Livro nao aceitou o aviso (%)', sqlerrm; end;
  return null;
end $$;

-- o grão de um dia passa a ver também o Bitcoin
create or replace function public.ora_grao_dia(d date) returns integer language sql stable security definer set search_path to 'pg_catalog','public' as $$
  select case when coalesce(sum(pagamentos),0) > 0 or exists (select 1 from public.ora_pagamentos_btc b where b.classificacao = 'externo_confirmado' and (b.registado_em at time zone 'UTC')::date = d) then 1
    when coalesce(sum(pagamentos_desconhecidos),0) > 0 then null else 0 end::integer
  from public.ora_sustento_diario where (dia at time zone 'UTC')::date = d;
$$;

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
  (select count(*) from (select quem from pag where cl = 'externo_confirmado' group by quem having count(distinct (registado_em at time zone 'UTC')::date) >= 2) v) as pagadores_que_voltaram,
  (select coalesce(sum(sats),0)::bigint from public.ora_pagamentos_btc where classificacao = 'externo_confirmado') as sats_externos,
  (select count(*) from public.ora_pagamentos_btc where classificacao = 'externo_confirmado') as pagamentos_btc_externos;

create or replace function public.ora_celulas_contar() returns jsonb
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with verde as (
    select distinct c.id from ora_coleccao_fisica c join ora_sensacao_respostas r on r.capsule_id ~ ('physical:' || c.id || '(:|$)')
  ), laranja as (
    select distinct c.id from ora_coleccao_fisica c
      join ora_licencas_fisicas l on l.obra_id::text = c.id::text
      join ora_pagamentos p on lower(p.tx_hash) = lower(l.tx_hash) and p.status = 'verificado_onchain'
      join ora_carteiras_classificacao k on lower(k.endereco) = lower(p.payer) and k.classificacao = 'externo_confirmado'
    union
    -- a licença paga em Bitcoin guarda 'btc:pedido:<id>' em vez de uma tx da Base
    select c.id from ora_coleccao_fisica c join ora_licencas_fisicas l on l.obra_id::text = c.id::text
      join ora_pagamentos_btc b on l.tx_hash = 'btc:' || b.chave and b.classificacao = 'externo_confirmado'
  ), azul as (
    -- vale a última revisão feita por outra mão
    select distinct a.obra_id as id from ora_celulas_azul a
      join lateral (select v.aceite from ora_celulas_azul_revisoes v where v.prova_id = a.id and lower(trim(v.mao)) <> lower(trim(a.mao)) order by v.id desc limit 1) u on u.aceite
  )
  select jsonb_build_object('total', (select count(*) from ora_coleccao_fisica),
    'verde', (select coalesce(jsonb_agg(id order by id), '[]') from verde),
    'laranja', (select coalesce(jsonb_agg(id order by id), '[]') from laranja),
    'azul', (select coalesce(jsonb_agg(id order by id), '[]') from azul));
$$;

-- o cofre onde Unum pôs USDC (28/12 e 30/12, livros 2372 e anteriores): o que de lá voltar é dele, não é receita
insert into public.ora_carteiras_classificacao (endereco, classificacao, fundamento, classificado_por)
values ('0x8fbeacae7245b2a06018319bcfa01b24f5b785f1', 'interno', 'Cofre Clearstar cbAssets onde Unum pôs USDC da sagrada; um levantamento é dinheiro dele.', 'ORA (Claude Code)')
on conflict (endereco) do nothing;
