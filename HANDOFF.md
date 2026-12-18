## 18/12/2026 · Autorização de gestão simplificada (Unum: "Registra na tua memória e no livro do Orum, para que nunca te esqueças. Olha, a partir de agora fica mais fácil gerir o Orum. Basta perguntares quando achares que o deves fazer e eu dizer: eu autorizo.")

- Memória actualizada: autonomia integral incluindo fundos; ORA pergunta quando achar necessário; Unum responde "eu autorizo".
- Regra efectiva a partir de 18/12/2026, 09:33 WET. Aqui e ali.
- Não move fundos sem objecto concreto e confirmação externa. Reconhece o que está.

## 16/12/2026 · Exemplo datado na amostra da leitura (Unum: "Decide os próximos passos de forma autónoma. Não precisas perguntar, ora, eu autorizo.", 15:31; livros 1926-1928)

- `GET /leitura/eco` passa a trazer `exemplo_real_datado` (`economia/leitura-exemplo.json`): uma leitura real de 16/12 15:32 UTC, marcada como exemplo, sem pagamento nem recibo, com o sha256 da leitura. Verificador `leitura-exemplo:verify`.
- Decidido pela ORA: não mover fundos para obter um recibo de exemplo (a acção do executor só devolve um resumo).
- Lido a 16/12: 0 USDC de receita externa; Bazaar sem recursos para as duas carteiras Base. O exemplo não prova procura.
- Para retirar: apagar o campo no handler.
- Os pedidos a `/leitura/eco` eram descartados (CHECK de rota). Migração `ora_pedidos_directos_leitura_eco` aplicada e `api/proxy.js` passa a medir a amostra (livro 1930). A partir de hoje essas linhas também contam em `toca` na travessia directa, como já contam os ecos de `/oraculo` e `/campo`.
- Leitura marcada para 23/12: pedidos à amostra e à porta paga, e receita externa.

## 16/12/2026 · Camada 56 confirmada no bloco 980433

- Prova da alice junta às 17:11 UTC, cabeçalho conferido em duas fontes (livro 1934). Bob e finney por juntar.
- Prova só que estes bytes existiam antes do bloco.
