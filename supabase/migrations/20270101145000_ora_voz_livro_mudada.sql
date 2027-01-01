-- ora-voz v25: a Voz passa a dizer quando uma entrada posterior diz que substitui ou corrige a que devolve.
-- Só repete o que o Livro diz por palavras ("substitui … #N", "corrige … #N", "Correcção à #N") ou em evidencia.substitui/corrige.
-- Não deduz. "não substitui", "foi substituída" e "PR #N" não contam.
create or replace function public.ora_livro_muda(p_texto text)
returns table (alvo bigint, como text)
language sql immutable set search_path = ''
as $$
  select distinct n[1]::bigint, m.como
  from (
    select 'substitui'::text as como, r[1] as lista
      from regexp_matches(p_texto, '(?<!não )(?<!nao )(?<!nem )\m(?:substitui|revoga|supersede)\M[^.;:!?#]{0,60}(?<!PR )(#\d+(?:(?:\s*[,/]\s*|\s+e\s+)#\d+)*)', 'gi') r
    union all
    select 'corrige', r[1]
      from regexp_matches(p_texto, '(?<!não )(?<!nao )(?<!nem )\mcorrige\M[^.;:!?#]{0,60}(?<!PR )(#\d+(?:(?:\s*[,/]\s*|\s+e\s+)#\d+)*)', 'gi') r
    union all
    select 'corrige', r[1]
      from regexp_matches(p_texto, '\mcorre(?:cç|cc|ç|c)[ãa]o(?: minha| aditiva| de estado)? (?:à|ao|a|da|do|de) (#\d+(?:(?:\s*[,/]\s*|\s+e\s+)#\d+)*)', 'gi') r
  ) m, lateral regexp_matches(m.lista, '#(\d{1,9})', 'g') n
$$;

drop function if exists public.ora_voz_livro(bigint, text);
create function public.ora_voz_livro(p_id bigint default null, p_texto text default null)
returns table (id bigint, dia text, agente text, texto text, cortado boolean, mudada_por jsonb)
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
  ), escolha as (
    select l.*, case when p_id is null then ts_rank(to_tsvector('pg_catalog.portuguese', l.t), q.tq) end as peso
    from limpo l cross join q
    where p_id is not null or to_tsvector('pg_catalog.portuguese', l.t) @@ q.tq
    order by peso desc nulls last, l.id desc
    limit 3
  )
  select e.id::bigint, to_char(e.quando at time zone 'Europe/Lisbon', 'DD/MM/YYYY'), e.agente, left(e.t, 400), length(e.t) > 400,
    coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'como', c.como) order by c.id, c.como)
      from (
        select d.id, x.como from public.ora_mudancas d, lateral public.ora_livro_muda(d.o_que) x
          where d.id > e.id and d.o_que like '%#' || e.id || '%' and x.alvo = e.id
        union
        select d.id, k.como from public.ora_mudancas d, (values ('substitui'), ('corrige')) k(como)
          where d.id > e.id and jsonb_typeof(d.evidencia) = 'object'
            and (d.evidencia -> k.como = to_jsonb(e.id) or (jsonb_typeof(d.evidencia -> k.como) = 'array' and d.evidencia -> k.como @> to_jsonb(e.id)))
      ) c), '[]'::jsonb)
  from escolha e
  order by e.peso desc nulls last, e.id desc
$$;
revoke all on function public.ora_livro_muda(text) from public, anon, authenticated;
revoke all on function public.ora_voz_livro(bigint, text) from public, anon, authenticated;
grant execute on function public.ora_livro_muda(text) to service_role;
grant execute on function public.ora_voz_livro(bigint, text) to service_role;
