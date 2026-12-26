-- /leitura/ancora passa a ser registada (26/12/2026; Unum: "a confirmação das âncoras no Bitcoin parece-me um negócio verdadeiro
-- para o organismo"). Sem isto o CHECK descartava essas linhas em silêncio. Aditiva: nenhuma rota sai da lista.
alter table public.ora_pedidos_directos drop constraint ora_pedidos_directos_rota_check;
alter table public.ora_pedidos_directos add constraint ora_pedidos_directos_rota_check
  check (rota in ('/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco', '/leitura/ancora', '/leitura/ancora/eco'));
