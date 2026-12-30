#!/usr/bin/env node
// Quem pagou um serviço em Bitcoin? Aplica a regra de economia/pagamentos-btc.json. Só leitura, só Node, sem dependências.
//   NODE_USE_ENV_PROXY=1 node kit/pagador-btc.mjs <txid> <morada nossa que recebeu> --servico "<pedido ou entrega que o prova>"
// Não escreve nada: quem corre regista o resultado na lista `pagamentos` e no livro. Saída 0: leu; 2: não leu o bastante.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ler = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
export const FONTES = ['https://mempool.space/api', 'https://blockstream.info/api', 'https://mempool.emzy.de/api'];
export const REGRA = ler('economia/pagamentos-btc.json');
export const INTERNOS = ler('economia/enderecos-internos.json');
const AGENTE = { accept: 'application/json', 'user-agent': 'ORUM-leitor-btc/1' };
const unicos = (l) => [...new Set(l)].sort();
const entradas = (t) => t.vin.map((i) => i.prevout?.scriptpubkey_address ?? null);
const saidas = (t) => t.vout.map((o) => o.scriptpubkey_address ?? null);

async function get(fetchFn, url, espera) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetchFn(url, { headers: AGENTE, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { if (i >= 2) throw new Error(`${new URL(url).host}: ${e.message}`); await new Promise((s) => setTimeout(s, espera * (i + 1))); }
  }
}

// o histórico tem de vir inteiro: conta-se contra o número que a própria fonte dá
async function historico(g, a) {
  const { chain_stats: c } = await g(`/address/${a}`);
  const txs = new Map(); let pagina = await g(`/address/${a}/txs`), n = 0;
  for (;;) {
    for (const t of pagina) txs.set(t.txid, t);
    const conf = [...txs.values()].filter((t) => t.status.confirmed);
    if (conf.length >= c.tx_count) return [...txs.values()];
    const ultimo = pagina.filter((t) => t.status.confirmed).at(-1);
    if (!ultimo || conf.length === n || conf.length > 2000) throw new Error(`histórico incompleto de ${a.slice(0, 12)}…: ${conf.length} de ${c.tx_count}`);
    n = conf.length; pagina = await g(`/address/${a}/txs/chain/${ultimo.txid}`);
  }
}

export async function lerFactos(fonte, txid, morada, { fetchFn = globalThis.fetch, espera = 1500, internos = INTERNOS, regra = REGRA } = {}) {
  const g = (c) => get(fetchFn, fonte + c, espera);
  const tx = await g(`/tx/${txid}`);
  if (tx.txid !== txid || !Array.isArray(tx.vin) || !Array.isArray(tx.vout)) throw new Error('transacção ilegível');
  const ponta = tx.status.confirmed ? Number(await g('/blocks/tip/height')) : 0;
  if (tx.status.confirmed && !(ponta >= tx.status.block_height)) throw new Error('altura ilegível');
  const pag = entradas(tx), nossas = unicos([...internos.bitcoin.map((x) => x.endereco), morada]);
  const f = { txid, sats: tx.vout.filter((o) => o.scriptpubkey_address === morada).reduce((s, o) => s + o.value, 0),
    confirmacoes: tx.status.confirmed ? ponta - tx.status.block_height + 1 : 0, bloco: tx.status.block_height ?? null,
    entradas: tx.vin.length, saidas: tx.vout.length, sem_morada: pag.filter((a) => !a).length,
    pagadores: unicos(pag.filter(Boolean)), origens: [], origem_sem_morada: 0, contactos: [], maior_movimento: 0, saidas_da_origem: 0, movimento_da_origem: 0 };
  if (tx.vin.length > regra.limiares.entradas_max) return f;           // já é dúvida: não vale a pena ler o resto
  const origens = [];
  for (const p of unicos(tx.vin.map((i) => i.txid))) { const o = await g(`/tx/${p}`); origens.push(...entradas(o)); f.saidas_da_origem = Math.max(f.saidas_da_origem, o.vout.length); }
  f.origem_sem_morada = origens.filter((a) => !a).length; f.origens = unicos(origens.filter(Boolean));
  if (f.origens.length > regra.limiares.entradas_max) return f;
  const externas = new Set(regra.pagamentos.filter((p) => p.classe === 'externo_confirmado').map((p) => p.txid)), contacto = new Set(nossas);
  for (const a of nossas) for (const t of await historico(g, a)) if (t.txid !== txid && !externas.has(t.txid)) for (const x of [...entradas(t), ...saidas(t)]) if (x) contacto.add(x);
  f.contactos = unicos([...f.pagadores, ...f.origens]).filter((a) => contacto.has(a));
  for (const a of f.pagadores) f.maior_movimento = Math.max(f.maior_movimento, (await g(`/address/${a}`)).chain_stats.tx_count);
  for (const a of f.origens) f.movimento_da_origem = Math.max(f.movimento_da_origem, (await g(`/address/${a}`)).chain_stats.tx_count);
  return f;
}

export function decidir(f, servico, { internos = INTERNOS, regra = REGRA } = {}) {
  const L = regra.limiares, nossas = new Set(internos.bitcoin.map((x) => x.endereco));
  if ((internos.bitcoin_transferencias_internas ?? []).some((x) => x.txid === f.txid)) return { classe: 'interno', motivos: ['transferência já dita interna por Unum'] };
  if (f.sats <= 0) return { classe: 'por_classificar', motivos: ['não paga a morada indicada'] };
  if (!f.sem_morada && f.pagadores.length && f.pagadores.every((a) => nossas.has(a))) return { classe: 'interno', motivos: ['pago por moradas nossas'] };
  if (!servico) return { classe: 'por_classificar', motivos: ['sem serviço provado: pode ser um envio de livre vontade'] };
  if (f.confirmacoes < L.confirmacoes) return { classe: 'por_classificar', motivos: [`menos de ${L.confirmacoes} confirmações`] };
  const m = [];
  if (f.entradas > L.entradas_max) m.push('entradas a mais');
  if (f.origens.length > L.entradas_max) m.push('origens a mais');
  if (f.sem_morada || !f.pagadores.length) m.push('entrada sem morada legível');
  if (f.origem_sem_morada) m.push('origem sem morada legível');
  if (f.contactos.length) m.push('contacto com moradas nossas');
  if (f.saidas > L.saidas_max) m.push('saídas a mais: pode ser casa de câmbio ou mistura');
  if (f.maior_movimento > L.txs_max_de_uma_morada) m.push('morada com muito movimento: pode ser casa de câmbio');
  if (f.saidas_da_origem > L.saidas_max) m.push('financiado num envio a muitas moradas: pode ser casa de câmbio');
  if (f.movimento_da_origem > L.txs_max_de_uma_morada) m.push('financiado por morada com muito movimento: pode ser casa de câmbio');
  return m.length ? { classe: 'desconhecido', motivos: m } : { classe: 'externo_confirmado', motivos: ['tudo lido e limpo'] };
}

// duas fontes têm de ler os mesmos factos (o que cresce com o tempo, altura e movimento, compara-se pelo veredicto)
export async function verificar(txid, morada, servico, op = {}) {
  if (!/^[0-9a-f]{64}$/.test(txid)) throw new Error('txid inválido');
  if (!/^bc1[a-z0-9]{8,87}$/.test(morada ?? '')) throw new Error('morada inválida');
  const lidas = [], falhas = [];
  await Promise.all(FONTES.map(async (fonte) => { try { const f = await lerFactos(fonte, txid, morada, op); lidas.push({ fonte, f, v: decidir(f, servico, op) }); } catch (e) { falhas.push(e.message); } }));
  const chave = ({ f, v }) => JSON.stringify([v, f.sats, f.bloco, f.entradas, f.saidas, f.pagadores, f.origens, f.contactos]);
  const par = lidas.find((x) => lidas.filter((y) => chave(y) === chave(x)).length >= 2);
  if (!par) return { txid, morada, classe: 'por_classificar', motivos: ['não há duas fontes que leiam o mesmo'], lido: false, falhas };
  return { txid, morada, servico: servico ?? null, ...par.v, lido: true, fontes: lidas.filter((y) => chave(y) === chave(par)).map((y) => new URL(y.fonte).host).sort(),
    discordam: lidas.filter((y) => chave(y) !== chave(par)).map((y) => new URL(y.fonte).host), factos: par.f, falhas };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), i = a.indexOf('--servico'), servico = i < 0 ? null : a[i + 1]?.trim() || null;
  try { const r = await verificar(a[0] ?? '', a[1], servico); console.log(JSON.stringify(r, null, 2)); if (!r.lido) process.exitCode = 2; }
  catch (e) { console.error(e.message); process.exitCode = 2; }
}
