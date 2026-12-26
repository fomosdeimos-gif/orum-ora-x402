// Verifica o enxame e os batedores: o número e a cor são lidos, o centro só acende com pagamento externo, sem leitura não há átomos, os batedores só perguntam. Sem rede.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AGORA = Date.parse('2026-12-26T10:00:00Z'), MIN = 60000, iso = (t) => new Date(t).toISOString();
const carregar = (src) => { const m = { exports: {} }; vm.runInNewContext(src, { module: m, Date, isFinite, Math }); return m.exports; };
const BAT = [{ porta: 'cdp', estado: 'ausente', voltou_em: iso(AGORA - 9 * MIN) }, { porta: 'payai', estado: 'encontrada', voltou_em: iso(AGORA - 9 * MIN) }];
const batida = (e = {}, usdc = 0, idade = 4) => ({ batido_em: iso(AGORA - idade * MIN), usdc_externo: usdc, enxame: { origens: 150, pediram: 47, robos: 89, fundidos: 0, batedores: BAT, ...e } });
function tela() { const usos = []; const c = new Proxy({ createRadialGradient: () => ({ addColorStop: (_, q) => usos.push(q) }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, q) => { t[k] = q; usos.push(String(q)); return true; } }); return { c, usos }; }

function conferir(src, rede, html, css, sql) {
  const m = carregar(src), ver = (b) => m.enxame(b, AGORA), linha = (b) => m.linhas(ver(b));
  assert.equal(linha(batida())[0], '150 origens em 24 h: 103 passaram, 47 chegaram à porta paga, nenhuma se fundiu. 89 dizem-se robôs.');
  assert.equal(linha(batida())[1], 'Os batedores voltaram: Coinbase, a ORUM não está lá; PayAI, a ORUM está lá.');
  // um átomo por origem, e as cores contam o que foi lido
  let a = Array.from(m.atomos(ver(batida()), 3, 140)); assert.equal(a.length, 150); assert.equal(a.filter((p) => p.tipo === 'misto').length, 47);
  assert.ok(a.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.hypot(p.x, p.y) + p.r < 166));
  assert.deepEqual(JSON.stringify(m.atomos(ver(batida()), 3, 140)), JSON.stringify(a)); assert.notEqual(JSON.stringify(m.atomos(ver(batida()), 9, 140)), JSON.stringify(a));
  a = m.atomos(ver(batida({ origens: 1000, pediram: 300 })), 0, 140); assert.ok(a.length <= 221 && a.length > 150); assert.ok(linha(batida({ origens: 1000, pediram: 300 }))[0].includes('Cada átomo vale 5 origens'));
  assert.equal(m.atomos(ver(batida({ origens: 0, pediram: 0, robos: 0 })), 0, 140).length, 0); assert.ok(linha(batida({ origens: 0, pediram: 0, robos: 0 }))[0].startsWith('0 origens'));
  // o dedo molda e larga: ninguém nasce, morre ou muda de cor; ao longe nada mexe; depois volta tudo ao lugar
  a = Array.from(m.atomos(ver(batida()), 3, 140)); const D = [{ x: 30, y: 20, de: 1, ate: null }], mol = Array.from(m.moldar(a, D, 3));
  assert.equal(mol.length, a.length); assert.deepEqual(mol.map((p) => p.tipo), a.map((p) => p.tipo));
  const longe = (p) => Math.hypot(p.x - 30, p.y - 20); assert.ok(a.some((p, i) => longe(mol[i]) - longe(p) > 15)); assert.ok(a.every((p, i) => longe(p) < 78 ? longe(mol[i]) >= longe(p) : mol[i].x === p.x && mol[i].y === p.y));
  assert.ok(Array.from(m.moldar(a, [{ ...D[0], ate: 3 }], 12)).every((p, i) => Math.hypot(p.x - a[i].x, p.y - a[i].y) < .1)); assert.ok(html.includes('a conta não muda'));
  // só acende com pagamento confirmado e valor lido na mesma batida
  assert.equal(ver(batida({ fundidos: 2 }, 0)).fundidos, 0); assert.equal(ver(batida({ fundidos: 2 }, null)).fundidos, 0); assert.equal(ver(batida({ fundidos: 2 }, 1.2)).fundidos, 2);
  assert.ok(linha(batida({ fundidos: 2 }, 1.2))[0].includes('2 pagamentos de fora confirmados'));
  const cores = (b) => { const t = tela(); m.pintar(t.c, 380, 340, ver(b), 2); return t.usos.join(); };
  assert.ok(!cores(batida()).includes('#ff6a1a')); assert.ok(!cores(batida({ fundidos: 2 }, 0)).includes('#ff6a1a')); assert.ok(cores(batida({ fundidos: 2 }, 1)).includes('#ff6a1a'));
  // sem leitura, velha, do futuro ou impossível: nenhum átomo
  for (const b of [null, {}, batida({}, 0, 31), batida({}, 0, -9), batida({ origens: '150' }), batida({ origens: -1 }), batida({ pediram: 151 }), batida({ robos: 151 }), batida({ fundidos: null }), { ...batida(), enxame: null }]) {
    assert.equal(ver(b), null); assert.equal(m.atomos(null, 0, 140).length, 0); assert.equal(linha(b)[0], 'O enxame: por ler.'); assert.ok(!/a5dc45/.test(cores(b)));
  }
  for (const b of [[], 'x', [{ porta: 'x', estado: 'ausente', voltou_em: iso(AGORA) }], [{ ...BAT[0], estado: 'comprou' }], [{ ...BAT[0], voltou_em: iso(AGORA - 14 * 60 * MIN) }]]) assert.equal(linha(batida({ batedores: b }))[1], 'Os batedores: por ler.');
  assert.doesNotMatch(src, /innerHTML|fetch\(|localStorage/); assert.ok(src.includes("'(prefers-reduced-motion:reduce)'") && src.includes("contains('motion-paused')"));
  // a casa
  assert.ok(rede.includes('usdc_externo,enxame') && rede.includes('ORUMEnxame.receber(ultima)'));
  for (const id of ['enxame', 'enxameLinha', 'batedoresLinha']) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.indexOf('/enxame-v1.js') > 0 && html.indexOf('/enxame-v1.js') < html.indexOf('/rede-v1.js'));
  assert.ok(html.includes('Cada átomo é uma origem, não uma pessoa') && html.includes('O centro só acende com um pagamento de fora confirmado') && html.includes('o movimento é desenho')); assert.ok(css.includes('.enxame{'));
  // a base: os batedores só fazem GET a dois catálogos, sem chaves; nada privado sai
  assert.deepEqual([...new Set([...sql.matchAll(/https:\/\/([\w.-]+)/g)].map((x) => x[1]))], ['api.cdp.coinbase.com', 'facilitator.payai.network']);
  assert.doesNotMatch(sql, /http_post|http_delete|authorization|vault|usdc_movimento_total|\bdelete\b|grant /i); assert.equal((sql.match(/net\.http_get/g) ?? []).length, 2); assert.ok(sql.includes("interval '350 minutes'"));
  assert.ok(sql.includes('sum(pagamentos), 0) from ora_sustento_diario') && sql.includes("interno is false and origem_hash is not null") && sql.includes("'ORUM-%', 'ORA-%', 'PostgreSQL%'"));
  assert.ok(sql.includes("lower(a->>'payTo') = lower(p_endereco)") && sql.includes("j->'pagination'->>'total' = '0'"));
  for (const f of ['ora_batedores_voar()', 'ora_enxame_contar()', 'ora_rede_bater_enxame()', 'ora_batedores_julgar(integer, text, text)']) assert.ok(sql.includes(`revoke all on function public.${f} from public, anon, authenticated`), f);
  assert.ok(sql.includes('enable row level security') && sql.includes('revoke all on public.ora_batedores_voos from public, anon, authenticated'));
}
const real = [ler('enxame-v1.js'), ler('rede-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.css'), ler('supabase/migrations/20261226100232_ora_enxame_batedores.sql')];
conferir(...real);
const estragos = [
  [0, "usdc > 0 ? e.fundidos : 0", 'usdc >= 0 ? e.fundidos : 0'], [0, "typeof usdc === 'number' && usdc > 0 ? e.fundidos : 0", 'e.fundidos'], [0, 'if (x.fundidos) {', 'if (true) {'], [0, 'idade <= SONO', 'true'], [0, 'idade >= -ADIANTE', 'true'],
  [0, 'e.pediram > e.origens', 'false'], [0, '|| e.robos > e.origens', ''], [0, 'misto = i < m', 'misto = i <= m'], [0, 'passaram: e.origens - e.pediram', 'passaram: e.origens'], [0, 'if (!x) return [];', 'if (!x) x = {pediram:3,passaram:9,vale:1};'],
  [0, 'MAX = 220', 'MAX = 9999'], [0, '13 * 3600000', '9e15'], [0, "ausente: 'a ORUM não está lá'", "ausente: 'a ORUM está lá'"], [0, 'if (!x) { c.setLineDash', 'if (false) { c.setLineDash'],
  [0, '1 - l / PALMA', '0'], [0, 'if (l >= PALMA) return;', ''], [0, '* Math.exp(-Math.max(0, t - d.ate) / VOLTA)', ''], [0, 'r: p.r, tipo: p.tipo', "r: p.r, tipo: 'misto'"],
  [1, 'ORUMEnxame.receber(ultima)', 'x'], [2, 'uma origem, não uma pessoa', 'uma pessoa'], [2, 'O centro só acende com um pagamento de fora confirmado', 'O centro acende'], [2, 'id="batedoresLinha"', 'id="y"'], [3, '.enxame{', '.x{'],
  [4, 'net.http_get(', 'net.http_post('], [4, 'facilitator.payai.network', 'exemplo.org'], [4, "interval '350 minutes'", "interval '3 minutes'"], [4, "= lower(p_endereco)", 'is not null'], [4, "'ORUM-%', 'ORA-%'", "'X-%'"], [4, 'sum(pagamentos)', 'sum(pagamentos_onchain_total)'], [4, 'enable row level security', 'disable row level security'],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), `estrago sem alvo: ${de}`);
  const x = [...real]; x[i] = x[i].replace(de, () => para);
  assert.throws(() => conferir(...x), undefined, `estrago não apanhado: ${de}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
