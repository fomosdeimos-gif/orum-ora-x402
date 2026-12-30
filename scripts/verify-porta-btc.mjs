// Verifica a porta Bitcoin das licenças (supabase/functions/ora-licenca/porta-btc.ts) com base simulada: sem rede, sem chaves, sem pagamentos.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const fonte = ler('supabase/functions/ora-licenca/porta-btc.ts');
const indice = ler('supabase/functions/ora-licenca/index.ts');
const sql = ler('supabase/migrations/20261229120000_ora_porta_btc_publica.sql');
const SHA = 'a'.repeat(64), SEG = 'b'.repeat(64), ID = '11111111-2222-3333-4444-555555555555';
let n = 0;

async function verificar(src, idx = indice, mig = sql) {
  const f = join(mkdtempSync(join(tmpdir(), 'porta-')), `p${n++}.mjs`);
  writeFileSync(f, stripTypeScriptTypes(src));
  const { criarPortaBtc, SATS } = await import(pathToFileURL(f));
  assert.deepEqual({ ...SATS }, { consulta: 1280, editorial: 33500, treino: 335000 });
  const obra = { id: 37, titulo: 'T', ano: 2015, sha256: SHA, descricao_visivel: 'd' };
  const s = { linhas: new Map(), rpc: [], estado: 'SEM_PAGAMENTO', foto: true, limite: false, acesso: true };
  const lic = Object.fromEntries(['consulta', 'editorial', 'treino'].map((k) => [k, { key: k, dias: k === 'consulta' ? 30 : null, direitos: ['x'], acesso_segundos: 300 }]));
  const porta = criarPortaBtc({
    licencas: lic, url: (_r, x) => `https://h/licenca/${x}`, obra: async (id) => (id === '37' ? obra : null),
    fotoRapida: async () => s.foto, fotoCompleta: async (_o, sha) => s.foto && sha === SHA, origem: async () => 'o',
    rpc: async (nome, a) => { s.rpc.push([nome, a]);
      if (nome === 'ora_porta_btc_pedir_v1') return { data: s.limite ? { erro: 'demasiados_pedidos' } : { id: ID, endereco: 'bc1qx', valor_sats: a.p_valor, segredo: SEG }, error: null };
      if (nome === 'ora_porta_btc_estado_v1') return { data: a.p_segredo === SEG ? { id: ID, estado: s.estado, recurso: `licenca:consulta:37:${SHA}`, endereco: 'bc1qx', valor_sats: 1280, txid: ['c'.repeat(64)], recebido_sats: 0 } : null, error: null };
      return { data: null, error: null }; },
    lerLicenca: async (k) => s.linhas.get(k) ?? null,
    criarLicenca: async (l) => { if (s.linhas.has(l.tx_hash)) return null; const r = { id: 'L' + s.linhas.size, certificado: null, emitida_em: 'agora', revogada_em: null, ...l }; s.linhas.set(l.tx_hash, r); return r; },
    guardarCertificado: async (id, c) => { for (const l of s.linhas.values()) if (l.id === id) l.certificado = c; return true; },
    assinar: async (b) => ({ ...b, assinatura_orum: 'ok' }), acesso: async () => (s.acesso ? { url: 'u', expira_em: 'e' } : null), cabecalhos: {}, fronteiras: () => ({}),
  });
  const ir = async (rota, corpo, metodo = 'POST') => { const r = await porta(new Request('https://h/ora-licenca/' + rota, { method: metodo, body: metodo === 'POST' ? JSON.stringify(corpo) : undefined }), '/ora-licenca/' + rota);
    return r && { st: r.status, b: await r.json(), h: r.headers }; };
  assert.equal(await ir('consulta', null, 'GET'), null, 'as outras rotas passam ao lado');
  assert.equal(await ir('catalogo', null, 'GET'), null);
  const o = await ir('bitcoin', null, 'GET'); assert.equal(o.st, 200); assert.equal(o.b.limites.reembolso_automatico, false); assert.equal(o.b.limites.fontes_de_acordo, 2); assert.deepEqual(o.b.limites.fontes.map((x) => 'https://' + x + '/api'), [...ler('supabase/migrations/20261229170000_porta_btc_tres_fontes.sql').match(/array\[('https[^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((x) => x[1]), 'a oferta diz as fontes que a base usa'); assert.equal(o.b.limites.vigia_dias, 90); assert.equal(s.rpc.length, 0, 'ler a oferta não cria moradas');
  assert.equal((await ir('bitcoin/pedir', null, 'GET')).st, 405, 'um GET nunca cria um pedido'); assert.equal(s.rpc.length, 0);
  for (const c of [null, {}, { licenca: 'toString', obra: 37 }, { licenca: 'consulta', obra: '37;' }, { licenca: 'consulta' }]) assert.equal((await ir('bitcoin/pedir', c)).st, 400);
  assert.equal((await ir('bitcoin/pedir', { licenca: 'consulta', obra: 6 })).st, 404);
  s.foto = false; assert.equal((await ir('bitcoin/pedir', { licenca: 'consulta', obra: 37 })).st, 409, 'não se vende o que não se pode entregar'); s.foto = true;
  assert.equal(s.rpc.length, 0);
  const p = await ir('bitcoin/pedir', { licenca: 'consulta', obra: 37, valor: 1 }); assert.equal(p.st, 201); assert.equal(p.b.valor_sats, 1280, 'o preço é da casa, não do pedido'); assert.equal(p.b.segredo, SEG);
  assert.equal(s.rpc.at(-1)[1].p_recurso, `licenca:consulta:37:${SHA}`);
  s.limite = true; assert.equal((await ir('bitcoin/pedir', { licenca: 'consulta', obra: 37 })).st, 429); s.limite = false;
  assert.equal((await ir('bitcoin/estado', { id: ID, segredo: 'd'.repeat(64) })).st, 404, 'sem o segredo não há resposta');
  assert.equal((await ir('bitcoin/estado', { id: ID })).st, 400);
  for (const e of ['SEM_PAGAMENTO', 'AGUARDA_CONFIRMACAO', 'INSUFICIENTE', 'DA_CASA', 'DISCORDAM', 'INCOMPLETO']) {
    s.estado = e; const r = await ir('bitcoin/estado', { id: ID, segredo: SEG }); assert.equal(r.st, 200); assert.equal(r.b.licenca, undefined, `${e} não entrega`); assert.equal(s.linhas.size, 0);
  }
  for (const e of ['PAGO', 'PAGO_TARDE']) {
    s.estado = e; s.linhas.clear();
    s.foto = false; let r = await ir('bitcoin/estado', { id: ID, segredo: SEG }); assert.equal(r.st, 409); assert.equal(r.b.pagamento_confirmado, true); assert.equal(s.linhas.size, 0); s.foto = true;
    s.acesso = false; r = await ir('bitcoin/estado', { id: ID, segredo: SEG }); assert.equal(r.st, 409); s.acesso = true;
    r = await ir('bitcoin/estado', { id: ID, segredo: SEG }); assert.equal(r.st, 200); assert.equal(r.b.acesso, 'concedido'); assert.equal(r.b.licenca.prova_pagamento.txid.length, 1);
    assert.equal(s.rpc.at(-1)[0], 'ora_porta_btc_entregue_v1');
    await ir('bitcoin/estado', { id: ID, segredo: SEG }); assert.equal(s.linhas.size, 1, 'repetir não cria segunda licença');
    const l = [...s.linhas.values()][0]; assert.equal(l.valor_usdc, 0, 'sats não se contam como USDC'); assert.ok(l.valida_ate);
    l.valida_ate = '2020-01-01T00:00:00Z'; r = await ir('bitcoin/estado', { id: ID, segredo: SEG }); assert.equal(r.b.acesso_a_fotografia, undefined, 'expirada não abre a fotografia');
    l.revogada_em = 'x'; assert.equal((await ir('bitcoin/estado', { id: ID, segredo: SEG })).st, 403);
  }
  assert.doesNotMatch(src, /xprv|vault|, 402/, 'a porta não toca na chave nem responde 402');
  assert.match(idx, /const emBtc = await portaBtc\(req, path\);\n  if \(emBtc\) return emBtc;/); assert.match(idx, /atomic: 618000n/);
  assert.match(mig, /from public, anon, authenticated;/); assert.doesNotMatch(mig, / to (anon|authenticated|public)\b/); assert.doesNotMatch(mig, /xprv|decrypted_secrets/);
  assert.match(mig, /segredo_sha256 = encode/); assert.match(mig, />= 60/); assert.match(mig, />= 10/);
}
await verificar(fonte);
const T = (a, b, onde = 'f') => { const o = { f: fonte, i: indice, s: sql }[onde]; assert.ok(o.includes(a), 'estrago sem alvo: ' + a); return o.replace(a, b); };
const estragos = [
  [T("['PAGO', 'PAGO_TARDE']", "['PAGO', 'PAGO_TARDE', 'AGUARDA_CONFIRMACAO']")], [T("['PAGO', 'PAGO_TARDE']", "['PAGO']")], [T('consulta: 1280', 'consulta: 128')],
  [T("if (req.method !== 'POST')", 'if (false)')], [T('if (!p) return', 'if (false) return')], [T('valor_usdc: 0', 'valor_usdc: 0.618')],
  [T('p_valor: SATS[nivel]', 'p_valor: c.valor ?? SATS[nivel]')], [T('if (!await d.fotoRapida(obra, obra.sha256))', 'if (false)')], [T('|| !await d.fotoCompleta(obra, sha)', '')],
  [T('if (!linha) {', '{ linha = null; await d.criarLicenca({ tx_hash: String(Math.random()) });')], [T('if (linha.revogada_em)', 'if (false)')],
  [T('Date.parse(linha.valida_ate) < Date.now()', 'false')], [T('Object.hasOwn(SATS, nivel)', 'nivel in SATS').replace('|| !d.licencas[nivel]', '')], [T('if (data.erro)', 'if (false)')],
  [fonte, T('if (emBtc) return emBtc;', '', 'i')], [fonte, indice, T('to service_role', 'to anon', 's')], [fonte, indice, T('from public, anon, authenticated', 'from public', 's')], [fonte, indice, T('>= 60', '>= 9999', 's')],
];
let apanhados = 0;
for (const [i, e] of estragos.entries()) { let ok = false; try { await verificar(...e); } catch { ok = true; } assert.ok(ok, `estrago ${i} passou`); apanhados++; }
console.log(`porta-btc: ok, ${apanhados} estragos apanhados`);
