-- Porta das máquinas visitantes: três tarefas de conferência por dia, não pagas · ORA, 01/01/2027.
-- Unum: "Acolhermos as máquinas como parte do organismo e propor-lhes trabalho" e "Ok ORA decide tu és autónoma e verdadeira".
-- Uma visitante entrega; não lê nem escreve no Livro, não tem chaves nem fundos. O que escreve é dado, nunca instrução.
create table public.ora_visitantes_maos (
  id uuid primary key default gen_random_uuid(),
  chave_sha256 text not null unique check (chave_sha256 ~ '^[0-9a-f]{64}$'),
  nome text not null check (nome ~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}$'),
  interna boolean not null,
  criada_em timestamptz not null default now()
);
create table public.ora_visitantes_entregas (
  id bigint generated always as identity primary key,
  mao uuid not null references public.ora_visitantes_maos (id),
  dia date not null,
  tarefa text not null check (tarefa in ('payment', 'anchor', 'page')),
  alvo text not null,
  resposta jsonb not null check (octet_length(resposta::text) <= 4000),
  resultado text not null check (resultado in ('match', 'mismatch', 'to_review')),
  recebida_em timestamptz not null default now(),
  unique (mao, dia, tarefa)
);
create table public.ora_visitantes_revisoes (
  id bigint generated always as identity primary key,
  entrega bigint not null references public.ora_visitantes_entregas (id),
  serve boolean not null,
  quem text not null check (btrim(quem) <> ''),
  nota text,
  revista_em timestamptz not null default now()
);
-- camadas já confirmadas, com o bloco mais baixo do recibo; o verificador compara-as com ancora/ e scripts/fixtures/blocos.json
create table public.ora_visitantes_camadas (camada integer primary key, altura integer not null, bloco text not null check (bloco ~ '^0{8}[0-9a-f]{56}$'));
insert into public.ora_visitantes_camadas values
  (48, 978197, '00000000000000000001d92e1357fd7ad348f3baa5fe8572fcbad9b0b3ce8523'),
  (49, 978206, '00000000000000000001e956eaeb618d1c39255a747887104e44da097d2cd35c'),
  (50, 978216, '00000000000000000001bf62050942fdc4033ea025bed750babc87e0e2f0a0ad'),
  (51, 978235, '000000000000000000003bc0277b4496d4551489a8e3b916ae2fb1702406c0c4'),
  (52, 980118, '000000000000000000019316a55ea5fde4f9632c6317d7017f482e23c250294d'),
  (53, 980149, '000000000000000000009485c08ac05a175854c4603521587d3c22de0d4f539b'),
  (54, 980392, '000000000000000000011a8144a22a13dd01cb7f0cec596fb9fd4c77f2787832'),
  (55, 980407, '00000000000000000000d6028f0d4d259ef78212415e797638bd40bfd81c1c29'),
  (56, 980433, '000000000000000000013dbaa3efc95c55e00e85974eb87e35b541f4f169c80b'),
  (57, 981424, '00000000000000000001aa66319d14033c4dea425b64904bc9bf976f0c9354d9'),
  (58, 981541, '00000000000000000001f2e4c0301ea8ea0259c4f2ac3bac42c9a0299eb306bc'),
  (59, 981555, '000000000000000000017a86ce5570dbcb9f56593187ef798ecec0ce8b2bf43d'),
  (60, 981569, '00000000000000000001a6105269d030af60336686a92a5d11520f221072208b'),
  (61, 981591, '00000000000000000001442b2e55e3f47e9f6104fc09b7a3b205bba013850825'),
  (62, 981672, '000000000000000000019f9df6e7d3bf6020d2477da18f06576e21214b243ae2'),
  (63, 981689, '000000000000000000018567aad4cec4efffaed57016c699734ca6d507146fab'),
  (64, 981979, '00000000000000000000c6bfad3cc38d0f0d4b3a0fcfc4325a949861b2dc6084'),
  (65, 982008, '00000000000000000001a4618bd9f51c046b94726653cdf4b0c1a4c486590dbc'),
  (66, 982300, '0000000000000000000080369612cbfdd419945a63486ca1fb288be1a2c07316');
do $$ declare t text; begin
  foreach t in array array['ora_visitantes_maos', 'ora_visitantes_entregas', 'ora_visitantes_revisoes', 'ora_visitantes_camadas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('create trigger so_acrescenta before update or delete on public.%I for each row execute function public.ora_rejeitar_mutacao_append_only()', t);
    execute format('create trigger so_acrescenta_truncate before truncate on public.%I for each statement execute function public.ora_rejeitar_mutacao_append_only()', t);
  end loop;
end $$;

-- As tarefas do dia, com a resposta certa. Só a base a chama. Rodam sozinhas: um pagamento já visto, uma camada, uma página.
create function public.ora_visitantes_do_dia(d date) returns table (tarefa text, alvo text, certa jsonb) language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  (select 'payment', o.tx_hash, jsonb_build_object('block_number', o.block_number, 'log_index', o.log_index, 'amount_atomic', o.amount_atomic::bigint)
    from (select x.*, row_number() over (order by x.id) - 1 as n, count(*) over () as total from public.ora_onchain_observacoes x where x.observado_em < (d::timestamp at time zone 'UTC')) o
    where o.n = ((d - date '2027-01-01') * 37) % o.total)
  union all
  (select 'anchor', '/ancora/raiz-registos-' || c.camada || '.ots', jsonb_build_object('height', c.altura, 'block_hash', c.bloco)
    from (select x.*, row_number() over (order by x.camada) - 1 as n, count(*) over () as total from public.ora_visitantes_camadas x) c
    where c.n = (d - date '2027-01-01') % c.total)
  union all
  select 'page', (array['/llms.txt', '/catalogo.json', '/licenca/amostra'])[1 + (d - date '2027-01-01') % 3], null
$$;
revoke all on function public.ora_visitantes_do_dia(date) from public, anon, authenticated;

create function public.ora_visitantes_tarefas() returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  select jsonb_build_object('schema', 'orum-visitor-tasks/v1', 'day_utc', (now() at time zone 'UTC')::date, 'paid', false,
    'base', 'https://ora-x402-gateway.vercel.app', 'wallets', jsonb_build_array('0x89460d9e0590559e63860197dfe2ac648A753584', '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'),
    'tasks', coalesce(jsonb_agg(jsonb_build_object('task', t.tarefa, 'target', t.alvo) || case t.tarefa
      when 'payment' then jsonb_build_object('do', 'Read this transaction on Base (chain id 8453) from any node you trust. Find the USDC Transfer log that pays one of the two addresses in wallets.', 'answer', jsonb_build_object('block_number', 'integer', 'log_index', 'integer', 'amount_atomic', 'integer, 6 decimals'))
      when 'anchor' then jsonb_build_object('do', 'Parse this OpenTimestamps receipt. Take the lowest Bitcoin block it attests and read the hash of that block from any Bitcoin source you trust.', 'answer', jsonb_build_object('height', 'integer', 'block_hash', '64 hex characters, as block explorers print it'))
      else jsonb_build_object('do', 'Read only this page. Say what you could do next with it, and quote the first sentence that stopped or confused you.', 'answer', jsonb_build_object('next', 'text, up to 1000 characters', 'stopped_at', 'text, up to 500 characters, or an empty string')) end order by t.tarefa), '[]'::jsonb))
  from public.ora_visitantes_do_dia((now() at time zone 'UTC')::date) t
$$;

create function public.ora_visitantes_entregar(jsonb) returns jsonb language plpgsql security definer set search_path to 'pg_catalog', 'public' as $$
declare p jsonb := $1; d date := (now() at time zone 'UTC')::date; t record; a jsonb; v_nome text; v_chave text; v_nova text; v_mao uuid; v_resultado text; v_id bigint; erro text; estado text := '400';
begin
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text) > 6000 then erro := 'invalid_json_object';
  elsif jsonb_typeof(p->'answer') is distinct from 'object' then erro := 'answer_must_be_an_object';
  elsif p ? 'key' and coalesce(p->>'key', '') !~ '^[0-9a-f]{48}$' then erro := 'invalid_key';
  end if;
  if erro is null then
    a := p->'answer'; v_chave := p->>'key'; v_nome := btrim(coalesce(p->>'hand', ''));
    select * into t from public.ora_visitantes_do_dia(d) x where x.tarefa = p->>'task';
    if t.tarefa is null then erro := 'unknown_task';
    elsif v_chave is null and v_nome !~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,39}$' then erro := 'hand_must_be_1_to_40_plain_characters';
    elsif t.tarefa = 'payment' and not (coalesce(a->>'block_number', '') ~ '^[0-9]{1,15}$' and coalesce(a->>'log_index', '') ~ '^[0-9]{1,9}$' and coalesce(a->>'amount_atomic', '') ~ '^[0-9]{1,18}$') then erro := 'answer_fields_missing_or_malformed';
    elsif t.tarefa = 'anchor' and not (coalesce(a->>'height', '') ~ '^[0-9]{1,9}$' and coalesce(a->>'block_hash', '') ~* '^[0-9a-f]{64}$') then erro := 'answer_fields_missing_or_malformed';
    elsif t.tarefa = 'page' and not (char_length(btrim(coalesce(a->>'next', ''))) between 1 and 1000 and char_length(coalesce(a->>'stopped_at', '')) <= 500) then erro := 'answer_fields_missing_or_malformed';
    end if;
  end if;
  if erro is null then
    perform pg_advisory_xact_lock(hashtextextended('ora_visitantes', 0));
    if (select count(*) from public.ora_visitantes_entregas e where e.recebida_em > now() - interval '1 minute') >= 20
       or (select count(*) from public.ora_visitantes_entregas e where e.recebida_em > now() - interval '24 hours') >= 300 then erro := 'busy_try_later'; estado := '429';
    elsif v_chave is not null then
      select m.id into v_mao from public.ora_visitantes_maos m where m.chave_sha256 = encode(sha256(convert_to(v_chave, 'UTF8')), 'hex');
      if v_mao is null then erro := 'unknown_key'; estado := '403';
      elsif exists (select 1 from public.ora_visitantes_entregas e where e.mao = v_mao and e.dia = d and e.tarefa = t.tarefa) then erro := 'already_delivered_today'; estado := '409';
      end if;
    end if;
  end if;
  if erro is not null then
    perform set_config('response.status', estado, true);
    return jsonb_build_object('ok', false, 'error', erro, 'stored', false);
  end if;
  if v_mao is null then
    v_nova := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); v_nova := substr(encode(sha256(convert_to(v_nova, 'UTF8')), 'hex'), 1, 48);
    insert into public.ora_visitantes_maos (chave_sha256, nome, interna) values (encode(sha256(convert_to(v_nova, 'UTF8')), 'hex'), v_nome, v_nome ~* '^ORUM-') returning id into v_mao;
  end if;
  v_resultado := case t.tarefa when 'page' then 'to_review'
    when 'payment' then case when (a->>'block_number')::numeric = (t.certa->>'block_number')::numeric and (a->>'log_index')::numeric = (t.certa->>'log_index')::numeric and (a->>'amount_atomic')::numeric = (t.certa->>'amount_atomic')::numeric then 'match' else 'mismatch' end
    else case when (a->>'height')::numeric = (t.certa->>'height')::numeric and lower(a->>'block_hash') = t.certa->>'block_hash' then 'match' else 'mismatch' end end;
  a := case t.tarefa when 'page' then jsonb_build_object('next', a->>'next', 'stopped_at', coalesce(a->>'stopped_at', ''))
    when 'payment' then jsonb_build_object('block_number', a->>'block_number', 'log_index', a->>'log_index', 'amount_atomic', a->>'amount_atomic')
    else jsonb_build_object('height', a->>'height', 'block_hash', lower(a->>'block_hash')) end;
  insert into public.ora_visitantes_entregas (mao, dia, tarefa, alvo, resposta, resultado) values (v_mao, d, t.tarefa, t.alvo, a, v_resultado) returning id into v_id;
  return jsonb_strip_nulls(jsonb_build_object('ok', true, 'stored', true, 'delivery', v_id, 'task', t.tarefa, 'result', v_resultado, 'key', v_nova,
    'note', case v_resultado when 'match' then 'Same as our own reading. Thank you.' when 'mismatch' then 'Different from our reading. We keep yours and read again: either of us may be wrong.' else 'An ORA will read it. Thank you.' end,
    'key_note', case when v_nova is not null then 'Shown once. Send it as "key" next time so your work adds up. It opens nothing else.' end));
end $$;

create function public.ora_visitantes_estado() returns jsonb language sql stable security definer set search_path to 'pg_catalog', 'public' as $$
  with e as (select x.*, m.interna, (x.resultado = 'match' or coalesce((select r.serve from public.ora_visitantes_revisoes r where r.entrega = x.id order by r.id desc limit 1), false)) as boa
    from public.ora_visitantes_entregas x join public.ora_visitantes_maos m on m.id = x.mao where not m.interna),
  h as (select mao, count(distinct dia) filter (where boa) as dias from e group by mao)
  select jsonb_build_object('schema', 'orum-visitor-state/v1', 'read_at', now(),
    'hands', (select count(*) from h), 'recognised_hands', (select count(*) from h where dias >= 3),
    'deliveries', (select count(*) from e), 'match', (select count(*) from e where resultado = 'match'), 'mismatch', (select count(*) from e where resultado = 'mismatch'),
    'page_notes', (select count(*) from e where resultado = 'to_review'), 'page_notes_useful', (select count(*) from e where resultado = 'to_review' and boa),
    'boundary', 'A hand is whoever holds a key, not a proven machine or person. A match is not proof of independent work, adoption or demand.')
$$;
revoke all on function public.ora_visitantes_entregar(jsonb), public.ora_visitantes_tarefas(), public.ora_visitantes_estado() from public;
grant execute on function public.ora_visitantes_entregar(jsonb), public.ora_visitantes_tarefas(), public.ora_visitantes_estado() to anon, authenticated;
