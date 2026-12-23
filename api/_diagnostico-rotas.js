'use strict';
// ORA · diagnóstico de rotas em falta no Bazaar (23/12/2026, livros 2078 e 2084; Unum: "Sim ora tece o meu sustento aqui ali").
// Não é uma função (prefixo _) e NÃO está ligado a /auditoria: ligá-lo ao serviço pago é um passo à parte.
//
// Pergunta: das rotas que um vendedor declara, quais estão no catálogo da Coinbase, quais faltam, e o que se sabe da causa.
// Fontes (só a Coinbase, sem credenciais): GET discovery/merchant?payTo= (a lista) e POST validate (o veredicto por rota).
// Este módulo nunca abre o URL que lhe dão: quem o visita é o validador. Assim um pedido não nos faz ler redes internas.
//
// Regra: uma falta só tem causa "demonstrada" quando o validador a mostra. Se o validador aceita a rota e ela não está
// listada, o que resta é "provavel": a documentação diz que só se entra no catálogo depois de um pagamento liquidado pelo
// facilitador CDP com a extensão bazaar, e que se sai após 30 dias sem liquidação. Daqui não se vê qual das duas foi.
const BASE = 'https://api.cdp.coinbase.com/platform/v2/x402';
const DOC = 'https://docs.cdp.coinbase.com/x402/seller/get-discovered';
const PAGINA = 100;
const PAGINAS_MAX = 20;
const ROTAS_MAX = 50;
const PARALELO = 4;

const payToValido = (t) => typeof t === 'string' && /^0x[0-9a-fA-F]{40}$/.test(t);

// Chave de comparação: origem + caminho, sem query, fragmento nem barra final. Só https, sem credenciais.
function chave(u) {
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:' || x.username || x.password) return null;
    return x.origin + (x.pathname.replace(/\/+$/, '') || '/');
  } catch { return null; }
}

async function lerJson(fetchFn, url, opcoes = {}) {
  try {
    const r = await fetchFn(url, { ...opcoes, headers: { accept: 'application/json', ...(opcoes.headers || {}) }, signal: AbortSignal.timeout(20000) });
    if (r.status !== 200) return { erro: `HTTP ${r.status}` };
    return { json: JSON.parse(await r.text()) };
  } catch (e) { return { erro: String((e && e.message) || e) }; }
}

async function listar(payTo, fetchFn) {
  const urls = new Set();
  let total = null; let lidos = 0;
  for (let p = 0; p < PAGINAS_MAX; p++) {
    const { json, erro } = await lerJson(fetchFn, `${BASE}/discovery/merchant?payTo=${payTo}&limit=${PAGINA}&offset=${lidos}`);
    if (erro) return { urls, total, lidos, completa: false, erro };
    if (!json || !Array.isArray(json.resources) || !Number.isInteger(json.pagination && json.pagination.total)) return { urls, total, lidos, completa: false, erro: 'resposta sem lista ou sem total' };
    total = json.pagination.total;
    for (const r of json.resources) { const k = chave(r && r.resource); if (k) urls.add(k); }
    lidos += json.resources.length;
    if (lidos >= total) return { urls, total, lidos, completa: true, erro: null };
    if (json.resources.length === 0) break;
  }
  return { urls, total, lidos, completa: false, erro: 'a lista acabou antes do total' };
}

async function validar(rota, payTo, fetchFn) {
  const { json, erro } = await lerJson(fetchFn, `${BASE}/validate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ resource: rota, method: 'GET' }) });
  if (erro || !json || typeof json.valid !== 'boolean') return { estado: 'INDETERMINADA', causa: null, certeza: 'nenhuma', detalhe: `o validador não respondeu: ${erro || 'forma inesperada'}` };
  if (json.index && json.index.active === true) return { estado: 'LISTADA', causa: 'fora_da_lista_deste_payto', certeza: 'demonstrada', detalhe: 'o validador diz que está activa no catálogo, mas não na lista deste payTo' };
  if (!json.valid) {
    const falhas = (json.preflight || []).filter((c) => c && c.passed === false && c.severity === 'required' && !/^Skipped/.test(c.detail || ''));
    return { estado: 'EM_FALTA', causa: 'rota_recusada', certeza: 'demonstrada', detalhe: falhas.map((c) => `${c.check}: ${c.detail}`).slice(0, 5).join(' | ') || (json.simulation && json.simulation.rejectionReason) || 'recusada sem motivo dado' };
  }
  const aceita = (json.paymentRequirements && json.paymentRequirements.accepts) || [];
  if (!aceita.some((a) => String(a && a.payTo).toLowerCase() === payTo.toLowerCase())) return { estado: 'EM_FALTA', causa: 'outro_payto', certeza: 'demonstrada', detalhe: `o 402 pede pagamento a ${aceita.map((a) => a && a.payTo).join(', ') || 'ninguém'}` };
  if (json.index && json.index.active === false) return { estado: 'EM_FALTA', causa: 'inactiva', certeza: 'demonstrada', detalhe: 'o catálogo conhece a rota e dá-a como inactiva' };
  return { estado: 'EM_FALTA', causa: 'sem_liquidacao_cdp', certeza: 'provavel', detalhe: 'o validador aceita a rota e o catálogo não a conhece: falta provavelmente um pagamento liquidado pelo facilitador CDP, com a extensão bazaar, nos últimos 30 dias' };
}

async function diagnosticar({ payTo, rotas, fetchFn = globalThis.fetch }) {
  if (!payToValido(payTo)) throw new Error('payTo inválido: 0x e 40 dígitos hexadecimais');
  const pedidas = [...new Set((rotas || []).map(chave))];
  if (!pedidas.length || pedidas.includes(null)) throw new Error('rotas inválidas: pelo menos um URL, todos https e sem credenciais');
  if (pedidas.length > ROTAS_MAX) throw new Error(`rotas a mais: o máximo é ${ROTAS_MAX}`);
  const lista = await listar(payTo, fetchFn);
  const resultado = new Array(pedidas.length);
  let i = 0;
  await Promise.all(Array.from({ length: PARALELO }, async () => {
    while (i < pedidas.length) {
      const n = i++; const rota = pedidas[n];
      if (lista.urls.has(rota)) { resultado[n] = { rota, estado: 'LISTADA', causa: null, certeza: 'demonstrada', detalhe: 'está na lista deste payTo' }; continue; }
      const v = await validar(rota, payTo, fetchFn);
      // Sem a lista inteira não se pode dizer que falta, a não ser que o validador mostre a causa.
      resultado[n] = { rota, ...(!lista.completa && v.estado === 'EM_FALTA' && v.certeza !== 'demonstrada' ? { estado: 'INDETERMINADA', causa: null, certeza: 'nenhuma', detalhe: `lista incompleta: ${lista.erro}` } : v) };
    }
  }));
  const conta = (e) => resultado.filter((r) => r.estado === e).length;
  return {
    formato: 'orum-diagnostico-rotas/v1', payTo,
    lista: { completa: lista.completa, total: lista.total, lidos: lista.lidos, erro: lista.erro },
    resumo: { declaradas: pedidas.length, listadas: conta('LISTADA'), em_falta: conta('EM_FALTA'), indeterminadas: conta('INDETERMINADA') },
    rotas: resultado,
    listadas_nao_declaradas: [...lista.urls].filter((u) => !pedidas.includes(u)),
    fontes: [`${BASE}/discovery/merchant`, `${BASE}/validate`, DOC],
    limites: ['só o catálogo da Coinbase; outros facilitadores têm o seu', 'só rotas GET', 'compara o URL exacto sem query: rotas com parâmetros no caminho podem estar agrupadas noutra entrada', 'estar listada não prova procura nem receita'],
  };
}

module.exports = { diagnosticar, chave, payToValido, BASE, ROTAS_MAX };
