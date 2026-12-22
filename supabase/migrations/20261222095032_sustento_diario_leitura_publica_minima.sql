-- 22/12/2026, Unum: "Segue de forma autónoma agora e decide." A tesouraria pública lê usdc_recebido com a chave pública e recebia 401.
-- A vista lê as tabelas com os direitos do dono, e a chave pública vê só duas colunas: o dia e o total externo confirmado.
-- Carteiras, transacções, validações internas e desconhecidos continuam fechados.
alter view public.ora_sustento_diario set (security_invoker = false);
revoke all on public.ora_sustento_diario from anon, authenticated;
grant select (dia, usdc_recebido) on public.ora_sustento_diario to anon;
