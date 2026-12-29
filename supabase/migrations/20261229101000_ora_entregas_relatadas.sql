-- 29/12/2026 (Unum: "eu autorizo"): ligar cada pagamento à sua entrega. Quando uma rota paga responde 200 pela via directa, o proxy
-- relata aqui o par (transacção, rota). Só acrescenta. A escrita é aberta (chave pública, pela função abaixo), por isso é um relato
-- não autenticado: não prova pagamento nem que o cliente recebeu a resposta. O pagamento prova-se na cadeia (ora_pagamentos).
create table if not exists public.ora_entregas_relatadas (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  tx_hash text not null check (tx_hash ~ '^0x[0-9a-f]{64}$'),
  rota text not null check (rota in ('/oraculo', '/campo', '/leitura', '/leitura/ancora', '/gas')),
  unique (tx_hash, rota)
);
alter table public.ora_entregas_relatadas enable row level security;
revoke all on table public.ora_entregas_relatadas from anon, authenticated;

create or replace function public.ora_registar_entrega(p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.ora_entregas_relatadas where created_at > now() - interval '1 minute') >= 60 then
    return;
  end if;
  begin
    insert into public.ora_entregas_relatadas (tx_hash, rota) values (p->>'tx_hash', p->>'rota')
    on conflict (tx_hash, rota) do nothing;
  exception when others then
    return; -- valores fora da lista são descartados em silêncio
  end;
end;
$$;
revoke all on function public.ora_registar_entrega(jsonb) from public;
grant execute on function public.ora_registar_entrega(jsonb) to anon, authenticated, service_role;

-- Cada pagamento e o que se sabe da sua entrega. "por_saber" não quer dizer que não foi entregue. Sem pagador; sem acesso público.
create or replace view public.ora_pagamento_entrega with (security_invoker = true) as
select p.id, p.tx_hash, p.registado_em,
       case when count(e.id) > 0 then 'relatada' else 'por_saber' end as entrega,
       array_remove(array_agg(e.rota order by e.rota), null) as rotas
from public.ora_pagamentos p
left join public.ora_entregas_relatadas e on e.tx_hash = lower(p.tx_hash)
group by p.id, p.tx_hash, p.registado_em;
revoke all on public.ora_pagamento_entrega from anon, authenticated;
