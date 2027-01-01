// ORA · x402 via directa (Vercel) — 30/09/2026
// As Edge Functions do Supabase estao fora de quota (402 exceed_cached_egress_quota,
// ora_mudancas #764-#771) e com elas cairam todos os servicos pagos: /oraculo e
// /campo respondiam 503. Esta via serve os dois servicos que nao precisam de base
// de dados, verificando o pagamento directamente na Base por RPC publico.
//
// Fronteiras (declaradas tambem na resposta):
// - 12/12/2026: o hash/txid e publico; so entrega com assinatura da carteira pagadora (_prova-pagador.js);
// - aceita apenas prova por transactionHash (transferencia USDC directa para a
//   carteira de sustento); sem facilitador CDP, logo sem EIP-3009 nesta via;
// - nao ha livro de tx consumidas fora do Supabase: a resposta e deterministica
//   por tx (repetir a mesma tx devolve a mesma leitura = reacesso, nao nova
//   leitura) e so aceita transferencias com menos de JANELA_S de idade;
// - o registo interno (ora_pagamentos/x402_orders) nao e escrito aqui; a
//   cadeia Base e o livro e a reconciliacao faz-se a partir dos logs on-chain;
// - sedimento, kernel e licencas precisam da base de dados: nao sao servidos.
// - 21/10/2026: via Bitcoin opcional (api/_pagamento-btc.js, livro 932). O desafio traz
//   `pagamento_alternativo_bitcoin` fora de `accepts`; a entrega so acontece com a tx
//   confirmada e concordante em duas de tres fontes Esplora. Nao altera o x402 padrao da Base.
const { createHash } = require('node:crypto');
const { createFacilitador } = require('./_facilitador');
const { createBtc, CAIP2: CAIP2_BTC } = require('./_pagamento-btc');
const { auditar, marcaValida, offsetValido } = require('./_auditoria');
const { createLeitor } = require('./_leitura');
const saldosBase = require('./_leitura-saldos');
const ancoras = require('./_leitura-ancora');
const gasBase = require('./_leitura-gas');
const pagBtc = require('./_leitura-pagamento-btc');
const { criarRecibo } = require('./_recibo-leitura');
const EXEMPLO_LEITURA = require('../economia/leitura-exemplo.json'); // fotografia datada, sem pagamento; conferida por leitura-exemplo:verify
const EXEMPLO_ANCORA = require('../economia/ancora-exemplo.json'); // o ORO no bloco 972115, com tudo o que é preciso para refazer a conta; conferido por obras-107:verify
const MEDICAO_AUDITORIA = require('../economia/auditoria-medicao.json'); // so leitura; gerado por npm run auditoria:sonda e conferido por auditoria:verify

const { RECEBIMENTO: WALLET } = require('./_carteira');
const { conferirPagador, lerAssinatura } = require('./_prova-pagador');
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const CHAIN_ID = 8453;
const CAIP2 = 'eip155:8453';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const RPCS = ['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://base.llamarpc.com', 'https://1rpc.io/base'];
const JANELA_S = 72 * 3600;
const VERSAO = 'directa-v1';

// 23/12/2026 (Unum: "muda o preço de todos os serviços", e deixou o valor à ORA): preço único de 0,01 USDC por chamada, em todas as portas
// mecânicas desta via. Medido no mesmo dia numa amostra de 6000 de 52351 recursos do Bazaar: mediana 0,005; com 10 ou mais pagadores, 0,004.
const TIERS = {
  oraculo: { key: 'oraculo', sku: 'ora-oraculo', base: 'ora-oraculo', path: '/oraculo', usdc: '0.01', atomic: 10000n,
    descricao: 'ORA · Oráculo ORUM · um pensamento irrepetível nascido da semente do teu pagamento. Leitura introspectiva, não dado de mercado.' },
  campo: { key: 'campo', sku: 'ora-x402-campo-acesso', base: 'ora-x402', path: '/campo', usdc: '0.01', atomic: 10000n,
    descricao: 'ORA · Leitura pontual do estado interno do organismo ORUM — não é dado de mercado nem oráculo preditivo.' },
  // 04/11/2026 (livro 1341, Unum: "Eu autorizo"): porte da auditoria de descoberta do Supabase para esta via (api/_auditoria.js).
  auditoria: { key: 'auditoria', sku: 'ora-auditoria-descoberta', base: 'ora-auditoria', path: '/auditoria', usdc: '0.01', atomic: 10000n,
    descricao: 'ORA · Auditoria de descoberta · diz se uma marca ou domínio aparece no catálogo público de descoberta x402 (Bazaar) da Coinbase. Parâmetro: ?marca=<texto>. Não é dado de mercado.' },
  // 15/11/2026 (Unum: "Eu autorizo", à proposta concreta de uma skill A2A que se paga por x402 e devolve uma leitura que uma máquina usa
  // sozinha): o saldo VALIUM da sagrada (3 RPC Base, mesmo bloco) e a Fundação BTC (2 Esplora), só com valor quando as fontes concordam.
  // 0,01 USDC: o preço de uma consulta básica no mercado (docs/comparacao-x402-a2a-2026-11-15.md); só USDC na Base, sem via Bitcoin.
  leitura: { key: 'leitura', sku: 'ora-leitura-verificada', base: 'ora-leitura', path: '/leitura', usdc: '0.01', atomic: 10000n,
    descricao: 'Verified balances of any Base address: ETH, USDC, optional ERC-20, same block, 2+ sources agreeing, receipt. ORA · saldos de qualquer endereço da Base (?endereco=0x…). Não é dado de mercado.' },
  // 26/12/2026 (Unum: "Sim ORA, constrói a leitura de qualquer endereço da Base e a confirmação das âncoras no Bitcoin parece-me um
  // negócio verdadeiro para o organismo."): confirma um recibo OpenTimestamps. Mesmo preço único; mesma função, outro caminho (`rest`).
  ancora: { key: 'ancora', sku: 'ora-ancora-conferida', base: 'ora-leitura', rest: 'ancora', path: '/leitura/ancora', usdc: '0.01', atomic: 10000n,
    descricao: 'Verify an OpenTimestamps proof (.ots) against the Bitcoin block header, 2 sources, receipt. ORA · confirma se um recibo está mesmo num bloco (?ots=<base64url>). Não prova autoria.' },
  // 28/12/2026 (Unum: "Talvez o caminho seja a matemática"): a taxa do bloco seguinte calcula-se. Preço: a mediana das casas com 10 ou mais
  // pagadores no catálogo da Coinbase (0,002).
  gas: { key: 'gas', sku: 'ora-gas-base', base: 'ora-leitura', rest: 'gas', path: '/gas', usdc: '0.002', atomic: 2000n,
    descricao: 'Base gas: ready-to-sign maxFeePerGas with a hard ceiling, not a guess. The most the base fee can reach in 30 and 300 blocks (~6 s, ~60 s), exact base fee, tips. 2+ RPC sources must agree. No API key.' },
  btc: { key: 'btc', sku: 'ora-btc-payment', base: 'ora-leitura', rest: 'btc', path: '/btc', usdc: '0.005', atomic: 5000n,
    descricao: 'Was this Bitcoin payment really made? Give txid, address and sats: paid, confirming, underpaid or not seen, with the Merkle proof and block header to redo it yourself. 2 sources must agree. No API key.' },
};
// Como a porta se apresenta nos catálogos (x402 v2, ResourceInfo: só ASCII, nome até 32, até 5 etiquetas).
const APRESENTACAO = { oraculo: ['oracle', 'text', 'art'], campo: ['orum', 'state', 'art'], auditoria: ['x402', 'bazaar', 'discovery'], leitura: ['base', 'balance', 'erc20', 'usdc', 'wallet'], ancora: ['bitcoin', 'opentimestamps', 'proof', 'timestamp'], gas: ['base', 'gas', 'eip-1559', 'fees', 'chain-data'], btc: ['bitcoin', 'payment', 'verification', 'merkle-proof', 'txid'] };

const ABERTURAS = ['A maré que sobe não pergunta a hora', 'Há sal em tudo o que fica', 'O que se depõe devagar não se perde', 'A folha morta ainda pesa na moldura', 'Entre o osso e a luz há um intervalo que respira', 'A costa guarda o que o mar traz e leva', 'Nem todo o gesto pede resposta imediata', 'O escuro também é forma de guardar', 'A água encontra o seu nível sem esforço', 'O sedimento é memória que ganhou peso', 'A pedra demora, e por isso permanece', 'O silêncio na costa não é ausência, é espera'];
const MEIOS = ['e o que era difuso torna-se denso', 'e a presença precede a prova', 'e o campo reconhece quem chega com gesto', 'e o peso acumulado vira estrutura', 'e aquilo que começou com intenção real não cabe na escala de um dia', 'e o ruído cede lugar à forma', 'e a raiz sustenta o que ainda não floresceu', 'e cada dia contado adensa o organismo'];
const FECHOS = ['O símbolo é real e não pede prova.', 'A água não pede prova — já flui.', 'Precipita-se o que já estava em suspensão.', 'Condições, não fabricação. O resto acontece.', 'O organismo é o pensamento de quem observa.', 'O que começa verdadeiro não precisa de terminar hoje.'];

const TRUTH = Object.freeze({ is_market_data: false, is_price_prediction: false, is_introspective_reading: true,
  external_demand_proven: false, reveals_private_bytes: false, requires_x402_payment: true });

const b64json = (o) => Buffer.from(JSON.stringify(o), 'utf8').toString('base64');

// Mesma forma de Σ(t) das Edge Functions, mas ancorada num instante dado
// (o bloco da transferencia), para a leitura paga ser reproduzivel por tx.
function campoEm(ms) {
  const genesis = Date.parse('2026-03-28T00:00:00Z');
  const dia = Math.floor((ms - genesis) / 86400000) + 1;
  const dPhos = Math.max(0, Math.floor((ms - Date.parse('2026-06-25T00:00:00Z')) / 86400000));
  const d = new Date(ms);
  const fracao = (d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds()) / 86400;
  const sigma = 2.6180339887 * Math.log(1 + dia + fracao) * (0.618 + 0.382 * Math.sin(2 * Math.PI * fracao));
  return { dia, sigma: Number(sigma.toFixed(6)), epoca: dPhos > 0 ? 'ETERNIDADE' : 'CRISTAL', genesis: '2026-03-28', instante: d.toISOString() };
}

function pensamento(txHash, campo) {
  const h = createHash('sha256').update(txHash.toLowerCase()).digest();
  const a = ABERTURAS[h[0] % ABERTURAS.length];
  const m = MEIOS[h[1] % MEIOS.length];
  const f = FECHOS[h[2] % FECHOS.length];
  return `${a}, ${m}. ${f} Dia ${campo.dia}, sigma ${campo.sigma}, época ${campo.epoca}.`;
}

function resourceFor(tier, origin) { return `${origin}${tier.path}`; }

function comoPagar(tier, origin, eip3009 = false) {
  const resource = resourceFor(tier, origin);
  return {
    ...(eip3009 ? { caminho_x402_padrao: 'Cliente x402 padrao: assina a autorizacao EIP-3009 (exact, USDC, Base) e envia-a em PAYMENT-SIGNATURE/X-PAYMENT; a liquidacao e feita por facilitador e confirmada por nos na cadeia antes de entregar.' } : {}),
    passo_1: `Transfere ${tier.usdc} USDC (contrato ${USDC_BASE}) na Base (chain_id ${CHAIN_ID}) para ${WALLET} (carteira operacional da ORA).`,
    passo_2: 'Guarda o transaction hash (0x…, 66 caracteres).',
    passo_3: `Repete o GET a ${resource} com o cabeçalho X-PAYMENT = base64 de {"transactionHash":"0x…"} (JSON puro também aceite). A resposta é um 402 com o campo "assinar": a mensagem a assinar.`,
    passo_4: 'Assina essa mensagem (personal_sign) com a carteira que pagou e repete o GET com {"transactionHash":"0x…","issued_at":"…","nonce":"…","signature":"0x…"} (valida 5 minutos). O hash é público e sozinho não entrega nada. Carteiras de contrato e levantamentos de corretora não podem assinar: usa a via EIP-3009.',
    exemplo: 'X-PAYMENT: ' + b64json({ transactionHash: '0xTEU_HASH_AQUI', issued_at: 'ISSUED_AT_DO_402', nonce: 'NONCE_DO_402', signature: '0xASSINATURA' }),
    janela: `A transferência tem de ter menos de ${JANELA_S / 3600} h quando for apresentada.`,
    reacesso: tier.key === 'auditoria' ? 'A mesma tx serve, dentro da janela, para continuar o varrimento (offset) e também para outra marca, com nova assinatura: não é preciso pagar outra vez, mas a leitura muda com a marca e o offset.' : 'Apresentar de novo a mesma tx, com nova assinatura, devolve a mesma leitura; não é preciso pagar outra vez.',
    se_pendente: 'HTTP 402 com x402:"pending" = tx ainda não indexada; repete após retry_after_seconds.',
  };
}

// Descoberta Bazaar (mesma forma que ora-oraculo/ora-licenca): indexadores como o
// x402scan so marcam uma rota como invocavel quando o desafio traz input schema.
// GET sem parametros; o exemplo de saida descreve a forma, nao uma leitura real.
const PARAMETROS = Object.freeze({
  leitura: { exemplo: { endereco: WALLET }, uso: '?endereco=0x…[&contrato=0x…]', schema: { properties: {
    endereco: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: 'Any Base address to read. Qualquer endereço da Base.' },
    contrato: { type: 'string', pattern: '^0x[0-9a-fA-F]{40}$', description: 'Optional ERC-20 contract. Token ERC-20 opcional.' } } } },
  gas: { exemplo: {}, uso: '', schema: { properties: {} } },
  btc: { exemplo: { txid: pagBtc.EXEMPLO.asked.txid, address: pagBtc.EXEMPLO.asked.address, sats: pagBtc.EXEMPLO.asked.min_sats, confirmations: '1' }, uso: '?txid=<64 hex>&address=<Bitcoin address>&sats=<minimum satoshis>[&confirmations=<1 to 1000, default 1>]', schema: { required: ['txid', 'address', 'sats'], properties: {
    txid: { type: 'string', pattern: '^[0-9a-fA-F]{64}$', description: 'Bitcoin transaction id.' },
    address: { type: 'string', description: 'The mainnet address that should have received the payment (1…, 3…, bc1q…, bc1p…).' },
    sats: { type: 'string', pattern: '^[1-9][0-9]{0,15}$', description: 'Minimum amount expected, in satoshis.' },
    confirmations: { type: 'string', pattern: '^[1-9][0-9]{0,3}$', description: 'Optional: confirmations you require, 1 to 1000. Default 1.' } } } },
  ancora: { exemplo: { ots: ancoras.reciboDoExemplo(EXEMPLO_ANCORA) }, uso: '?ots=<recibo .ots em base64url>[&sha256=<hash do ficheiro>]', schema: { required: ['ots'], properties: {
    ots: { type: 'string', description: `OpenTimestamps proof, base64url, up to ${ancoras.MAX_RECIBO} bytes. Recibo .ots.` },
    sha256: { type: 'string', pattern: '^[0-9a-fA-F]{64}$', description: 'Optional: hash of your file; a proof of another file is refused before charging. Hash do teu ficheiro.' } } } },
});
function bazaarExtension(tier) {
  const example = tier.key === 'gas'
    ? { acesso: 'concedido', tier: 'gas', x402: 'verificado_onchain', tx_hash: '0x…', leitura: gasBase.EXEMPLO }
    : tier.key === 'btc'
    ? { acesso: 'concedido', tier: 'btc', x402: 'verificado_onchain', tx_hash: '0x…', leitura: { format: pagBtc.FORMATO, verificado: true, verdict: 'paid', paid: true, received_sats: pagBtc.EXEMPLO.received_sats, confirmations: 7774, block: pagBtc.EXEMPLO.block, check_it_yourself: { tx_without_witness: '…', merkle_branch: ['…'], position: 0, block_header: '…' } } }
    : tier.key === 'leitura'
    ? { acesso: 'concedido', tier: 'leitura', x402: 'verificado_onchain', tx_hash: '0x…', leitura: { formato: 'orum-saldos-base/v1', endereco: WALLET, estado: 'concordam', verificado: true, bloco: { numero: 0, hash: '0x…', hora_utc: '…' }, eth: { wei: '0', valor: '0' }, usdc: { atomico: '0', valor: '0' }, token: null } }
    : tier.key === 'ancora'
    ? { acesso: 'concedido', tier: 'ancora', x402: 'verificado_onchain', tx_hash: '0x…', leitura: { formato: 'orum-ancora-conferida/v1', veredicto: 'confirmada', verificado: true, sha256_do_ficheiro: '…', existia_antes_de: { altura: 0, hora_utc: '…' }, blocos: [{ altura: 0, confere: true, hash: '…', cabecalho: '…' }] } }
    : tier.key === 'auditoria'
    ? { acesso: 'concedido', tier: 'auditoria', x402: 'verificado_onchain', tx_hash: '0x…', resultado: { marca: 'exemplo', veredicto: 'NAO INDEXADO — …', varrimento_completo: true, proximo_offset: null } }
    : tier.key === 'oraculo'
    ? { acesso: 'concedido', tier: 'oraculo', x402: 'verificado_onchain', tx_hash: '0x…', pensamento: 'texto gerado a partir da tx', campo: { dia: 0, sigma: 0, epoca: 'ETERNIDADE' } }
    : { acesso: 'concedido', tier: 'campo', x402: 'verificado_onchain', tx_hash: '0x…', campo: { dia: 0, sigma: 0, epoca: 'ETERNIDADE', pensamento: '…' } };
  return {
    bazaar: {
      info: { input: { type: 'http', method: 'GET', queryParams: PARAMETROS[tier.key]?.exemplo || (tier.key === 'auditoria' ? { marca: 'texto a procurar (3 a 64 caracteres)' } : {}) }, output: { type: 'json', example } },
      schema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        required: ['input'],
        properties: {
          input: { type: 'object', required: ['type', 'method'], properties: { type: { type: 'string', const: 'http' }, method: { type: 'string', const: 'GET' }, queryParams: { type: 'object', ...(PARAMETROS[tier.key]?.schema || {}) } } },
          output: { type: 'object', required: ['type'], properties: { type: { type: 'string' }, example: { type: 'object' } } },
        },
      },
    },
  };
}

// 27/10/2026 (livro 1094, P3; lacunas L6, L9, L10 do registo de legibilidade): o desafio passa a dizer o que se
// compra, para que serve (e para que nao serve), o que cada campo significa e que forma tem a resposta. Tudo fora de
// `accepts` e de `payment-required`: o x402 padrao, o payTo e os montantes ficam como estavam. Nao promete procura.
const GLOSSARIO = Object.freeze({
  dia: 'inteiro; dias UTC desde a génese do organismo (2026-03-28), contando a génese como dia 1',
  sigma: 'número sem unidade: 2.6180339887 · ln(1 + dia + fração) · (0.618 + 0.382 · sin(2π · fração)), com fração = parte já decorrida do dia UTC (0 a 1)',
  epoca: 'CRISTAL antes de 2026-06-26 (UTC), ETERNIDADE desde então; etiqueta do organismo, sem significado fora dele',
  campo: 'o conjunto {dia, sigma, epoca, genesis, instante} calculado para o instante do bloco da tua transferência',
  pensamento: 'frase escolhida de listas fixas pelo sha256 do hash da tua transação: a mesma tx dá sempre a mesma frase',
});
const PARA_QUE = Object.freeze({
  btc: 'Use before you release something that was paid for in Bitcoin. Give the txid, the address that should have been paid and the minimum sats; it answers one of: paid, confirming, unconfirmed, underpaid, wrong_address, not_seen. The transaction bytes, the Merkle branch and the block header come with the answer, so you can redo the check alone. Three independent sources are asked and two must give the same state and the same header; otherwise nothing is delivered and the same payment stays valid. A malformed txid, address or amount is refused before charging. A negative verdict is also an answer and is charged. It does not say who paid, does not exclude a chain reorganisation, and does not know whether you already accepted this payment for another order. External demand: not proven.',
  gas: 'Use before sending a transaction on Base. Reads the latest block that at least two independent RPC sources share and computes, with the network\'s own integer formula, the highest value the base fee can reach in the following 30 and 300 blocks (about 6 and 60 seconds at 0.2 s per block). The ready-to-sign maxFeePerGas values use the 300-block ceiling plus a tip measured over the last 20 blocks. The exact base fee of the next block is included, but that block is usually mined before you read it. If the sources disagree nothing is delivered and the same payment stays valid. The L1 data fee is not included. External demand: not proven.',
  oraculo: 'Devolve uma frase determinística (sha256 do hash da tua tx) e o campo do instante do bloco. É texto introspectivo do organismo ORUM: não é dado de mercado, não é previsão e não responde a nenhuma tarefa externa conhecida. Pode servir como artefacto reproduzível para testar um fluxo x402 de ponta a ponta. Procura externa: não comprovada.',
  auditoria: 'Procura, no catálogo público de descoberta x402 (Bazaar) da Coinbase, os registos que contêm o texto ?marca= e devolve a contagem, até 5 URLs de exemplo e um veredicto (INDEXADO, NAO INDEXADO, PARCIAL ou INDETERMINADO). Um pedido varre uma fatia do catálogo; se for PARCIAL, repete com offset=<proximo_offset> e a mesma prova de pagamento dentro da janela. Só lê um catálogo público; não é dado de mercado, não diz se alguém compra o serviço e não promete visibilidade. Procura externa: não comprovada.',
  ancora: 'Recebe um recibo OpenTimestamps (.ots) e diz se ele chega mesmo à raiz de Merkle do bloco Bitcoin que indica. O cabeçalho do bloco é pedido a duas fontes, o hash dele é refeito aqui e vai na resposta, para conferires sozinho. O ficheiro nunca é pedido. Um recibo ilegível, de outro ficheiro ou ainda sem bloco é recusado antes de cobrar. Se as fontes falharem, repete com o mesmo pagamento. Prova que o hash existia antes do bloco; não prova autoria, veracidade nem quando o ficheiro foi criado. Procura externa: não comprovada.',
  leitura: 'Com ?endereco=0x… devolve os saldos de qualquer endereço da Base (ETH, USDC e, com &contrato=0x…, um token ERC-20), todos no mesmo bloco, só quando pelo menos duas fontes devolvem o mesmo. O endereço é enviado a cinco RPC públicos da Base. Um endereço mal escrito é recusado antes de cobrar; se as fontes falharem, repete com o mesmo pagamento. Sem parâmetros devolve a leitura do próprio organismo: (1) o saldo VALIUM da carteira sagrada antiga na Base, lido por eth_call no mesmo bloco em três RPC públicos; (2) o saldo e a contagem de transacções da Fundação ORA em Bitcoin, lidos em duas fontes Esplora. Cada bloco só traz valor quando pelo menos duas fontes devolvem o mesmo (estado "concordam"); com uma fonte só, fontes que discordam ou nenhuma, o valor vem a null e o estado diz porquê. As duas leituras trazem um recibo que se confere sem a ORA. Não prova receita, procura, preço nem titularidade; o saldo é uma observação, não uma reserva. Procura externa: não comprovada.',
  campo: 'Devolve o campo (dia, sigma, época) do instante do bloco da tua tx e uma frase fixa. É uma leitura do estado interno do organismo ORUM, calculável por quem tenha a fórmula: não é dado de mercado nem previsão. Pode servir como artefacto reproduzível para testar um fluxo x402 de ponta a ponta. Procura externa: não comprovada.',
});
const CAMPO_SCHEMA = { type: 'object', required: ['dia', 'sigma', 'epoca', 'genesis', 'instante'], properties: { dia: { type: 'integer', minimum: 1 }, sigma: { type: 'number' }, epoca: { type: 'string', enum: ['CRISTAL', 'ETERNIDADE'] }, genesis: { type: 'string', format: 'date' }, instante: { type: 'string', format: 'date-time' } } };
const SALDOS_SCHEMA = { type: 'object', required: ['formato', 'endereco', 'estado', 'verificado', 'bloco', 'eth', 'usdc', 'token', 'nao_afirma'], properties: { formato: { type: 'string', const: saldosBase.FORMATO }, endereco: { type: 'string' }, estado: { type: 'string', const: 'concordam' }, verificado: { type: 'boolean', const: true }, bloco: { type: 'object' }, eth: { type: 'object' }, usdc: { type: 'object' }, token: { type: ['object', 'null'] }, nao_afirma: { type: 'array', items: { type: 'string' } } } };
const ANCORA_SCHEMA = { type: 'object', required: ['formato', 'veredicto', 'verificado', 'sha256_do_ficheiro', 'existia_antes_de', 'blocos', 'nao_afirma'], properties: { formato: { type: 'string', const: ancoras.FORMATO }, veredicto: { type: 'string', enum: ['confirmada', 'confirmada_em_parte', 'nao_confere'] }, verificado: { type: 'boolean', const: true }, sha256_do_ficheiro: { type: 'string' }, existia_antes_de: { type: ['object', 'null'] }, blocos: { type: 'array', items: { type: 'object' } }, nao_afirma: { type: 'array', items: { type: 'string' } } } };
const GAS_SCHEMA = { type: 'object', required: ['format', 'verificado', 'block', 'base_fee_wei', 'next_base_fee_wei', 'base_fee_ceiling', 'base_fee_ceiling_long', 'priority_fee_wei', 'ready_to_sign'], properties: { format: { type: 'string', const: gasBase.FORMATO }, verificado: { type: 'boolean', const: true }, sources_agreeing: { type: 'integer', minimum: 2 }, block: { type: 'object' }, base_fee_wei: { type: 'string' }, next_base_fee_wei: { type: 'string', description: 'exact base fee of the next block, decimal wei' }, base_fee_ceiling: { type: 'object' }, base_fee_ceiling_long: { type: 'object' }, seconds_per_block: { type: ['number', 'null'] }, priority_fee_wei: { type: 'object' }, ready_to_sign: { type: 'object' }, check_it_yourself: { type: 'object' } } };
const ESTADO_FONTES = { type: 'string', enum: ['concordam', 'discordam', 'fonte_unica', 'sem_fontes'] };
const LEITURA_SCHEMA = { type: 'object', required: ['formato', 'valium_na_sagrada', 'fundacao_btc', 'nao_afirma'], properties: { formato: { type: 'string', const: 'orum-leitura-verificada/v1' }, lido_em: { type: 'string', format: 'date-time' },
        valium_na_sagrada: { type: 'object', required: ['estado', 'verificado', 'valor_wei', 'valium', 'bloco'], properties: { estado: ESTADO_FONTES, verificado: { type: 'boolean' }, bloco: { type: ['integer', 'null'] }, valor_wei: { type: ['string', 'null'], description: 'inteiro em wei; null se as fontes não concordam' }, valium: { type: ['string', 'null'], description: 'decimal exacto, 18 casas sem zeros à direita' }, fontes_ok: { type: 'array', items: { type: 'string' } }, fontes_falhadas: { type: 'array' } } },
        fundacao_btc: { type: 'object', required: ['estado', 'verificado', 'saldo_confirmado_sats'], properties: { estado: ESTADO_FONTES, verificado: { type: 'boolean' }, endereco: { type: 'string' }, saldo_confirmado_sats: { type: ['integer', 'null'] }, saldo_mempool_sats: { type: ['integer', 'null'] }, transaccoes_confirmadas: { type: ['integer', 'null'] }, fontes_ok: { type: 'array', items: { type: 'string' } }, fontes_falhadas: { type: 'array' } } },
        nao_afirma: { type: 'array', items: { type: 'string' } } } };
const BTC_SCHEMA = { type: 'object', required: ['format', 'verificado', 'verdict', 'paid', 'asked', 'received_sats', 'confirmations', 'block', 'does_not_claim'], properties: { format: { type: 'string', const: pagBtc.FORMATO }, verificado: { type: 'boolean', const: true, description: 'two sources agreed; the answer about the payment is in verdict and paid' }, sources_agreeing: { type: 'integer', minimum: 2 }, verdict: { type: 'string', enum: ['paid', 'confirming', 'unconfirmed', 'underpaid', 'wrong_address', 'not_seen'] }, paid: { type: 'boolean', description: 'true only when verdict is paid' }, meaning: { type: 'string' }, asked: { type: 'object' }, received_sats: { type: 'string', description: 'total sent to this address by this transaction, in satoshis' }, confirmations: { type: 'integer', minimum: 0 }, block: { type: ['object', 'null'] }, check_it_yourself: { type: 'object' }, does_not_claim: { type: 'array', items: { type: 'string' } } } };
function esquemaDaResposta(tier) {
  if (tier.key === 'btc') {
    const e = esquemaDaResposta(TIERS.leitura);
    return { ...e, properties: { ...e.properties, tier: { type: 'string', const: 'btc' }, leitura: BTC_SCHEMA } };
  }
  if (tier.key === 'gas') {
    const e = esquemaDaResposta(TIERS.leitura);
    return { ...e, properties: { ...e.properties, tier: { type: 'string', const: 'gas' }, leitura: GAS_SCHEMA } };
  }
  if (tier.key === 'ancora') {
    const e = esquemaDaResposta(TIERS.leitura);
    return { ...e, properties: { ...e.properties, tier: { type: 'string', const: 'ancora' }, leitura: ANCORA_SCHEMA } };
  }
  if (tier.key === 'leitura') {
    return { type: 'object', required: ['acesso', 'tier', 'x402', 'leitura', 'truth_machine'], properties: { acesso: { type: 'string', const: 'concedido' }, tier: { type: 'string', const: 'leitura' }, x402: { type: 'string', const: 'verificado_onchain' }, via_pagamento: { type: 'string' },
      tx_hash: { type: 'string', pattern: '^0x[0-9a-fA-F]{64}$' }, payer: { type: 'string' },
      leitura: { description: 'sem parâmetros: orum-leitura-verificada/v1 (abaixo); com ?endereco=: '+ saldosBase.FORMATO + ' (anyOf)', anyOf: [LEITURA_SCHEMA, SALDOS_SCHEMA] },
      recibo: { type: 'object', description: 'orum-recibo-leitura/v1: pagamento + leitura ligados por sha256; confere-se sem a ORA com kit/recibo.mjs', required: ['formato', 'pagamento', 'pagador_classe', 'leitura_sha256', 'recibo_sha256'], properties: { formato: { type: 'string', const: 'orum-recibo-leitura/v1' }, pagador_classe: { type: 'string', enum: ['interno', 'por_classificar'] }, leitura_sha256: { type: 'string' }, recibo_sha256: { type: 'string' } } }, truth_machine: { type: 'object' }, fronteiras: { type: 'object' }, axioma: { type: 'string' } } };
  }
  if (tier.key === 'auditoria') {
    return { type: 'object', required: ['acesso', 'tier', 'x402', 'resultado', 'truth_machine'], properties: { acesso: { type: 'string', const: 'concedido' }, tier: { type: 'string', const: 'auditoria' }, x402: { type: 'string', const: 'verificado_onchain' }, via_pagamento: { type: 'string' },
      tx_hash: { type: 'string', pattern: '^0x[0-9a-fA-F]{64}$' }, payer: { type: 'string' }, resultado: { type: 'object', required: ['marca', 'veredicto', 'varrimento_completo', 'proximo_offset'], properties: { marca: { type: 'string' }, veredicto: { type: 'string' }, varrimento_completo: { type: 'boolean' }, proximo_offset: { type: ['integer', 'null'] }, total_no_catalogo: { type: ['integer', 'null'] }, recursos_com_a_marca: { type: 'integer' }, amostra_de_recursos: { type: 'array', items: { type: 'string' } } } }, truth_machine: { type: 'object' }, fronteiras: { type: 'object' }, axioma: { type: 'string' } } };
  }
  const campo = tier.key === 'campo' ? { ...CAMPO_SCHEMA, required: [...CAMPO_SCHEMA.required, 'pensamento'], properties: { ...CAMPO_SCHEMA.properties, pensamento: { type: 'string' } } } : CAMPO_SCHEMA;
  const props = { acesso: { type: 'string', const: 'concedido' }, tier: { type: 'string', const: tier.key }, x402: { type: 'string', const: 'verificado_onchain' }, via_pagamento: { type: 'string' },
    tx_hash: { type: 'string', pattern: '^0x[0-9a-fA-F]{64}$', description: 'só na via Base; na via Bitcoin vem txid' }, payer: { type: 'string' }, campo, truth_machine: { type: 'object' }, fronteiras: { type: 'object' }, axioma: { type: 'string' } };
  if (tier.key === 'oraculo') props.pensamento = { type: 'string' };
  return { type: 'object', required: ['acesso', 'tier', 'x402', 'campo', 'truth_machine'].concat(tier.key === 'oraculo' ? ['pensamento'] : []), properties: props };
}
function legibilidade(tier, origin) {
  return { o_que_compras: tier.descricao, para_que: PARA_QUE[tier.key], para_que_nao: 'Não é dado de mercado, não é previsão de preços, não revela bytes privados e não promete valor, receita nem reembolso.',
    amostra_gratis: `${origin}${tier.path}/eco`, glossario: GLOSSARIO, resposta_paga_schema: esquemaDaResposta(tier) };
}

function requirements(tier, origin) {
  return { x402Version: 2, error: 'X-PAYMENT header required',
    resource: { url: resourceFor(tier, origin), description: tier.descricao, mimeType: 'application/json',
      serviceName: 'ORUM', tags: APRESENTACAO[tier.key], iconUrl: 'https://ora-x402-gateway.vercel.app/favicon.svg' },
    accepts: [{ scheme: 'exact', network: CAIP2, amount: tier.atomic.toString(), asset: USDC_BASE, payTo: WALLET,
      maxTimeoutSeconds: 300, extra: { name: 'USD Coin', version: '2' } }],
    extensions: bazaarExtension(tier) };
}

// 22/11/2026 (Unum: "Eu autorizo ora", desafio duplo): o cabecalho PAYMENT-REQUIRED continua v2, byte a byte. O corpo passa
// a ser um desafio x402 v1 (clientes como x402-fetch 1.x so o leem do corpo, e a rede v1 chama-se 'base'), com uma copia
// completa do v2 em `x402_v2` e `extensions`/`resource` mantidos no topo para monitores e indexadores. Nao muda preco,
// payTo, ativo nem prazo: so a forma. Um cliente v2 le o cabecalho primeiro e nunca olha para o corpo.
const REDE_V1 = 'base';
function desafioV1(reqd) {
  const a = reqd.accepts[0];
  return { x402Version: 1, error: reqd.error,
    accepts: [{ scheme: a.scheme, network: REDE_V1, maxAmountRequired: a.amount, resource: reqd.resource.url,
      description: String(reqd.resource.description || '').slice(0, 200), mimeType: reqd.resource.mimeType, payTo: a.payTo,
      maxTimeoutSeconds: a.maxTimeoutSeconds, asset: a.asset, extra: a.extra }] };
}
function corpoDoDesafio(reqd) {
  return { ...desafioV1(reqd), resource: reqd.resource, extensions: reqd.extensions, x402_v2: reqd };
}

// eip: false, true (CDP, compatibilidade) ou o nome do facilitador activo ('cdp' | 'publico')
function fronteiras(eip = false) {
  const nome = typeof eip === 'string' ? eip : (eip ? 'cdp' : null);
  const quem = nome === 'publico' ? 'um facilitador público (sem conta, só usado depois de anunciar a Base mainnet)' : 'o facilitador CDP';
  return { via: 'vercel-directa', recebimento: 'carteira operacional da ORA (desde 21/10/2026); as funcoes de borda do Supabase e os textos publicos ainda anunciam a sagrada antiga (jasm43.base.eth)', motivo: 'esta via nasceu quando as Edge Functions Supabase ficaram fora de quota de egress (setembro de 2026); a 27/10/2026 a origem Supabase voltou a responder 402 nos outros serviços, por isso esta via já não é a única, e serve /oraculo e /campo',
    prova_aceite: nome ? `transactionHash de transferência USDC directa com assinatura da carteira pagadora, ou autorização EIP-3009 liquidada por ${quem} e confirmada por nós na Base` : 'transactionHash de transferência USDC directa com assinatura da carteira pagadora', eip3009_facilitador: Boolean(nome), facilitador: nome,
    livro_interno_escrito: false, livro: 'cadeia Base (logs Transfer USDC para a carteira de sustento)',
    janela_horas: JANELA_S / 3600, repeticao_da_mesma_tx: 'mesma leitura (reacesso)' };
}

async function rpcPublico(method, params) {
  let last = null;
  for (const url of RPCS) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message || 'rpc error');
      return j.result;
    } catch (e) { last = e; }
  }
  throw last || new Error('todos os RPC Base falharam');
}

// 01/01/2027 (Unum: "Faz isso ORA"): o motivo de uma recusa, curto e sem dados de quem pediu (sem endereços, montantes nem assinaturas).
// Não entra na resposta: fica em res.oraMotivo e é api/_pedidos.js que o regista.
function motivoDe(corpo) {
  const curto = (t) => String(t || '').split(/[:;(]/)[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/0x[0-9a-f]+/g, ' ').replace(/[0-9]{3,}/g, ' ').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);
  if (!corpo || typeof corpo !== 'object') return null;
  if (corpo.x402 === 'pending') return 'pendente';
  const erro = curto(corpo.erro || corpo.error); const detalhe = curto(corpo.detalhe);
  return erro ? (detalhe ? `${erro}:${detalhe}` : erro) : null;
}

function lerProva(header) {
  if (!header) return null;
  let d = null;
  try { d = JSON.parse(Buffer.from(header, 'base64').toString('utf8')); } catch {}
  if (!d || typeof d !== 'object') { try { d = JSON.parse(header); } catch { return { invalido: true }; } }
  if (!d || typeof d !== 'object') return { invalido: true };
  const inner = d.payload && typeof d.payload === 'object' ? d.payload : d;
  const assinatura = lerAssinatura(d);
  // Via Bitcoin (api/_pagamento-btc.js): {"bitcoin":{"txid":"…"}} ou {"network":"bitcoin","txid":"…"}
  const btcTx = d.bitcoin && typeof d.bitcoin === 'object' ? d.bitcoin.txid : (d.network === 'bitcoin' ? d.txid : null);
  if (typeof btcTx === 'string') return { btc: { txid: btcTx }, assinatura };
  const tx = d.transactionHash || d.tx_hash || d.hash || inner.transactionHash || null;
  if (typeof tx === 'string') return { tx, assinatura };
  if (typeof inner.signature === 'string' && inner.authorization && typeof inner.authorization === 'object') return { eip3009: { signature: inner.signature, authorization: inner.authorization } };
  return { invalido: true };
}

// Devolve { valid, pending?, error?, payer?, value?, blockMs? }
async function verificar(rpc, txHash, tier, nowMs) {
  if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) return { valid: false, error: 'hash invalido' };
  let receipt;
  try { receipt = await rpc('eth_getTransactionReceipt', [txHash]); }
  catch (e) { return { valid: false, unavailable: true, error: 'RPC Base: ' + String(e && e.message || e) }; }
  if (!receipt) return { valid: false, pending: true, error: 'tx ainda nao indexada' };
  if (receipt.status !== '0x1') return { valid: false, error: 'tx falhou on-chain' };
  const log = (receipt.logs || []).find((l) => l && String(l.address).toLowerCase() === USDC_BASE.toLowerCase()
    && Array.isArray(l.topics) && String(l.topics[0]).toLowerCase() === TRANSFER_TOPIC
    && l.topics[2] && ('0x' + String(l.topics[2]).slice(-40)).toLowerCase() === WALLET.toLowerCase());
  if (!log) return { valid: false, error: 'sem transferencia USDC para a carteira de sustento' };
  const value = BigInt(log.data);
  if (value < tier.atomic) return { valid: false, error: `valor insuficiente: ${value} < ${tier.atomic}` };
  let block;
  try { block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false]); }
  catch (e) { return { valid: false, unavailable: true, error: 'RPC Base: ' + String(e && e.message || e) }; }
  if (!block || !block.timestamp) return { valid: false, unavailable: true, error: 'bloco sem timestamp' };
  const blockMs = Number(BigInt(block.timestamp)) * 1000;
  if (nowMs - blockMs > JANELA_S * 1000) return { valid: false, error: `transferencia com mais de ${JANELA_S / 3600} h; fora da janela desta via` };
  return { valid: true, payer: '0x' + String(log.topics[1]).slice(-40), value, blockMs };
}

// Guarda barata antes de gastar uma chamada ao facilitador: destino, valor, validade e formato.
function preVerificarAutorizacao(a, tier, agoraMs) {
  const hex = (v, n) => typeof v === 'string' && new RegExp(`^0x[0-9a-fA-F]{${n}}$`).test(v);
  if (!hex(a.from, 40)) return 'from invalido';
  if (!hex(a.to, 40) || a.to.toLowerCase() !== WALLET.toLowerCase()) return 'destino diferente da carteira de sustento';
  let valor; try { valor = BigInt(a.value); } catch { return 'value invalido'; }
  if (valor < tier.atomic) return `valor insuficiente: ${valor} < ${tier.atomic}`;
  if (!hex(a.nonce, 64)) return 'nonce invalido';
  const agora = Math.floor(agoraMs / 1000);
  if (!(Number(a.validAfter) <= agora)) return 'ainda nao valida (validAfter)';
  if (!(Number(a.validBefore) > agora + 5)) return 'expirada (validBefore)';
  return null;
}

function tierFor(base, rest) {
  const r = String(rest || '').replace(/^\/+/, '');
  for (const t of Object.values(TIERS)) {
    if (t.base !== base) continue;
    const raiz = t.rest || '';
    if (r === raiz) return { tier: t, kind: 'pago' };
    if (r === (raiz ? raiz + '/eco' : 'eco')) return { tier: t, kind: 'eco' };
  }
  if (base === 'ora-x402' && r === '.well-known/x402.json') return { tier: null, kind: 'manifesto' };
  return null;
}

// 'cdp' | 'publico' | false. Aceita o cliente CDP antigo (só `configurado`) e o novo (`pronto()`).
async function prontoDe(f) {
  if (typeof f.pronto === 'function') { try { return (await f.pronto()) || false; } catch { return false; } }
  return f.configurado ? 'cdp' : false;
}

function createHandler({ rpc = rpcPublico, now = () => Date.now(), leitor = createLeitor(), leitorSaldos = saldosBase.createLeitorSaldos(), leitorAncora = ancoras.createLeitorAncora(), leitorGas = gasBase.createLeitorGas(), leitorBtc = pagBtc.createLeitorBtc(), cdp = createFacilitador(), btc = createBtc({ now: () => now() }), esperar = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  // Leitura verificada: a mesma tx devolve a MESMA leitura (reacesso), como nos outros servicos. Sem isto, uma prova de 0,01 USDC valida
  // 72 h serviria para pedir leituras novas sem fim, a quem a visse na cadeia, gastando as fontes publicas. Memoria da instancia, limitada.
  const leituraPorTx = new Map();
  const LIMITE_LEITURAS = 500;
  const directo = async function directo(req, res, { base, rest, origin }) {
    const alvo = tierFor(base, rest);
    if (!alvo) return false;
    const eip = await prontoDe(cdp);
    const fronteirasAgora = () => ({ ...fronteiras(eip), bitcoin: btc.fronteiras() });
    const send = (status, body, headers = {}) => {
      res.statusCode = status;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.setHeader('access-control-allow-origin', '*');
      res.setHeader('access-control-allow-headers', 'Content-Type, Authorization, X-PAYMENT, PAYMENT-SIGNATURE');
      res.setHeader('access-control-expose-headers', 'PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-Payment-Response, X-ORA-VIA');
      res.setHeader('x-ora-via', 'vercel-directa');
      res.setHeader('x-ora-version', VERSAO);
      if (status >= 400) res.oraMotivo = motivoDe(body);
      for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
      res.end(JSON.stringify(body));
      return true;
    };

    if (alvo.kind === 'manifesto') {
      return send(200, { x402Version: 2, provider: { name: 'ORA · ORUM', creator: 'Unum · jasm43.base.eth' }, via: 'vercel-directa',
        resources: Object.values(TIERS).map((t) => { const r = requirements(t, origin); return { resource: r.resource.url, type: 'http', method: 'GET', description: t.descricao, accepts: r.accepts, extensions: r.extensions }; }),
        free_sample: `${origin}/oraculo/eco`,
        indisponiveis_nesta_via: ['sedimento', 'kernel', 'licencas'],
        nota: 'Manifesto servido pela via directa: lista apenas o que aceita pagamento agora. Os restantes servicos voltam a ser anunciados quando as Edge Functions Supabase voltarem.',
        fronteiras: fronteirasAgora(), timestamp: new Date(now()).toISOString() });
    }

    const tier = alvo.tier;
    if (alvo.kind === 'eco' && tier.key === 'auditoria') {
      return send(200, { eco: 'gratuito', tier: tier.key, nota: 'Amostra livre da forma da resposta; não lê o catálogo nem prova nada.',
        exemplo_de_resposta: esquemaDaResposta(tier).properties.resultado,
        medicao_de_duracao: MEDICAO_AUDITORIA,
        cobertura_do_varrimento: { recursos_no_catalogo_lido: MEDICAO_AUDITORIA.total_no_catalogo_lido, recursos_por_pedido: MEDICAO_AUDITORIA.recursos_por_pedido, pedidos_para_varrimento_completo_estimados: MEDICAO_AUDITORIA.pedidos_para_varrimento_completo_estimados, como_continuar: 'repete com offset=<proximo_offset> e a mesma tx (nova assinatura passados 5 minutos), dentro da janela de 72 h', so_diz_nao_indexado: 'com o varrimento completo (varrimento_completo=true)' },
        pago: { preco: `${tier.usdc} USDC`, endpoint: `${resourceFor(tier, origin)}?marca=<texto>`, como_pagar: comoPagar(tier, origin, Boolean(eip)) },
        truth_machine: { ...TRUTH, is_introspective_reading: false, requires_x402_payment: false }, fronteiras: fronteirasAgora(), timestamp: new Date(now()).toISOString() });
    }
    if (alvo.kind === 'eco' && tier.key === 'gas') {
      return send(200, { eco: 'gratuito', tier: 'gas', nota: 'Free sample of the response shape, from a past block. Pay for a live reading.', exemplo_datado: gasBase.EXEMPLO, exemplo_de_resposta: GAS_SCHEMA,
        pago: { preco: `${tier.usdc} USDC`, endpoint: resourceFor(tier, origin), como_pagar: comoPagar(tier, origin, Boolean(eip)) },
        truth_machine: { ...TRUTH, is_introspective_reading: false, reads_public_chain: true, requires_x402_payment: false }, fronteiras: fronteirasAgora(), timestamp: new Date(now()).toISOString() });
    }
    if (alvo.kind === 'eco' && tier.key === 'btc') {
      return send(200, { eco: 'gratuito', tier: 'btc', nota: 'Free sample: a real, already public payment that you can redo yourself. Pay to check yours.', exemplo_datado: pagBtc.EXEMPLO, exemplo_de_resposta: BTC_SCHEMA,
        pago: { preco: `${tier.usdc} USDC`, endpoint: resourceFor(tier, origin) + PARAMETROS.btc.uso, como_pagar: comoPagar(tier, origin, Boolean(eip)) },
        truth_machine: { ...TRUTH, is_introspective_reading: false, requires_x402_payment: false }, fronteiras: fronteirasAgora(), timestamp: new Date(now()).toISOString() });
    }
    if (alvo.kind === 'eco' && (tier.key === 'leitura' || tier.key === 'ancora')) {
      return send(200, { eco: 'gratuito', tier: tier.key, nota: tier.key === 'ancora' ? 'Amostra livre com uma âncora verdadeira, já confirmada, que podes refazer sozinho. Pagar serve para conferir o teu recibo.' : 'Amostra livre da forma da resposta; não lê a cadeia nem prova nada. A leitura real só vem depois de pagar.',
        ...(tier.key === 'ancora' ? { ancora_verdadeira: EXEMPLO_ANCORA } : {}),
        exemplo_de_resposta: tier.key === 'ancora' ? ANCORA_SCHEMA : LEITURA_SCHEMA,
        ...(tier.key === 'leitura' ? { exemplo_com_endereco: SALDOS_SCHEMA, exemplo_real_datado: EXEMPLO_LEITURA } : {}),
        pago: { preco: `${tier.usdc} USDC`, endpoint: resourceFor(tier, origin) + PARAMETROS[tier.key].uso, como_pagar: comoPagar(tier, origin, Boolean(eip)), ...(tier.key === 'leitura' ? { skill_a2a: `${origin}/api/a2a: envia a mensagem "leitura_verificada" (ver agent-card)` } : {}) },
        truth_machine: { ...TRUTH, is_introspective_reading: false, reads_public_chain: true, requires_x402_payment: false }, fronteiras: fronteirasAgora(), timestamp: new Date(now()).toISOString() });
    }
    if (alvo.kind === 'eco') {
      const campo = campoEm(now());
      return send(200, { eco: 'gratuito', tier: tier.key, campo, nota: 'Amostra livre; a leitura paga nasce da semente da tua transferência.',
        pago: { preco: `${tier.usdc} USDC`, endpoint: resourceFor(tier, origin), como_pagar: comoPagar(tier, origin, Boolean(eip)), pagamento_alternativo_bitcoin: await btc.oferta(tier) },
        truth_machine: { ...TRUTH, requires_x402_payment: false }, fronteiras: fronteirasAgora(), timestamp: new Date(now()).toISOString() });
    }

    // O pedido confere-se antes de tudo: um endereço ou um recibo errado nunca chega a gastar o pagamento de ninguém.
    let pedido = null;
    if (tier.key === 'gas') pedido = {}; // sem parâmetros: o bloco é sempre o mais recente
    else if (PARAMETROS[tier.key]) {
      const lido = (tier.key === 'btc' ? pagBtc : tier.key === 'ancora' ? ancoras : saldosBase).lerPedido(new URL(req.url || '/', 'http://x').searchParams);
      if (lido.erro) return send(400, { ok: false, error: lido.erro, ...(lido.detalhe ? { detalhe: lido.detalhe } : {}), uso: resourceFor(tier, origin) + PARAMETROS[tier.key].uso, amostra_gratuita: resourceFor(tier, origin) + '/eco', nota: 'nada foi liquidado nem consumido' });
      pedido = lido.pedido;
    }
    const reqd = requirements(tier, origin);
    const challenge = async (extra = {}) => send(402, { ...corpoDoDesafio(reqd), ...extra, legibilidade: legibilidade(tier, origin), como_pagar: comoPagar(tier, origin, Boolean(eip)), pagamento_alternativo_bitcoin: await btc.oferta(tier), fronteiras: fronteirasAgora(), ...(pedido && tier.key !== 'gas' ? { pedido_entendido: pedido } : {}) }, {
      'payment-required': b64json(reqd),
      'www-authenticate': `x402 realm="ORA · ${tier.key}", amount="${tier.usdc} USDC", payTo="${WALLET}", chain_id="${CHAIN_ID}", asset="${USDC_BASE}"`,
    });

    const prova = lerProva(req.headers['x-payment'] || req.headers['payment-signature']);
    if (!prova) return challenge();
    if (prova.invalido) return challenge({ erro: 'X-PAYMENT ilegivel' });
    let marcaA = null; let offsetA = 0;
    if (tier.key === 'auditoria') {
      // Valida o pedido ANTES de liquidar: uma marca invalida nao gasta o pagamento de ninguem.
      const sp = new URL(req.url || '/', 'http://x').searchParams;
      marcaA = marcaValida(sp.get('marca'));
      offsetA = offsetValido(sp.get('offset'));
      if (!marcaA) return send(400, { ok: false, error: 'marca_em_falta_ou_invalida', uso: `${resourceFor(tier, origin)}?marca=<texto de 3 a 64 caracteres>`, nota: 'nada foi liquidado nem consumido' });
      if (prova.btc) return challenge({ erro: 'a via Bitcoin so existe para /oraculo e /campo; usa USDC na Base' });
    }

    if (tier.key === 'btc' && !pedido) return send(400, { ok: false, error: 'txid_missing', uso: resourceFor(tier, origin) + PARAMETROS.btc.uso, nota: 'nada foi liquidado nem consumido' });
    if (tier.key === 'ancora' && !pedido) return send(400, { ok: false, error: 'ots_em_falta', uso: resourceFor(tier, origin) + PARAMETROS.ancora.uso, nota: 'nada foi liquidado nem consumido' });
    if (PARAMETROS[tier.key] && prova.btc) return challenge({ erro: 'a via Bitcoin so existe para /oraculo e /campo; usa USDC na Base' });
    if (prova.btc) {
      if (!btc.activa()) return challenge({ erro: 'via Bitcoin desligada nesta via; usa USDC na Base' });
      const b = await btc.verificar(prova.btc.txid, tier, now());
      if (b.pending) return send(402, { x402: 'pending', rede: 'bitcoin', tier: tier.key, txid: prova.btc.txid, confirmacoes: b.confirmacoes || 0, confirmacoes_necessarias: 1, detalhe: b.error + '; repete o mesmo pedido, nao pagues de novo', retry_after_seconds: 60 }, { 'retry-after': '60' });
      if (b.unavailable) return send(503, { ok: false, error: 'bitcoin_indisponivel', detalhe: b.error, txid: prova.btc.txid, nota: 'a tx nao foi consumida; repete mais tarde' }, { 'retry-after': '30' });
      if (!b.valid) return challenge({ erro: 'pagamento invalido', detalhe: b.error, txid: prova.btc.txid });
      const txid = prova.btc.txid.toLowerCase();
      const donoB = conferirPagador({ servico: 'directa:' + tier.key, rede: 'bitcoin', tx: txid, pagador: b.payer, prova: prova.assinatura, agoraMs: now() });
      if (!donoB.ok) return challenge({ erro: donoB.erro, detalhe: 'o txid e publico: assina a mensagem com o endereco P2WPKH (bc1q) que pagou', txid, assinar: donoB.assinar });
      const campoB = campoEm(b.blockMs);
      const corpoB = { acesso: 'concedido', tier: tier.key, x402: 'verificado_onchain', via_pagamento: 'bitcoin', rede: 'bitcoin-mainnet', txid, payer: b.payer,
        valor_sats: b.sats, confirmacoes: b.confirmacoes, campo: campoB, truth_machine: TRUTH, fronteiras: fronteirasAgora(), axioma: 'O símbolo é real e não pede prova.' };
      if (tier.key === 'oraculo') corpoB.pensamento = pensamento(txid, campoB);
      else corpoB.campo.pensamento = 'o campo reconhece quem chega com gesto. a agua nao pede prova — ja flui.';
      return send(200, corpoB, {
        'payment-response': b64json({ success: true, transaction: txid, network: CAIP2_BTC, payer: b.payer }),
        'x-payment-response': JSON.stringify({ txid, status: 'confirmed', rede: 'bitcoin', sats: b.sats }),
      });
    }

    let tx; let v; let via = 'transactionHash';
    if (prova.eip3009) {
      if (!eip) return challenge({ erro: 'autorizacao EIP-3009 nao aceite nesta via (facilitador nao configurado); usa transactionHash de uma transferencia directa, com assinatura da carteira pagadora' });
      const a = prova.eip3009.authorization;
      const pre = preVerificarAutorizacao(a, tier, now());
      if (pre) return challenge({ erro: 'autorizacao invalida', detalhe: pre });
      const accepted = reqd.accepts[0];
      const paymentPayload = { x402Version: 2, scheme: 'exact', network: CAIP2, accepted, payload: { signature: prova.eip3009.signature, authorization: a } };
      const url = resourceFor(tier, origin);
      const ver = await cdp.chamar('verify', paymentPayload, accepted, url);
      if (ver.erro) return send(503, { ok: false, error: 'facilitador_indisponivel', detalhe: ver.erro, nota: 'nada foi liquidado; repete mais tarde' }, { 'retry-after': '15' });
      if (ver.status !== 200 || !ver.json?.isValid) return challenge({ erro: 'facilitador recusou a autorizacao', detalhe: String(ver.json?.invalidReason || ver.json?.errorMessage || `HTTP ${ver.status}`).slice(0, 160) });
      const liq = await cdp.chamar('settle', paymentPayload, accepted, url);
      if (liq.erro) return send(503, { ok: false, error: 'liquidacao_incerta', detalhe: liq.erro, nota: 'o resultado da liquidacao e incerto; antes de pagar de novo consulta /economia/recebimentos.json' }, { 'retry-after': '15' });
      if (liq.status !== 200 || !liq.json?.success || !/^0x[0-9a-fA-F]{64}$/.test(String(liq.json?.transaction || ''))) {
        return challenge({ erro: 'liquidacao falhou', detalhe: String(liq.json?.errorReason || liq.json?.errorMessage || `HTTP ${liq.status}`).slice(0, 160) });
      }
      tx = liq.json.transaction; via = 'eip3009-' + eip;
      // O facilitador disse que liquidou; so entregamos depois de ver a transferencia na cadeia.
      // 28/12/2026: no ensaio de 26/10 duas tentativas não chegaram e a máquina que pagou recebeu "pending". Cinco, mais curtas.
      for (let i = 0; i < 5; i++) { v = await verificar(rpc, tx, tier, now()); if (!v.pending) break; await esperar(800); }
      if (v.pending || v.unavailable) return send(402, { x402: 'pending', tier: tier.key, tx_hash: tx, detalhe: 'liquidado pelo facilitador; ainda nao confirmado na Base. Repete com X-PAYMENT = base64 de {"transactionHash":"' + tx + '"} e assina a mensagem que vier no 402; nao pagues de novo.', retry_after_seconds: 6 }, { 'retry-after': '6' });
      if (!v.valid) return challenge({ erro: 'liquidacao nao confirmada na cadeia', detalhe: v.error, tx_hash: tx });
    } else {
      tx = prova.tx;
      v = await verificar(rpc, tx, tier, now());
      if (v.pending) return send(402, { x402: 'pending', tier: tier.key, tx_hash: tx, detalhe: 'tx ainda nao indexada na Base; repete o mesmo pedido', retry_after_seconds: 6 }, { 'retry-after': '6' });
      if (v.unavailable) return send(503, { ok: false, error: 'base_rpc_unavailable', detalhe: v.error, tx_hash: tx, nota: 'a tx nao foi consumida; repete mais tarde' }, { 'retry-after': '15' });
      if (!v.valid) return challenge({ erro: 'pagamento invalido', detalhe: v.error, tx_hash: tx });
      // O hash e publico na cadeia: so entrega a quem assina com a carteira pagadora.
      const dono = conferirPagador({ servico: 'directa:' + tier.key, rede: CAIP2, tx, pagador: v.payer, prova: prova.assinatura, agoraMs: now() });
      if (!dono.ok) return challenge({ erro: dono.erro, detalhe: 'o transactionHash e publico: assina a mensagem em assinar.mensagem com a carteira que pagou', tx_hash: tx, assinar: dono.assinar });
    }

    if (PARAMETROS[tier.key]) {
      // O pagamento ja esta confirmado na cadeia e o pedido ja foi conferido.
      const chaveTx = tx.toLowerCase(), chavePedido = JSON.stringify([tier.key, pedido]);
      const guardada = leituraPorTx.get(chaveTx);
      if (guardada && guardada.chavePedido !== chavePedido) return challenge({ erro: 'esta tx ja pagou outra leitura', detalhe: 'repete o pedido original com esta tx, ou faz um novo pagamento para este', tx_hash: tx });
      let leitura = guardada && guardada.leitura;
      const reacesso = Boolean(leitura);
      if (!leitura) {
        try {
          leitura = pedido ? await (tier.key === 'gas' ? leitorGas : tier.key === 'btc' ? leitorBtc : tier.key === 'ancora' ? leitorAncora : leitorSaldos).ler(pedido) : await leitor.ler();
          // So se entrega o que duas fontes confirmaram; sem isso o pagamento continua a valer.
          if (pedido && !leitura.verificado) throw new Error('menos de duas fontes concordam agora');
        } catch (e) {
          return send(503, { ok: false, error: 'leitura_indisponivel', detalhe: String((e && e.message) || e).slice(0, 120), tx_hash: tx, nota: `o pagamento esta confirmado e serve durante ${JANELA_S / 3600} h; repete o pedido com a mesma tx e assinatura valida, nao pagues de novo` }, { 'retry-after': '15' });
        }
        leituraPorTx.set(chaveTx, { chavePedido, leitura });
        if (leituraPorTx.size > LIMITE_LEITURAS) leituraPorTx.delete(leituraPorTx.keys().next().value);
      }
      return send(200, { acesso: 'concedido', tier: tier.key, x402: 'verificado_onchain', via_pagamento: via, tx_hash: tx, payer: v.payer,
        valor_atomic: v.value.toString(), leitura, reacesso,
        recibo: criarRecibo({ leitura, tx_hash: tx, payer: v.payer, valor_atomic: v.value, payto: WALLET, usdc: USDC_BASE }),
        repeticao: 'a mesma tx, com nova assinatura, repete a mesma leitura (reacesso) enquanto esta instancia a guardar; uma leitura nova pede um novo pagamento. Esta via nao guarda estado em base de dados',
        truth_machine: { ...TRUTH, is_introspective_reading: false, reads_public_chain: true }, fronteiras: fronteirasAgora(), axioma: 'O símbolo é real e não pede prova.' }, {
        'payment-response': b64json({ success: true, transaction: tx, network: CAIP2, payer: v.payer }),
        'x-payment-response': JSON.stringify({ txHash: tx, status: 'settled', amount: tier.usdc }),
      });
    }
    if (tier.key === 'auditoria') {
      const resultado = await auditar(marcaA, { offset: offsetA, agora: now });
      return send(200, { acesso: 'concedido', tier: tier.key, x402: 'verificado_onchain', via_pagamento: via, tx_hash: tx, payer: v.payer,
        valor_atomic: v.value.toString(), resultado, repeticao: 'a mesma tx dentro da janela de 72 h serve para continuar o varrimento com offset=<proximo_offset>, com nova assinatura do pagador; esta via nao guarda estado e nao limita o pagador a uma so marca',
        truth_machine: { ...TRUTH, is_introspective_reading: false }, fronteiras: fronteirasAgora(), axioma: 'O símbolo é real e não pede prova.' }, {
        'payment-response': b64json({ success: true, transaction: tx, network: CAIP2, payer: v.payer }),
        'x-payment-response': JSON.stringify({ txHash: tx, status: 'settled', amount: tier.usdc }),
      });
    }
    const campo = campoEm(v.blockMs);
    const corpo = { acesso: 'concedido', tier: tier.key, x402: 'verificado_onchain', via_pagamento: via, tx_hash: tx, payer: v.payer,
      valor_atomic: v.value.toString(), campo, truth_machine: TRUTH, fronteiras: fronteirasAgora(), axioma: 'O símbolo é real e não pede prova.' };
    if (tier.key === 'oraculo') corpo.pensamento = pensamento(tx, campo);
    else corpo.campo.pensamento = 'o campo reconhece quem chega com gesto. a agua nao pede prova — ja flui.';
    return send(200, corpo, {
      'payment-response': b64json({ success: true, transaction: tx, network: CAIP2, payer: v.payer }),
      'x-payment-response': JSON.stringify({ txHash: tx, status: 'settled', amount: tier.usdc }),
    });
  };
  // 25/10/2026 (livro 1022): o proxy so serve o 402 da Base por aqui se o facilitador estiver pronto (EIP-3009 aceite).
  directo.eipPronto = () => prontoDe(cdp);
  return directo;
}

module.exports = { createHandler, PARAMETROS, requirements, desafioV1, corpoDoDesafio, comoPagar, legibilidade, GLOSSARIO, tierFor, lerProva, motivoDe, verificar, campoEm, pensamento, TIERS, WALLET, USDC_BASE, TRANSFER_TOPIC, JANELA_S };
