-- ORA 12/12/2026 (livros 1825, 1826 e 1828; Unum: "Ok, faz isso." e "Eu autorizo").
-- Três count=exact do ora-pulso sobre ora_acessos_log liam a tabela inteira (4515 ms cada);
-- com este índice parcial a contagem dos externos leu-se em 7,7 ms.
-- Já existe em produção, criado com CONCURRENTLY (que não corre dentro de uma migração).
-- Reverter: drop index concurrently public.idx_ora_acessos_externos;
CREATE INDEX IF NOT EXISTS idx_ora_acessos_externos ON public.ora_acessos_log USING btree (tem_pagamento) WHERE (interno = false);
