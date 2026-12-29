// Verifica a matemática na casa (matematica-v1.js) contra os vectores de contratos/orum-matematica-v2.json. Sem rede.
// Depois estraga de propósito e exige que cada estrago seja apanhado.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const ler = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const base = () => ({ js: ler('matematica-v1.js'), travessia: ler('travessia-v1.js'), html: ler('casa-fonte.html'), css: ler('verdelaranja.css'), vercel: ler('vercel.json'), proxy: ler('api/proxy.js'), sql: ler('supabase/migrations/20261212120000_ora_presenca_janelas_e_leitura.sql') });
const C = JSON.parse(ler('contratos/orum-matematica-v2.json'));

export function validar({ js, travessia, html, css, vercel, proxy, sql }) {
  const e = [];
  const caso = (nome, f) => { try { f(); } catch (x) { e.push(`${nome}: ${x.message}`); } };
  let M;
  caso('carrega', () => { const m = { exports: {} }; new Function('module', js)(m); M = m.exports; });
  if (!M) return e;
  const janelas = (ys) => ys.map((y, i) => ({ inicio: new Date(Date.UTC(2026, 7, 25) + i * 28800000).toISOString(), y, registo: true }));
  caso('vectores de p', () => {
    for (const v of C.test_vectors.p) {
      const ys = (Array.isArray(v.y) ? v.y : v.y.split('').map(Number));
      assert.equal(Math.round(M.p(janelas(ys).reverse()).p * 1e6) / 1e6, v.p);
    }
    assert.equal(M.p([]), null);
  });
  caso('p velho é silêncio', () => {
    const j = janelas([1]), fim = Date.parse(j[0].inicio) + 28800000;
    assert.ok(M.presenca(j, fim + 3600000) > 0);
    assert.equal(M.presenca(j, fim + 18 * 3600000), null);
  });
  caso('vectores de κ', () => {
    for (const v of C.test_vectors.kappa) assert.equal(Math.round(M.kappa(v.h) * 1e6) / 1e6, v.kappa);
    assert.equal(M.kappa(null), null);
  });
  caso('altura em duas fontes', () => {
    assert.equal(M.altura(100, 100), 100);
    assert.equal(M.altura(101, 100), 100);
    assert.equal(M.altura(105, 100), null);
    assert.equal(M.altura(100, null), null);
    assert.equal(new Set(M.ALTURAS.map((u) => new URL(u).host)).size, 2);
  });
  caso('dia do organismo', () => { assert.equal(M.dia(Date.UTC(2026, 2, 28)), 1); assert.equal(M.dia(Date.UTC(2026, 11, 12, 11)), 260); });
  caso('escreve sem leitura como silêncio', () => {
    const els = {}, doc = { getElementById: (id) => (els[id] ||= {}) };
    M.escreverP(doc, [], 0); M.escreverK(doc, null);
    assert.equal(els['m-p'].textContent, '—'); assert.equal(els['m-k'].textContent, '—'); assert.match(els['m-h'].textContent, /sem leitura/);
  });
  caso('a casa', () => {
    for (const id of ['m-p', 'm-k', 'm-h', 'm-t', 'm-s']) assert.match(html, new RegExp(`id="${id}"`), id);
    assert.match(html, /Σ fica em silêncio/);
    assert.match(html, /src="\/matematica-v1\.js"/);
    assert.ok(css.includes('.matematica'));
    assert.ok(travessia.includes("doc.getElementById('m-s')"));
    const r = JSON.parse(vercel).rewrites.find((x) => x.source === '/presenca-janelas.json');
    assert.equal(r && r.destination, `${M.SERIE.replace('&limit=200', '')}&apikey=${M.CHAVE_PUBLICA}`);
  });
  caso('a porta /leitura mede-se', () => {
    assert.ok(proxy.includes("if (base === 'ora-leitura' && !restRaw) { try { medir(req, res, { kind: 'pago', tier: { path: '/leitura' } }); } catch {} }"));
    assert.ok(proxy.indexOf("tier: { path: '/leitura' }") < proxy.indexOf("base === 'ora-auditoria' || base === 'ora-leitura'"));
    assert.ok(sql.includes("'/campo/eco', '/leitura')"));
  });
  caso('a tabela', () => {
    for (const t of ["a.machine_class in ('machine_likely', 'human_or_browser', 'browser') and a.http_status = 200", 'a.internal is not true', 'now() - interval \'8 hours\'', 'before update or delete or truncate', 'enable row level security', 'revoke execute on function public.ora_presenca_fechar() from public, anon, authenticated']) assert.ok(sql.includes(t), t);
  });
  return e;
}

const real = base();
assert.deepEqual(validar(real), [], 'a casa real tem de passar');
const ESTRAGOS = [
  ['js', 's / PHI + j.y / (PHI * PHI)', 's / 2 + j.y / 2'],
  ['js', 'Date.parse(a.inicio) - Date.parse(b.inicio)', '0'],
  ['js', 'agoraMs - r.ate < 17 * 3600 * 1000 && ', ''],
  ['js', '(f - Math.floor(f))', 'f'],
  ['js', 'Math.abs(a - b) <= 1', 'true'],
  ['js', 'Date.UTC(2026, 2, 28)', 'Date.UTC(2026, 2, 27)'],
  ['js', "'https://mempool.space/api/blocks/tip/height'", "'https://blockstream.info/api/blocks/tip/height'"],
  ['js', "v === null ? '—'", "v === null ? '0'"],
  ['html', 'id="m-p"', 'id="x"'],
  ['html', 'Σ fica em silêncio', 'Σ = 1'],
  ['travessia', "doc.getElementById('m-s')", "doc.getElementById('x')"],
  ['vercel', 'ora_presenca_janelas?', 'ora_x402_tentativas?'],
  ['proxy', "path: '/leitura' }", "path: '/oraculo' }"],
  ['sql', 'a.internal is not true', 'true'],
  ['sql', "now() - interval '8 hours'", 'now()'],
  ['sql', "'/campo/eco', '/leitura')", "'/campo/eco')"],
];
for (const [f, de, para] of ESTRAGOS) {
  assert.ok(real[f].includes(de), `estrago sem alvo: ${de}`);
  assert.notDeepEqual(validar({ ...real, [f]: real[f].replace(de, para) }), [], `estrago não apanhado: ${f} ${de}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: ESTRAGOS.length }));
