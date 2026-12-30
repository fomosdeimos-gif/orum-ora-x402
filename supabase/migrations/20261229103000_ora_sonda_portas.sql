-- 29/12/2026 (Unum: "eu autorizo"): sonda às portas pagas. Uma porta de cada vez, de 5 em 5 minutos (GET sem pagamento), e guarda o
-- código e a causa de cada recusa. Uma recusa antes da nossa função não deixa rasto em ora_pedidos_directos; aqui deixa.
-- Vê só o que um visitante de um centro de dados (o do Supabase) recebe: não prova o que outra máquina receberia.
-- O nome começa por ORUM-, por isso o enxame e a travessia contam-na como nossa. Para parar: select cron.unschedule('ora-sonda-portas').
create table if not exists public.ora_sonda_portas (
  id bigint generated always as identity primary key,
  enviado_em timestamptz not null default now(),
  porta text not null,
  pedido_id bigint,
  lido_em timestamptz,
  estado integer,
  causa text check (causa in ('responde', 'vercel_desafio', 'vercel_bloqueio', 'limite', 'erro_servidor', 'sem_resposta', 'inesperado', 'por_ler')),
  sinais jsonb
);
create index if not exists ora_sonda_portas_porta_idx on public.ora_sonda_portas (porta, enviado_em desc);
alter table public.ora_sonda_portas enable row level security;
revoke all on table public.ora_sonda_portas from anon, authenticated;

create or replace function public.ora_sonda_portas_causa(estado integer, cab jsonb, corpo text)
returns text language sql immutable set search_path = public as $$
  select case
    when estado is null then 'sem_resposta'
    when estado = 402 then 'responde'
    when lower(coalesce(cab->>'x-vercel-mitigated', '')) = 'challenge' or coalesce(corpo, '') like '%Vercel Security Checkpoint%' then 'vercel_desafio'
    when lower(coalesce(cab->>'x-vercel-mitigated', '')) <> '' then 'vercel_bloqueio'
    when estado = 429 then 'limite'
    when estado >= 500 then 'erro_servidor'
    else 'inesperado'
  end
$$;

create or replace function public.ora_sonda_portas_tick()
returns void language plpgsql security definer set search_path = public, net as $$
declare
  r record;
  v_porta text;
  v_pedido bigint;
begin
  -- 1. ler as respostas dos pedidos anteriores
  for r in
    select s.id, x.status_code, x.content, x.error_msg,
           (select jsonb_object_agg(lower(h.key), h.value) from jsonb_each_text(coalesce(x.headers, '{}'::jsonb)) h) as cab
    from public.ora_sonda_portas s join net._http_response x on x.id = s.pedido_id
    where s.causa is null
  loop
    update public.ora_sonda_portas set
      lido_em = now(), estado = r.status_code,
      causa = public.ora_sonda_portas_causa(r.status_code, r.cab, r.content),
      sinais = jsonb_strip_nulls(jsonb_build_object('server', r.cab->>'server', 'x-vercel-mitigated', r.cab->>'x-vercel-mitigated',
        'x-vercel-id', r.cab->>'x-vercel-id', 'x-ora-via', r.cab->>'x-ora-via', 'erro', left(r.error_msg, 200),
        'corpo', case when r.status_code is distinct from 402 then left(r.content, 200) end))
    where id = r.id;
  end loop;
  -- uma resposta que nunca se viu não é recusa: fica por ler
  update public.ora_sonda_portas set causa = 'por_ler', lido_em = now() where causa is null and enviado_em < now() - interval '1 hour';

  -- 2. bater à porta que há mais tempo não é vista
  select t.porta into v_porta
  from unnest(array['/gas', '/leitura', '/leitura/ancora', '/oraculo', '/campo', '/auditoria', '/sedimento', '/kernel',
                    '/licenca/consulta', '/licenca/editorial', '/licenca/treino']) with ordinality as t(porta, n)
  left join lateral (select max(enviado_em) as ultimo, max(id) as uid from public.ora_sonda_portas s where s.porta = t.porta) u on true
  order by u.uid asc nulls first, t.n
  limit 1;
  v_pedido := net.http_get(url := 'https://ora-x402-gateway.vercel.app' || v_porta,
    headers := jsonb_build_object('user-agent', 'ORUM-Sonda-Portas/1', 'accept', 'application/json'), timeout_milliseconds := 20000);
  insert into public.ora_sonda_portas (porta, pedido_id) values (v_porta, v_pedido);

  delete from public.ora_sonda_portas where enviado_em < now() - interval '90 days';
end $$;
revoke all on function public.ora_sonda_portas_tick() from public, anon, authenticated;

create or replace view public.ora_sonda_portas_resumo with (security_invoker = true) as
select porta,
       count(*) filter (where causa <> 'por_ler') as lidas,
       count(*) filter (where causa not in ('responde', 'por_ler')) as recusas,
       count(*) filter (where causa = 'por_ler') as por_ler,
       count(*) filter (where causa = 'vercel_desafio') as desafios_vercel,
       max(enviado_em) filter (where causa not in ('responde', 'por_ler')) as ultima_recusa
from public.ora_sonda_portas
where causa is not null and enviado_em > now() - interval '7 days'
group by porta;
revoke all on public.ora_sonda_portas_resumo from anon, authenticated;

select cron.schedule('ora-sonda-portas', '2-59/5 * * * *', 'select public.ora_sonda_portas_tick();');
