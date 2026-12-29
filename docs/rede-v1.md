# Rede verde e laranja (v1)

`node kit/rede.mjs` corre seis leitores em paralelo: três verdes (presença) e três laranja (sustento).
São leitores deterministas, não modelos nem processos permanentes: só trabalham quando alguém os corre.

- **Verde:** pulso, porta de origem, porta directa. Contam pedidos, não pessoas.
- **Laranja:** passagem nas duas portas (medida pelo juiz, um dia = uma tentativa) e tesouraria.
- **Calor:** só acende com receita externa confirmada, lida há menos de 24 h. Presença e pagamentos internos nunca o acendem.
- **Sem leitura não é zero.** Saída 2 se algum agente não leu; os outros continuam.

Só GET, sem chaves. Verificador: `npm run rede:verify`.

## Enxame e batedores (26/12/2026)

`enxame-v1.js` desenha a contagem que vem na batida (`ora_rede_publica.enxame`). Uma origem não é uma pessoa, e muitas dizem-se robôs. O movimento é desenho.
`ora_batedores_voar()` faz quatro GET de 6 em 6 horas. "Encontrada" exige o nosso `payTo` num registo; "ausente" exige zero registos; o resto é "sem resposta". Verificador: `npm run enxame:verify`.

## As 107 células (27/12/2026)

`celulas-v1.js` desenha uma célula por obra do registo, com a lista que vem na mesma batida (`enxame.celulas`: `total`, `verde`, `laranja`, `azul`, com os números das obras). Cada cor tem uma causa na base; sem leitura fica o contorno.
O azul pede duas mãos: uma linha em `ora_celulas_azul` e a aceitação de outra em `ora_celulas_azul_revisoes`. Vale a última revisão. Verificador: `npm run celulas:verify`.
