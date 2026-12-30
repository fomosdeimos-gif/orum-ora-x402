-- Só leitura, para a passagem diária (Unum, 29/12/2026: "Eu autorizo ORA"; livro 2338).
-- Alerta: uma porta paga recusou duas vezes seguidas (batidas lidas; 'por_ler' não conta) nas últimas 26 h.
-- lidas = 0 não é "tudo bem": a sonda não foi lida, regista-se como não verificado.
with l as (
  select porta, id, enviado_em, causa,
         lag(causa) over w as antes, lag(enviado_em) over w as antes_em
  from public.ora_sonda_portas
  where causa is not null and causa <> 'por_ler' and enviado_em > now() - interval '26 hours'
  window w as (partition by porta order by enviado_em, id)
), a as (
  select porta, count(distinct id) as pares, min(antes_em) as desde, max(enviado_em) as ate,
         array_agg(distinct v.c order by v.c) as causas
  from l cross join lateral (values (l.antes), (l.causa)) v(c)
  where l.causa <> 'responde' and l.antes <> 'responde'
  group by porta
)
select (select count(*) from l) as lidas,
       (select count(distinct porta) from l) as portas_lidas,
       coalesce((select jsonb_agg(to_jsonb(a) order by a.porta) from a), '[]'::jsonb) as alertas
