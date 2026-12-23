// Verifica api/_diagnostico-rotas.js e kit/rotas.mjs sem rede; depois estraga o código de propósito e exige que cada estrago seja apanhado.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rotasDoOpenapi } from '../kit/rotas.mjs';
const fonte = join(dirname(fileURLToPath(import.meta.url)), '..', 'api', '_diagnostico-rotas.js');
const P = '0x' + 'aB'.repeat(20); const OUTRO = '0x' + '11'.repeat(20);
const u = (p) => `https://loja.example/${p}`;
const ok = (extra = {}) => ({ valid: true, index: null, simulation: { outcome: 'accepted' }, preflight: [], paymentRequirements: { accepts: [{ payTo: P.toLowerCase() }] }, ...extra });

function rede({ listadas = [], total, falhaOffset, validador = {}, visitas = [] }) {
  return async (url, o = {}) => {
    visitas.push(url);
    const x = new URL(url); const r = (j, status = 200) => ({ status, text: async () => JSON.stringify(j) });
    if (x.pathname.endsWith('/validate')) { const v = validador[JSON.parse(o.body).resource]; return v ? r(v) : r({}, 500); }
    const off = Number(x.searchParams.get('offset')); const lim = Number(x.searchParams.get('limit'));
    if (off === falhaOffset) return r({}, 503);
    return r({ resources: listadas.slice(off, off + lim).map((resource) => ({ resource })), pagination: { total: total ?? listadas.length } });
  };
}

async function verificar(ficheiro) {
  const { diagnosticar, chave } = createRequire(import.meta.url)(ficheiro);
  const visitas = [];
  const muitas = Array.from({ length: 149 }, (_, i) => u(`r${i}`)).concat(u('ultima/?a=1'));
  const recusada = { valid: false, index: null, preflight: [{ check: 'returns_402', detail: 'HTTP 307', passed: false, severity: 'required' }, { check: 'valid_json', detail: 'Skipped: x', passed: false, severity: 'required' }] };
  const d = await diagnosticar({ payTo: P, rotas: ['ultima', 'nova', 'torta', 'alheia', 'velha', 'activa', 'muda'].map(u), fetchFn: rede({ listadas: muitas, visitas, validador: {
    [u('nova')]: ok(), [u('torta')]: recusada, [u('alheia')]: ok({ paymentRequirements: { accepts: [{ payTo: OUTRO }] } }), [u('velha')]: ok({ index: { active: false } }), [u('activa')]: ok({ index: { active: true } }) } }) });
  const de = (p) => d.rotas.find((r) => r.rota === u(p));
  assert.equal(d.lista.completa, true); assert.equal(d.lista.lidos, 150);
  assert.equal(de('ultima').estado, 'LISTADA', 'segunda página, query e barra final');
  assert.deepEqual([de('nova').estado, de('nova').causa, de('nova').certeza], ['EM_FALTA', 'sem_liquidacao_cdp', 'provavel']);
  assert.deepEqual([de('torta').causa, de('torta').certeza], ['rota_recusada', 'demonstrada']);
  assert.match(de('torta').detalhe, /returns_402/); assert.ok(!/Skipped/.test(de('torta').detalhe));
  assert.equal(de('alheia').causa, 'outro_payto'); assert.equal(de('velha').causa, 'inactiva');
  assert.equal(de('activa').estado, 'LISTADA'); assert.equal(de('muda').estado, 'INDETERMINADA');
  assert.deepEqual(d.resumo, { declaradas: 7, listadas: 2, em_falta: 4, indeterminadas: 1 });
  assert.equal(d.listadas_nao_declaradas.length, 149);
  assert.ok(visitas.every((v) => v.startsWith('https://api.cdp.coinbase.com/')), 'nunca visita o URL do vendedor');
  // Lista incompleta: a falta provável passa a indeterminada; a demonstrada fica.
  for (const falha of [{ falhaOffset: 100 }, { total: 200 }]) {
    const e = await diagnosticar({ payTo: P, rotas: [u('nova'), u('torta')], fetchFn: rede({ listadas: muitas, ...falha, validador: { [u('nova')]: ok(), [u('torta')]: recusada } }) });
    assert.equal(e.lista.completa, false); assert.equal(e.rotas[0].estado, 'INDETERMINADA'); assert.equal(e.rotas[1].causa, 'rota_recusada');
  }
  for (const [payTo, rotas] of [['0x1', [u('a')]], [P, []], [P, ['http://loja.example/a']], [P, ['https://a:b@loja.example/a']], [P, Array.from({ length: 51 }, (_, i) => u(i))]]) await assert.rejects(diagnosticar({ payTo, rotas, fetchFn: rede({}) }));
  assert.equal(chave('https://LOJA.example/A/?x=1#y'), 'https://loja.example/A');
}

assert.deepEqual(rotasDoOpenapi({ servers: [{ url: 'https://loja.example/' }], paths: { '/a': { get: { responses: { 402: {} } } }, '/b': { get: { responses: { 200: {} } } }, '/c': { post: { responses: { 402: {} } } } } }, 'https://x.example/openapi.json'), [u('a')]);
await verificar(fonte);
const src = readFileSync(fonte, 'utf8');
const estragos = [
  ['chamar demonstrada a uma causa provável', "certeza: 'provavel'", "certeza: 'demonstrada'"],
  ['dizer que falta com a lista incompleta', '!lista.completa && v.estado', 'false && v.estado'],
  ['ler só a primeira página', 'const PAGINAS_MAX = 20;', 'const PAGINAS_MAX = 1;'],
  ['dar por completa uma lista curta', 'if (json.resources.length === 0) break;', 'if (json.resources.length === 0) return { urls, total, lidos, completa: true, erro: null };'],
  ['ignorar outro payTo', "if (!aceita.some(", "if (false && !aceita.some("],
  ['ignorar a recusa do validador', 'if (!json.valid) {', 'if (false) {'],
  ['ignorar que o validador a dá por activa', 'json.index.active === true', 'false'],
  ['perder a inactiva', 'json.index.active === false', 'false'],
  ['tratar um validador mudo como falta', "return { estado: 'INDETERMINADA', causa: null, certeza: 'nenhuma', detalhe: `o validador", "return { estado: 'EM_FALTA', causa: null, certeza: 'demonstrada', detalhe: `o validador"],
  ['visitar o URL do vendedor', '  const lista = await listar(payTo, fetchFn);', '  await fetchFn(pedidas[0]); const lista = await listar(payTo, fetchFn);'],
  ['aceitar http', "x.protocol !== 'https:' ||", ''],
  ['aceitar credenciais no URL', '|| x.username || x.password', ''],
  ['não limitar as rotas', 'const ROTAS_MAX = 50;', 'const ROTAS_MAX = 5000;'],
  ['mostrar os testes saltados como causa', "&& !/^Skipped/.test(c.detail || '')", ''],
];
for (const [nome, a, b] of estragos) {
  assert.ok(src.includes(a), `estrago "${nome}" não encontra o texto`);
  const f = join(mkdtempSync(join(tmpdir(), 'rotas-')), 'm.cjs'); writeFileSync(f, src.replace(a, b));
  let apanhado = false; try { await verificar(f); } catch { apanhado = true; }
  assert.ok(apanhado, `ESTRAGO NÃO APANHADO: ${nome}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
