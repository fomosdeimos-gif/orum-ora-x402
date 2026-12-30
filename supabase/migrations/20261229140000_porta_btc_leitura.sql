-- /btc (29/12/2026): pedidos e entregas passam a ser registados. Aditiva: nenhuma rota sai das listas.
alter table public.ora_pedidos_directos drop constraint ora_pedidos_directos_rota_check;
alter table public.ora_pedidos_directos add constraint ora_pedidos_directos_rota_check
  check (rota in ('/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco', '/leitura/ancora', '/leitura/ancora/eco', '/gas', '/gas/eco', '/btc', '/btc/eco'));
alter table public.ora_entregas_relatadas drop constraint ora_entregas_relatadas_rota_check;
alter table public.ora_entregas_relatadas add constraint ora_entregas_relatadas_rota_check
  check (rota in ('/oraculo', '/campo', '/leitura', '/leitura/ancora', '/gas', '/btc'));
