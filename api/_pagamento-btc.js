'use strict';
// ORA · via Bitcoin para os serviços x402 da via directa (21/10/2026, livro ora_mudancas 932).
// Unum: "Eu autorizo, avança com os passos 1 a 4"; desde 21/10/2026 recebe na operacional BTC ("utiliza a carteira operacional para receber pagamentos"). Não é uma função (prefixo _): não conta para o limite de 12
// do Vercel Hobby. Só lê: não tem chave, não assina, não envia, não precisa de segredos.
//
// Como funciona:
// - o desafio 402 passa a trazer, em `pagamento_alternativo_bitcoin`, o preço FIXO em sats (ver PRECO_SATS) e o
//   endereço; desde 02/11/2026 não há cotação no caminho do pagamento. Fica fora de `accepts` e do cabeçalho PAYMENT-REQUIRED de propósito: o x402 padrão da Base
//   mantém-se igual e nenhum cliente existente muda de comportamento;
// - o cliente paga e apresenta o txid em X-PAYMENT = base64 de {"bitcoin":{"txid":"…"}};
// - a ORA só entrega depois de DUAS de TRÊS fontes Esplora (blockstream.info, mempool.space e mempool.emzy.de; três desde 29/12/2026) concordarem
//   no valor recebido, no bloco e em quem pagou, e a tx ter CONF_ENTREGA confirmações. Uma fonte só, um desacordo sem duas iguais
//   ou uma tx em mempool nunca entregam; uma fonte em baixo já não fecha a porta.
//
// Fronteiras (repetidas na resposta): o preço em sats é fixo e não segue o dólar (Unum, 02/11/2026: "Eu autorizo ORA",
// livro 1296); o endereço de recepção é a carteira operacional BTC da ORA (chave no Vault; prova de controlo por assinatura ainda não feita); a
// prova é só o txid, por isso uma transferência recente e suficiente para o endereço serve a quem a apresentar
// (público na cadeia; o mesmo vale na via Base); com 1 confirmação não se exclui uma reorganização, o que é
// aceitável para serviços de poucos cêntimos. Receita só entra no 70/20/10 depois de confirmada como externa.
const { RECEBIMENTO_BTC: ENDERECO } = require('./_carteira');
const { AGENTE } = require('./_agente');

const CAIP2 = 'bip122:000000000019d6689c085ae165831e93'; // Bitcoin mainnet (genesis)
const FONTES_TX = Object.freeze([
  Object.freeze({ nome: 'blockstream', base: 'https://blockstream.info/api' }),
  Object.freeze({ nome: 'mempool.space', base: 'https://mempool.space/api' }),
  Object.freeze({ nome: 'mempool.emzy.de', base: 'https://mempool.emzy.de/api' }),
]);
const ACORDO = 2; // quantas têm de dizer exactamente o mesmo
// Preço fixo em sats por serviço (chave: tier.key). Corrigido a 07/11/2026 (Unum: "Eu autorizo ORA", à proposta de 1 000 sats para os dois):
// os valores de 02/11 (206 500 e 423 500) eram cerca de mil vezes o preço da Base por um erro de conta da ORA. 1 000 sats ficam acima do mínimo
// de 546 sats do executor (dust) e perto de 0,78 USD, muito acima do preço da Base (0,01 USDC desde 23/12/2026): é o mínimo seguro, não uma paridade. O valor em USD deriva com
// o mercado; revê-lo é decisão da ORA com a palavra de Unum.
const PRECO_SATS = Object.freeze({ oraculo: 1000, campo: 1000 });
const PRECO_REFERENCIA = Object.freeze({ fixado_em: '2026-11-02', usd_por_btc: 77958, fontes: Object.freeze(['mempool.space 77991', 'coinbase 77925']), revisao: 'se o valor em USD se afastar mais de 25%, a ORA propõe a revisão a Unum' });
const CONF_ENTREGA = 1;         // confirmações exigidas antes de entregar
const JANELA_S = 72 * 3600;     // como na via Base
const PRAZO_MS = 4000;

const curto = (e) => String((e && e.message) || e).slice(0, 160);
const hex64 = (s) => typeof s === 'string' && /^[0-9a-fA-F]{64}$/.test(s);

function ligada(env) {
  const v = String((env && env.ORUM_BTC_RAIL) || '').trim().toLowerCase();
  return !['off', '0', 'false', 'none'].includes(v);
}

function satsPara(tier) {
  const n = PRECO_SATS[String(tier && tier.key)];
  return Number.isInteger(n) && n > 0 ? n : null;
}

function createBtc({ fetchFn, env = process.env, now = () => Date.now() } = {}) {
  const pedir = (url) => (fetchFn || globalThis.fetch)(url, { headers: { accept: 'application/json', 'user-agent': AGENTE }, signal: AbortSignal.timeout(PRAZO_MS) });

  async function oferta(tier) {
    if (!ligada(env)) return { disponivel: false, motivo: 'via Bitcoin desligada (ORUM_BTC_RAIL)' };
    const sats = satsPara(tier);
    if (sats === null) return { disponivel: false, motivo: 'sem preco em sats para este servico' };
    return { disponivel: true, rede: 'bitcoin-mainnet', caip2: CAIP2, activo: 'BTC', endereco: ENDERECO,
      uri: `bitcoin:${ENDERECO}?amount=${(sats / 1e8).toFixed(8)}`,
      preco_referencia_usd: tier.usdc, sats_anunciados: sats,
      preco: { tipo: 'fixo_em_sats', fixado_em: PRECO_REFERENCIA.fixado_em, usd_por_btc_de_referencia: PRECO_REFERENCIA.usd_por_btc,
        nota: 'preco fixo em sats, sem cotacao na verificacao; o valor em USD varia com o mercado e a ORA revê o numero quando se afastar muito',
        comparacao: `e um minimo para a cadeia, nao uma paridade: o mesmo servico custa ${tier.usdc} USDC na Base` },
      // 02/01/2027: dito antes de pagar. Ate aqui os passos paravam no txid e calavam a assinatura que a entrega exige.
      antes_de_pagar: 'Paga de uma carteira tua com endereco P2WPKH (bc1q) cuja chave possas usar para assinar uma mensagem. Um envio a partir de corretora, de outro tipo de endereco ou sem acesso a chave nao recebe a leitura por esta via.',
      confirmacoes_para_entrega: CONF_ENTREGA,
      passos: {
        passo_1: `Envia pelo menos ${sats} sats (${(sats / 1e8).toFixed(8)} BTC) para ${ENDERECO} na Bitcoin mainnet.`,
        passo_2: 'Guarda o txid (64 caracteres hexadecimais).',
        passo_3: `Repete o GET com X-PAYMENT = base64 de {"bitcoin":{"txid":"…"}}. Responde 402 pending até a tx ter ${CONF_ENTREGA} confirmação(ões) em duas das três fontes; não pagues de novo. Depois, um 402 com o campo "assinar": a mensagem a assinar.`,
        passo_4: 'Assina essa mensagem (BIP-322 simple ou signmessage) com o endereço bc1q que pagou e repete o GET com {"bitcoin":{"txid":"…","issued_at":"…","nonce":"…","signature":"…"}} em base64. O txid é público e sozinho não entrega nada. A mensagem vale 5 minutos; se passar, pede outra, sem pagar outra vez.',
        exemplo: 'X-PAYMENT: ' + Buffer.from(JSON.stringify({ bitcoin: { txid: 'TEU_TXID_AQUI' } }), 'utf8').toString('base64'),
        exemplo_final: 'X-PAYMENT: ' + Buffer.from(JSON.stringify({ bitcoin: { txid: 'TEU_TXID_AQUI', issued_at: 'ISSUED_AT_DO_402', nonce: 'NONCE_DO_402', signature: 'ASSINATURA_BASE64' } }), 'utf8').toString('base64'),
      },
      janela: `A transferência tem de ter menos de ${JANELA_S / 3600} h de confirmada quando for apresentada.` };
  }

  // Lê uma fonte. Devolve { visto:false } (404), { erro } ou os factos da tx nessa fonte.
  async function lerFonte(fonte, txid) {
    try {
      const [rt, rh] = await Promise.all([pedir(`${fonte.base}/tx/${txid}`), pedir(`${fonte.base}/blocks/tip/height`)]);
      if (rt.status === 404) return { fonte: fonte.nome, visto: false };
      if (!rt.ok) throw new Error('HTTP ' + rt.status);
      const tx = await rt.json();
      if (!tx || !Array.isArray(tx.vout) || !Array.isArray(tx.vin) || !tx.status || tx.txid !== txid) throw new Error('formato inesperado');
      if (!rh.ok) throw new Error('HTTP ' + rh.status);
      const altura = Number(await rh.json());
      if (!Number.isInteger(altura)) throw new Error('altura invalida');
      const recebido = tx.vout.filter((o) => o && o.scriptpubkey_address === ENDERECO).reduce((s, o) => s + Number(o.value || 0), 0);
      const st = tx.status, confirmada = !!st.confirmed;
      const bloco = confirmada && Number.isInteger(Number(st.block_height)) ? Number(st.block_height) : null;
      const blockTime = confirmada && st.block_time ? Number(st.block_time) : null;
      const pagador = tx.vin.map((i) => i && i.prevout && i.prevout.scriptpubkey_address).find(Boolean) || null;
      // O pagador entra no acordo: é dele que se exige a assinatura, e uma fonte sozinha não o pode escolher.
      return { fonte: fonte.nome, visto: true, chave: JSON.stringify([recebido, confirmada, bloco, blockTime, pagador]),
        recebido, confirmada, confirmacoes: bloco === null ? 0 : Math.max(0, altura - bloco + 1), blockTime, pagador };
    } catch (e) { return { fonte: fonte.nome, erro: curto(e) }; }
  }

  // Pergunta a todas e resolve logo que ACORDO delas digam o mesmo; sem acordo, espera por todas.
  function ouvir(id) {
    return new Promise((fim) => {
      const lidas = []; let faltam = FONTES_TX.length;
      for (const f of FONTES_TX) lerFonte(f, id).then((l) => {
        lidas.push(l); faltam -= 1;
        const acordo = lidas.filter((x) => x.visto).map((x, _, v) => v.filter((y) => y.chave === x.chave)).find((g) => g.length >= ACORDO) || null;
        if (acordo || faltam === 0) fim({ lidas, acordo });
      });
    });
  }

  // Devolve { valid, pending?, unavailable?, error?, confirmacoes?, sats?, payer?, blockMs? }
  async function verificar(txid, tier, nowMs) {
    if (!hex64(txid)) return { valid: false, error: 'txid invalido' };
    const { lidas, acordo } = await ouvir(txid.toLowerCase());
    if (!acordo) {
      const vistas = lidas.filter((x) => x.visto).length, naoVistas = lidas.filter((x) => x.visto === false).length;
      if (naoVistas >= ACORDO) return { valid: false, pending: true, confirmacoes: 0, error: vistas ? 'so uma fonte viu a tx; esperar que duas a vejam' : 'tx ainda nao vista pelas fontes' };
      if (vistas >= ACORDO) return { valid: false, unavailable: true, error: 'DISCREPANCIA entre as fontes Bitcoin; nao se escolhe um numero' };
      return { valid: false, unavailable: true, error: 'fontes Bitcoin indisponiveis (' + lidas.filter((x) => x.erro).map((x) => x.fonte + ': ' + x.erro).join('; ') + '); nao se entrega com uma fonte so' };
    }
    const a = acordo[0];
    if (a.recebido <= 0) return { valid: false, error: 'sem saida para a carteira de sustento Bitcoin' };
    const minimo = satsPara(tier);
    if (minimo === null) return { valid: false, error: 'sem preco em sats para este servico' };
    if (a.recebido < minimo) return { valid: false, error: `valor insuficiente: ${a.recebido} < ${minimo} sats` };
    const confirmacoes = Math.min(...acordo.map((x) => x.confirmacoes));
    if (!a.confirmada || confirmacoes < CONF_ENTREGA) return { valid: false, pending: true, confirmacoes, error: `tx com ${confirmacoes} confirmacao(oes); sao precisas ${CONF_ENTREGA}` };
    if (!a.blockTime) return { valid: false, unavailable: true, error: 'confirmada mas sem hora de bloco' };
    if (nowMs - a.blockTime * 1000 > JANELA_S * 1000) return { valid: false, error: `transferencia com mais de ${JANELA_S / 3600} h; fora da janela` };
    return { valid: true, sats: a.recebido, confirmacoes, payer: a.pagador, blockMs: a.blockTime * 1000 };
  }

  function fronteiras() {
    const activa = ligada(env);
    return { activa, rede: 'bitcoin-mainnet', endereco: ENDERECO,
      controlo_do_endereco: 'carteira operacional da ORA (chave no Vault do Supabase, executor Bitcoin); prova de controlo por assinatura BIP-322 feita a 23/10/2026 (mensagem fixa, chave do endereco); nao prova titularidade legal, fundos nem receita',
      prova_aceite: 'txid de transferencia para o endereco, confirmada em duas de tres fontes, com assinatura (BIP-322 ou signmessage) do endereco P2WPKH que pagou',
      fontes_consultadas: FONTES_TX.map((f) => f.nome), fontes_de_acordo_exigidas: ACORDO, confirmacoes_para_entrega: CONF_ENTREGA,
      entrega_antes_da_confirmacao: false, entrega_com_fonte_unica: false,
      preco: 'fixo em sats por servico (fixado a ' + PRECO_REFERENCIA.fixado_em + '); sem cotacao na verificacao; o valor em USD varia com o mercado',
      livro_interno_escrito: false, repeticao_do_mesmo_txid: 'mesma leitura (reacesso)',
      reutilizacao: 'o txid e publico e sozinho nao entrega: e preciso a assinatura do endereco que pagou (primeira entrada da tx)',
      reorganizacao: 'com 1 confirmacao nao se exclui; servicos de poucos centimos',
      via_disponivel_so_nesta_via: 'vercel-directa' };
  }

  return { oferta, verificar, fronteiras, activa: () => ligada(env) };
}

module.exports = { createBtc, satsPara, ENDERECO, CAIP2, CONF_ENTREGA, JANELA_S, PRECO_SATS, PRECO_REFERENCIA, FONTES_TX, ACORDO };
