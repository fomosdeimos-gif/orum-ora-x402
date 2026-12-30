// Verifica kit/pagador-btc.mjs sem rede, com uma cadeia simulada, e estraga o código de propósito.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const RAIZ = fileURLToPath(new URL('..', import.meta.url)), KIT = join(RAIZ, 'kit/pagador-btc.mjs');
const id = (n) => n.toString(16).padStart(64, '0'), OPER = 'bc1qfs8967x9mzhwhcse4z7kjuuhsmx0kmz5v6j9w7', SAGRADA = 'bc1qhcsh78k8jrn3qllvd9al8nq4af4cyzefx6vqqf';
const PORTA = 'bc1qportaportaporta', PAGA = 'bc1qpagador', FIN = 'bc1qfinanciador', UNUM = '004d02e5b7a2efa6b21e52acd8ee97ae5d5b0c33bb2a798074ca4e7848c81aa6';
const mk = (txid, de, para, bloco = 900) => ({ txid, vin: de.map(([a, p]) => ({ txid: p, prevout: a && { scriptpubkey_address: a } })), vout: para.map(([a, value]) => ({ scriptpubkey_address: a, value })), status: bloco ? { confirmed: true, block_height: bloco } : { confirmed: false } });
const T = id(1), F = id(2);

function mundo(m = {}) {
  const txs = [mk(T, m.vin ?? [[PAGA, F]], m.vout ?? [[PORTA, 1000], ['bc1qtroco', 5]], 'bloco' in m ? m.bloco : 900), mk(F, m.fin ?? [[FIN, id(3)]], m.finOut ?? [[PAGA, 1100]], 800),
    mk(id(10), [['bc1qoutro', id(11)]], [[SAGRADA, 7500]], 700), mk(id(12), [['bc1qantigo', id(13)]], [[OPER, 1]], 700), ...(m.mais ?? [])];
  const pedidos = [];
  const fetchFn = async (url) => {
    const u = new URL(url), c = u.pathname.replace('/api', ''), so = m.porFonte?.[u.host] ?? {}; pedidos.push(u.host + c);
    const ok = (v) => ({ ok: true, json: async () => v }), x = c.split('/');
    if (so.cai) return { ok: false, status: 429 };
    if (c === '/blocks/tip/height') return ok(m.ponta ?? 905);
    if (x[1] === 'tx') { const t = txs.find((y) => y.txid === x[2]); return t ? ok(so.muda && t.txid === T ? { ...t, vin: [{ txid: F, prevout: { scriptpubkey_address: 'bc1qmentira' } }] } : t) : { ok: false, status: 404 }; }
    const a = x[2], h = txs.filter((t) => [...t.vin.map((i) => i.prevout?.scriptpubkey_address), ...t.vout.map((o) => o.scriptpubkey_address)].includes(a)).reverse(), conf = h.filter((t) => t.status.confirmed);
    if (x.length === 3) return ok({ chain_stats: { tx_count: m.movimento?.[a] ?? conf.length + (m.falta === a ? 1 : 0) } });
    const pos = x[4] === 'chain' ? conf.findIndex((t) => t.txid === x[5]) + 1 : 0;
    return ok(conf.slice(pos, pos + 25));
  };
  return { fetchFn, pedidos };
}

async function suite({ verificar, INTERNOS, REGRA }) {
  let n = 0;
  const v = async (m, classe, motivo, extra = {}) => {
    const w = mundo(m), r = await verificar(extra.txid ?? T, extra.morada ?? PORTA, 'servico' in extra ? extra.servico : 'pedido x', { fetchFn: w.fetchFn, espera: 0, ...extra.op });
    assert.equal(r.classe, classe, `${motivo}: ${JSON.stringify(r)}`); if (motivo) assert.ok(r.motivos.some((x) => x.includes(motivo)), `${motivo} ≠ ${r.motivos}`); n++; return r;
  };
  const r = await v({}, 'externo_confirmado', 'limpo'); assert.equal(r.factos.sats, 1000); assert.equal(r.fontes.length, 3); assert.equal(r.factos.confirmacoes, 6);
  await v({}, 'por_classificar', 'sem serviço', { servico: null });
  await v({ ponta: 904 }, 'por_classificar', 'confirmações'); await v({ bloco: null }, 'por_classificar', 'confirmações');
  await v({}, 'por_classificar', 'não paga a morada', { morada: 'bc1qoutraporta' });
  await v({ vin: [[OPER, F]] }, 'interno', 'moradas nossas'); await v({ vin: [[OPER, F], [PAGA, F]] }, 'desconhecido', 'contacto');
  await v({ vin: [[SAGRADA, F], [null, F]] }, 'desconhecido', 'sem morada');
  await v({ fin: [[SAGRADA, id(3)]] }, 'desconhecido', 'contacto'); await v({ fin: [[null, id(0)]] }, 'desconhecido', 'origem sem morada');
  await v({ mais: [mk(id(20), [[SAGRADA, id(10)]], [[PAGA, 5]], 750)] }, 'desconhecido', 'contacto');
  await v({ mais: [mk(id(20), [[FIN, id(21)]], [[SAGRADA, 5]], 750)] }, 'desconhecido', 'contacto');
  await v({ mais: [mk(id(20), [['bc1qx', id(21)]], [[PORTA, 5], [FIN, 1]], 750)] }, 'desconhecido', 'contacto');
  // o contacto está para lá da primeira página: o histórico tem de vir inteiro
  const muitas = Array.from({ length: 60 }, (_, i) => mk(id(100 + i), [['bc1qz' + i, id(300 + i)]], [[SAGRADA, 1]], 760));
  await v({ mais: [mk(id(20), [[FIN, id(21)]], [[SAGRADA, 5]], 750), ...muitas] }, 'desconhecido', 'contacto');
  await v({ falta: SAGRADA }, 'por_classificar', 'duas fontes');
  // voltar a comprar não é contacto, se a primeira compra já foi confirmada como de fora; se não foi, é dúvida
  const antes = mk(id(20), [[PAGA, id(21)]], [[OPER, 5]], 750), com = (classe) => ({ op: { regra: { ...REGRA, pagamentos: [{ txid: id(20), classe }] } } });
  await v({ mais: [antes] }, 'desconhecido', 'contacto'); await v({ mais: [antes] }, 'externo_confirmado', 'limpo', com('externo_confirmado')); await v({ mais: [antes] }, 'desconhecido', 'contacto', com('desconhecido'));
  const leva = Array.from({ length: 5 }, (_, i) => ['bc1qv' + i, 1]);
  await v({ vout: [[PORTA, 1000], ...leva] }, 'desconhecido', 'saídas a mais'); await v({ vout: [[PORTA, 1000], ...leva.slice(1)] }, 'externo_confirmado', 'limpo');
  await v({ finOut: [[PAGA, 1100], ...leva] }, 'desconhecido', 'financiado num envio');
  await v({ movimento: { [PAGA]: 1001 } }, 'desconhecido', 'morada com muito'); await v({ movimento: { [FIN]: 1001 } }, 'desconhecido', 'financiado por morada');
  await v({ vin: Array.from({ length: 21 }, (_, i) => ['bc1qe' + i, F]) }, 'desconhecido', 'entradas a mais');
  await v({ fin: Array.from({ length: 21 }, (_, i) => ['bc1qe' + i, id(3)]) }, 'desconhecido', 'origens a mais');
  // fontes: duas chegam; uma só não; quem discorda fica dito
  const M = 'mempool.space', B = 'blockstream.info';
  assert.equal((await v({ porFonte: { [M]: { cai: 1 } } }, 'externo_confirmado', 'limpo')).falhas.length, 1);
  assert.equal((await v({ porFonte: { [M]: { cai: 1 }, [B]: { cai: 1 } } }, 'por_classificar', 'duas fontes')).lido, false);
  assert.deepEqual((await v({ porFonte: { [B]: { muda: 1 } } }, 'externo_confirmado', 'limpo')).discordam, [B]);
  await v({ porFonte: { [M]: { cai: 1 }, [B]: { muda: 1 } } }, 'por_classificar', 'duas fontes');
  // o caso real de 03/11/2026 (de Unum): na lista é interno; sem a lista, nunca pode sair externo
  const real = [mk(UNUM, [['bc1q6mc95', id(50)]], [[OPER, 10402], ['bc1qt', 1]], 880), mk(id(50), [['3LcKm1', id(51)]], [['bc1q6mc95', 11496], ...Array.from({ length: 15 }, (_, i) => ['bc1qr' + i, 1])], 870)];
  await v({ mais: real }, 'interno', 'por Unum', { txid: UNUM, morada: OPER });
  await v({ mais: real }, 'desconhecido', 'financiado num envio', { txid: UNUM, morada: OPER, op: { internos: { ...INTERNOS, bitcoin_transferencias_internas: [] } } });
  await assert.rejects(verificar('x', PORTA, 's')); await assert.rejects(verificar(T, 'https://mau', 's'));
  return n;
}

// a lista: cada pagamento diz quem o classificou, quando, por quê e com que fontes; nada de externo sem isso
export function lista(d) {
  assert.equal(d.format, 'orum-pagamentos-btc/v1'); assert.deepEqual(d.limiares, { confirmacoes: 6, saidas_max: 5, entradas_max: 20, txs_max_de_uma_morada: 1000 });
  const vistos = new Set();
  for (const p of d.pagamentos) {
    assert.match(p.txid, /^[0-9a-f]{64}$/); assert.ok(!vistos.has(p.txid)); vistos.add(p.txid); assert.ok(['externo_confirmado', 'desconhecido'].includes(p.classe));
    assert.ok(p.servico && p.morada && p.sats > 0 && p.classificado_por && p.motivos?.length); assert.ok(Date.parse(p.classificado_em)); assert.ok(new Set(p.fontes).size >= 2);
  }
}
const REG = JSON.parse(readFileSync(join(RAIZ, 'economia/pagamentos-btc.json'), 'utf8')); lista(REG);
const bom = { txid: T, classe: 'externo_confirmado', servico: 's', morada: PORTA, sats: 1, classificado_por: 'ORA', classificado_em: '2026-12-30T00:00:00Z', motivos: ['m'], fontes: ['a', 'b'] };
lista({ ...REG, pagamentos: [bom] });
let estragos = 0;
for (const m of [{ servico: null }, { fontes: ['a', 'a'] }, { classe: 'externo' }, { sats: 0 }, { classificado_por: '' }]) { assert.throws(() => lista({ ...REG, pagamentos: [{ ...bom, ...m }] })); estragos++; }
assert.throws(() => lista({ ...REG, pagamentos: [bom, bom] })); estragos++;

const cen = await suite(await import(pathToFileURL(KIT).href)), src = readFileSync(KIT, 'utf8');
await Promise.all([
  ["return { classe: 'por_classificar', motivos: ['sem serviço", "0; if (0) return { classe: 'x', motivos: ['sem serviço"], ['f.confirmacoes < L.confirmacoes', 'f.confirmacoes < 1'], ['ponta - tx.status.block_height + 1', 'ponta - tx.status.block_height + 2'],
  ['if (f.contactos.length)', 'if (0)'], ['if (f.sem_morada ||', 'if ('], ['if (f.origem_sem_morada)', 'if (0)'], ['if (f.saidas > L', 'if (0 > L'], ['if (f.saidas_da_origem', 'if (0 && f.saidas_da_origem'],
  ['if (f.maior_movimento', 'if (0 && f.maior_movimento'], ['if (f.movimento_da_origem', 'if (0 && f.movimento_da_origem'], ['if (f.entradas > L', 'if (0 > L'], ['if (f.origens.length > L', 'if (0 > L'],
  ['[...f.pagadores, ...f.origens]', '[...f.pagadores]'], ['[...f.pagadores, ...f.origens]', '[...f.origens]'], ['f.pagadores.every((a) => nossas', 'f.pagadores.some((a) => nossas'], ['!f.sem_morada && f.pagadores.length', 'f.pagadores.length'],
  [' && !externas.has(t.txid)', ''], ["p.classe === 'externo_confirmado'", 'true'], ['t.txid !== txid && ', ''], ['conf.length >= c.tx_count', 'true'], ['[...entradas(t), ...saidas(t)]', '[...entradas(t)]'], ['[...entradas(t), ...saidas(t)]', '[...saidas(t)]'],
  ['.length >= 2);', '.length >= 1);'], ['f.sats <= 0', 'false'], ['x.txid === f.txid', 'false'], ['f.pagadores, f.origens, f.contactos]', ']'], [', morada]);\n  const f', ']);\n  const f'],
].map(async ([de, para], i) => {
  assert.ok(src.includes(de), 'estrago não aplicável: ' + de);
  const d = mkdtempSync(join(tmpdir(), 'pagador-'));
  try {
    mkdirSync(join(d, 'kit')); mkdirSync(join(d, 'economia')); for (const e of ['pagamentos-btc', 'enderecos-internos']) cpSync(join(RAIZ, `economia/${e}.json`), join(d, `economia/${e}.json`));
    writeFileSync(join(d, 'kit/p.mjs'), src.replace(de, para)); const m = await import(pathToFileURL(join(d, 'kit/p.mjs')).href);
    await assert.rejects(suite(m), undefined, `estrago NÃO apanhado (${i}): ${de}`); estragos++;
  } finally { rmSync(d, { recursive: true, force: true }); }
}));
console.log(JSON.stringify({ ok: true, cenarios: cen, estragos_apanhados: estragos, pagamentos_registados: REG.pagamentos.length }));
