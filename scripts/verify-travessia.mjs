import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
function carregar(src) { const m = { exports: {} }; vm.runInNewContext(src, { module: m }); return m.exports; }

export function validar({ js, contrato, html, css, sql, vercel, sqlD }) {
  const e = [];
  const caso = (nome, f) => { try { f(); } catch (err) { e.push(`${nome}: ${err.message.split('\n')[0]}`); } };
  const T = carregar(js), C = JSON.parse(contrato);
  const dia = (d, o) => ({ dia: d, medido: true, toca: 9, pede: 2, traz: 0, passa: 0, ...o });
  const agora = Date.parse('2026-12-12T10:00:00Z');
  caso('vectores do contrato', () => { for (const v of C.test_vectors) assert.equal(T.sigma(v.rows).sigma, v.sigma); });
  caso('ordem dos dias', () => { const v = C.test_vectors[3].rows; assert.equal(T.sigma([...v].reverse()).sigma, 0.236068); });
  caso('silêncio não é zero', () => { assert.equal(T.x(dia('2026-12-11', { medido: false, traz: 1, passa: 1 })), null); assert.equal(T.x({ dia: '2026-12-11', medido: false }), null); assert.equal(T.x(dia('2026-12-11', { traz: null })), null); });
  caso('x pede os três factores', () => { assert.equal(T.x(dia('2026-12-11', {})), 0); assert.equal(T.x(dia('2026-12-11', { traz: 1 })), 0); assert.equal(T.x(dia('2026-12-11', { traz: 1, passa: 1 })), 1); });
  caso('aceso, oco, silêncio', () => {
    const c = (l) => T.gestos(l, agora).gestos.map((g) => g.classe).join();
    assert.equal(c([dia('2026-12-11')]), 'g-visto,g-visto,g-zero,g-zero');
    assert.equal(c([]), 'g-silencio,g-silencio,g-silencio,g-silencio');
    assert.equal(c([dia('2026-12-09')]), 'g-silencio,g-silencio,g-silencio,g-silencio');
    assert.equal(c([dia('2026-12-10'), { dia: '2026-12-11', medido: false }]), 'g-silencio,g-silencio,g-silencio,g-silencio');
  });
  caso('gestos na casa', () => {
    for (const g of T.GESTOS) { assert.match(html, new RegExp(`id="g-${g}"`)); assert.match(html, new RegExp(`id="g-${g}-n"`)); }
    for (const id of ['travessiaLinha', 'travessiaSigma']) assert.match(html, new RegExp(`id="${id}"`));
    assert.match(html, /src="\/travessia-v1\.js"/);
    for (const k of ['g-visto', 'g-zero', 'g-silencio']) assert.ok(css.includes('.' + k), k);
    assert.ok(!/\.g-(visto|zero|silencio)[^{]*\{[^}]*laranja/.test(css), 'laranja é só receita externa confirmada');
  });
  caso('regra na base', () => {
    for (const t of ["interno is false", "not ilike 'ORUM-%'", "status_code = 402", "<> 'HEAD'", 'not in (402, 409)', 'between 200 and 299', 'count(a.id) > 0 as medido', 'on conflict (dia) do nothing', 'before update or delete or truncate', 'enable row level security', 'revoke execute on function public.ora_travessia_fechar() from public, anon, authenticated']) assert.ok(sql.includes(t), t);
  });
  caso('ficheiro público', () => {
    const r = JSON.parse(vercel).rewrites.find((x) => x.source === '/travessia.json');
    assert.equal(r && r.destination, `${T.SERIE}&apikey=${T.CHAVE_PUBLICA}`);
  });
  caso('porta directa à parte', () => {
    const d = dia('2026-12-13', { toca: 7, pede: 5 }), em = Date.parse('2026-12-14T10:00:00Z');
    assert.equal(T.linhaDirecta([d], em), 'Porta directa, 13/12: toca 7 · pede 5 · traz 0 · passa 0.');
    assert.match(T.linhaDirecta([], em), /silêncio/);
    assert.match(T.linhaDirecta(null, em), /não é zero/);
    assert.match(T.linhaDirecta([d], Date.parse('2026-12-20T00:00:00Z')), /silêncio/);
    assert.match(html, /id="travessiaDirecta"/);
    assert.equal(C.direct_line.series, '/travessia-directa.json');
    for (const t of ["check (dia >= date '2026-12-13')", "where via = 'vercel-directa'", "classe <> 'orum_declarado'", 'estado_http = 402', "<> 'HEAD'", 'not in (402, 409)', 'count(a.id) > 0 as medido', 'on conflict (dia) do nothing', 'before update or delete or truncate', 'enable row level security', 'revoke execute on function public.ora_travessia_directa_fechar() from public, anon, authenticated']) assert.ok(sqlD.includes(t), t);
    const r = JSON.parse(vercel).rewrites.find((x) => x.source === '/travessia-directa.json');
    assert.equal(r && r.destination, `${T.SERIE_DIRECTA}&apikey=${T.CHAVE_PUBLICA}`);
  });
  return e;
}

const real = { js: ler('travessia-v1.js'), contrato: ler('contratos/travessia-v1.json'), html: ler('casa-fonte.html'), css: ler('verdelaranja.css'), sql: ler('supabase/migrations/20261212100000_ora_travessia_diaria.sql'), vercel: ler('vercel.json'), sqlD: ler('supabase/migrations/20261212110000_ora_travessia_directa.sql') };
assert.deepEqual(validar(real), []);
const estragos = [
  ['js', 'r.toca > 0 && r.traz > 0 && r.passa > 0', 'r.toca > 0'],
  ['js', 's / PHI + v', 's + v'],
  ['js', "if (v === null) return;", 'v = v || 0;'],
  ['js', 'return String(a.dia) < String(b.dia) ? -1 : 1;', 'return 0;'],
  ['js', 'r.medido === true &&', ''],
  ['js', "u[g] > 0 ? 'g-visto' : 'g-zero'", "'g-visto'"],
  ['js', '49 * 3600', '999 * 3600'],
  ['js', 'if (!u || !medido(u)) return null;', 'if (!u) return null;'],
  ['contrato', '"sigma": 0.236068', '"sigma": 0.3'],
  ['html', 'id="g-passa"', 'id="g-x"'],
  ['html', 'src="/travessia-v1.js"', 'src="/x.js"'],
  ['css', '.g-visto', '.g-visto{color:var(--laranja)}.g-visto'],
  ['sql', 'interno is false', 'true'],
  ['sql', 'not in (402, 409)', 'not in (999)'],
  ['sql', "<> 'HEAD'", "<> 'X'"],
  ['sql', 'count(a.id) > 0 as medido', 'true as medido'],
  ['sql', 'before update or delete or truncate', 'before truncate'],
  ['sql', 'enable row level security', 'disable row level security'],
  ['vercel', 'ora_travessia_diaria?', 'ora_acessos_log?'],
  ['vercel', 'ora_travessia_directa_diaria?', 'ora_pedidos_directos?'],
  ['html', 'id="travessiaDirecta"', 'id="x"'],
  ['js', 'if (!linhas) return', 'if (false) return'],
  ['sqlD', "classe <> 'orum_declarado'", 'true'],
  ['sqlD', "where via = 'vercel-directa'", 'where true'],
  ['sqlD', "check (dia >= date '2026-12-13')", ''],
  ['sqlD', 'count(a.id) > 0 as medido', 'true as medido'],
];
let n = 0;
for (const [f, de, para] of estragos) {
  assert.ok(real[f].includes(de), `estrago sem alvo: ${de}`);
  let r; try { r = validar({ ...real, [f]: real[f].split(de).join(para) }); } catch (err) { r = [err.message]; }
  assert.ok(r.length, `estrago não apanhado: ${f} ${de}`); n++;
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: n }));
