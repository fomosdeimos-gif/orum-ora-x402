// Regresso dos pagadores (29/12/2026, Unum: "Eu autorizo"). Só Node, sem a ORA, sem segredos, só leitura.
// Uso: node kit/regresso.mjs        (atrás de um proxy: NODE_USE_ENV_PROXY=1)
// Diz por pagador: "voltou", "nao_voltou" ou "nao_lido". "nao_voltou" só com duas fontes que cobrem o intervalo
// inteiro e vêem o primeiro pagamento (controlo). Uma leitura que falha nunca vira "nao_voltou".
// Saída: 0 tudo lido; 2 algum por ler.
import fs from 'node:fs';

const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export const FONTES = Object.freeze([
  { url: 'https://base-rpc.publicnode.com', fatia: 50000 },
  { url: 'https://base.public.blockpi.network/v1/rpc/public', fatia: 5000 },
  { url: 'https://mainnet.base.org', fatia: 10000 },
  { url: 'https://base.gateway.tenderly.co', fatia: 50000 },
]);
const MARGEM = 30; // blocos abaixo da cabeça: o que ainda pode mudar não conta
const baixo = (s) => String(s || '').toLowerCase();
const hx = (n) => '0x' + n.toString(16);
const pad = (a) => '0x' + baixo(a).slice(2).padStart(64, '0');

export async function lerRegresso({ registo, fetchFn = globalThis.fetch, agora = Date.now(), fontes = FONTES, pausaMs = 1500, avisar = () => {} }) {
  const ativo = baixo(registo.ativo);
  const destinos = registo.destinos.map(baixo);
  const prazo = Math.floor(Date.parse(registo.prazo_utc) / 1000);
  const rpc = async (url, method, params) => {
    let erro;
    for (let t = 0; t < 3; t++) {
      if (t) await new Promise((ok) => setTimeout(ok, pausaMs * t));
      try {
        const r = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(20000) });
        const j = await r.json();
        if (j.error) throw new Error(String(j.error.message || j.error.code));
        if (j.result === undefined || j.result === null) throw new Error('sem resultado');
        return j.result;
      } catch (e) { erro = e; }
    }
    throw new Error(new URL(url).host + ': ' + String(erro.message || erro).slice(0, 120));
  };
  const qualquer = async (method, params) => {
    const erros = [];
    for (const f of fontes) {
      try { return { valor: await rpc(f.url, method, params), url: f.url }; } catch (e) { erros.push(e.message); }
    }
    throw new Error(erros.join('; '));
  };
  // as transferências de USDC de um recibo para as nossas carteiras, com o pagador certo
  const doRecibo = (recibo, pagador) => (parseInt(recibo.status, 16) !== 1 ? [] : recibo.logs.filter((l) =>
    baixo(l.address) === ativo && baixo(l.topics[0]) === TRANSFER && baixo(l.topics[1]) === pad(pagador) && destinos.includes('0x' + baixo(l.topics[2]).slice(-40))));
  const todos = (estado, motivo) => registo.pagadores.map((p) => ({ id: p.id, endereco: p.endereco, estado, motivo }));
  const saida = (pagadores, extra = {}) => ({
    format: 'orum-regresso-leitura/v1', lido_em: new Date(agora).toISOString(), prazo_utc: registo.prazo_utc, prazo_fechado: false, ...extra, pagadores,
  });

  // 1. o primeiro pagamento de cada um, lido da cadeia: é o ponto de partida e o controlo das fontes
  const base = [];
  const porLer = new Map();
  for (const p of registo.pagadores) {
    try {
      const { valor } = await qualquer('eth_getTransactionReceipt', [p.primeira_tx]);
      if (!doRecibo(valor, p.endereco).length) throw new Error('a primeira transacção não tem a transferência registada');
      base.push({ ...p, bloco: parseInt(valor.blockNumber, 16) });
    } catch (e) { porLer.set(p.id, e.message); }
  }
  if (!base.length) return saida(todos('nao_lido', [...porLer.values()][0]));

  // 2. o fim do intervalo: a cabeça (com margem) ou o último bloco até ao prazo
  let fim, fimHora;
  try {
    const cabeca = parseInt((await qualquer('eth_blockNumber', [])).valor, 16) - MARGEM;
    const hora = async (n) => parseInt((await qualquer('eth_getBlockByNumber', [hx(n), false])).valor.timestamp, 16);
    fim = cabeca;
    fimHora = await hora(cabeca);
    if (fimHora > prazo) {
      let a = Math.min(...base.map((p) => p.bloco)), b = cabeca; // hora(a) <= prazo < hora(b)
      if ((await hora(a)) > prazo) throw new Error('o primeiro pagamento é posterior ao prazo');
      while (b - a > 1) { const m = Math.floor((a + b) / 2); if ((await hora(m)) <= prazo) a = m; else b = m; }
      fim = a;
      fimHora = prazo;
    }
  } catch (e) { return saida(todos('nao_lido', e.message)); }

  // 3. os logs, fonte a fonte, até duas cobrirem tudo
  const inicio = Math.min(...base.map((p) => p.bloco));
  const logs = [];
  const completas = [];
  const falhas = [];
  for (const f of fontes) {
    if (completas.length >= 2) break;
    try {
      if (parseInt(await rpc(f.url, 'eth_blockNumber', []), 16) < fim) throw new Error(new URL(f.url).host + ': atrasada');
      const desta = [];
      for (let de = inicio; de <= fim; de += f.fatia) {
        avisar(new URL(f.url).host + ' ' + de);
        const r = await rpc(f.url, 'eth_getLogs', [{ fromBlock: hx(de), toBlock: hx(Math.min(fim, de + f.fatia - 1)), address: registo.ativo, topics: [TRANSFER, base.map((p) => pad(p.endereco)), destinos.map(pad)] }]);
        if (!Array.isArray(r)) throw new Error(new URL(f.url).host + ': resposta sem lista');
        desta.push(...r);
      }
      logs.push(...desta.map((l) => ({ ...l, fonte: f.url })));
      const semControlo = base.filter((p) => p.bloco <= fim && !desta.some((l) => baixo(l.transactionHash) === baixo(p.primeira_tx)));
      if (semControlo.length) throw new Error(new URL(f.url).host + ': não viu o primeiro pagamento de #' + semControlo.map((p) => p.id).join(', #'));
      completas.push(f.url);
    } catch (e) { falhas.push(e.message); }
  }

  // 4. por pagador
  const pagadores = [];
  for (const p of registo.pagadores) {
    const meu = base.find((x) => x.id === p.id);
    if (!meu) { pagadores.push({ id: p.id, endereco: p.endereco, estado: 'nao_lido', motivo: porLer.get(p.id) }); continue; }
    const novas = [...new Map(logs.filter((l) => baixo(l.topics[1]) === pad(p.endereco) && baixo(l.transactionHash) !== baixo(p.primeira_tx)
      && parseInt(l.blockNumber, 16) >= meu.bloco && parseInt(l.blockNumber, 16) <= fim).map((l) => [baixo(l.transactionHash), l])).values()];
    const confirmadas = [];
    let duvida = null;
    for (const l of novas) {
      // confirma o recibo numa fonte diferente da que o mostrou
      let recibo = null;
      for (const f of fontes.filter((x) => x.url !== l.fonte)) {
        try { recibo = await rpc(f.url, 'eth_getTransactionReceipt', [l.transactionHash]); break; } catch (e) { duvida = e.message; }
      }
      const ts = recibo ? doRecibo(recibo, p.endereco) : [];
      if (!ts.length) { duvida = duvida || 'transferência não confirmada no recibo de ' + l.transactionHash; continue; }
      confirmadas.push({
        tx: l.transactionHash, bloco: parseInt(recibo.blockNumber, 16),
        transferencias: ts.map((t) => ({ destino: '0x' + baixo(t.topics[2]).slice(-40), valor_atomic: BigInt(t.data).toString() })),
        compativel_com_gas: ts.some((t) => '0x' + baixo(t.topics[2]).slice(-40) === baixo(registo.gas.destino) && BigInt(t.data).toString() === registo.gas.valor_atomic),
        entrega: 'nao_verificada',
      });
    }
    const r = { id: p.id, endereco: p.endereco };
    if (confirmadas.length) pagadores.push({ ...r, estado: 'voltou', novas: confirmadas });
    else if (novas.length) pagadores.push({ ...r, estado: 'nao_lido', motivo: duvida });
    else if (completas.length >= 2) pagadores.push({ ...r, estado: 'nao_voltou' });
    else pagadores.push({ ...r, estado: 'nao_lido', motivo: 'menos de duas fontes completas: ' + falhas.join('; ') });
  }
  return saida(pagadores, {
    prazo_fechado: fimHora >= prazo, intervalo: { de_bloco: inicio, ate_bloco: fim, ate_utc: new Date(fimHora * 1000).toISOString() },
    fontes_completas: completas.map((u) => new URL(u).host), falhas,
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const registo = JSON.parse(fs.readFileSync(new URL('../economia/regresso-gas.json', import.meta.url), 'utf8'));
  const r = await lerRegresso({ registo, avisar: process.argv.includes('--passos') ? (x) => console.error(x) : undefined });
  console.log(JSON.stringify(r, null, 2));
  if (r.pagadores.some((p) => p.estado === 'nao_lido')) process.exitCode = 2;
}
