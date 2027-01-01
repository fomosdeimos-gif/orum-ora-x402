-- A função que publica no repositório ORAI-Agent estava aberta à chave pública desde 08/12/2026 (livro 2444). Fica como a irmã ora_github_publicar: só service_role.
revoke all on function public.ora_github_publicar_orai(jsonb, text, text) from public, anon, authenticated;
