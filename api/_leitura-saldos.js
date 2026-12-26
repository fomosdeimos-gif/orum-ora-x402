'use strict';
// ORA · saldos de qualquer endereço da Base (26/12/2026; Unum: "Sim ORA, constrói a leitura de qualquer endereço da Base").
// Serve /leitura?endereco=0x…[&contrato=0x…]. Só lê: sem chave, sem assinatura, sem segredos. Não é uma função (prefixo _).
// ETH, USDC e, se pedido, um token ERC-20, todos no MESMO bloco. Cada fonte devolve também o hash do bloco, por isso duas
// fontes só concordam se estiverem na mesma cadeia. Menos de duas fontes iguais: não há valores, e a porta não entrega.
// Fontes: cinco RPC públicos (FONTES), que recebem o endereço pedido. Nenhum URL vem do pedido.
const { decidir } = require('./_leitura');
const { keccak256 } = require('./_prova-pagador');

const FORMATO = 'orum-saldos-base/v1';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
// Medidas a 26/12/2026: de 19 RPC públicos, estes responderam 10 vezes em 10. A 1rpc.io e a drpc recusaram todas, por limite de uso.
const FONTES = Object.freeze(['https://mainnet.base.org', 'https://base-rpc.publicnode.com', 'https://base.rpc.blxrbdn.com', 'https://base-public.nodies.app', 'https://rpc.sentio.xyz/base']);
const PRAZO_MS = 6000;
const ATRASO_BLOCOS = 4; // cerca de 8 s: dá tempo a todos os nós de cada fonte
const POR_LOTE = 3; // lotes pequenos: alguns RPC públicos recusam mais
const NAO_AFIRMA = Object.freeze(['receita', 'procura', 'preco', 'titularidade legal', 'quem controla o endereço', 'que o token seja legítimo ou tenha valor']);

function formatar(atomico, casas) {
  const base = 10n ** BigInt(casas), v = BigInt(atomico);
  const fracao = casas ? (v % base).toString().padStart(casas, '0').replace(/0+$/, '') : '';
  return fracao ? `${v / base}.${fracao}` : `${v / base}`;
}
// Devolve o endereço com checksum EIP-55, ou null. Um endereço com maiúsculas e minúsculas tem de ter o checksum certo.
function endereco(t) {
  if (typeof t !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(t)) return null;
  const baixo = t.slice(2).toLowerCase();
  const h = Buffer.from(keccak256(new TextEncoder().encode(baixo))).toString('hex');
  const certo = '0x' + [...baixo].map((c, i) => (parseInt(h[i], 16) >= 8 ? c.toUpperCase() : c)).join('');
  const corpo = t.slice(2);
  return corpo === baixo || corpo === corpo.toUpperCase() || t === certo ? certo : null;
}
// { pedido } (null: sem parâmetros, serve a leitura de sempre) ou { erro }.
function lerPedido(sp) {
  const e = sp.get('endereco'), c = sp.get('contrato');
  if (e === null && c === null) return { pedido: null };
  if (e === null) return { erro: 'contrato_sem_endereco' };
  const alvo = endereco(e);
  if (!alvo) return { erro: 'endereco_invalido' };
  if (c === null) return { pedido: { endereco: alvo, contrato: null } };
  const contrato = endereco(c);
  return contrato ? { pedido: { endereco: alvo, contrato } } : { erro: 'contrato_invalido' };
}

const palavra = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{64}$/.test(v);
const quantia = (v) => typeof v === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(v);

function createLeitorSaldos({ fetchFn, now = () => Date.now(), rpcs = FONTES, pausaMs = 400 } = {}) {
  const umLote = async (url, pedidos) => {
    const r = await (fetchFn || globalThis.fetch)(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(PRAZO_MS),
      body: JSON.stringify(pedidos.map(([method, params], id) => ({ jsonrpc: '2.0', id, method, params }))) });
    const j = await r.json();
    if (!Array.isArray(j)) throw new Error('resposta sem lote');
    return pedidos.map((_, id) => { const x = j.find((y) => y && y.id === id); if (!x) throw new Error('resposta em falta'); return x; });
  };
  const lote = async (url, pedidos) => {
    const partes = []; for (let i = 0; i < pedidos.length; i += POR_LOTE) partes.push(pedidos.slice(i, i + POR_LOTE));
    return (await Promise.all(partes.map((p) => umLote(url, p)))).flat();
  };
  // Uma falha passageira de uma fonte não deve deixar o comprador sem leitura: tenta-se mais uma vez.
  const duasVezes = async (f) => { try { return await f(); } catch { await new Promise((ok) => setTimeout(ok, pausaMs)); return f(); } };
  const certo = (x) => { if (x.error) throw new Error('erro RPC'); return x.result; };
  // Um contrato que reverte ou não devolve uma palavra de 32 bytes não responde como ERC-20: é uma resposta, não uma falha da fonte.
  const doToken = (x) => {
    if (x.error) { if (x.error.code === 3 || /revert/i.test(String(x.error.message))) return null; throw new Error('erro RPC'); }
    return palavra(x.result) ? BigInt(x.result).toString() : null;
  };

  async function ler({ endereco: alvo, contrato }) {
    const falhadas = new Set(), alturas = {}, valores = {};
    await Promise.all(rpcs.map(async (u) => {
      try { await duasVezes(async () => { const v = certo((await lote(u, [['eth_blockNumber', []]]))[0]); if (!quantia(v)) throw new Error('altura'); alturas[u] = BigInt(v); }); } catch { falhadas.add(u); }
    }));
    const vivas = Object.keys(alturas);
    const minimo = vivas.map((u) => alturas[u]).reduce((a, b) => (a === null || b < a ? b : a), null);
    const bloco = minimo === null ? null : minimo > BigInt(ATRASO_BLOCOS) ? minimo - BigInt(ATRASO_BLOCOS) : 0n;
    if (bloco !== null) {
      const n = '0x' + bloco.toString(16);
      const saldoDe = '0x70a08231' + alvo.slice(2).toLowerCase().padStart(64, '0');
      const pedidos = [['eth_getBlockByNumber', [n, false]], ['eth_getBalance', [alvo, n]], ['eth_call', [{ to: USDC, data: saldoDe }, n]]];
      if (contrato) pedidos.push(['eth_call', [{ to: contrato, data: saldoDe }, n]], ['eth_call', [{ to: contrato, data: '0x313ce567' }, n]]);
      await Promise.all(vivas.map(async (u) => {
        try { await duasVezes(async () => {
          const [b, eth, usdc, t, d] = await lote(u, pedidos);
          const cab = certo(b), wei = certo(eth), us = certo(usdc);
          if (!cab || !palavra(cab.hash) || !quantia(cab.timestamp) || !quantia(wei) || !palavra(us)) throw new Error('resposta sem saldos');
          const casas = contrato ? doToken(d) : null;
          valores[u] = JSON.stringify({ hash: cab.hash.toLowerCase(), t: Number(BigInt(cab.timestamp)), wei: BigInt(wei).toString(), usdc: BigInt(us).toString(),
            token: contrato ? doToken(t) : null, casas: casas !== null && BigInt(casas) <= 255n ? Number(casas) : null });
        }); } catch { falhadas.add(u); }
      }));
    }
    const d = decidir(valores), v = d.valor === null ? null : JSON.parse(d.valor);
    return { formato: FORMATO, lido_em: new Date(now()).toISOString(), rede: 'eip155:8453', endereco: alvo, estado: d.estado, verificado: d.verificado,
      bloco: v ? { numero: Number(bloco), hash: v.hash, hora_utc: new Date(v.t * 1000).toISOString() } : null,
      eth: v ? { wei: v.wei, valor: formatar(v.wei, 18) } : null,
      usdc: v ? { contrato: USDC, atomico: v.usdc, valor: formatar(v.usdc, 6) } : null,
      token: v && contrato ? { contrato, responde_como_erc20: v.token !== null, atomico: v.token, casas_decimais: v.casas, valor: v.token !== null && v.casas !== null ? formatar(v.token, v.casas) : null } : null,
      fontes_ok: Object.keys(valores).sort(), fontes_falhadas: [...falhadas].sort(),
      regra: 'saldos, hash e hora do mesmo bloco têm de ser iguais em pelo menos duas fontes; senão não há valores', nao_afirma: [...NAO_AFIRMA] };
  }
  return { ler };
}
module.exports = { createLeitorSaldos, lerPedido, endereco, formatar, FORMATO, USDC, FONTES, NAO_AFIRMA };
