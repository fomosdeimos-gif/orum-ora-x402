// Verifica as 107 células: a cor vem da prova, nada acende sozinho, sem leitura não é zero, e a mão que regista o azul não é a que o aceita. Sem rede.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AGORA = Date.parse('2026-12-27T10:00:00Z');
const carregar = (src) => { const m = { exports: {} }; vm.runInNewContext(src, { module: m, Date, Math }); return m.exports; };
const batida = (c = {}, idade = 4) => ({ batido_em: new Date(AGORA - idade * 60000).toISOString(), enxame: { celulas: { total: 107, verde: [1, 2, 37], laranja: [], azul: [], ...c } } });

function conferir(src, rede, html, css, sql) {
  const m = carregar(src), ver = (b) => m.celulas(b, AGORA), diz = (b) => m.linha(ver(b));
  // as células são exactamente as obras do registo, com o ORO ao centro
  assert.deepEqual(Array.from(m.OBRAS).sort((a, b) => a - b), ler('ancora/obras-107.txt').trim().split('\n').map((l) => Number(l.split('\t')[0])));
  assert.equal(m.OBRAS[0], 2); assert.deepEqual({ ...m.lugar(0) }, { x: 0, y: 0 });
  const ps = Array.from(m.OBRAS, (_, i) => m.lugar(i)); assert.ok(ps.every((p) => Math.hypot(p.x, p.y) + 8.5 < 190));
  assert.ok(ps.every((p, i) => ps.every((q, j) => j <= i || Math.hypot(p.x - q.x, p.y - q.y) > 16)), 'as células não se tocam');
  assert.equal(diz(batida()), '3 de 107 obras já receberam resposta. Nenhuma paga de fora. Nenhuma aplicada por alguém de fora.');
  assert.equal(diz(batida({ laranja: [37], azul: [37, 2] })), '3 de 107 obras já receberam resposta. Pagas de fora: 1. Aplicadas por alguém de fora: 2.');
  // cada cor só com a sua causa
  assert.deepEqual([4, 37].map((n) => m.classe(ver(batida()), n)), ['celula', 'celula verde']);
  assert.equal(m.classe(ver(batida({ laranja: [37] })), 37), 'celula verde laranja'); assert.equal(m.classe(ver(batida({ azul: [4] })), 4), 'celula azul'); assert.equal(m.classe(null, 37), 'celula por-ler');
  // velha, do futuro ou impossível: por ler
  for (const b of [null, {}, batida({}, 31), batida({}, -9), { ...batida(), enxame: null }, batida({ total: 100 }), batida({ verde: null }), batida({ verde: [6] }), batida({ verde: [109] }), batida({ verde: ['1'] }), batida({ verde: [1, 1] }), batida({ azul: undefined }), batida({ laranja: 3 })]) { assert.equal(ver(b), null); assert.equal(diz(b), 'As células: por ler.'); }
  assert.doesNotMatch(src, /innerHTML|fetch\(|localStorage/);
  // a casa
  assert.ok(rede.includes('ORUMCelulas.receber(ultima)')); assert.ok(html.indexOf('/celulas-v1.js') > 0 && html.indexOf('/celulas-v1.js') < html.indexOf('/rede-v1.js'));
  for (const t of ['id="celulas"', 'id="celulasLinha"', 'quase sempre da ORA', 'com prova aceite por outra mão', 'alguém de fora a pagou']) assert.ok(html.includes(t), t);
  for (const t of ['.celula.verde .corpo{', '.celula.laranja .aro{', '.celula.azul .centro{', '.celula.por-ler .corpo{']) assert.ok(css.includes(t), t);
  // a base
  for (const t of ["p.status = 'verificado_onchain'", "k.classificacao = 'externo_confirmado'", 'lower(trim(v.mao)) <> lower(trim(a.mao))', 'order by v.id desc limit 1', 'u on u.aceite', "prova_url ~ '^https://'", "(:|$)"]) assert.ok(sql.includes(t), t);
  assert.equal((sql.match(/before update or delete/g) ?? []).length, 2); assert.equal((sql.match(/enable row level security/g) ?? []).length, 2);
  assert.doesNotMatch(sql, /\bgrant\b|net\.http|vault/i); assert.ok(sql.includes('revoke all on public.ora_celulas_azul, public.ora_celulas_azul_revisoes from public, anon, authenticated'));
  for (const f of ['ora_celulas_contar()', 'ora_rede_bater_enxame()', 'ora_celulas_so_acrescentar()']) assert.ok(sql.includes(`revoke all on function public.${f} from public, anon, authenticated`), f);
}
const real = [ler('celulas-v1.js'), ler('rede-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.css'), ler('supabase/migrations/20261227091500_ora_celulas.sql')];
conferir(...real);
const estragos = [
  [0, 'idade <= SONO', 'true'], [0, 'idade >= -ADIANTE', 'true'], [0, 'c.total !== OBRAS.length', 'false'], [0, 'k !== 6', 'true'], [0, 'OBRAS.indexOf(v[i]) < 0 ||', ''], [0, '|| v.indexOf(v[i]) !== i', ''], [0, 'v && l && a ?', 'v ?'],
  [0, "if (!x) return 'celula por-ler';", "if (!x) return 'celula';"], [0, "x.verde.indexOf(n) < 0 ? ''", "false ? ''"], [0, "x.azul.indexOf(n) < 0 ? ''", "x.verde.indexOf(n) < 0 ? ''"], [0, "x.laranja.indexOf(n) < 0 ? ''", "x.verde.indexOf(n) < 0 ? ''"], [0, "if (!x) return 'As células: por ler.';", "if (!x) return '0 de 107';"], [0, '17.2 *', '12 *'],
  [1, 'ORUMCelulas.receber(ultima)', 'x'], [2, 'quase sempre da ORA', 'de muitos'], [2, 'com prova aceite por outra mão', 'com palavra nossa'], [2, 'id="celulasLinha"', 'id="z"'], [3, '.celula.azul .centro{', '.x{'],
  [4, "= 'externo_confirmado'", "<> 'x'"], [4, 'lower(trim(v.mao)) <> lower(trim(a.mao))', 'true'], [4, 'u on u.aceite', 'u on true'], [4, 'order by v.id desc limit 1', 'limit 1'], [4, 'before update or delete', 'before delete'], [4, 'enable row level security', 'disable row level security'], [4, 'revoke all on public.ora_celulas_azul,', 'grant all on public.ora_celulas_azul,'],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), `estrago sem alvo: ${de}`);
  const x = [...real]; x[i] = x[i].replace(de, () => para);
  assert.throws(() => conferir(...x), undefined, `estrago não apanhado: ${de}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
