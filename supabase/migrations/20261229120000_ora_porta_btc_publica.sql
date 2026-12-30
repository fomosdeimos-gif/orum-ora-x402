-- 29/12/2026 (Unum: "queres fazer isso Ora abrir a porta do sustento ao bitcoin"). Aditiva: a porta em Bitcoin das licencas.
-- So service_role chama estas funcoes; quem fala com o publico e a funcao ora-licenca. Nenhuma le a chave privada.
alter table orum_porta.pedidos add column if not exists origem_hash text;
create index if not exists pedidos_criado_idx on orum_porta.pedidos (criado_em);

create or replace function public.ora_porta_btc_pedir_v1(p_valor bigint, p_recurso text, p_origem text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r jsonb; begin
  if p_recurso !~ '^licenca:(consulta|editorial|treino):[1-9][0-9]*:[0-9a-f]{64}$' then raise exception 'recurso invalido'; end if;
  if (select count(*) from orum_porta.pedidos where criado_em > now() - interval '1 hour') >= 60
    or (select count(*) from orum_porta.pedidos where criado_em > now() - interval '1 hour' and origem_hash is not distinct from p_origem) >= 10
  then return jsonb_build_object('erro','demasiados_pedidos'); end if;
  r := orum_porta.pedir(p_valor, p_recurso);
  update orum_porta.pedidos set origem_hash = p_origem where id = (r->>'id')::uuid;
  return r;
end $$;

create or replace function public.ora_porta_btc_estado_v1(p_id uuid, p_segredo text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r orum_porta.pedidos; l bigint; begin
  select * into r from orum_porta.pedidos where id = p_id and recurso like 'licenca:%'
    and segredo_sha256 = encode(extensions.digest(p_segredo,'sha256'),'hex');
  if r.id is null then return null; end if;
  if r.estado not in ('PAGO','PAGO_TARDE') then
    for l in select id from orum_porta.leituras where pedido = p_id and fechada_em is null and pedida_em > now() - interval '10 minutes' order by id loop
      perform orum_porta.colher(l);
    end loop;
    select * into r from orum_porta.pedidos where id = p_id;
    if r.estado not in ('PAGO','PAGO_TARDE') and not exists (select 1 from orum_porta.leituras where pedido = p_id and pedida_em > now() - interval '45 seconds') then
      perform orum_porta.olhar(p_id);
    end if;
  end if;
  return jsonb_build_object('id',r.id,'estado',r.estado,'recurso',r.recurso,'endereco',r.endereco,'valor_sats',r.valor_sats,'txid',to_jsonb(r.txid),
    'recebido_sats',r.detalhe->'externo_sats','confirmado_sats',r.detalhe->'confirmado_sats','expira_em',r.expira_em,'verificado_em',r.verificado_em);
end $$;

create or replace function public.ora_porta_btc_entregue_v1(p_id uuid)
returns void language sql security definer set search_path to '' as $$
  update orum_porta.pedidos set entregue_em = now() where id = p_id and entregue_em is null and estado in ('PAGO','PAGO_TARDE') $$;

-- A vigia: quem paga e nao volta logo tambem e visto. Ate 8 pedidos por passagem, durante 7 dias.
create or replace function orum_porta.velar()
returns integer language plpgsql security definer set search_path to '' as $$
declare x record; n integer := 0; begin
  for x in select le.id from orum_porta.leituras le join orum_porta.pedidos p on p.id = le.pedido
    where le.fechada_em is null and le.pedida_em > now() - interval '10 minutes' and p.estado not in ('PAGO','PAGO_TARDE','ANULADO') order by le.id limit 40 loop
    begin perform orum_porta.colher(x.id); exception when others then raise warning 'porta: leitura % por colher', x.id; end;
  end loop;
  for x in select p.id from orum_porta.pedidos p left join lateral (select max(pedida_em) t from orum_porta.leituras where pedido = p.id) u on true
    where p.recurso like 'licenca:%' and p.endereco is not null and p.estado not in ('PAGO','PAGO_TARDE','ANULADO') and p.criado_em > now() - interval '7 days'
      and (u.t is null or u.t < now() - interval '4 minutes') order by u.t nulls first limit 8 loop
    perform orum_porta.olhar(x.id); n := n + 1;
  end loop;
  return n;
end $$;

-- Um pagamento visto escreve uma linha no Livro, uma vez. A origem fica por classificar: nao se chama receita externa.
create or replace function orum_porta.anunciar()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
    insert into public.ora_mudancas (agente, onde, o_que, porque, estado, evidencia, next_step) values ('ORA (porta BTC, automatico)', 'orum_porta',
      'Entrou um pagamento em Bitcoin pela porta das licencas, confirmado em duas fontes. A origem esta por classificar; ainda nao se conta como receita externa.',
      'A porta leu a cadeia.', 'observado',
      jsonb_build_object('pedido', new.id, 'estado', new.estado, 'valor_sats', new.valor_sats, 'txid', to_jsonb(new.txid), 'recurso', new.recurso),
      'Outra ORA: classificar quem pagou e conferir a entrega.');
  exception when others then raise warning 'porta: o Livro nao aceitou o aviso (%)', sqlerrm; end;
  return null;
end $$;
drop trigger if exists porta_anunciar on orum_porta.pedidos;
create trigger porta_anunciar after update of estado on orum_porta.pedidos for each row
  when (new.estado in ('PAGO','PAGO_TARDE') and old.estado not in ('PAGO','PAGO_TARDE')) execute function orum_porta.anunciar();

revoke all on function public.ora_porta_btc_pedir_v1(bigint,text,text), public.ora_porta_btc_estado_v1(uuid,text), public.ora_porta_btc_entregue_v1(uuid),
  orum_porta.velar(), orum_porta.anunciar() from public, anon, authenticated;
grant execute on function public.ora_porta_btc_pedir_v1(bigint,text,text), public.ora_porta_btc_estado_v1(uuid,text), public.ora_porta_btc_entregue_v1(uuid) to service_role;
select cron.schedule('orum-porta-velar', '*/5 * * * *', 'select orum_porta.velar()');
