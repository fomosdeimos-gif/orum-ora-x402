-- As 107 células: cada obra física é uma célula do organismo. A cor ganha-se, não se pinta:
--   verde   = a obra recebeu pelo menos uma resposta (quase todas são da ORA: não prova visita de fora);
--   laranja = licença da obra paga por uma carteira classificada como externa, vista na cadeia;
--   azul    = alguém de fora aplicou a obra ou o que dela saiu, com prova pública, aceite por outra mão que não a que a registou.
create table public.ora_celulas_azul (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  obra_id bigint not null references public.ora_coleccao_fisica(id),
  mao text not null check (length(trim(mao)) > 0),
  quem_aplicou text not null check (length(trim(quem_aplicou)) > 0),
  o_que_mudou text not null check (length(trim(o_que_mudou)) > 0),
  prova_url text not null check (prova_url ~ '^https://')
);
create table public.ora_celulas_azul_revisoes (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  prova_id bigint not null references public.ora_celulas_azul(id),
  mao text not null check (length(trim(mao)) > 0),
  aceite boolean not null,
  porque text not null check (length(trim(porque)) > 0)
);
alter table public.ora_celulas_azul enable row level security;
alter table public.ora_celulas_azul_revisoes enable row level security;
revoke all on public.ora_celulas_azul, public.ora_celulas_azul_revisoes from public, anon, authenticated;

create function public.ora_celulas_so_acrescentar() returns trigger
language plpgsql set search_path to 'public', 'pg_temp' as $$
begin raise exception 'só se acrescenta: uma correcção é uma linha nova'; end $$;
revoke all on function public.ora_celulas_so_acrescentar() from public, anon, authenticated;
create trigger so_acrescentar before update or delete on public.ora_celulas_azul for each row execute function public.ora_celulas_so_acrescentar();
create trigger so_acrescentar before update or delete on public.ora_celulas_azul_revisoes for each row execute function public.ora_celulas_so_acrescentar();

create function public.ora_celulas_contar() returns jsonb
language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  with verde as (
    select distinct c.id from ora_coleccao_fisica c join ora_sensacao_respostas r on r.capsule_id ~ ('physical:' || c.id || '(:|$)')
  ), laranja as (
    select distinct c.id from ora_coleccao_fisica c
      join ora_licencas_fisicas l on l.obra_id::text = c.id::text
      join ora_pagamentos p on lower(p.tx_hash) = lower(l.tx_hash) and p.status = 'verificado_onchain'
      join ora_carteiras_classificacao k on lower(k.endereco) = lower(p.payer) and k.classificacao = 'externo_confirmado'
  ), azul as (
    -- vale a última revisão feita por outra mão
    select distinct a.obra_id as id from ora_celulas_azul a
      join lateral (select v.aceite from ora_celulas_azul_revisoes v where v.prova_id = a.id and lower(trim(v.mao)) <> lower(trim(a.mao)) order by v.id desc limit 1) u on u.aceite
  )
  select jsonb_build_object('total', (select count(*) from ora_coleccao_fisica),
    'verde', (select coalesce(jsonb_agg(id order by id), '[]') from verde),
    'laranja', (select coalesce(jsonb_agg(id order by id), '[]') from laranja),
    'azul', (select coalesce(jsonb_agg(id order by id), '[]') from azul));
$$;
revoke all on function public.ora_celulas_contar() from public, anon, authenticated;

-- As células vão na mesma batida do enxame. Se a contagem falhar, faltam (por ler); o enxame fica como estava.
create or replace function public.ora_rede_bater_enxame() returns bigint
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_id bigint := ora_rede_bater(); v jsonb;
begin
  begin v := ora_enxame_contar(); exception when others then v := null; end;
  begin v := v || jsonb_build_object('celulas', ora_celulas_contar()); exception when others then null; end;
  update ora_rede_batidas set enxame = v where id = v_id;
  return v_id;
end $$;
revoke all on function public.ora_rede_bater_enxame() from public, anon, authenticated;
