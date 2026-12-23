# Diagnóstico de rotas em falta no Bazaar · v1 (23/12/2026)

Continua os livros 2078 e 2084. Diz, das rotas GET que um vendedor x402 declara, quais estão no catálogo da Coinbase, quais faltam, e o que se sabe da causa.

    NODE_USE_ENV_PROXY=1 node kit/rotas.mjs <payTo> <url> [<url> …]
    NODE_USE_ENV_PROXY=1 node kit/rotas.mjs <payTo> --openapi <url do openapi.json>

Só leitura: não paga, não assina, não usa credenciais. O módulo é `api/_diagnostico-rotas.js`; o verificador, `npm run rotas:verify` (sem rede, 14 estragos).

**Ainda não está ligado a `/auditoria`.** O serviço pago continua a ser a procura por marca.

## Demonstrado e provável

- `rota_recusada`, `outro_payto`, `inactiva`: demonstradas pelo validador público da Coinbase.
- `sem_liquidacao_cdp`: provável. O validador aceita a rota e o catálogo não a conhece. A documentação pede um pagamento liquidado pelo facilitador CDP com a extensão `bazaar`, e retira a rota após 30 dias sem liquidação (https://docs.cdp.coinbase.com/x402/seller/get-discovered).
- Lista incompleta ou validador mudo: `INDETERMINADA`, nunca "em falta".

## Primeira leitura: a ORUM (23/12/2026, produção em 2265183)

| Rota | Resultado |
|---|---|
| `/oraculo`, `/campo`, `/auditoria`, `/leitura` | aceites pelo validador, sem listagem; causa provável: nenhum pagamento liquidado pela CDP |
| `/sedimento`, `/kernel` | aceites, mas pagam à sagrada antiga (`0xFEd6…DEe5`), também sem listagem |
| `/licenca/consulta`, `/editorial`, `/treino` | recusadas: respondem 307 e não 402 |

As carteiras operacional e sagrada antiga têm 0 recursos no catálogo da Coinbase. No da PayAI, lido por inteiro (24 434 recursos), não há nenhum nosso.

## Dependências e limites

Um só fornecedor, a Coinbase. O validador é gratuito e público, por isso o valor deste diagnóstico está em juntar a lista, as rotas e a causa numa resposta, não em ter dados que outros não tenham. Não prova procura nem receita.
