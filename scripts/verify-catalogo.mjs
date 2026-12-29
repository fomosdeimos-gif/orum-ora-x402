// Compara catalogo.json com os 402 vivos (preço, destinatário, rede, activo) e com a oferta da porta Bitcoin (sats).
// Sem --vivo: só prova, com estragos propositados, que a comparação apanha divergências.
// Com --vivo: lê produção. Sai 1 se divergir, 2 se alguma porta não foi lida (não verificado).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const catalogo = JSON.parse(readFileSync(new URL('../catalogo.json', import.meta.url), 'utf8'));
const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
export const portas = (c) => [...c.usar_arte, ...c.ler, ...c.outras_leituras_internas];

export function comparar(porta, aceita) {
  const erros = [];
  const a = (aceita || []).find((x) => x.scheme === 'exact' && x.network === 'eip155:8453');
  if (!a) return ['sem oferta exact na Base'];
  const atomos = String(Math.round(porta.usdc * 1e6));
  if (String(a.amount) !== atomos) erros.push(`preço: catálogo ${atomos}, 402 ${a.amount}`);
  if (String(a.payTo).toLowerCase() !== porta.payTo.toLowerCase()) erros.push(`payTo: catálogo ${porta.payTo}, 402 ${a.payTo}`);
  if (String(a.asset).toLowerCase() !== USDC) erros.push(`activo: 402 ${a.asset}`);
  return erros;
}

// Prova offline: cada mentira tem de ser apanhada.
const lista = portas(catalogo);
const honesto = (p) => [{ scheme: 'exact', network: 'eip155:8453', amount: String(Math.round(p.usdc * 1e6)), payTo: p.payTo, asset: USDC }];
let mentiras = 0;
for (const p of lista) {
  assert.deepEqual(comparar(p, honesto(p)), [], p.url);
  for (const estrago of [{ amount: '1' }, { payTo: '0x' + '0'.repeat(40) }, { asset: '0x' + '1'.repeat(40) }, { network: 'eip155:1' }]) {
    assert.ok(comparar(p, [{ ...honesto(p)[0], ...estrago }]).length, `estrago não apanhado em ${p.url}`);
    mentiras++;
  }
  assert.ok(comparar(p, []).length); mentiras++;
}
assert.equal(lista.length, 12, 'portas pagas no catálogo');

// Porta Bitcoin das licenças: não responde 402; os preços em sats vêm do GET gratuito (e, sem rede, do código que a serve).
const btc = catalogo.usar_arte_em_bitcoin;
export function compararBtc(c, oferta) {
  const erros = [];
  if (oferta?.schema !== 'orum-porta-btc/v1') return ['sem oferta orum-porta-btc/v1'];
  if (oferta.rede !== c.rede) erros.push(`rede: catálogo ${c.rede}, porta ${oferta.rede}`);
  const nomes = new Set([...Object.keys(c.sats), ...Object.keys(oferta.precos_sats ?? {})]);
  for (const k of nomes) if (c.sats[k] !== oferta.precos_sats?.[k]) erros.push(`sats de ${k}: catálogo ${c.sats[k]}, porta ${oferta.precos_sats?.[k]}`);
  for (const [k, passo] of [['pedir', 'passo_1'], ['receber', 'passo_3']]) {
    const dito = `${oferta.passos?.[passo]?.metodo} ${oferta.passos?.[passo]?.url}`;
    if (c[k] !== dito) erros.push(`${k}: catálogo ${c[k]}, porta ${dito}`);
  }
  return erros;
}
const fonte = readFileSync(new URL('../supabase/functions/ora-licenca/porta-btc.ts', import.meta.url), 'utf8');
const sats = Object.fromEntries([...fonte.match(/export const SATS[^{]*\{([^}]*)\}/)[1].matchAll(/(\w+): (\d+)/g)].map((m) => [m[1], Number(m[2])]));
const BASE_BTC = 'https://ora-x402-gateway.vercel.app/licenca/bitcoin';
const ofertaBtc = () => ({ schema: 'orum-porta-btc/v1', rede: 'bitcoin-mainnet', precos_sats: { ...sats },
  passos: { passo_1: { metodo: 'POST', url: `${BASE_BTC}/pedir` }, passo_3: { metodo: 'POST', url: `${BASE_BTC}/estado` } } });
assert.equal(btc.url, BASE_BTC);
assert.deepEqual(compararBtc(btc, ofertaBtc()), [], 'porta Bitcoin igual ao código');
assert.deepEqual(Object.keys(btc.sats).sort(), catalogo.usar_arte.map((l) => l.url.split('/').pop()).sort(), 'as mesmas licenças nas duas moedas');
assert.ok(!/bc1[a-z0-9]{20,}/.test(JSON.stringify(btc)), 'o catálogo não pode trazer uma morada: cada pedido tem a sua');
for (const estragar of [
  (o) => { o.precos_sats.consulta = 1; }, (o) => { delete o.precos_sats.treino; }, (o) => { o.precos_sats.nova = 5; },
  (o) => { o.rede = 'bitcoin-testnet'; }, (o) => { o.schema = 'outro'; }, (o) => { o.passos.passo_1.url = 'https://exemplo.invalid/pedir'; },
  (o) => { o.passos.passo_3.metodo = 'GET'; },
]) {
  const o = ofertaBtc(); estragar(o);
  assert.ok(compararBtc(btc, o).length, 'estrago não apanhado na porta Bitcoin'); mentiras++;
}

if (!process.argv.includes('--vivo')) {
  console.log(JSON.stringify({ verified: true, casos_de_mentira: mentiras, producao: 'nao lida (usar --vivo)' }));
} else {
  const divergencias = [], naoLidas = [];
  for (const p of lista) {
    try {
      const r = await fetch(p.url, {
        headers: { 'User-Agent': 'ORUM-verifica-catalogo/1' },
        signal: AbortSignal.timeout(20000),
      });
      if (r.status !== 402) { naoLidas.push(`${p.url}: HTTP ${r.status}`); continue; }
      const corpo = await r.json();
      for (const e of comparar(p, (corpo.x402_v2 ?? corpo).accepts)) divergencias.push(`${p.url}: ${e}`);
    } catch (e) { naoLidas.push(`${p.url}: ${e.message}`); }
  }
  try {
    const r = await fetch(btc.url, { headers: { 'User-Agent': 'ORUM-verifica-catalogo/1' }, signal: AbortSignal.timeout(20000) });
    if (r.status !== 200) naoLidas.push(`${btc.url}: HTTP ${r.status}`);
    else for (const e of compararBtc(btc, await r.json())) divergencias.push(`${btc.url}: ${e}`);
  } catch (e) { naoLidas.push(`${btc.url}: ${e.message}`); }
  console.log(JSON.stringify({ lido_em: new Date().toISOString(), portas: lista.length + 1, divergencias, nao_lidas: naoLidas }, null, 1));
  process.exitCode = divergencias.length ? 1 : naoLidas.length ? 2 : 0;
}
