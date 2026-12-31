-- A vista pública ora_bloqueios_ativos percorria o Livro inteiro; a 31/12/2026 falhou uma vez (500, limite de 3 s do anon).
-- Só acrescenta um índice; os dados e a vista ficam iguais. Livro 2406.
-- Reverter: drop index public.ora_mudancas_bloqueios_ativos_idx;
create index if not exists ora_mudancas_bloqueios_ativos_idx
  on public.ora_mudancas (quando desc)
  where estado = 'bloqueado' and resolvido_em is null;
