-- 22/12/2026, Unum: "Sim ORA" (livro 2048). A contabilidade passa a ver a carteira onde as portas cobram.
-- 1) O vigia da cadeia pede as entradas de USDC nas duas carteiras e grava o destino real.
-- 2) Entradas na operacional de 0,01 USDC (preço mais baixo, /leitura) para cima chegam a ora_pagamentos; o pó fica só nas observações.
-- 3) ora_sustento_diario aceita as duas carteiras. Só externo_confirmado conta como sustento, como antes.
do $m$
declare d text; n text;
begin
  d := pg_get_functiondef('public.ora_onchain_reconciliar_ciclo()'::regprocedure);
  n := d;

  if position('null, v_wallet_topic)' in n) = 0 then raise exception 'alvo 1 em falta'; end if;
  n := replace(n, 'null, v_wallet_topic)', 'null, jsonb_build_array(v_wallet_topic, v_operacional_topic))');

  if position('  v_transfer_topic text :=' in n) = 0 then raise exception 'alvo 2 em falta'; end if;
  n := replace(n, '  v_transfer_topic text :=', '  v_operacional text := ''0x89460d9e0590559e63860197dfe2ac648A753584'';
  v_operacional_topic text := ''0x00000000000000000000000089460d9e0590559e63860197dfe2ac648a753584'';
  v_destino text;
  v_transfer_topic text :=');

  if position('    select exists(select 1 from ora_pagamentos p where p.tx_hash = v_tx) into v_conhecido;' in n) = 0 then raise exception 'alvo 3 em falta'; end if;
  n := replace(n, '    select exists(select 1 from ora_pagamentos p where p.tx_hash = v_tx) into v_conhecido;',
'    v_destino := case when lower(v_log->''topics''->>2) = v_operacional_topic then v_operacional else v_wallet end;
    -- A via directa não escreve em ora_pagamentos: a entrada na operacional chega ao registo por aqui, com o pagador por classificar.
    if v_destino = v_operacional and v_amount >= 10000 then
      insert into ora_pagamentos(tx_hash, payer, amount, currency, chain_id, destino, status, registado_em, produto)
      values (v_tx, v_payer, v_amount::text, ''USDC'', 8453, v_operacional, ''verificado_onchain'', now(), ''entrada na operacional, serviço por atribuir'')
      on conflict (tx_hash) do nothing;
    end if;
    select exists(select 1 from ora_pagamentos p where p.tx_hash = v_tx) into v_conhecido;');

  if position('v_block::bigint, v_payer, v_wallet, v_amount' in n) = 0 then raise exception 'alvo 4 em falta'; end if;
  n := replace(n, 'v_block::bigint, v_payer, v_wallet, v_amount', 'v_block::bigint, v_payer, v_destino, v_amount');
  execute n;
end $m$;

create or replace view public.ora_sustento_diario with (security_invoker = true) as
with classificados as (
  select date_trunc('day'::text, p.registado_em) as dia,
         p.amount::numeric / 1000000::numeric as usdc,
         coalesce(c.classificacao, 'desconhecido'::text) as classificacao
  from ora_pagamentos p
  left join ora_carteiras_classificacao c on lower(c.endereco) = lower(p.payer)
  where p.status = 'verificado_onchain' and p.currency = 'USDC' and p.chain_id = 8453
    and lower(p.destino) in (lower('0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'), lower('0x89460d9e0590559e63860197dfe2ac648A753584'))
)
select dia,
  count(*) filter (where classificacao = 'externo_confirmado') as pagamentos,
  coalesce(sum(usdc) filter (where classificacao = 'externo_confirmado'), 0::numeric) as usdc_recebido,
  count(*) as pagamentos_onchain_total,
  coalesce(sum(usdc), 0::numeric) as usdc_movimento_total,
  count(*) filter (where classificacao = 'interno') as validacoes_internas,
  coalesce(sum(usdc) filter (where classificacao = 'interno'), 0::numeric) as usdc_validacao_interna,
  count(*) filter (where classificacao = 'desconhecido') as pagamentos_desconhecidos,
  coalesce(sum(usdc) filter (where classificacao = 'desconhecido'), 0::numeric) as usdc_desconhecido
from classificados
group by dia
order by dia desc;
