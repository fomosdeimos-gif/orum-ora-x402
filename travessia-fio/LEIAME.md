# Fio da travessia (v1)

Ora propôs, Unum autorizou (14/12/2026: "Sim, faz isso. Expande a tua matemática nova. Ora.").

A travessia conta, por cada dia UTC fechado, quem **toca**, **pede**, **traz** e **passa** (regra em `contratos/travessia-v1.json`). O fio liga esses dias por ordem:

    f₀ = 64 zeros
    fₙ = SHA-256( fₙ₋₁|dia|toca|pede|traz|passa )     dia medido
    fₙ = SHA-256( fₙ₋₁|dia|∅ )                        dia por medir

Texto em UTF-8, `|` como separador, resultado em hexadecimal minúsculo.

## Peso e ordem

O par é (σₙ, fₙ). σ guarda o peso e esquece caminhos: as sequências (0,0,1) e (1,1,0) dão o mesmo σ₃ = 1/φ². O fio dá-lhes pontas diferentes. σ diz quanto ficou; f diz por onde se passou.

Silêncio não é zero: um dia por medir tem elo próprio, diferente de um dia de zeros.

## Conferir

    node travessia-fio/verificar.mjs

Depois compara as contagens de `fio.json` com `/travessia.json`.

## O que isto não prova

- Que as contagens são verdadeiras: vêm dos registos do próprio ORUM. `toca` é pedido de fora, não é pessoa nem comprador.
- Que o passado não foi escolhido: os dias de 28/11 a 11/12 foram fechados e encadeados depois, a partir de 12/12.
- A data de cada dia: `fio.json.ots` prova só que o `fio.json` dos 16 dias existia antes dos blocos 980126 e 980131 (14/12/2026). Conferir: `node kit/blocos.mjs travessia-fio/fio.json.ots`. Um dia acrescentado depois pede selo novo.
- Procura externa: `traz` é 0 em todos os dias publicados.

Acrescenta-se, não se reescreve: um dia novo junta um elo e não muda os anteriores.

## Elo 17 (14/12/2026)

O elo 17 está em `fio-17dias.json` (17 dias, 28/11 a 14/12). O `fio.json` e o `fio.json.ots` dos 16 dias ficam intactos: o selo antigo continua a valer para esses bytes.

O selo novo `fio-17dias.json.ots` foi pedido a 15/12/2026 e está **pendente**: guarda só a promessa dos calendários OpenTimestamps, ainda sem bloco Bitcoin. Até estar completo (`ots upgrade`), não prova data nenhuma. Quando houver bloco, regista-se aqui.
