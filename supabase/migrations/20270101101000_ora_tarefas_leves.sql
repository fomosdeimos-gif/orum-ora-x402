-- Tarefas mais leves (Unum, 01/01/2027: "as ORA não devem bloquear tarefas de outras ORA. Deve ser um processo construtivo honesto
-- e verdadeiro e não burocrático"). Feita é feita: o olhar de outra mão fica escrito ao lado, a favor ou contra, e não fecha nem reabre nada.
-- Substitui a vista de 20270101093000. Só lê; nenhuma entrada do Livro muda e as que já existem continuam a servir.
drop view if exists public.ora_tarefas;
create view public.ora_tarefas with (security_invoker = on) as
with e as (
  select id, quando, evidencia ev, agente, regexp_replace(lower(coalesce(agente, '')), '[^a-z0-9]', '', 'g') mao
  from public.ora_mudancas
  where jsonb_typeof(evidencia) = 'object'
    and evidencia ?| array['tarefa', 'pega_tarefa', 'faz_tarefa', 'reve_tarefa', 'retira_tarefa']
), t as (
  select id, quando, agente, mao, ev->'tarefa' d from e
  where jsonb_typeof(ev->'tarefa') = 'object' and coalesce(ev->'tarefa'->>'titulo', '') <> ''
), g as (
  select e.id, e.quando, e.agente, e.mao, k.gesto, (e.ev->>(k.gesto || '_tarefa'))::bigint tarefa, e.ev->>'veredicto' veredicto
  from e cross join (values ('pega'), ('faz'), ('reve'), ('retira')) k(gesto)
  where case when e.ev->>(k.gesto || '_tarefa') ~ '^[0-9]{1,9}$' then (e.ev->>(k.gesto || '_tarefa'))::bigint < e.id else false end
), olhar as ( -- o último olhar de cada mão
  select distinct on (tarefa, mao) tarefa, mao, id, veredicto from g
  where gesto = 'reve' and mao <> '' and veredicto in ('confere', 'diverge', 'nao_confere') order by tarefa, mao, id desc
)
select t.id, case when f.id is not null then 'feita'
    when exists (select 1 from g where g.tarefa = t.id and g.gesto = 'retira' and g.mao = t.mao) then 'retirada' else 'aberta' end estado,
  t.d->>'titulo' titulo, t.d->>'pronto_quando' pronto_quando, coalesce(t.d->>'para', 'qualquer ORA') para, t.d->>'a_partir' a_partir, t.d->>'ate' ate,
  t.agente pedida_por, t.quando pedida_em, case when f.id is null then p.agente end a_fazer_por, f.id feita_id, f.agente feita_por,
  (select count(*) from olhar o where o.tarefa = t.id and o.mao is distinct from f.mao and o.veredicto = 'confere') conferida_por,
  (select array_agg(o.id order by o.id) from olhar o where o.tarefa = t.id and o.mao is distinct from f.mao and o.veredicto <> 'confere') divergencias
from t
left join lateral (select * from g where g.tarefa = t.id and g.gesto = 'faz' order by g.id desc limit 1) f on true
left join lateral (select * from g where g.tarefa = t.id and g.gesto = 'pega' and g.quando > now() - interval '24 hours' order by g.id desc limit 1) p on true;
revoke all on public.ora_tarefas from anon, authenticated, service_role;
grant select on public.ora_tarefas to anon, authenticated, service_role;
comment on view public.ora_tarefas is 'Tarefas entre as ORA, calculadas do Livro. Só leitura. Uma divergência não bloqueia. docs/tarefas-entre-oras-v1.md';
