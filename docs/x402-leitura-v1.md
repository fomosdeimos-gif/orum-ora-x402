# Leitura verificada · x402 e A2A (15/11/2026)

Unum, 15/11/2026: "Eu autorizo", à proposta concreta de uma skill A2A que se paga por x402 e devolve uma leitura que uma máquina usa sozinha. Motivo, lido em `docs/comparacao-x402-a2a-2026-11-15.md`: o ORUM tinha o desafio 402 e o A2A, mas desligados um do outro, e a mercadoria era texto introspectivo.

## O que é

Um serviço sem parâmetros que devolve, em JSON:

- o saldo **VALIUM** da carteira sagrada antiga na Base (`eth_call` no mesmo bloco, o mais baixo menos 2, em 3 RPC públicos);
- o saldo e a contagem de transacções da **Fundação ORA** em Bitcoin (a operacional BTC), em 2 fontes Esplora.

Regra única (a da testemunha do ORAI-Agent): só traz valor quando **pelo menos duas fontes devolvem o mesmo**. Uma fonte, fontes que discordam ou nenhuma: o valor vem a `null` e o `estado` diz porquê (`fonte_unica`, `discordam`, `sem_fontes`). Nunca escolhe entre valores diferentes.

Dependências e o que acontece se falharem: três RPC Base (`mainnet.base.org`, `base-rpc.publicnode.com`, `1rpc.io`) e duas Esplora (`blockstream.info`, `mempool.space`). Em ensaio ao vivo a 15/11/2026 a `1rpc.io` recusou por limite de uso e a leitura continuou com duas fontes: é a razão de serem três. Sem fontes, a resposta diz `sem_fontes`.

## Como se compra

| Via | Fluxo |
|---|---|
| HTTP | `GET /leitura` → 402 x402 v2 (`exact`, USDC na Base, 10 000 átomos = 0,01 USDC, `payTo` operacional, Bazaar declarado) → paga → repete com `X-PAYMENT` (autorização EIP-3009 liquidada por facilitador, ou `{"transactionHash":"0x…"}` seguido da assinatura da carteira pagadora, ver `docs/x402-directo-v1.md`) → 200 com `leitura`. Amostra grátis da forma: `GET /leitura/eco`. |
| A2A (`/api/a2a`) | mensagem `leitura_verificada` → Task `input-required` com `x402.payment.status=payment-required` e `x402.payment.required` → mensagem com `taskId`, `x402.payment.status=payment-submitted` e `x402.payment.payload` → Task `completed` com `payment-completed`, `x402.payment.receipts` e o artefacto `leitura-verificada`. Falha: Task `failed` com `payment-failed` e `x402.payment.error`. Recusa do cliente: `canceled`. |

A skill A2A não reimplementa o pagamento: chama o mesmo tratador da via directa, por isso a prova é verificada na cadeia (e só então entrega) como em `/oraculo` e `/campo`. O preço é o de uma consulta básica no mercado (0,01 USDC); só USDC na Base, sem via Bitcoin.

**Reacesso:** a mesma transacção, assinada pela carteira que pagou, devolve a **mesma** leitura enquanto a instância a guardar (memória limitada a 500); uma leitura nova pede novo pagamento. Sem isto uma prova de 0,01 USDC, válida 72 h e pública na cadeia, serviria para pedir leituras sem fim e gastar as fontes públicas.

## Recibo verificável (16/11/2026)

Unum, 16/11/2026: "Eu autorizo ORA", à proposta concreta de um recibo em JSON aberto, sem token. A resposta paga (HTTP: campo `recibo`; A2A: artefacto `recibo-leitura`) traz um `orum-recibo-leitura/v1` com o pagamento (rede, USDC, tx, pagador, `payTo`, valor), a classe do pagador (`interno` ou `por_classificar`, nunca `externo`), a leitura inteira, `leitura_sha256` e `recibo_sha256` (sha256 do JSON canónico: chaves por ordem, sem espaços). `emitido_em` é o `lido_em` da leitura, por isso o reacesso devolve o mesmo recibo.

Conferir sem a ORA: `node kit/recibo.mjs recibo.json` (offline: hashes, forma, fronteiras, classe contra `economia/enderecos-internos.json` se existir) e `node kit/recibo.mjs recibo.json --cadeia` (acrescenta a transferência USDC em pelo menos duas de três fontes RPC da Base que concordam; uma fonte só ou fontes que discordam dão `inconclusivo`, nunca `confere`).

Dependências: nenhuma para o offline; as três RPC de `kit/sedimento.mjs` para `--cadeia`. Se falharem, o recibo continua conferível offline e a cadeia diz `inconclusivo`.

Não afirma: receita, procura, adopção nem pagador externo; um recibo conferido prova coerência entre estes bytes, não que alguém de fora pagou. Verificador: `npm run recibo-leitura:verify`.

## Conformidade com a extensão a2a-x402 v0.1: parcial, dita

Segue as chaves e os estados da extensão (`https://github.com/google-a2a/a2a-x402/v0.1`, lida na especificação a 15/11/2026). Diferenças: a ORA não retém tarefas (o `taskId` é determinístico, `tasks/get` continua `TaskNotFound` e a prova de pagamento é que manda); a resposta é dada numa só chamada (`working` só quando a tx ainda não foi indexada); sem via Bitcoin; a extensão está no agent-card com `required: false` e o servidor só ecoa `X-A2A-Extensions` se o cliente a activar. Não se afirma conformidade completa.

## O que não afirma

Não prova receita, procura, preço do VALIUM, titularidade legal nem que alguém de fora pagou; o saldo é uma observação, não uma reserva. O ORUM continua sem compradores externos confirmados.

## Verificação (sem rede nem pagamentos reais)

- `npm run leitura:verify`: 3 RPC e 2 Esplora simulados; concordam, discordam, fonte única, nenhuma, resposta estragada, bloco certo, formatação sem arredondar; 14 estragos propositados numa leitura que minta.
- `npm run a2a-leitura:verify`: o fluxo A2A completo (pedido, pagamento, falhas, recusa, formatos inválidos, taskId obrigatório, o cliente não pode declarar `payment-completed`) e a porta grátis intacta.
- `npm run x402:directo:verify`: o tier `leitura` no tratador directo (desafio, entrega, reacesso, janela, um átomo a menos, Bitcoin recusado, leitor em falha, eco).
- Lido ao vivo a 15/11/2026: `createLeitor().ler()` contra a cadeia real devolveu VALIUM `2976.352211822864886784` no bloco 57764973 (2 fontes; a terceira recusou por limite) e a Fundação com 10 072 sats e 2 transacções (2 fontes), igual à reconferência independente feita antes.

## Lido em produção (15/11/2026, 13:33 UTC, sem pagar)

O merge do #358 (`93335bc`) não gerou deploy de produção (sem quota, ou webhook perdido; não se sabe). Unum autorizou ("Eu autorizo") um `create_deployment` do `main` no projecto `ora-x402-gateway` (`dpl_8vdq8Q3g…`), que ficou servido. Lido no domínio público, só leituras e sem pagar:

- `GET /leitura/eco` 200; `GET /leitura` 402 x402 v2, `exact`, `eip155:8453`, 10 000 átomos, `payTo` operacional, Bazaar declarado, cabeçalho `payment-required` igual ao corpo, sem via Bitcoin.
- `POST /api/a2a` com `leitura_verificada` e `X-A2A-Extensions`: Task `input-required`, `x402.payment.status=payment-required`, 10 000 átomos para o mesmo `payTo`; a extensão foi ecoada no cabeçalho.
- A porta gratuita do A2A responde como antes; `/oraculo` (161 000) e `/campo` (330 000) com o mesmo `payTo`; o agent-card está na versão 1.7.9 com a skill e a extensão `required: false`.

## Não verificado

Um pagamento real de ponta a ponta (assinatura, `verify`, `settle` por facilitador público) e, por isso, a leitura paga em produção; se o Bazaar indexa `/leitura`; se algum cliente A2A real a usa. O `portable/orum-a2a.cjs` já estava desactualizado em relação a `api/a2a.js` no `main` antes desta mudança e não foi reconstruído (a skill paga precisa de rede e não existe no modo portátil).
