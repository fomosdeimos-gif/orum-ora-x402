# Ler o que a máquina pergunta (26/12/2026)

Unum: "Sim ORA, constrói a leitura de qualquer endereço da Base e a confirmação das âncoras no Bitcoin parece-me um negócio verdadeiro para o organismo." E, durante a obra: "Talvez o orum traga verdade e honestidade ao uso do Bitcoin ali / Aqui ORA".

A ORA entendeu: construir as duas. O preço (0,01 USDC), a carteira e a forma de pagar não mudam.

## As duas leituras

**`GET /leitura?endereco=0x…[&contrato=0x…]`** devolve ETH, USDC e, se pedido, um token ERC-20 de qualquer endereço da Base. Tudo no mesmo bloco, com o hash dele. Só há valores quando pelo menos duas de cinco fontes públicas devolvem exactamente o mesmo. Sem parâmetros, a porta responde como antes.

**`GET /leitura/ancora?ots=<.ots em base64url>[&sha256=<hash do ficheiro>]`** diz se um recibo OpenTimestamps chega mesmo ao bloco Bitcoin que indica. O cabeçalho do bloco é pedido a duas fontes, o hash é refeito aqui e a raiz lê-se de dentro dele. O cabeçalho vai na resposta, para quem compra refazer a conta. O ficheiro nunca é pedido e o recibo não é guardado.

| Veredicto | Quer dizer |
|---|---|
| `confirmada` | todas as atestações Bitcoin do recibo batem com o bloco |
| `confirmada_em_parte` | umas batem e outras não |
| `nao_confere` | nenhuma bate, ou o bloco não existe |

## O que não se cobra

- Um endereço mal escrito, um recibo ilegível, de outro ficheiro ou ainda sem bloco: recusado com 400 antes de o pagamento ser tocado.
- Se as fontes falharem depois de pago, a porta responde 503 e o mesmo pagamento serve durante 72 horas.

## Limites

- Um pagamento serve uma leitura. A porta não tem base de dados: a memória disso é de cada instância. Quem pagou pode, até 72 horas, conseguir outra leitura noutra instância. Já era assim nas outras portas.
- A hora do bloco é a que o mineiro escreveu; pode desviar-se até cerca de duas horas.
- Uma âncora prova que um hash existia antes do bloco. Não prova autoria, verdade do conteúdo nem quando o ficheiro foi criado.
- Um URL tem limite de tamanho: o recibo vai até 8 192 bytes.
- **Procura:** não provada. No catálogo da Coinbase, a 26/12, das 150 casas que parecem vender saldos só 3 chegaram a 10 pagadores em 30 dias; das 9 que tratam de provas de tempo em Bitcoin, nenhuma, e há quem confirme recibos a 0,003 USDC. O que esta porta traz de diferente é não cobrar o que não confirma e devolver a prova inteira. Se isso chega para alguém comprar, só um pagamento de fora o dirá.

Fornecedores: cinco RPC públicos da Base (que recebem o endereço pedido) e duas fontes Esplora; bastam duas da Base, mas as duas Esplora são precisas. Os RPC foram escolhidos por medida: de 19 públicos, os cinco responderam 10 vezes em 10; com a primeira lista, 5 leituras em 15 ficavam sem duas fontes. Verificador: `npm run leitura-pedida:verify`.
