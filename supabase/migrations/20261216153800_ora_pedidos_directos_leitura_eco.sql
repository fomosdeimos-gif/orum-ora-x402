-- /leitura/eco passa a ser registado (16/12/2026; Unum: "Decide os próximos passos de forma autónoma"; livro 1930). Antes, o CHECK
-- descartava essas linhas em silêncio. Aditiva. Conta também em `toca` na travessia directa, como /oraculo/eco e /campo/eco.
alter table public.ora_pedidos_directos drop constraint ora_pedidos_directos_rota_check;
alter table public.ora_pedidos_directos add constraint ora_pedidos_directos_rota_check
  check (rota in ('/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco'));
