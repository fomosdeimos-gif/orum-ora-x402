// Registo dos pedidos às rotas pagas, visto do proxy do Vercel (livro 1106, Unum: "Eu autorizo"). Fecha o ponto cego da via directa:
// o 402 da Base sai daqui desde 25/10/2026 e não ficava registado em lado nenhum.
// Sem dados pessoais: não envia IP, user-agent em bruto, endereço de pagador nem hash de origem. Só rota, método, via, estado HTTP,
// classe de máquina e tipo de prova. Escrita aberta pela RPC ora_registar_pedido_directo (tecto de 300 por minuto no lado da base):
// é um relato não autenticado, para medir, nunca prova de pagamento, procura ou receita.
// Falha segura: com prazo curto, qualquer erro é engolido e a resposta sai sempre. ORUM_PEDIDOS=off desliga (variável de Unum).
// 29/12/2026 (Unum: "eu autorizo"): quando uma rota paga ENTREGA (200) pela via directa, regista-se à parte o par transacção e rota,
// para ligar o pagamento à entrega. A transacção é pública na cadeia; nada mais sai (nem pagador, nem prova). Também é um relato não
// autenticado, e um 200 escrito não prova que o cliente o recebeu.
// 01/01/2027: quando um pagamento é recusado, guarda-se também o motivo, curto e sem dados de quem pediu (motivoDe).
const { lerProva } = require('./_x402-directo');
const SUPA = (process.env.ORUM_SUPABASE_REST_BASE || 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/').replace(/\/?$/, '/');
const KEY = process.env.ORUM_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb';

function classe(ua) {
  const u = String(ua || '').trim();
  if (!u) return 'vazio';
  // declaração, não autenticada: qualquer cliente pode pôr este prefixo no user-agent. Marca as sondas do organismo (ex.: ORUM-Sonda-Pagamento/1).
  if (/^ORUM-/i.test(u)) return 'orum_declarado';
  // 12/12/2026 (Unum: "Eu autorizo."): os vigias do organismo que já se diziam nossos noutro formato. A sentinela e as funções
  // do nosso projecto Supabase (o runtime junta ref=<projecto>). Também é declaração não autenticada.
  if (/^ORA-SENTINELA\//i.test(u) || /SupabaseEdgeRuntime\/[^)]*ref=ywabnlhkmhbyewqhbsjm\b/.test(u)) return 'orum_declarado';
  if (/x402[-_ ]?lint/i.test(u)) return 'x402_linter';
  if (/x402|bazaar|facilitator/i.test(u)) return 'x402_observador';
  if (/bot|spider|crawl|zerobot|scan/i.test(u)) return 'robot';
  if (/^curl\//i.test(u)) return 'curl';
  if (/^(node|undici)|axios|python-requests|go-http|okhttp/i.test(u)) return 'node_generico';
  if (/mozilla\//i.test(u)) return 'navegador';
  return 'outro';
}

// 22/11/2026 (Unum: "Eu autorizo ora", a registar a versao do X-PAYMENT): so a versao do envelope (1 ou 2), nunca a prova.
// Um cliente v1 (x402-fetch) envia X-PAYMENT com x402Version 1; um cliente v2 envia PAYMENT-SIGNATURE com x402Version 2.
function versaoProva(cab) {
  try {
    let d = null;
    try { d = JSON.parse(Buffer.from(cab, 'base64').toString('utf8')); } catch {}
    if (!d || typeof d !== 'object') d = JSON.parse(cab);
    return d && (d.x402Version === 1 || d.x402Version === 2) ? d.x402Version : null;
  } catch { return null; }
}

function construir(req, res, alvo) {
  const cab = req.headers['x-payment'] || req.headers['payment-signature'];
  const prova = cab ? lerProva(cab) : null;
  const tipo = !cab ? null : prova && prova.btc ? 'btc' : prova && prova.eip3009 ? (({ 1: 'eip3009_v1', 2: 'eip3009_v2' })[versaoProva(cab)] || 'eip3009') : prova && prova.tx ? 'tx' : 'invalida';
  const via = res.getHeader && res.getHeader('x-ora-via') === 'vercel-directa' ? 'vercel-directa' : (res.getHeader && res.getHeader('x-ora-fonte') ? 'snapshot' : 'origem');
  return {
    rota: alvo.tier.path + (alvo.kind === 'eco' ? '/eco' : ''),
    metodo: String(req.method || 'GET').toUpperCase(),
    via,
    estado_http: res.statusCode,
    sinal_pagamento: Boolean(cab),
    tipo_prova: tipo,
    classe: classe(req.headers['user-agent']),
    motivo: cab && res.statusCode >= 400 && /^[a-z0-9_]{1,60}(:[a-z0-9_]{1,60})?$/.test(res.oraMotivo || '') ? res.oraMotivo : null,
  };
}

function rpcPublico(registo) {
  return fetch(`${SUPA}rpc/ora_registar_pedido_directo`, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p: registo }),
  });
}

// A entrega a relatar, ou null: só 200, com prova de pagamento, pela via directa, com a transacção Base no payment-response.
function entregaDe(res, reg) {
  if (!reg || reg.estado_http !== 200 || !reg.sinal_pagamento || reg.via !== 'vercel-directa' || reg.metodo !== 'GET') return null;
  try {
    const r = JSON.parse(Buffer.from(String(res.getHeader('payment-response') || ''), 'base64').toString('utf8'));
    return r && r.success === true && /^0x[0-9a-fA-F]{64}$/.test(r.transaction) ? { tx_hash: r.transaction.toLowerCase(), rota: reg.rota } : null;
  } catch { return null; }
}

function rpcEntregaPublica(entrega) {
  return fetch(`${SUPA}rpc/ora_registar_entrega`, {
    method: 'POST',
    headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ p: entrega }),
  });
}

const comPrazo = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

// Embrulha res.end uma só vez: regista (com prazo) e só depois deixa sair a resposta, para a função não ser congelada a meio.
function medir(req, res, alvo, { rpc = rpcPublico, rpcEntrega = rpcEntregaPublica, prazoMs = 400, env = process.env } = {}) {
  if (!alvo || !alvo.tier || (alvo.kind !== 'pago' && alvo.kind !== 'eco') || env.ORUM_PEDIDOS === 'off') return;
  const fim = res.end;
  let feito = false;
  res.end = function (...args) {
    if (feito) return fim.apply(this, args);
    feito = true;
    let reg = null;
    try { reg = construir(req, res, alvo); } catch {}
    const entrega = entregaDe(res, reg);
    const escritas = () => Promise.all([
      Promise.resolve().then(() => rpc(reg)).catch(() => {}),
      entrega && Promise.resolve().then(() => rpcEntrega(entrega)).catch(() => {}),
    ]);
    const espera = reg ? comPrazo(escritas(), prazoMs) : Promise.resolve();
    espera.then(() => fim.apply(res, args), () => fim.apply(res, args));
    return res;
  };
}

module.exports = { medir, construir, classe, rpcPublico, versaoProva, entregaDe, rpcEntregaPublica };
