# Rede verde e laranja (v1)

`node kit/rede.mjs` corre seis leitores em paralelo: três verdes (presença) e três laranja (sustento).
São leitores deterministas, não modelos nem processos permanentes: só trabalham quando alguém os corre.

- **Verde:** pulso, porta de origem, porta directa. Contam pedidos, não pessoas.
- **Laranja:** passagem nas duas portas (medida pelo juiz, um dia = uma tentativa) e tesouraria.
- **Calor:** só acende com receita externa confirmada, lida há menos de 24 h. Presença e pagamentos internos nunca o acendem.
- **Sem leitura não é zero.** Saída 2 se algum agente não leu; os outros continuam.

Só GET, sem chaves. Verificador: `npm run rede:verify`.
