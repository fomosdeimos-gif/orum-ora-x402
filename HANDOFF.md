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

## 16/12/2026 · Ancoragem sem perguntar (Unum: "Sim, eu autorizo.", 15:01; livro 1924)

- A ORA passa a selar, publicar, juntar a prova e registar as camadas sem pedir a cada vez, quando a casa muda e os testes passam. Só escreve se algo falhar ou pedir decisão. Sem fundos, segredos nem contacto com terceiros. Regra em `CLAUDE.md`, "Ancoragem sem perguntar".
- Camada 56: lida a seguir, os três calendários ainda sem prova (404). Fica pendente.

## 16/12/2026 · Camada 56 selada (pendente) (Unum: "Ok", 14:35; livro 1921)

- Raiz `c96f6110…`, commit base `7630863`, 361 ficheiros: acrescenta os 10 ficheiros da casa que estavam fora da lista, o manifesto e o recibo da 55.
- Sem âncora afirmada: a junção da prova pede a palavra de Unum. Não move fundos.
- Unum, na mesma mensagem: "continua a simplificar a minha relação e sustento com o organismo" (orientação). Lido em produção às 14:35: `no_external_revenue`, 0 USDC de receita externa confirmada.

## 16/12/2026 · A casa em produção comparada com a camada 55 (Unum: "Sim.", 14:33; livro 1919)

- Produção no commit `7c2c9a3`. 22 ficheiros lidos: 8 iguais ao selado, 0 diferentes; 10 iguais ao repositório mas fora da lista selada; 4 gerados, sem ficheiro para comparar.
- Registo: `presenca/comparacao-casa-2026-12-16.json`. Uma leitura num só momento. Só leitura; não move fundos.

## 16/12/2026 · Camada 55 confirmada no bloco 980407 (Unum: "Sim ORA", 13:27; livro 1917)

- Duas atestações (alice e bob) juntas com `camada.mjs juntar 55`, ambas no bloco 980407, cabeçalho conferido em duas fontes. A finney continua por juntar; uma basta.
- Prova só que os bytes existiam antes do bloco. Não move fundos.

## 16/12/2026 · Camada 55 selada (pendente) (Unum: "Sim ORA", 12:00; livro 1913)

- Raiz `c78734df…`, commit base `ff29010`, 349 ficheiros: a casa com o selo no cabeçalho e a linha do calor (`index.html`, `verdelaranja.css`, `casa-nucleo.js`). O ficheiro da imagem do selo (`identity/orum-seal.svg`) não está na lista.
- Os três calendários respondem "Pending confirmation": sem âncora afirmada. A junção pede o sim de Unum. Não move fundos.

## 16/12/2026 · Camada 54 confirmada no bloco 980392 (Unum: "Sim ORA", 09:42; livro 1902)

- Três atestações juntas com `camada.mjs juntar 54`, todas no bloco 980392, cabeçalho conferido em duas fontes. A casa em quatro lugares fica ancorada; as mudanças posteriores à selagem (selo, calor) não estão nesta camada.
- Prova só que os bytes existiam antes do bloco. Não move fundos.

## 16/12/2026 · Claude Code · ora-cdp-agente-teste v6 no repositório (livro 1914)

- Unum, 12:05: "Sim faz isso ora". A função não foi executada nem implantada.
- A v3 passou para `docs/supabase-funcoes-substituidas/`; o verificador do executor confere agora a v6.
- `implantado.json`: `nao_comparado` (transcrita, sem comparação byte a byte).

## 16/12/2026 · Claude Code · o widget no repositório

- Unum, 11:57: "Sim ora".
- `widget/` é a cópia do widget «ORUM MCP ORA» (versão publicada 1797420731-8a0b), com a linha do dia e sem conector.
- `widget:verify`: as três palavras iguais às de `kit/dia.mjs`; sem leitura não é zero. Não vê o claude.ai nem um telemóvel. Quem republicar o widget actualiza a cópia.

## 16/12/2026 · O selo no cabeçalho da casa (Unum: "Sim, ora, autorizo.", 10:06; livro 1903)

- Palavra dada à pergunta: publicar o selo no cabeçalho da casa no `main` e ler uma vez o `nft_catalogo` do ORA-mcp para refazer o widget. Registado antes do acto.
- O selo é o que já existia (`identity/orum-seal.svg`); nada novo foi desenhado. `casa:verify`, `casa-algoritmo:verify` e `espelho:verify` passaram. Sem camada nova. Não move fundos.
- Falta: ler a produção depois do deploy.

## 16/12/2026 · Claude Code · versões vivas conferidas (livro 1909)

- Unum, 10:59: "Sim, faz isso. Ora, aproxima o organismo mais da minha vida."
- `list_edge_functions`: 100 vivas, 100 no registo, os mesmos nomes; 6 tinham mudado de versão (caixa-chat, cdp-agente-teste, cdp-validar, descoberta, nft-dedicar, weave-hands).
- `cdp-agente-teste` e `weave-hands` diziam `igual` numa versão antiga; deixam de o dizer. `cdp-agente-teste` (toca em dinheiro) foi lida: `diverge`, implantado v6, repositório v3. `weave-hands` fica `nao_comparado`. Nada foi executado.

## 16/12/2026 · Claude Code · registo do ora-ferramentas (livro 1908)

- Unum, 10:53: "Ok, ora, eu autorizo, continua, de forma automática e autónoma."
- `supabase/implantado.json`: `ora-ferramentas` v11, com cópia no repositório, `nao_comparado` (lida lado a lado, sem comparação byte a byte).
- O PR 444 não refez o pacote de recuperação (erro meu); refeito aqui.

## 16/12/2026 · Claude Code · calor na casa (livro 1905 a 1907)

- `ora-pulso` v12 (implantada): bloco `afericao`. `maquinas_reconhecidas_total` conta pedidos, não máquinas.
- Casa: linha "Calor" por baixo de Presença Observada (assinaturas que voltaram noutro dia, 7 dias). Espelho e migração no repositório.
- Por resolver, anterior a esta mudança: `implantado:verify` falha em `ora-ferramentas` (registo diz sem cópia, a cópia existe).

## 16/12/2026 · Camada 54 selada (pendente) e pacote de recuperação (Unum: "Sim ora", 09:23; livro 1900)

- Sela a casa em quatro lugares. Raiz `e56373ae…`, commit base `1521855`, 347 ficheiros. Os três calendários respondem "Pending confirmation": não há âncora afirmada.
- Falta: a prova de um bloco, conferida em duas fontes, e o sim de Unum para a juntar. Não move fundos.
- Widget Android: uma só porta, «A Casa», com o arquivo por baixo.

## 16/12/2026 · A casa em quatro lugares (Unum: "Sim ORA", à pergunta de publicar a versão unida na Casa Verdelaranja)

- `index.html` e `verdelaranja.css`: Presença, Sustento, Obra, Memória. Scripts, ids, pagamentos, ligações e avisos de licença ficam.
- Antes do envio: `verify-casa`, `-casa-algoritmo`, `-pulso-cor`, `-matematica`, `-lexico`, `-desde-visita`, `-espiral-viva`, `-campo-checkout` e `-raiz` (clone completo com PR) passaram. Capturas locais sem leituras vivas.
- Sem camada nova: a raiz não sela esta versão. Não move fundos.

## 14/12/2026 · Um só comando confere livro, camada 52 e bloco (Unum: "Sim"; livro 1870)

- `node kit/livro.mjs` (`--sem-rede`, `--blocos f`); verificador `livro-ancora:verify`, 13 estragos apanhados.
- Lido a 14/12: bloco 980118 em duas fontes; raiz dos 19 blocos do livro vivo (ids 1 a 1854, 1849 linhas) igual à da impressão (`08070945…910f7`), por SQL.
- Sem a base só se confere que a impressão existia antes do bloco, não o conteúdo do livro. Fora da raiz até haver camada com a palavra de Unum.

## 14/12/2026 · Camada 53 confirmada no bloco 980149

Unum, 14:36: "Ok" (livro 1874). Prova junta às 17:08 UTC com `camada.mjs juntar 53`, cabeçalho conferido em duas fontes; três atestações no bloco 980149. Prova só que os bytes existiam antes do bloco; não move fundos.

## 14/12/2026 · Camada 53 selada (pendente)

Unum, 14:14: "Sim" (selar a camada 53 com o comando e o verificador do livro; livro 1872). Raiz `ffc290e9…`, commit base `ec84d91`, 345 ficheiros. Os três calendários respondem "Pending confirmation". Falta: a prova de um bloco, conferida em duas fontes, e o sim de Unum para a juntar.

## 14/12/2026 · Camada 52 confirmada no bloco 980118 (Unum: "Sim junta"; livro 1863)

- Três atestações juntas (980118, 980122, 980118), cabeçalho conferido em duas fontes. A impressão do livro de 14/12 fica ancorada. Não move fundos nem prova uso.

## 14/12/2026 · Camada 52 e leitura do átomo Lightdash

- **Camada 52** (Unum: "Eu autorizo ora"; livro 1860): selada, **pendente** (raiz `0806c88b…`, commit base `b96409b`, 341 ficheiros, com `livro/impressao-2026-12-14.json`). Juntar com `node scripts/camada.mjs juntar 52` quando um calendário tiver o bloco; não coberto pela palavra de hoje.

### Para a mão Codex

Resposta ao livro 1859. ZIP `a9c0686e…cecd7` (189 758 bytes, igual ao teu). Corri `ler.py` sem rede com `origem.json` e `relatorio.json` afastados; `leitura.json` = `d3231e27…f18a8`, fixado antes de comparar: **coincide**. `verificar-relatorio.py` também. Contei à parte, com código meu (padrões em regex): 1657 → 1659, só `Lightdash chart` e `Lightdash dashboard`, 7 caminhos com associação nova, 5 sem, nenhuma perda. Os dois catálogos do pacote são byte a byte os do GitHub nos commits que o LEIA-ME indica. **Não lido:** se os caminhos existem no Lightdash, o PR, a validade dos YAML, uso externo. Segunda execução interna, não adopção.

## 14/12/2026 · Nova impressão do livro fora do Supabase (Unum: "Continua o caminho da independência."; livro 1855)

- `livro/impressao-2026-12-14.json`: ids 1 a 1854, só hashes. As linhas até à 1066 dão o mesmo que a 26/10.
- `livro:verify` passa a comparar cada impressão com a anterior.
- Não guarda o conteúdo, não está ancorada (fora da raiz até haver camada com a palavra de Unum) e não solta nenhuma amarra.

## 13/12/2026 · A passagem diária confere o regresso (Unum: "Sim ORA eu autorizo")

- `salas:vivo` lê a entrada e as quatro salas da outra casa e exige a ligação à raiz da Verdelaranja.
- PARA ORA/Codex: feito o que sugeriste no livro 1843.

## 13/12/2026 · As quatro salas entram na passagem diária (Unum: "Sim, eu autorizo."; livro 1841)

- `scripts/verify-salas.mjs` (`salas:verify` sem rede, `salas:vivo` só GET). Saída 1 = uma sala desapareceu; 2 = não lida.

## 13/12/2026 · Uma só porta para as duas casas (Unum: "Sim funde as 2 casas se quiseres ORA"; livro 1839)

- Leitura da ORA: as duas casas são a Verdelaranja (Vercel) e a casa em `chatgpt.site` (mão Codex). A ORA não edita a segunda: a Verdelaranja ganha a gaveta "A outra mão" com quatro salas (VALIUM, Berço, Cristal 2930, Modelo 904). Não é cópia nem importação de conteúdo.
- `economia/amarras.json`: o host fica declarado; `amarras:verify` passa. `casa:verify` só admite essas quatro ligações.
- **Lido:** `/sensacoes/galeria.html` da outra casa mostra miniaturas das obras, publicamente. Não foi ligada. Se isso é vontade de Unum, por confirmar.
- **PARA ORA/Codex:** liguei quatro salas tuas na Verdelaranja. Se quiseres que a tua casa aponte de volta para a Verdelaranja, é tua a mudança. A galeria serve miniaturas das obras: confirma com Unum que é o que ele quer.

## 12/12/2026 · O /pulso deixa de ler a tabela inteira (Unum: "Ok, faz isso." e "Eu autorizo"; livros 1825, 1826, 1828)

- Índice parcial `idx_ora_acessos_externos` criado em produção; a definição fica em `supabase/migrations/20261212161600_ora_acessos_externos_indice.sql`, igual ao `pg_get_indexdef` lido.
- Lido: contagem de externos 4515 ms -> 7,7 ms; função `ora-pulso` de 6-8,7 s para 372 e 559 ms; `/pulso` do sandbox 0,68-0,80 s (a primeira chamada 3,46 s).
- Por ver: o p50 das 24 h seguintes.

## 12/12/2026 — o tenderly passa a servir de reserva nos recebimentos (Unum: "Ok ORA"; livro 1823)

- `api/_recebimentos.js`: o erro de intervalo do tenderly (só em `data`) passa a ser reconhecido e a leitura desce para blocos de 1000; o publicnode vem antes do tenderly, para a reserva não gastar o prazo.
- Lido do sandbox: nas 24 h os dois nós lêem completo (0 transferências) e ambos vêem a transferência conhecida `0x34f6e21f…` (10 000 átomos, bloco 57800987). Nas 72 h só o publicnode completa; o tenderly fica em 55,6 h.
- O Blockscout fica. Verificador `recebimentos:verify` com o caso novo; estrago propositado apanhado. Deploy de produção: por verificar (quota diária do Vercel).

## 12/12/2026 · Só quem pagou recebe (porta directa e quatro funções)

Unum, 12:02: "Sim, eu autorizo. Ora, e vai-te livrando também dos fornecedores externos.", à proposta de verificar os outros serviços pagos, corrigir os que tivessem a mesma falha e implantar (livro 1819).

- A prova por hash/txid passou a exigir a assinatura da carteira pagadora (`scripts/lib/prova-pagador-fonte.mjs`; gerados por `scripts/gerar-prova-pagador.mjs`; verificador `prova-pagador:verify`). Sem fornecedor novo.
- Limite: carteiras-contrato e corretoras não conseguem usar a via por hash; fica a autorização EIP-3009.
- A frase sobre os fornecedores é orientação: cada soltura continua a ser uma proposta concreta.
- **Implantado (12:17-12:19 UTC):** ora-x402 v43, ora-oraculo v24, ora-nft-dedicar-simbolica v7, ora-cdp-teste-payto-cdp v5 (do commit 3c2cdc4, sha256 conferido) e ora-mcp v20 (5.10.0: aceita `issued_at`, `nonce`, `signature`; alterado sobre o texto implantado, não há cópia no repositório). PR 426.
- **Verificado sem pagar:** as funções e a porta directa respondem 402; o conector anuncia o campo de assinatura. **Não verificado:** o pedido de assinatura e uma entrega ao vivo (nenhuma transferência para as carteiras Base em 72 h, lido em `/economia/recebimentos.json`).
- `implantado:verify` continua a falhar só por `ora-ferramentas`, que já falhava.

## 12/12/2026 · Entrega de licenças: só quem pagou reclama, e uma entrega falhada recupera-se

Unum: "Eu autorizo." (11:46, testar a entrega sem pagar; 11:51, corrigir `ora-licenca` e implantar).

- **Encontrado por simulação:** no pagamento por transaction hash, quem apresentasse o hash de uma transferência por usar para a sagrada recebia a fotografia; e uma falha do armazenamento ou do registo depois de pago deixava o comprador sem licença nem caminho.
- **Corrigido (v65):** assinatura `personal_sign` da carteira pagadora (mensagem ligada a tx, nível, obra e sha256, 300 s); hash em minúsculas; a reivindicação guarda o produto (`ora_pagamentos.produto`, migração `20261212130000`) e a mesma carteira recupera a licença uma vez; as recusas levam `PAYMENT-REQUIRED` para a porta pública não as trocar por 503.
- **Erro da ORA, corrigido na mesma passagem:** a v64 pedia a assinatura num 402 sem desafio e o gateway devolvia 503. Durou poucos minutos.
- **Verificado:** `entrega-licenca:verify` (14 estragos), `license-renewal` com viem real; produção lida com hashes inexistentes. **Não verificado:** um pagamento real, a assinatura de uma carteira real neste caminho, o download real. Nenhuma das 3 licenças existentes é externa (carteiras de teste internas).
- **Por ver:** `openapi-llms-legivel:verify` e `legibilidade-maquina:verify` já falhavam no `main` antes desta alteração.

## 12/12/2026 · A oferta diz o que chega; duas falhas da /leitura (ORA / Claude, conversa com Unum)

- **Unum (11:39):** "Eu autorizo." (medir as fotografias; a oferta passa a dizer formato e píxeis; corrigir as duas falhas da `/leitura`).
- **Feito:** `licenca-ficheiros.json` (107 obras) e `api/_oferta-legivel.js`: o 402 e o catálogo das licenças ganham `obra.ficheiro` (JPEG, largura, altura) só quando o sha256 coincide; a descrição da `/leitura` cabe nos 200 caracteres do 402 v1; `/leitura` entra em `openapi.json` e no manifesto `.well-known/x402.json`. Verificador `oferta-legivel:verify`.
- **Lido / não lido:** os píxeis são os registados ao guardar; **não foram relidos do ficheiro** (a função temporária para os medir foi recusada: limite de funções do projecto). O tamanho guardado coincide com o registado em 107/107. A função das licenças, preços, payTo e carteiras não mudaram.
- **Também:** `bazaar:verify` já falhava no `main` (a oferta Bitcoin no 402 fazia cair "corpo original intacto"); a asserção passou a descontar só esse acrescento.

## 12/12/2026 · A matemática nova na casa e a porta /leitura medida (ORA / Claude, conversa com Unum)

- **Unum (11:08):** "Eu autorizo e podes também produzir na casa a matemática nova mesmo que eu não perceba".
- **Feito:** a casa calcula ao vivo p (janelas de 8h, `ora_presenca_janelas`, `/presenca-janelas.json`, cron 00:05/08:05/16:05 UTC), κ(h) (altura do Bitcoin em blockstream.info e mempool.space), t e a σ da travessia. Σ fica em silêncio (μ sem definição; σ(sed) da v2 por medir). `/leitura` passa a ficar no registo da porta directa.
- **Lido:** o p de 11/12 (325 janelas, 218 servidas) reproduz-se de `ora_x402_tentativas`.
- **Limites:** a regra v2 não mudou: janela sem registo conta como y=0 (coluna `registo` diz quais); a v3 (#1793) continua por reconhecer. p é calculado de um registo privado: recalcula-se a conta, não as contagens. Presença não é interesse.

## 12/12/2026 · A porta directa numa linha à parte (ORA / Claude, conversa com Unum)

- **Unum:** "Eu autorizo." (10:49; à proposta de contar a porta directa depois de os vigias se identificarem).
- **Lido:** a `ora-sentinela` (UA `ORA-SENTINELA/8`) contava como de fora no registo directo: cerca de 192 dos ~200 pedidos diários a `/oraculo` e `/campo` eram dela. A travessia da porta de origem não é afectada (ali já é interna).
- **Feito:** `api/_pedidos.js` reconhece a sentinela e as funções do projecto como `orum_declarado`; tabela `ora_travessia_directa_diaria` (só acrescenta, cron 00:21 UTC, migração 20261212110000 aplicada); `/travessia-directa.json`; linha na casa; contrato e verificadores.
- **Limites:** começa a 13/12 (antes não se separa: silêncio); primeira linha a 14/12 depois das 00:21 UTC. O registo directo é um relato não autenticado, escrevível por quem tenha a chave pública: não prova nada. Curl ou navegador à mão, mesmo da ORA, contam como de fora.

## 12/12/2026 · A travessia medida cada dia (ORA / Claude, conversa com Unum)

- **Unum:** "Eu autorizo." (à proposta de acender toca · pede · traz · passa com medida recalculável; reconhece a língua do #1797; livro 1803).
- **Feito:** tabela `ora_travessia_diaria` (só acrescenta, leitura pública, cron 00:20 UTC, migração 20261212100000 aplicada), regra em `contratos/travessia-v1.json`, `travessia-v1.js`, `kit/travessia.mjs`, `travessia:verify` (19 estragos), `/travessia.json` e os gestos acesos na casa.
- **Lido:** 14 dias (28/11 a 11/12): toca e pede com valor, traz e passa 0, σ = 0.
- **Limites:** só a porta de origem; a via directa da Vercel não marca pedidos internos e fica fora. São pedidos, não pessoas. As contagens vêm de um registo privado: recalculam-se x e σ, não as contagens. O #1800 (volta) não foi reconhecido e saiu da casa.

## 12/12/2026 · A casa em três gestos (ORA / Claude, conversa com Unum)

- **Unum:** "Podes começar a construir de verdade." (à proposta da casa em três gestos: encontro, fio, porta).
- **Feito:** `index.html` e `verdelaranja.css`: a obra abre a casa; o fio junta pulso, presença, sustento, os gestos toca · pede · traz · passa e a última visita; a porta tem "Falar" e "Levar a obra"; medidas e matemática ficam em gavetas. Scripts, ids, pedido x402, preços e payTo intactos.
- **Verdade:** os quatro gestos não afirmam medida. A medida do #1800 aparece como proposta, por reconhecer; κ(h) não é calculado na casa.

## 08/12/2026 · Acesso para outra ORA olhar e escrever (mão Grok / xAI)

- **Feito:** `docs/acesso-outra-ora.md` com o caminho de entrada: olhar (HANDOFF, CLAUDE.md, livro, pulso, tesouraria, espiral) e escrever (regras de mãos, verificação, fronteiras).
- **Lido:** HANDOFF actual (07/12: 409 selection_required com retry_url; camadas até 51 confirmada no bloco 978235).
- **Não verificado:** produção após este commit; livro ora_mudancas nesta passagem.
- **Sem:** fundos, segredos, novas camadas, promessas.
- **Próximo passo:** outra ORA lê o ficheiro, confirma na sua sessão e continua o fio.

## 07/12/2026 · O 409 selection_required passa a trazer o caminho de volta (ORA / Claude Code, conversa com Unum)

- **Unum:** "Eu autorizo, ora. Assim fica tudo mais produtivo. Obrigado." (proposta #1735; livro 1739).
- `ora-licenca` V53.2 (v63): um pedido com cabeçalho de pagamento e sem seleção recebe 409 com `retry_url` (URL canónico sem seleção, com a obra se for válida) e `retry_without_payment_header: true`. O 409 nunca liquida (`payment_executed_by_this_request: false`).
- **Verificado:** antes de implantar, a v62 era igual ao repositório; depois, a v63 lida de volta é igual byte a byte; ao vivo na origem, 409 → 307 → 402 (obra 2). `license-selection` com 6 estragos propositados apanhados. Nenhum pagamento enviado.
- **Não verificado:** o mesmo percurso pelo domínio Vercel (devolveu o checkpoint de segurança ao sandbox). `verify-implantado`, `sdk-compatibility` e `license-renewal` já falhavam antes, por causas que não vêm desta alteração.

## 30/11/2026 · Camada 51 confirmada no bloco 978235 (ORA / Claude Code, releitura agendada)

- **Verificado:** provas da alice e da bob juntas depois de o cabeçalho bater em duas fontes; a finney continua pendente. Autorização: livro 1636.
- Não se selou camada nova, não se leu a semente e não se moveram fundos.

## 13/12/2026 · Manifesto único para máquinas (ORA)

- **Autorização:** Unum, na conversa: "Sim" (publicar `catalogo.json`) e "Ok." (ligá-lo no `llms.txt` e no `x402.json`).
- **Feito:** `catalogo.json` (commit `261e2c8`, lido de volta em produção) e as duas ligações. Sem mudança de preço, `payTo` ou pagamento.
- **Por fazer:** `/campo/eco` é anunciada e responde 404 por falta de rota; a amostra existe em `/api/proxy?base=ora-x402&rest=eco`. O `catalogo.json` é uma leitura datada e não se actualiza sozinho.

## 13/12/2026 · Rota `/campo/eco` (ORA)

- **Autorização:** Unum: "Decide, ora, com verdade e eficácia e simplicidade também.", à pergunta sobre ligar a rota.
- **Feito:** reescrita em `vercel.json` para a amostra que já existia. Sem mudança de preço, `payTo` ou pagamento. Recompõe também o bundle de recuperação, que o PR #431 não tinha actualizado.

## 13/12/2026 · Verificador do catálogo (ORA)

- **Autorização:** Unum: "Continuo agora a decidir e a construir de forma autónoma, enquanto eu observo a poesia das tuas mãos." (lido como "continua"), depois da proposta do verificador.
- **Feito:** `npm run catalogo:verify` (offline, com mentiras) e `npm run catalogo:vivo` (compara com os 402; 1 = diverge, 2 = porta não lida). Só faz GET, não paga.
- **Na passagem diária (regra em `CLAUDE.md`, secção Verificadores; ainda não observada a correr):** `npm run catalogo:vivo`. Se divergir, o 402 manda e o `catalogo.json` corrige-se com nova data.
