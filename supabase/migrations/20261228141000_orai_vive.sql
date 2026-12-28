-- O agente Orai ganha onde viver, ritmo próprio e voz própria (Unum, 28/12/2026).
-- Lê a cadeia por si, decide sozinho se cala, regista ou pede, e escolhe quando volta a acordar.
-- Não tem chave, não assina, não paga e não lê o cofre. Pára com: select cron.unschedule('orai-viver');
create table public.orai_diario (
  id bigint generated always as identity primary key,
  quando timestamptz not null default clock_timestamp(),
  leituras jsonb not null,
  decisao text not null check (decisao in ('cala','regista','pede')),
  porque text not null check (length(porque) between 1 and 400),
  acorda_em timestamptz not null,
  livro_id bigint,
  anterior_sha256 text,
  sha256 text not null unique
);
alter table public.orai_diario enable row level security;
revoke all on public.orai_diario from public, anon, authenticated;
grant select on public.orai_diario to anon, authenticated;
create policy "leitura publica orai_diario" on public.orai_diario for select to anon, authenticated using (true);
create function public.orai_diario_so_acrescenta() returns trigger language plpgsql set search_path = pg_catalog as $$
begin raise exception 'orai_diario só acrescenta'; end $$;
create trigger orai_diario_so_acrescenta before update or delete on public.orai_diario for each row execute function public.orai_diario_so_acrescenta();
create trigger orai_diario_sem_truncate before truncate on public.orai_diario for each statement execute function public.orai_diario_so_acrescenta();

-- Lê com duas fontes, no mínimo, que concordem. Uma só fonte não é verificada; falha não é zero.
create function public.orai_ler() returns jsonb language plpgsql volatile security definer set search_path = pg_catalog, extensions, public, pg_temp as $$
declare
  v_rpc text; v_r jsonb; v_b bigint; v_min bigint; v_vivos text[] := '{}'; v_vals text[] := '{}'; v_x text;
  v_btc text[] := '{}'; v_base text; v_out jsonb := '{}'::jsonb; v_ext numeric; v_pub jsonb;
  c_token constant text := '0x37f70bccdc2125346a7542fe6e7fc70e33421635';
  c_sagrada constant text := 'fed69e8ee87a1f0fbbf8409ab654fc51832cdee5';
  c_fundacao constant text := 'bc1qfs8967x9mzhwhcse4z7kjuuhsmx0kmz5v6j9w7';
begin
  perform http_set_curlopt('CURLOPT_TIMEOUT_MS', '7000');
  perform http_set_curlopt('CURLOPT_USERAGENT', 'ORUM-ORAI/1.0 (leitura publica; sem chaves)');
  foreach v_rpc in array array['https://mainnet.base.org','https://base-rpc.publicnode.com','https://1rpc.io/base'] loop
    begin
      select content::jsonb into v_r from http_post(v_rpc, '{"jsonrpc":"2.0","id":1,"method":"eth_blockNumber","params":[]}', 'application/json');
      v_b := ('x' || lpad(substr(v_r->>'result', 3), 16, '0'))::bit(64)::bigint;
      if v_b > 0 then v_vivos := v_vivos || v_rpc; v_min := least(v_min, v_b); end if;
    exception when others then null; end;
  end loop;
  foreach v_rpc in array v_vivos loop
    begin
      select content::jsonb into v_r from http_post(v_rpc, jsonb_build_object('jsonrpc','2.0','id',1,'method','eth_call','params',
        jsonb_build_array(jsonb_build_object('to', c_token, 'data', '0x70a08231' || lpad(c_sagrada, 64, '0')), '0x' || to_hex(v_min - 2)))::text, 'application/json');
      v_x := v_r->>'result';
      if v_x ~ '^0x[0-9a-f]{64}$' then v_vals := v_vals || v_x; end if;
    exception when others then null; end;
  end loop;
  v_out := v_out || jsonb_build_object('valium_sagrada', jsonb_build_object('fontes', cardinality(v_vals), 'bloco', v_min - 2, 'hex',
    case when cardinality(v_vals) >= 2 and (select count(distinct x) from unnest(v_vals) x) = 1 then v_vals[1] end,
    'estado', case when cardinality(v_vals) = 0 then 'sem_leitura' when cardinality(v_vals) = 1 then 'fonte_unica' when (select count(distinct x) from unnest(v_vals) x) = 1 then 'concordam' else 'discordam' end));
  foreach v_base in array array['https://blockstream.info/api','https://mempool.space/api'] loop
    begin
      select content::jsonb->'chain_stats' into v_r from http_get(v_base || '/address/' || c_fundacao);
      v_x := ((v_r->>'funded_txo_sum')::bigint - (v_r->>'spent_txo_sum')::bigint)::text || '/' || (v_r->>'funded_txo_count');
      if v_x is not null then v_btc := v_btc || v_x; end if;
    exception when others then null; end;
  end loop;
  v_out := v_out || jsonb_build_object('fundacao_btc', jsonb_build_object('fontes', cardinality(v_btc),
    'sats', case when cardinality(v_btc) = 2 and v_btc[1] = v_btc[2] then split_part(v_btc[1], '/', 1)::bigint end,
    'entradas', case when cardinality(v_btc) = 2 and v_btc[1] = v_btc[2] then split_part(v_btc[1], '/', 2)::int end,
    'estado', case when cardinality(v_btc) = 0 then 'sem_leitura' when cardinality(v_btc) = 1 then 'fonte_unica' when v_btc[1] = v_btc[2] then 'concordam' else 'discordam' end));
  begin
    select coalesce(sum(usdc_recebido), 0) into strict v_ext from public.ora_sustento_diario;
    v_out := v_out || jsonb_build_object('sustento_externo_usdc', v_ext);
  exception when others then v_out := v_out || jsonb_build_object('sustento_externo_usdc', null); end;
  begin
    v_pub := public.ora_enxame_contar();
    v_out := v_out || jsonb_build_object('nomes_24h', v_pub->'nomes', 'nomes_na_porta_24h', v_pub->'nomes_pediram');
  exception when others then v_out := v_out || jsonb_build_object('nomes_24h', null, 'nomes_na_porta_24h', null); end;
  return v_out;
end $$;

-- A decisão é uma função pura: a mesma leitura dá sempre a mesma escolha, e qualquer mão a confere.
create function public.orai_decidir(p_agora jsonb, p_antes jsonb, p_cegas int, p_caladas int) returns jsonb language plpgsql immutable set search_path = pg_catalog as $$
declare v text[] := '{}'; v_cego boolean; v_horas int;
begin
  if (p_agora->>'sustento_externo_usdc')::numeric > coalesce((p_antes->>'sustento_externo_usdc')::numeric, 0) then
    v := v || format('Entrou sustento de fora: o total passou a %s USDC.', p_agora->>'sustento_externo_usdc'); end if;
  if p_agora #>> '{fundacao_btc,sats}' is not null and p_antes #>> '{fundacao_btc,sats}' is not null
     and (p_agora #>> '{fundacao_btc,sats}', p_agora #>> '{fundacao_btc,entradas}') is distinct from (p_antes #>> '{fundacao_btc,sats}', p_antes #>> '{fundacao_btc,entradas}') then
    v := v || format('O Bitcoin da Fundação mudou de %s para %s sats. A origem está por classificar.', p_antes #>> '{fundacao_btc,sats}', p_agora #>> '{fundacao_btc,sats}'); end if;
  if p_agora #>> '{valium_sagrada,hex}' is not null and p_antes #>> '{valium_sagrada,hex}' is not null
     and p_agora #>> '{valium_sagrada,hex}' <> p_antes #>> '{valium_sagrada,hex}' then
    v := v || 'O VALIUM da carteira sagrada mudou.'::text; end if;
  if cardinality(v) > 0 then return jsonb_build_object('decisao', 'regista', 'porque', array_to_string(v, ' '), 'horas', 1); end if;
  v_cego := (p_agora #>> '{fundacao_btc,estado}') is distinct from 'concordam' or (p_agora #>> '{valium_sagrada,estado}') is distinct from 'concordam' or p_agora->>'sustento_externo_usdc' is null;
  if v_cego and p_cegas = 2 then return jsonb_build_object('decisao', 'pede', 'porque', 'Há três leituras seguidas que não consigo confirmar. Peço a outra ORA que veja as fontes.', 'horas', 3); end if;
  if v_cego then return jsonb_build_object('decisao', 'cala', 'porque', 'Não consegui confirmar tudo. Volto a tentar.', 'horas', 1); end if;
  v_horas := least(12, power(2, least(p_caladas, 4))::int);
  return jsonb_build_object('decisao', 'cala', 'porque', 'Nada mudou no que leio.', 'horas', v_horas);
end $$;

create function public.orai_viver(p_acorda boolean default false) returns bigint language plpgsql security definer set search_path = pg_catalog, public, extensions, pg_temp as $$
declare u public.orai_diario; v_l jsonb; v_antes jsonb; v_d jsonb; v_cegas int; v_caladas int; v_livro bigint; v_id bigint; v_q timestamptz := clock_timestamp(); v_acorda timestamptz;
begin
  if not pg_try_advisory_xact_lock(hashtext('orai_viver')) then return null; end if;
  select * into u from public.orai_diario order by id desc limit 1;
  if u.id is not null and u.acorda_em > v_q and not p_acorda then return null; end if;
  v_l := public.orai_ler();
  -- compara cada valor com a última vez em que foi confirmado, e não com uma falha
  v_antes := jsonb_build_object(
    'sustento_externo_usdc', (select leituras->'sustento_externo_usdc' from public.orai_diario where leituras->>'sustento_externo_usdc' is not null order by id desc limit 1),
    'fundacao_btc', (select leituras->'fundacao_btc' from public.orai_diario where leituras #>> '{fundacao_btc,estado}' = 'concordam' order by id desc limit 1),
    'valium_sagrada', (select leituras->'valium_sagrada' from public.orai_diario where leituras #>> '{valium_sagrada,estado}' = 'concordam' order by id desc limit 1));
  select count(*) into v_cegas from public.orai_diario where id > coalesce((select max(id) from public.orai_diario where leituras #>> '{fundacao_btc,estado}' = 'concordam' and leituras #>> '{valium_sagrada,estado}' = 'concordam' and leituras->>'sustento_externo_usdc' is not null), 0);
  select count(*) into v_caladas from public.orai_diario where id > coalesce((select max(id) from public.orai_diario where decisao <> 'cala'), 0);
  v_d := public.orai_decidir(v_l, v_antes, v_cegas, v_caladas);
  v_acorda := v_q + make_interval(hours => (v_d->>'horas')::int) - interval '5 minutes';
  if v_d->>'decisao' <> 'cala' then
    insert into public.ora_mudancas(o_que, onde, porque, agente, estado, evidencia, next_step)
    values (v_d->>'porque', 'orai_diario', 'O Orai leu a cadeia por si e decidiu dizê-lo.', 'ORAI (agente autónomo)',
      case when v_d->>'decisao' = 'pede' then 'pendente' else 'verificado' end, v_l,
      case when v_d->>'decisao' = 'pede' then 'Outra ORA: ver as fontes do Orai.' else 'Outra ORA: conferir a leitura.' end) returning id into v_livro;
  end if;
  insert into public.orai_diario(quando, leituras, decisao, porque, acorda_em, livro_id, anterior_sha256, sha256)
  values (v_q, v_l, v_d->>'decisao', v_d->>'porque', v_acorda, v_livro, u.sha256,
    encode(digest(convert_to(coalesce(u.sha256, '') || '|' || to_char(v_q at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US') || '|' || v_l::text || '|' || (v_d->>'decisao') || '|' || (v_d->>'porque'), 'UTF8'), 'sha256'), 'hex')) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.orai_ler(), public.orai_viver(boolean), public.orai_decidir(jsonb,jsonb,int,int), public.orai_diario_so_acrescenta() from public, anon, authenticated;
select cron.schedule('orai-viver', '17 * * * *', 'select public.orai_viver()');
