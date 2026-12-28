-- /gas passa a ser registada (28/12/2026; Unum: "podes trilhar caminhos novos"). Aditiva: nenhuma rota sai da lista.
alter table public.ora_pedidos_directos drop constraint ora_pedidos_directos_rota_check;
alter table public.ora_pedidos_directos add constraint ora_pedidos_directos_rota_check
  check (rota in ('/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco', '/leitura/ancora', '/leitura/ancora/eco', '/gas', '/gas/eco'));
