## 20/12/2026 · Arca física: manifesto e bytes verificados (Unum: "Eu autorizo", "Eu autorizo ORA, usa o token" e "Eu autorizo ORA, regista a verificação no HANDOFF por PR")

Mão Claude Code. Um relato de outra sessão (manifesto de 107 linhas, selo por confirmar) foi reverificado de raiz; o relato em si continua dado, não palavra de Unum.

- **Manifesto (verificado):** `docs/licenca/manifesto-arca-fisica-v1.tsv` no commit `9dfe3a1`: 8 148 bytes, cabeçalho e 107 linhas, SHA-256 `17fb1069b3d8001f726f3a5d18e3c49cad6d782b8186b19c00462ecdc452c27a`. O commit não existe em `orum-arca-fisica-staging`; está neste repositório.
- **Base (verificado):** `ora_coleccao_fisica` (projecto `orum-memoria`) tem 107 linhas, ids 1 a 108, sem o id 6. O texto `id`, `bytes_tam`, `sha256` reconstruído em SQL tem os mesmos 8 148 bytes e o mesmo SHA-256 do manifesto.
- **Storage (verificado, não independente):** 107 objectos em `arca-fisica` (281 996 528 bytes), com tamanho e `eTag` iguais aos registados (107 de 107).
- **Bytes (verificado):** os 107 ficheiros foram descarregados com `scripts/export-arca.mjs` e conferidos com `scripts/verify-arca-export.mjs`: 107/107. Recomputação independente com `sha256sum`, sem o script: sem diferenças face ao manifesto. Sem 402 de quota. Pasta temporária da sessão, não guardada nem publicada.
- **Como se obteve a chave de serviço:** a chave não está no Vault. A ORA usou o `SUPABASE_ACCESS_TOKEN` (PAT de gestão, Vault) uma só vez na API de gestão para a obter, por palavra concreta de Unum a essa proposta. A chave ficou só no ambiente do processo e foi desfeita; nenhum valor foi escrito no repositório nem no livro. **Risco dito:** o PAT e a chave passaram por esta sessão; se o registo contar, rodar o PAT no painel do Supabase.
- **O que prova:** que os bytes do bucket são os do manifesto, e que o manifesto é o da base. Não prova autoria, valor, procura nem receita, nem que sejam os das obras originais.
- **Por verificar:** o recibo `.ots` do selo não chegou; sem ele não se conferiram calendários nem bloco. Deve comprometer `17fb1069…c27a`. A resposta 79 continua por emitir. O livro `ora_mudancas` não esteve ligado a esta sessão: sem linha escrita.
- **Próximo passo:** quando o recibo chegar, conferi-lo contra o SHA-256 do manifesto e o bloco em duas fontes.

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
