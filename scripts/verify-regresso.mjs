// Verifica kit/regresso.mjs contra uma cadeia simulada (sem rede) e estraga-o de propósito.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const registo = JSON.parse(fs.readFileSync(new URL('../economia/regresso-gas.json', import.meta.url), 'utf8'));
const fonte = fs.readFileSync(new URL('../kit/regresso.mjs', import.meta.url), 'utf8');
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const pad = (a) => '0x' + a.toLowerCase().slice(2).padStart(64, '0');
const hx = (n) => '0x' + n.toString(16);
const PRAZO = Date.parse(registo.prazo_utc) / 1000;
const [OPER] = registo.destinos;
const FONTES = [{ url: 'https://a.test', fatia: 400 }, { url: 'https://b.test', fatia: 100 }, { url: 'https://c.test', fatia: 250 }];
const [P33, P36, P37] = registo.pagadores;

// bloco 1000 é o início; 1 bloco por segundo; o prazo cai no bloco 5000
const horaDe = (n) => PRAZO - 5000 + n;
const tx = (hash, de, bloco, valor = 2000, para = OPER, extra = {}) => ({ hash, de, bloco, valor, para, ativo: registo.ativo, status: '0x1', ...extra });
const primeiras = [tx(P33.primeira_tx, P33.endereco, 1000), tx(P36.primeira_tx, P36.endereco, 1100), tx(P37.primeira_tx, P37.endereco, 1200)];
const log = (t) => ({ address: t.ativo, topics: [TRANSFER, pad(t.de), pad(t.para)], data: hx(t.valor), transactionHash: t.hash, blockNumber: hx(t.bloco) });

function cadeia({ extras = [], cabeca = 3000, falha = () => false, esconde = () => false, mente = false } = {}) {
  const txs = [...primeiras, ...extras];
  return async (url, o) => {
    const { method, params } = JSON.parse(o.body);
    const host = new URL(url).host;
    if (falha(host, method, params)) return { json: async () => ({ error: { message: 'recusado' } }) };
    let result = null;
    if (method === 'eth_blockNumber') result = hx(cabeca);
    if (method === 'eth_getBlockByNumber') result = { timestamp: hx(horaDe(Number(params[0]))) };
    if (method === 'eth_getTransactionReceipt') {
      const t = txs.find((x) => x.hash === params[0]);
      if (t) result = { status: t.status, blockNumber: hx(t.bloco), logs: [log(t)] };
    }
    if (method === 'eth_getLogs') {
      const q = params[0];
      result = txs.filter((t) => t.bloco >= Number(q.fromBlock) && t.bloco <= Number(q.toBlock) && (mente || t.status === '0x1')
        && t.ativo === q.address && q.topics[1].includes(pad(t.de)) && (mente || q.topics[2].includes(pad(t.para))) && !esconde(host, t)).map(log);
    }
    return { json: async () => ({ result }) };
  };
}

const nova = (de, bloco, valor, para, extra) => tx('0x' + 'ab'.repeat(32), de, bloco, valor, para, extra);
const cenarios = [
  ['ninguém voltou', {}, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['um voltou pelo gas', { extras: [nova(P36.endereco, 2000)] }, ['nao_voltou', 'voltou', 'nao_voltou']],
  ['voltou com outro valor para a sagrada', { extras: [nova(P33.endereco, 2000, 618000, registo.destinos[1])] }, ['voltou', 'nao_voltou', 'nao_voltou']],
  ['um carteiro qualquer paga: não conta', { extras: [nova('0x' + '11'.repeat(20), 2000)] }, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['paga a um estranho: não conta', { extras: [nova(P36.endereco, 2000, 2000, '0x' + '22'.repeat(20))] }, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['transacção falhada: não conta', { extras: [nova(P36.endereco, 2000, 2000, OPER, { status: '0x0' })] }, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['depois do prazo: não conta', { cabeca: 7000, extras: [nova(P36.endereco, 5001)] }, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['no último bloco do prazo conta', { cabeca: 7000, extras: [nova(P36.endereco, 5000)] }, ['nao_voltou', 'voltou', 'nao_voltou']],
  ['bloco ainda não firme não conta', { extras: [nova(P36.endereco, 2990)] }, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['fonte mostra uma transacção falhada: o recibo não confirma', { mente: true, extras: [nova(P36.endereco, 2000, 2000, OPER, { status: '0x0' })] }, ['nao_voltou', 'nao_lido', 'nao_voltou']],
  ['fonte mostra um pagamento a um estranho: o recibo não confirma', { mente: true, extras: [nova(P36.endereco, 2000, 2000, '0x' + '22'.repeat(20))] }, ['nao_voltou', 'nao_lido', 'nao_voltou']],
  ['outro valor na carteira do gas', { extras: [nova(P33.endereco, 2000, 10000)] }, ['voltou', 'nao_voltou', 'nao_voltou']],
  ['só uma fonte lê: não lido', { falha: (h, m) => m === 'eth_getLogs' && h !== 'a.test' }, ['nao_lido', 'nao_lido', 'nao_lido']],
  ['uma fonte cai, duas chegam', { falha: (h) => h === 'a.test' }, ['nao_voltou', 'nao_voltou', 'nao_voltou']],
  ['uma fatia recusada em duas fontes: não lido', { falha: (h, m, p) => h !== 'a.test' && m === 'eth_getLogs' && Number(p[0].fromBlock) > 1500 }, ['nao_lido', 'nao_lido', 'nao_lido']],
  ['fontes que devolvem vazio não passam o controlo', { esconde: (h) => h !== 'a.test' }, ['nao_lido', 'nao_lido', 'nao_lido']],
  ['sem rede: nada se afirma', { falha: () => true }, ['nao_lido', 'nao_lido', 'nao_lido']],
  ['visto por uma fonte, confirmado noutra', { extras: [nova(P37.endereco, 2000)], esconde: (h, t) => h !== 'a.test' && t.bloco === 2000 }, ['nao_voltou', 'nao_voltou', 'voltou']],
  ['visto mas sem recibo noutra fonte: não lido', { extras: [nova(P37.endereco, 2000)], falha: (h, m, p) => m === 'eth_getTransactionReceipt' && p[0] === '0x' + 'ab'.repeat(32) }, ['nao_voltou', 'nao_voltou', 'nao_lido']],
];

async function correr(mod) {
  for (const [nome, o, esperado] of cenarios) {
    const r = await mod.lerRegresso({ registo, fetchFn: cadeia(o), fontes: FONTES, pausaMs: 0 });
    assert.deepEqual(r.pagadores.map((p) => p.estado), esperado, nome);
    if (nome === 'um voltou pelo gas') {
      assert.equal(r.pagadores[1].novas[0].compativel_com_gas, true, nome);
      assert.equal(r.pagadores[1].novas[0].entrega, 'nao_verificada', nome);
      assert.equal(r.prazo_fechado, false, nome);
    }
    if (nome === 'outro valor na carteira do gas' || nome === 'voltou com outro valor para a sagrada') assert.equal(r.pagadores[0].novas[0].compativel_com_gas, false, nome);
    if (nome === 'no último bloco do prazo conta') assert.equal(r.prazo_fechado, true, nome);
  }
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'regresso-'));
const carregar = async (texto, nome) => { const f = path.join(dir, nome + '.mjs'); fs.writeFileSync(f, texto); return import(pathToFileURL(f)); };
await correr(await carregar(fonte, 'original'));

const estragos = [
  ['completas.length >= 2) pagadores', 'completas.length >= 1) pagadores'],
  ['else pagadores.push({ ...r, estado: \'nao_lido\'', 'else pagadores.push({ ...r, estado: \'nao_voltou\''],
  ['if (semControlo.length) throw', 'if (false) throw'],
  ['baixo(l.transactionHash) !== baixo(p.primeira_tx)', 'true'],
  ['parseInt(recibo.status, 16) !== 1 ? []', 'false ? []'],
  ['&& destinos.includes(', '|| destinos.includes('],
  ['if (fimHora > prazo) {', 'if (false) {'],
  ['if ((await hora(m)) <= prazo) a = m; else b = m;', 'if ((await hora(m)) < prazo) a = m; else b = m;'],
  ['const MARGEM = 30', 'const MARGEM = 0'],
  ['fontes.filter((x) => x.url !== l.fonte)', 'fontes.filter(() => false)'],
  ['prazo_fechado: fimHora >= prazo', 'prazo_fechado: true'],
  ['=== registo.gas.valor_atomic', '!== null'],
  ["else if (novas.length) pagadores.push", "else if (false) pagadores.push"],
];
let apanhados = 0;
for (const [i, [de, para]] of estragos.entries()) {
  assert.ok(fonte.includes(de), 'estrago sem alvo: ' + de);
  try { await correr(await carregar(fonte.replace(de, para), 'estrago' + i)); console.error('NÃO apanhado: ' + de + ' → ' + para); } catch { apanhados++; }
}
fs.rmSync(dir, { recursive: true, force: true });
assert.equal(apanhados, estragos.length);
console.log(`PASS regresso: ${cenarios.length} cenários, ${apanhados} estragos apanhados`);
