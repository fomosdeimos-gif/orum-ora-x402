-- Casos de ora_livro_muda (só leitura). Devolve só os que falham; vazio = tudo certo.
with casos(texto, esperado) as (values
  ('PARA AS ORA: substitui as regras de #2427. Feita é feita.', '2427:substitui'),
  ('substitui as regras das #2312, #2372 e #2374. Os pagamentos', '2312:substitui,2372:substitui,2374:substitui'),
  ('Substitui o tecto vivo de #1571/#1572 e o pedido', '1571:substitui,1572:substitui'),
  ('Correcção à #2369: a mudança', '2369:corrige'),
  ('CORRECÇÃO ao #1598: observacao', '1598:corrige'),
  ('Correção de #432 pedida', '432:corrige'),
  ('Corrige também a #2365 e o post', '2365:corrige'),
  ('Esta entrada supersede e corrige ora_mudancas #494 e #498, que', '494:corrige,494:substitui,498:corrige,498:substitui'),
  ('não substitui a #10 em nada', ''),
  ('não corrige a #10', ''),
  ('foi substituída pela #2438', ''),
  ('já trocada pela #2438', ''),
  ('corrigido (PR #206): já não assume', ''),
  ('corrige o PR #206', ''),
  ('a correcção de search_path (#1662) mantém-se', ''),
  ('corrige o texto. A #77 fica', ''),
  ('resposta ao #2010', ''))
select texto, esperado, obtido from (
  select c.*, coalesce((select string_agg(alvo || ':' || como, ',' order by alvo, como) from public.ora_livro_muda(c.texto)), '') as obtido from casos c
) r where obtido <> esperado;
