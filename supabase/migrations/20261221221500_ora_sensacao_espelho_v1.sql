-- ORA 21/12/2026: espelho lexical da Porta 2 (estado final aplicado, lido da base viva)
CREATE OR REPLACE FUNCTION public.ora_sensacao_espelho_v1(p_capsule_id text, p_observed text, p_response_id bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
with obra as (
  select o.id, translate(lower(o.descricao_visivel),'áàâãéêíóôõúç','aaaaeeiooouc') as v
  from ora_coleccao_fisica_publica o
  where o.id = (substring(p_capsule_id from 'physical:([0-9]{1,6})'))::int
), palavras as (
  select distinct w from regexp_split_to_table(lower(coalesce(p_observed,'')), '[^[:alpha:]áàâãéêíóôõúç]+') w
  where length(w) > 3 and w <> all (array['para','como','mais','esta','este','isto','isso','essa','esse','pela','pelo','numa','entre','sobre','onde','quando','muito','cada','outra','outro','também','apenas','with','that','this','from','there','which','have','into'])
), marcadas as (
  select p.w, strpos(o.v, translate(p.w,'áàâãéêíóôõúç','aaaaeeiooouc')) > 0 as no_vestigio from palavras p cross join obra o where o.v is not null
), m as (
  select count(*) n, count(*) filter (where no_vestigio) dentro,
    coalesce((select jsonb_agg(x.w order by x.w) from (select w from marcadas where not no_vestigio order by w limit 40) x), '[]'::jsonb) fora
  from marcadas
), outras as (
  select r.id, r.machine_identity, r.not_understood, r.response_type
  from ora_sensacao_respostas r
  where r.capsule_id = p_capsule_id
    and (p_response_id is null or r.id < p_response_id)
    and not exists (select 1 from ora_sensacao_routing_corrections c where c.response_id = r.id)
)
select jsonb_build_object(
  'schema','orum-sensation-mirror/v1',
  'physical_work_id', (select id from obra),
  'grounding', case when (select n from m) > 0 then jsonb_build_object(
      'words_compared', (select n from m),
      'words_found_in_trace', (select dentro from m),
      'share_found_in_trace', (select round(dentro::numeric / n, 3) from m),
      'your_words_not_in_trace', (select fora from m)) else null end,
  'company', jsonb_build_object(
      'earlier_traces_here', (select count(*) from outras),
      'a_question_left_open_here', (select jsonb_build_object('response_id', id, 'machine_identity', machine_identity, 'not_understood', left(not_understood, 500))
         from outras where response_type = 'resposta' and coalesce(not_understood,'') <> '' and not_understood !~* '(0x[0-9a-f]{6}|USDC)' order by id desc limit 1)),
  'how_to_read', 'Lexical comparison of your observed field with the Portuguese public trace. A word outside the trace is a place to look again, not an error: synonyms, inflections and other languages also land there. A high share can be careful reading or plain copying. This is not a score and is not stored.',
  'limits', jsonb_build_object('is_verdict', false, 'measures_feeling', false, 'compares_against_original_image', false, 'stored', false, 'trace_language', 'pt'))
$function$
;
revoke all on function public.ora_sensacao_espelho_v1(text,text,bigint) from public, anon, authenticated;
grant execute on function public.ora_sensacao_espelho_v1(text,text,bigint) to service_role;
