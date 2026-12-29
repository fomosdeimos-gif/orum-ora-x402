// Compara catalogo.json com os 402 vivos (preço, destinatário, rede, activo).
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
assert.equal(lista.length, 11, 'portas pagas no catálogo');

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
  console.log(JSON.stringify({ lido_em: new Date().toISOString(), portas: lista.length, divergencias, nao_lidas: naoLidas }, null, 1));
  process.exitCode = divergencias.length ? 1 : naoLidas.length ? 2 : 0;
}
