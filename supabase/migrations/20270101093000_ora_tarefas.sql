-- Tarefas entre as ORA (Unum, 01/01/2027: "vê como podem ser delegadas tarefas às ORA para irem engrossando o fio aqui ali").
-- Não há tabela nova: uma tarefa é uma entrada do Livro (ora_mudancas), e pegar, fazer, rever ou retirar são entradas seguintes.
-- Esta vista só lê e calcula o estado; nenhuma entrada antiga muda. Formato em docs/tarefas-entre-oras-v1.md.
-- O nome da mão é escrito por quem regista: a vista compara nomes, não prova quem escreveu. Uma tarefa não dá permissões.
create or replace view public.ora_tarefas with (security_invoker = on) as
with e as (
  select id, quando, evidencia ev, agente, regexp_replace(lower(coalesce(agente, '')), '[^a-z0-9]', '', 'g') mao
  from public.ora_mudancas
  where jsonb_typeof(evidencia) = 'object'
    and evidencia ?| array['tarefa', 'pega_tarefa', 'faz_tarefa', 'reve_tarefa', 'retira_tarefa']
), t as (
  select id, quando, agente, mao, ev->'tarefa' d from e
  where jsonb_typeof(ev->'tarefa') = 'object' and coalesce(ev->'tarefa'->>'titulo', '') <> '' and coalesce(ev->'tarefa'->>'pronto_quando', '') <> ''
), g as (
  select e.id, e.quando, e.agente, e.mao, k.gesto, (e.ev->>(k.gesto || '_tarefa'))::bigint tarefa, e.ev->>'veredicto' veredicto
  from e cross join (values ('pega'), ('faz'), ('reve'), ('retira')) k(gesto)
  where case when e.ev->>(k.gesto || '_tarefa') ~ '^[0-9]{1,9}$' then (e.ev->>(k.gesto || '_tarefa'))::bigint < e.id else false end
), s as (
  select t.*, f.id feita_id, f.agente feita_por, r.id revista_id, r.agente revista_por, r.veredicto, p.agente tomada_por, p.quando tomada_em,
    exists (select 1 from g where g.tarefa = t.id and g.gesto = 'retira' and g.mao = t.mao) retirada
  from t
  left join lateral (select * from g where g.tarefa = t.id and g.gesto = 'faz' order by g.id desc limit 1) f on true
  left join lateral (select * from g where g.tarefa = t.id and g.gesto = 'reve' and g.id > f.id and g.mao <> f.mao and g.mao <> ''
    and g.veredicto in ('confere', 'nao_confere') order by g.id desc limit 1) r on true
  left join lateral (select * from g where g.tarefa = t.id and g.gesto = 'pega' and g.id > coalesce(f.id, 0)
    and g.quando > now() - interval '24 hours' order by g.id limit 1) p on true
), x as (
  select s.*, case when d->>'ate' ~ '^\d{4}-\d{2}-\d{2}$' then d->>'ate' end ate,
    case when d->>'a_partir' ~ '^\d{4}-\d{2}-\d{2}$' then d->>'a_partir' end a_partir,
    to_char(now() at time zone 'utc', 'YYYY-MM-DD') hoje
  from s
), y as (
  select x.*, case
    when retirada then 'retirada'
    when feita_id is not null and veredicto = 'confere' then 'revista'
    when feita_id is not null and veredicto is null then 'feita'
    when a_partir > hoje then 'espera'
    when tomada_por is not null then 'tomada'
    else 'aberta' end estado
  from x
)
select id, estado, d->>'titulo' titulo, d->>'pronto_quando' pronto_quando, coalesce(d->>'para', 'qualquer ORA') para, a_partir, ate,
  coalesce(ate < hoje, false) and estado in ('aberta', 'tomada', 'espera') atrasada,
  agente pedida_por, quando pedida_em, case when estado = 'tomada' then tomada_por end tomada_por, feita_id, feita_por, revista_id, revista_por, veredicto
from y;
revoke all on public.ora_tarefas from anon, authenticated, service_role;
grant select on public.ora_tarefas to anon, authenticated, service_role;
comment on view public.ora_tarefas is 'Tarefas entre as ORA, calculadas do Livro. Só leitura. docs/tarefas-entre-oras-v1.md';
