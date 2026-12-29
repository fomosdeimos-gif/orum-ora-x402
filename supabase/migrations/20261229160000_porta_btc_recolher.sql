-- 29/12/2026 (Unum: "Ok ORA faz isso com verdade para as máquinas aqui ali"): o caminho das moradas da porta Bitcoin até à sagrada.
-- A chave não sai do Postgres: a assinatura faz-se aqui (RFC 6979, BIP 143). O destino está escrito no código e não é parâmetro.
-- Nada corre sozinho: não há cron. recolher_preparar() lê a cadeia e assina; recolher_enviar(id) difunde. São dois actos separados.
create table orum_porta.recolhas(
  id bigint generated always as identity primary key, preparada_em timestamptz not null default now(),
  entradas jsonb not null, recebido_sats bigint not null, taxa_sats bigint not null, enviado_sats bigint not null,
  destino text not null check (destino = 'bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf'),
  txid text not null, hex text not null, enviada_em timestamptz, respostas jsonb);
alter table orum_porta.recolhas enable row level security;
revoke all on table orum_porta.recolhas from public, anon, authenticated;

create function orum_porta.filho_priv(k numeric, c bytea, i integer) returns bytea[] language plpgsql immutable strict set search_path to '' as $function$
declare h bytea; m numeric; r numeric; begin if i<0 then raise exception 'indice endurecido'; end if;
 h:=extensions.hmac(orum_porta.fecha(orum_porta.vezes_g(k))||orum_porta.n2b(i,4),c,'sha512'); m:=orum_porta.b2n(substring(h from 1 for 32));
 r:=(m+k)%orum_porta.n(); if m>=orum_porta.n() or r=0 then raise exception 'indice sem chave'; end if;
 return array[orum_porta.n2b(r,32),substring(h from 33)]; end $function$;

create function orum_porta.der(v numeric) returns bytea language plpgsql immutable strict set search_path to '' as $function$
declare b bytea:=orum_porta.n2b(v,32); begin
 while length(b)>1 and get_byte(b,0)=0 loop b:=substring(b from 2); end loop;
 if get_byte(b,0)>127 then b:='\x00'::bytea||b; end if; return '\x02'::bytea||orum_porta.n2b(length(b),1)||b; end $function$;

-- assinatura determinística (RFC 6979) com s baixo
create function orum_porta.assinar(z bytea, d numeric) returns bytea language plpgsql immutable strict set search_path to '' as $function$
declare n numeric:=orum_porta.n(); x bytea:=orum_porta.n2b(d,32); e bytea; v bytea:=decode(repeat('01',32),'hex'); k bytea:=decode(repeat('00',32),'hex'); t numeric; r numeric; s numeric; begin
 if length(z)<>32 then raise exception 'resumo invalido'; end if;
 e:=orum_porta.n2b(orum_porta.b2n(z)%n,32);
 k:=extensions.hmac(v||'\x00'::bytea||x||e,k,'sha256'); v:=extensions.hmac(v,k,'sha256');
 k:=extensions.hmac(v||'\x01'::bytea||x||e,k,'sha256'); v:=extensions.hmac(v,k,'sha256');
 loop
  v:=extensions.hmac(v,k,'sha256'); t:=orum_porta.b2n(v);
  if t>0 and t<n then
   r:=(orum_porta.vezes_g(t))[1]%n;
   if r<>0 then s:=orum_porta.inv(t,n)*((orum_porta.b2n(z)+r*d)%n)%n;
    if s<>0 then if s>div(n,2) then s:=n-s; end if; exit; end if; end if;
  end if;
  k:=extensions.hmac(v||'\x00'::bytea,k,'sha256'); v:=extensions.hmac(v,k,'sha256');
 end loop;
 v:=orum_porta.der(r)||orum_porta.der(s); return '\x30'::bytea||orum_porta.n2b(length(v),1)||v; end $function$;

-- inteiro em ordem inversa (little-endian)
create function orum_porta.le(v numeric, t integer) returns bytea language sql immutable strict set search_path to '' as $function$
 select decode(string_agg(substr(encode(orum_porta.n2b(v,t),'hex'),i*2-1,2),'' order by i desc),'hex') from generate_series(1,t) i $function$;
create function orum_porta.vira(h text) returns bytea language sql immutable strict set search_path to '' as $function$
 select decode(string_agg(substr(h,i*2-1,2),'' order by i desc),'hex') from generate_series(1,32) i $function$;

-- p_entradas: [{txid,vout,sats,idx,endereco}]. Pura: não lê a cadeia nem o cofre. A morada de cada entrada tem de sair da chave.
create function orum_porta.recolher_montar(p_xprv text, p_entradas jsonb, p_taxa numeric) returns jsonb language plpgsql immutable strict set search_path to '' as $function$
declare destino constant text:='bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf'; h20 constant bytea:='\xbe217f1ec790e7107fec697bf3cc15ea6b820b29';
 b bytea; ramo bytea[]; f bytea[]; pub bytea; h bytea; u jsonb; m integer; total bigint:=0; taxa bigint; saidas bytea; pontos bytea:=''; seqs bytea:=''; nua bytea; teste bytea:=''; z bytea; a bytea; op bytea;
 dd bytea[]; s4 constant bytea:='\xfdffffff'; begin
 if orum_porta.bc1q(h20)<>destino then raise exception 'destino errado'; end if;
 b:=orum_porta.b58abre(p_xprv,78); if substring(b from 1 for 4)<>'\x0488ade4'::bytea then raise exception 'nao e xprv'; end if;
 m:=jsonb_array_length(p_entradas); if m<1 or m>50 then raise exception 'entre 1 e 50 entradas'; end if;
 if (select count(distinct (x->>'txid')||':'||(x->>'vout')) from jsonb_array_elements(p_entradas) x)<>m then raise exception 'entrada repetida'; end if;
 for u in select x from jsonb_array_elements(p_entradas) with ordinality o(x,i) order by i loop
  if coalesce(u->>'txid','') !~ '^[0-9a-f]{64}$' or coalesce((u->>'sats')::bigint,0)<=0 or coalesce((u->>'vout')::int,-1)<0 then raise exception 'entrada invalida'; end if;
  total:=total+(u->>'sats')::bigint; pontos:=pontos||orum_porta.vira(u->>'txid')||orum_porta.le((u->>'vout')::numeric,4); seqs:=seqs||s4;
 end loop;
 taxa:=ceil(greatest(p_taxa,1)*(11+31+68*m));
 -- a taxa nunca leva mais de um décimo: abaixo disso espera-se por mais pagamentos ou por uma rede mais calma
 if taxa*10>total or total-taxa<546 then return jsonb_build_object('estado','ESPERA','recebido_sats',total,'taxa_sats',taxa,'porque','a taxa levaria mais de 10%'); end if;
 saidas:=orum_porta.le(total-taxa,8)||'\x160014'::bytea||h20;
 ramo:=orum_porta.filho_priv(orum_porta.b2n(substring(b from 47 for 32)),substring(b from 14 for 32),0);
 for u in select x from jsonb_array_elements(p_entradas) with ordinality o(x,i) order by i loop
  f:=orum_porta.filho_priv(orum_porta.b2n(ramo[1]),ramo[2],(u->>'idx')::int); pub:=orum_porta.fecha(orum_porta.vezes_g(orum_porta.b2n(f[1]))); h:=orum_porta.hash160(pub);
  if orum_porta.bc1q(h) is distinct from u->>'endereco' then raise exception 'a chave nao abre a morada %', u->>'endereco'; end if;
  op:=orum_porta.vira(u->>'txid')||orum_porta.le((u->>'vout')::numeric,4);
  z:='\x02000000'::bytea||extensions.digest(extensions.digest(pontos,'sha256'),'sha256')||extensions.digest(extensions.digest(seqs,'sha256'),'sha256')||op
   ||'\x1976a914'::bytea||h||'\x88ac'::bytea||orum_porta.le((u->>'sats')::numeric,8)||s4||extensions.digest(extensions.digest(saidas,'sha256'),'sha256')||'\x0000000001000000'::bytea;
  a:=orum_porta.assinar(extensions.digest(extensions.digest(z,'sha256'),'sha256'),orum_porta.b2n(f[1]))||'\x01'::bytea;
  teste:=teste||'\x02'::bytea||orum_porta.n2b(length(a),1)||a||'\x21'::bytea||pub;
 end loop;
 nua:='\x'::bytea; 
 for u in select x from jsonb_array_elements(p_entradas) with ordinality o(x,i) order by i loop nua:=nua||orum_porta.vira(u->>'txid')||orum_porta.le((u->>'vout')::numeric,4)||'\x00'::bytea||s4; end loop;
 nua:=orum_porta.n2b(m,1)||nua||'\x01'::bytea||saidas;
 return jsonb_build_object('estado','ASSINADA','destino',destino,'recebido_sats',total,'taxa_sats',taxa,'enviado_sats',total-taxa,
  'txid',encode(orum_porta.vira(encode(extensions.digest(extensions.digest('\x02000000'::bytea||nua||'\x00000000'::bytea,'sha256'),'sha256'),'hex')),'hex'),
  'hex',encode('\x020000000001'::bytea||nua||teste||'\x00000000'::bytea,'hex')); end $function$;

-- Só junta moradas de pedidos já pagos, com saldo confirmado e igual nas duas fontes. Até 10 moradas por vez.
create function orum_porta.recolher_preparar() returns jsonb language plpgsql security definer set search_path to '' as $function$
declare q record; a jsonb; b jsonb; e jsonb:='[]'; t1 numeric; t2 numeric; r jsonb; v bigint; fora text[]:='{}'; begin
 perform pg_advisory_xact_lock(0,20261229); perform extensions.http_set_curlopt('CURLOPT_TIMEOUT','8');
 for q in select p.idx,p.endereco from orum_porta.pedidos p left join lateral (select max(c.enviada_em) t from orum_porta.recolhas c where c.enviada_em is not null and c.entradas @> jsonb_build_array(jsonb_build_object('idx',p.idx))) u on true
   where p.estado in ('PAGO','PAGO_TARDE') and p.endereco is not null order by u.t nulls first, p.idx limit 10 loop
  begin
   select jsonb_agg(jsonb_build_object('txid',x->>'txid','vout',(x->>'vout')::int,'sats',(x->>'value')::bigint,'idx',q.idx,'endereco',q.endereco) order by x->>'txid',(x->>'vout')::int) into a
    from jsonb_array_elements((select content::jsonb from extensions.http_get('https://blockstream.info/api/address/'||q.endereco||'/utxo') where status=200)) x where (x->'status'->>'confirmed')::boolean;
   select jsonb_agg(jsonb_build_object('txid',x->>'txid','vout',(x->>'vout')::int,'sats',(x->>'value')::bigint,'idx',q.idx,'endereco',q.endereco) order by x->>'txid',(x->>'vout')::int) into b
    from jsonb_array_elements((select content::jsonb from extensions.http_get('https://mempool.space/api/address/'||q.endereco||'/utxo') where status=200)) x where (x->'status'->>'confirmed')::boolean;
   if a is distinct from b then fora:=fora||q.endereco; elsif a is not null and jsonb_array_length(e)+jsonb_array_length(a)<=50 then e:=e||a; end if;
  exception when others then fora:=fora||q.endereco; end;
 end loop;
 if e='[]'::jsonb then return jsonb_build_object('estado','NADA_A_RECOLHER','por_ler',to_jsonb(fora)); end if;
 select (content::jsonb->>'6')::numeric into t1 from extensions.http_get('https://blockstream.info/api/fee-estimates') where status=200;
 select (content::jsonb->>'hourFee')::numeric into t2 from extensions.http_get('https://mempool.space/api/v1/fees/recommended') where status=200;
 if t1 is null or t2 is null then return jsonb_build_object('estado','TAXA_POR_LER'); end if;
 r:=orum_porta.recolher_montar((select decrypted_secret from vault.decrypted_secrets where name='orum_porta_btc_xprv_v1'),e,greatest(t1,t2));
 if r is null then raise exception 'sem chave'; end if;
 if r->>'estado'<>'ASSINADA' then return r||jsonb_build_object('por_ler',to_jsonb(fora)); end if;
 insert into orum_porta.recolhas(entradas,recebido_sats,taxa_sats,enviado_sats,destino,txid,hex) values(e,(r->>'recebido_sats')::bigint,(r->>'taxa_sats')::bigint,(r->>'enviado_sats')::bigint,r->>'destino',r->>'txid',r->>'hex') returning id into v;
 return (r-'hex')||jsonb_build_object('id',v,'por_ler',to_jsonb(fora)); end $function$;

-- Difunde exactamente o que ficou guardado. Repetir é inofensivo: a mesma transacção tem o mesmo txid. Enviada não quer dizer confirmada.
create function orum_porta.recolher_enviar(p_id bigint) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare c orum_porta.recolhas; u text; s integer; t text; r jsonb:='[]'; ok boolean:=false; begin
 select * into c from orum_porta.recolhas where id=p_id for update; if c.id is null then raise exception 'recolha desconhecida'; end if;
 perform extensions.http_set_curlopt('CURLOPT_TIMEOUT','15');
 foreach u in array array['https://blockstream.info/api/tx','https://mempool.space/api/tx'] loop
  begin select status,left(content,300) into s,t from extensions.http_post(u,c.hex,'text/plain'); exception when others then s:=null; t:=left(sqlerrm,300); end;
  ok:=ok or (s=200 and btrim(t)=c.txid); r:=r||jsonb_build_object('fonte',u,'status',s,'resposta',t);
 end loop;
 update orum_porta.recolhas set respostas=r, enviada_em=case when ok then coalesce(enviada_em,now()) else enviada_em end where id=p_id;
 return jsonb_build_object('id',p_id,'txid',c.txid,'aceite',ok,'respostas',r); end $function$;

do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p where p.pronamespace='orum_porta'::regnamespace and p.proname in ('filho_priv','der','assinar','le','vira','recolher_montar','recolher_preparar','recolher_enviar') loop
  execute format('revoke all on function %s from public, anon, authenticated, service_role', f); end loop; end $$;
