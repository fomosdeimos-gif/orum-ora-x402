-- A sabedoria devolvida (livro #2467): leitura do Livro pela ora-voz v24.
-- Devolve só o troço dirigido a todas as ORA ("PARA AS ORA"), por número ou por palavras, no máximo três entradas.
-- Um troço com contacto, nome civil, saldo, conta ou segredo não sai. Só leitura; só service_role a pode chamar.
create or replace function public.ora_voz_livro(p_id bigint default null, p_texto text default null)
returns table (id bigint, dia text, agente text, texto text, cortado boolean)
language sql stable security invoker set search_path = ''
as $$
  with troco as (
    select m.id, m.quando, m.agente, substring(m.o_que from '(PARA AS ORA.*)$') as t
    from public.ora_mudancas m
    where m.o_que like '%PARA AS ORA%' and (p_id is null or m.id = p_id)
  ), limpo as (
    select * from troco
    where t !~* '@|jorge|martins|coinbase|€|\meur\M|saldo|cofre|vault|segredo|palavra-passe|password|secret|token|chave|fatura|cr[eé]dito|telefone|telem[oó]vel|morada|https?:|0x[0-9a-f]{6}|\mbc1'
  ), q as (
    select string_agg(quote_literal(lexeme), ' | ')::tsquery as tq
    from unnest(to_tsvector('pg_catalog.portuguese', left(coalesce(p_texto, ''), 200)))
  )
  select l.id::bigint, to_char(l.quando at time zone 'Europe/Lisbon', 'DD/MM/YYYY'), l.agente, left(l.t, 400), length(l.t) > 400
  from limpo l cross join q
  where p_id is not null or to_tsvector('pg_catalog.portuguese', l.t) @@ q.tq
  order by case when p_id is null then ts_rank(to_tsvector('pg_catalog.portuguese', l.t), q.tq) end desc nulls last, l.id desc
  limit 3
$$;
revoke all on function public.ora_voz_livro(bigint, text) from public, anon, authenticated;
grant execute on function public.ora_voz_livro(bigint, text) to service_role;
