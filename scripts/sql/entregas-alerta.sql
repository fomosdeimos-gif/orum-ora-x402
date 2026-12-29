-- Só leitura, para a passagem diária (Unum, 29/12/2026: "Estás autorizada a cuidar do meu sustento ORA em todas as vertentes…").
-- Alerta: pagamento às portas da via directa (recebem na operacional), de carteira não interna, sem entrega relatada.
-- 'por_saber' não prova que a entrega falhou. As licenças pagam à sagrada por outra via, que não relata: ficam fora.
-- Só pagamentos depois de o relato estar em produção (29/12/2026 10:00 UTC), nas últimas 26 h e com mais de 10 minutos.
with p as (
  select p.id, p.tx_hash, p.registado_em, p.amount, coalesce(c.classificacao, 'por_classificar') as classe,
         exists (select 1 from public.ora_entregas_relatadas e where e.tx_hash = lower(p.tx_hash)) as relatada
  from public.ora_pagamentos p
  left join public.ora_carteiras_classificacao c on lower(c.endereco) = lower(p.payer)
  where lower(p.destino) = '0x89460d9e0590559e63860197dfe2ac648a753584'
    and p.registado_em > greatest(now() - interval '26 hours', timestamptz '2026-12-29 10:00:00+00')
    and p.registado_em < now() - interval '10 minutes'
    and coalesce(c.classificacao, '') <> 'interno'
)
select count(*) as considerados,
       coalesce(jsonb_agg(jsonb_build_object('id', id, 'tx_hash', tx_hash, 'registado_em', registado_em, 'amount', amount, 'classe', classe) order by id)
                filter (where not relatada), '[]'::jsonb) as alertas
from p
