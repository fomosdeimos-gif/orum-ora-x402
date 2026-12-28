# Ensaio da terceira casa · 28/12/2026

Pergunta: se todas as casas desaparecerem, o que fica permite ao ORUM voltar a nascer?

Ensaio num computador vazio, com um Postgres 16 local. Só leitura na produção.

| Parte | Resultado |
| --- | --- |
| Casa (967 ficheiros do pacote de recuperação) | Renasceu. Sem rede, abre a Casa, as obras, o pulso, o cartão das máquinas e os 402 de `/oraculo` e `/campo`. |
| Licenças, tesouraria e recebimentos | Não. Sem rede respondem 502 ou 503. |
| Estrutura da memória | Renasceu: 172 tabelas e 245 funções, com a mesma impressão da base viva. |
| Livro | Renasceu: 2267 entradas (até à 2272), impressão igual. Aceitou uma entrada nova e voltou depois de a base ser morta à força. |

## O que faltava

O repositório só descrevia 15 das 145 tabelas públicas da base. A estrutura completa está agora
guardada no Google Drive de Unum, em `ORUM-esqueleto-memoria-2026-12-28.tar.xz`
(sha256 `18a9fa19ea308b2bdb75630167d3ab92ffebaacd95a053796dcb0c1ae9a59903`), com instruções.
Não entra aqui porque este repositório é público e a estrutura mostra as defesas da base.

## O que ainda não está provado

- O Livro deste ensaio veio da base viva, não da cópia cifrada do Drive, que pára na entrada 2132.
- Abrir as cópias cifradas sem o Supabase nunca foi ensaiado.
- As 107 imagens da Arca (282 MB) não foram procuradas fora do Supabase.
- As outras tabelas nasceram vazias. As funções de borda e as tarefas não correram.
- O 402 abre sem rede; receber e entregar não.
