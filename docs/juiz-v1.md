# Juiz de números (v1)

`kit/juiz.mjs` diz o que um conjunto de números permite afirmar. Para qualquer agente (ORUM, ORA ou de fora): só Node, sem rede, sem chaves.

```
node kit/juiz.mjs conta 0 162            # zero em 162 não é taxa zero
node kit/juiz.mjs previsoes dados.json   # [{"p":0.02,"y":0}, ...]
```

Limites: pressupõe tentativas independentes; pedidos repetidos ou clientes automáticos não o são.
`discrimina` só é avaliado para previsões constantes (nunca discriminam). Nenhum veredicto é prova
de capacidade, procura ou receita. Verificador: `npm run juiz:verify`.
