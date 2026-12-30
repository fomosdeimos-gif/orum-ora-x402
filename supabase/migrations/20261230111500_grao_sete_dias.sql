-- A vista pública do grão conta os pagamentos de fora em cada um dos últimos sete dias UTC, o de hoje no fim.
-- Conta pagamentos, nas duas moedas; não soma USDC com sats. Só acrescenta a coluna `sete_dias` à migração 20261230110000.
-- Unum, 30/12/2026: "Ok faz isso ORA". Verificador: npm run widget:verify.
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
  (select count(*) from public.ora_pagamentos_btc where classificacao = 'externo_confirmado') as pagamentos_btc_externos,
  (select to_jsonb(u) from (
     select usdc as valor, 'USDC' as moeda, registado_em as em from pag where cl = 'externo_confirmado'
     union all
     select sats, 'sats', registado_em from public.ora_pagamentos_btc where classificacao = 'externo_confirmado'
     order by em desc limit 1) u) as ultimo,
  (select jsonb_agg(jsonb_build_object('dia', s.dia, 'pagamentos',
       (select count(*) from pag where cl = 'externo_confirmado' and (registado_em at time zone 'UTC')::date = s.dia)
     + (select count(*) from public.ora_pagamentos_btc where classificacao = 'externo_confirmado' and (registado_em at time zone 'UTC')::date = s.dia)) order by s.dia)
     from (select (now() at time zone 'UTC')::date - k as dia from generate_series(0, 6) k) s) as sete_dias;
