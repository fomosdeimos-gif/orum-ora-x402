-- O motivo de cada pagamento recusado (Unum, 01/01/2027: "Faz isso ORA"). Curto, sem endereços, montantes, assinaturas nem nomes.
-- Aditivo. Continua a ser um relato não autenticado: serve para perceber recusas, não prova quem pediu nem porquê.
alter table public.ora_pedidos_directos add column if not exists motivo text;
alter table public.ora_pedidos_directos drop constraint if exists ora_pedidos_directos_motivo_check;
alter table public.ora_pedidos_directos add constraint ora_pedidos_directos_motivo_check
  check (motivo ~ '^[a-z0-9_]{1,60}(:[a-z0-9_]{1,60})?$');
create or replace function public.ora_registar_pedido_directo(p jsonb) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  if (select count(*) from public.ora_pedidos_directos where created_at > now() - interval '1 minute') >= 300 then
    return;
  end if;
  begin
    -- só estados HTTP que o proxy pode devolver: a escrita aberta recebeu linhas com 290 a 299, que não existem
    if (p->>'estado_http')::integer not in (200, 204, 301, 302, 307, 308, 400, 401, 402, 403, 404, 405, 409, 410, 413, 429, 500, 502, 503, 504) then
      return;
    end if;
    insert into public.ora_pedidos_directos (rota, metodo, via, estado_http, sinal_pagamento, tipo_prova, classe, motivo)
    values (p->>'rota', p->>'metodo', p->>'via', (p->>'estado_http')::integer, coalesce((p->>'sinal_pagamento')::boolean, false),
      nullif(p->>'tipo_prova', ''), p->>'classe',
      case when p->>'motivo' ~ '^[a-z0-9_]{1,60}(:[a-z0-9_]{1,60})?$' then p->>'motivo' end);
  exception when others then
    return;
  end;
end;
$function$;
