-- 22/12/2026: a frio, ora_afericao_publica ainda lia a tabela inteira do disco e era cortada aos 8 s (registos: 08:48, 08:51 e 10:03 UTC).
-- Dois índices parciais, só de acessos não internos, chegam para a conta sem abrir a tabela.
create index if not exists idx_ora_acessos_externos_ua on public.ora_acessos_log (user_agent) where interno = false;
create index if not exists idx_ora_acessos_externos_quando on public.ora_acessos_log (created_at) include (user_agent, servico) where interno = false;
analyze public.ora_acessos_log;
