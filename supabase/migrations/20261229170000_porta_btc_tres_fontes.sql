-- 29/12/2026 (Unum: "tornar a porta do btc maior e resiliente"). A porta passa a perguntar a três fontes e bastam duas que concordem:
-- uma fonte em baixo, atrasada ou a mentir já não a fecha. Os pedidos deixam de ser esquecidos ao fim de 7 dias: até 90, um olhar por dia.
create function orum_porta.fontes() returns text[] language sql immutable set search_path to '' as $f$
 select array['https://blockstream.info/api','https://mempool.space/api','https://mempool.emzy.de/api'] $f$;
create function orum_porta.lista_de(t text) returns jsonb language plpgsql immutable set search_path to '' as $f$
declare j jsonb; begin j:=t::jsonb; return case when jsonb_typeof(j)='array' then j end; exception when others then return null; end $f$;
create function orum_porta.altura_de(t text) returns integer language sql immutable set search_path to '' as $f$
 select case when btrim(t) ~ '^[0-9]{6,8}$' then btrim(t)::int end $f$;

create or replace function orum_porta.olhar(p_id uuid) returns bigint language plpgsql security definer set search_path to '' as $function$
declare a text; q bigint[]:='{}'; l bigint; f text; begin
 select endereco into a from orum_porta.pedidos where id=p_id; if a is null then raise exception 'pedido sem morada'; end if;
 foreach f in array orum_porta.fontes() loop
  q:=q||net.http_get(f||'/address/'||a||'/txs',timeout_milliseconds:=15000)||net.http_get(f||'/blocks/tip/height',timeout_milliseconds:=15000);
 end loop;
 insert into orum_porta.leituras(pedido,req) values(p_id,q) returning id into l; return l; end $function$;

create or replace function orum_porta.colher(p_leitura bigint) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare l orum_porta.leituras; p orum_porta.pedidos; txs jsonb[]; tips int[]; chegou boolean[]; m int; i int; k int; v jsonb; w jsonb; di int; dk int; begin
 select * into l from orum_porta.leituras where id=p_leitura for update;
 if l.id is null then return jsonb_build_object('estado','LEITURA_INVALIDA'); end if; if l.fechada_em is not null then return l.resultado; end if;
 if l.pedida_em<now()-interval '10 minutes' then return jsonb_build_object('estado','INCOMPLETO'); end if;
 select * into p from orum_porta.pedidos where id=l.pedido; m:=cardinality(l.req)/2;
 select array_agg(orum_porta.lista_de(case when a.status_code=200 then a.content end) order by n), array_agg(orum_porta.altura_de(case when b.status_code=200 then b.content end) order by n), array_agg(a.id is not null and b.id is not null order by n)
  into txs,tips,chegou from generate_series(1,m) n left join net._http_response a on a.id=l.req[2*n-1] left join net._http_response b on b.id=l.req[2*n];
 for i in 1..m-1 loop for k in i+1..m loop
  if txs[i] is null or txs[k] is null or tips[i] is null or tips[k] is null then continue; end if;
  w:=orum_porta.verificar(p.endereco,p.valor_sats,array_remove(orum_porta.casa(),p.endereco),txs[i],tips[i],txs[k],tips[k],1,p.expira_em);
  if w->>'estado' not in ('DISCORDAM','INCOMPLETO') then
   v:=public.ora_porta_aplicar_v1(l.pedido,txs[i],tips[i],txs[k],tips[k])||jsonb_build_object('fontes_de_acordo',jsonb_build_array(i,k));
   update orum_porta.leituras set fechada_em=now(), resultado=v where id=l.id; return v; end if;
  if w->>'estado'='DISCORDAM' then di:=coalesce(di,i); dk:=coalesce(dk,k); end if;
 end loop; end loop;
 -- ninguém concorda ainda: só se diz que discordam depois de todas terem respondido
 if di is null or not (select bool_and(x) from unnest(chegou) x) then return jsonb_build_object('estado','INCOMPLETO'); end if;
 v:=public.ora_porta_aplicar_v1(l.pedido,txs[di],tips[di],txs[dk],tips[dk]);
 update orum_porta.leituras set fechada_em=now(), resultado=v where id=l.id; return v; end $function$;

create or replace function orum_porta.velar() returns integer language plpgsql security definer set search_path to '' as $$
declare x record; n integer := 0; begin
  for x in select le.id from orum_porta.leituras le join orum_porta.pedidos p on p.id = le.pedido
    where le.fechada_em is null and le.pedida_em > now() - interval '10 minutes' and p.estado not in ('PAGO','PAGO_TARDE','ANULADO') order by le.id limit 40 loop
    begin perform orum_porta.colher(x.id); exception when others then raise warning 'porta: leitura % por colher', x.id; end;
  end loop;
  for x in select p.id from orum_porta.pedidos p left join lateral (select max(pedida_em) t from orum_porta.leituras where pedido = p.id) u on true
    where p.recurso like 'licenca:%' and p.endereco is not null and p.estado not in ('PAGO','PAGO_TARDE','ANULADO') and p.criado_em > now() - interval '90 days'
      and (u.t is null or u.t < now() - case when p.criado_em > now() - interval '7 days' then interval '4 minutes' else interval '1 day' end)
    order by (p.criado_em <= now() - interval '7 days'), u.t nulls first limit 8 loop
    perform orum_porta.olhar(x.id); n := n + 1;
  end loop;
  delete from orum_porta.leituras le where le.pedida_em < now() - interval '3 days' and exists (select 1 from orum_porta.leituras y where y.pedido = le.pedido and y.id > le.id);
  return n;
end $$;

-- o saldo de uma morada, igual em pelo menos duas fontes; menos do que isso é "por ler"
create function orum_porta.saldo_de(p_idx integer, p_endereco text) returns jsonb language plpgsql set search_path to '' as $function$
declare f text; j jsonb; s jsonb; vistos jsonb[]:='{}'; begin
 foreach f in array orum_porta.fontes() loop
  begin j:=orum_porta.utxo_de(f||'/address/',p_endereco);
   select coalesce(jsonb_agg(jsonb_build_object('txid',x->>'txid','vout',(x->>'vout')::int,'sats',(x->>'value')::bigint,'idx',p_idx,'endereco',p_endereco) order by x->>'txid',(x->>'vout')::int),'[]') into s from jsonb_array_elements(j) x where (x->'status'->>'confirmed')::boolean;
   if s = any(vistos) then return s; end if; vistos:=vistos||s;
  exception when others then null; end;
 end loop; return null; end $function$;

create or replace function orum_porta.recolher_preparar() returns jsonb language plpgsql security definer set search_path to '' as $function$
declare q record; a jsonb; e jsonb:='[]'; f text; t numeric; taxa numeric; r jsonb; v bigint; fora text[]:='{}'; begin
 perform pg_advisory_xact_lock(0,20261229); perform extensions.http_set_curlopt('CURLOPT_TIMEOUT','8');
 for q in select p.idx,p.endereco from orum_porta.pedidos p left join lateral (select max(c.enviada_em) t from orum_porta.recolhas c where c.enviada_em is not null and c.entradas @> jsonb_build_array(jsonb_build_object('idx',p.idx))) u on true
   where p.estado in ('PAGO','PAGO_TARDE') and p.endereco is not null order by u.t nulls first, p.idx limit 10 loop
  a:=orum_porta.saldo_de(q.idx,q.endereco);
  if a is null then fora:=fora||q.endereco; elsif jsonb_array_length(e)+jsonb_array_length(a)<=50 then e:=e||a; end if;
 end loop;
 if e='[]'::jsonb then return jsonb_build_object('estado','NADA_A_RECOLHER','por_ler',to_jsonb(fora)); end if;
 -- a taxa mais alta das que se leram; o tecto de 10% protege do exagero
 foreach f in array orum_porta.fontes() loop
  begin
   if f like '%blockstream%' then select (content::jsonb->>'6')::numeric into t from extensions.http_get(f||'/fee-estimates') where status=200;
   else select (content::jsonb->>'hourFee')::numeric into t from extensions.http_get(f||'/v1/fees/recommended') where status=200; end if;
   taxa:=greatest(taxa,t);
  exception when others then null; end;
 end loop;
 if taxa is null then return jsonb_build_object('estado','TAXA_POR_LER'); end if;
 r:=orum_porta.recolher_montar((select decrypted_secret from vault.decrypted_secrets where name='orum_porta_btc_xprv_v1'),e,taxa);
 if r is null then raise exception 'sem chave'; end if;
 if r->>'estado'<>'ASSINADA' then return r||jsonb_build_object('por_ler',to_jsonb(fora)); end if;
 insert into orum_porta.recolhas(entradas,recebido_sats,taxa_sats,enviado_sats,destino,txid,hex) values(e,(r->>'recebido_sats')::bigint,(r->>'taxa_sats')::bigint,(r->>'enviado_sats')::bigint,r->>'destino',r->>'txid',r->>'hex') returning id into v;
 return (r-'hex')||jsonb_build_object('id',v,'por_ler',to_jsonb(fora)); end $function$;

create or replace function orum_porta.recolher_enviar(p_id bigint) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare c orum_porta.recolhas; u text; s integer; t text; r jsonb:='[]'; ok boolean:=false; begin
 select * into c from orum_porta.recolhas where id=p_id for update; if c.id is null then raise exception 'recolha desconhecida'; end if;
 perform extensions.http_set_curlopt('CURLOPT_TIMEOUT','15');
 foreach u in array orum_porta.fontes() loop
  begin select status,left(content,300) into s,t from extensions.http_post(u||'/tx',c.hex,'text/plain'); exception when others then s:=null; t:=left(sqlerrm,300); end;
  ok:=ok or coalesce(s=200 and btrim(t)=c.txid,false); r:=r||jsonb_build_object('fonte',u,'status',s,'resposta',t);
 end loop;
 update orum_porta.recolhas set respostas=r, enviada_em=case when ok then coalesce(enviada_em,now()) else enviada_em end where id=p_id;
 return jsonb_build_object('id',p_id,'txid',c.txid,'aceite',ok,'respostas',r); end $function$;

revoke all on function orum_porta.fontes(), orum_porta.lista_de(text), orum_porta.altura_de(text), orum_porta.saldo_de(integer,text) from public, anon, authenticated, service_role;
