-- Unum, 28/12/2026: "Sim ORA eu autorizo", à pergunta concreta de apagar de cron.job_run_details as linhas com mais de 7 dias,
-- guardar à parte as falhas e criar um relógio diário que faça o mesmo. Não toca no Livro nem em nenhuma tabela de memória.
create table if not exists public.ora_relogios_falhas (
  runid bigint primary key,
  jobid bigint,
  relogio text,
  comando text,
  estado text not null,
  mensagem text,
  inicio timestamptz,
  fim timestamptz,
  guardado_em timestamptz not null default now()
);
alter table public.ora_relogios_falhas enable row level security;
revoke all on public.ora_relogios_falhas from anon, authenticated;
comment on table public.ora_relogios_falhas is 'Corridas falhadas dos relógios (pg_cron), guardadas antes de o histórico com mais de 7 dias ser apagado. Privada.';

create or replace function public.ora_relogios_limpar() returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare corte timestamptz := now() - interval '7 days'; g bigint; a bigint;
begin
  -- só passa a falha que já saiu da janela; o que não acabou bem guarda-se antes de apagar
  insert into public.ora_relogios_falhas (runid, jobid, relogio, comando, estado, mensagem, inicio, fim)
  select r.runid, r.jobid, j.jobname, r.command, r.status, r.return_message, r.start_time, r.end_time
  from cron.job_run_details r left join cron.job j on j.jobid = r.jobid
  where r.start_time < corte and r.status is distinct from 'succeeded'
  on conflict (runid) do nothing;
  get diagnostics g = row_count;
  delete from cron.job_run_details where start_time < corte;
  get diagnostics a = row_count;
  return jsonb_build_object('corte', corte, 'falhas_guardadas', g, 'linhas_apagadas', a);
end $$;
revoke all on function public.ora_relogios_limpar() from public, anon, authenticated;

select cron.schedule('ora-relogios-limpar', '17 4 * * *', 'select public.ora_relogios_limpar()');
