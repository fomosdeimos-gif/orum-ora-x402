-- A regra que decide se um pedido da porta Bitcoin está pago, tal como nasceu a 13/12/2026 (migração orum_porta_btc_v1, que só existia na
-- base). Não é uma migração: é a cópia para refazer e testar. Os md5 dos corpos foram comparados com os da base viva a 29/12/2026.
create table orum_porta.pedidos(
 id uuid primary key default gen_random_uuid(), idx int not null unique check(idx>=0), endereco text unique,
 valor_sats bigint not null check(valor_sats>=546), recurso text not null, segredo_sha256 text not null,
 criado_em timestamptz not null default now(), expira_em timestamptz not null default now()+interval '24 hours',
 estado text not null default 'RESERVADO', txid text[], detalhe jsonb, verificado_em timestamptz, entregue_em timestamptz);
create table orum_porta.leituras(id bigint generated always as identity primary key, pedido uuid not null references orum_porta.pedidos(id),
 pedida_em timestamptz not null default now(), req bigint[] not null, fechada_em timestamptz, resultado jsonb);

create function orum_porta.visao(p_addr text, p_txs jsonb, p_casa text[]) returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(x order by x->>'txid'),'[]'::jsonb) from (
  select jsonb_build_object('txid',t->>'txid','valor',(select sum((o->>'value')::bigint) from jsonb_array_elements(t->'vout') o where o->>'scriptpubkey_address'=p_addr),
    'bloco',case when (t->'status'->>'confirmed')::boolean then (t->'status'->>'block_height')::int end,
    'hora',(t->'status'->>'block_time')::bigint,
    'da_casa',exists(select 1 from jsonb_array_elements(t->'vin') i where i->'prevout'->>'scriptpubkey_address' = any(p_casa||p_addr))) x
  from jsonb_array_elements(p_txs) t
  where exists(select 1 from jsonb_array_elements(t->'vout') o where o->>'scriptpubkey_address'=p_addr)) s $$;

create function orum_porta.verificar(p_addr text, p_valor bigint, p_casa text[], p_a jsonb, p_tip_a int, p_b jsonb, p_tip_b int, p_min int, p_expira timestamptz)
returns jsonb language plpgsql immutable set search_path='' as $$
declare a jsonb; b jsonb; soma bigint; conf bigint; casa bigint; ids text[]; tarde boolean; est text;
begin
 if jsonb_typeof(p_a) is distinct from 'array' or jsonb_typeof(p_b) is distinct from 'array' or p_tip_a is null or p_tip_b is null or p_min<1
   then return jsonb_build_object('estado','INCOMPLETO'); end if;
 a:=orum_porta.visao(p_addr,p_a,p_casa); b:=orum_porta.visao(p_addr,p_b,p_casa);
 if a<>b then return jsonb_build_object('estado','DISCORDAM','a',a,'b',b); end if;
 select coalesce(sum((t->>'valor')::bigint) filter (where not (t->>'da_casa')::boolean),0),
   coalesce(sum((t->>'valor')::bigint) filter (where not (t->>'da_casa')::boolean and (t->>'bloco')::int <= least(p_tip_a,p_tip_b)-p_min+1),0),
   coalesce(sum((t->>'valor')::bigint) filter (where (t->>'da_casa')::boolean),0),
   array_agg(t->>'txid') filter (where not (t->>'da_casa')::boolean),
   coalesce(bool_or(to_timestamp((t->>'hora')::bigint)>p_expira) filter (where not (t->>'da_casa')::boolean),false)
  into soma,conf,casa,ids,tarde from jsonb_array_elements(a) t;
 est:=case when conf>=p_valor and tarde then 'PAGO_TARDE' when conf>=p_valor then 'PAGO'
   when soma>=p_valor then 'AGUARDA_CONFIRMACAO' when soma>0 then 'INSUFICIENTE' when casa>0 then 'DA_CASA' else 'SEM_PAGAMENTO' end;
 return jsonb_build_object('estado',est,'externo_sats',soma,'confirmado_sats',conf,'casa_sats',casa,'txid',to_jsonb(ids),'origem','por classificar');
end $$;

create function public.ora_porta_aplicar_v1(p_id uuid, p_a jsonb, p_tip_a int, p_b jsonb, p_tip_b int) returns jsonb language plpgsql security definer set search_path='' as $$
declare r orum_porta.pedidos; v jsonb; begin
 select * into r from orum_porta.pedidos where id=p_id for update;
 if r.id is null or r.endereco is null or r.estado='ANULADO' then return jsonb_build_object('estado','PEDIDO_INVALIDO'); end if;
 v:=orum_porta.verificar(r.endereco,r.valor_sats,array_remove(orum_porta.casa(),r.endereco),p_a,p_tip_a,p_b,p_tip_b,1,r.expira_em);
 if r.entregue_em is null then
  update orum_porta.pedidos set estado=v->>'estado', detalhe=v, verificado_em=now(),
    txid=case when jsonb_typeof(v->'txid')='array' then array(select jsonb_array_elements_text(v->'txid')) end where id=p_id;
 end if; return v; end $$;
