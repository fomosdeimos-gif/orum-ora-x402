// Verifica rede-v1.js e a migração da rede: cada forma tem uma causa lida, o laranja só acende com receita externa, sem leitura não é zero. Sem rede.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AGORA = Date.parse('2026-12-26T10:00:00Z'), MIN = 60000;
const carregar = (src) => { const m = { exports: {} }; vm.runInNewContext(src, { module: m, Date, isFinite }); return m.exports; };
const batida = (o = {}, usdc = 0, quando = AGORA - 4 * MIN) => ({ batido_em: new Date(quando).toISOString(), usdc_externo: usdc, calor: 'por_acender', agentes: Object.entries({ pulso: 'vivo', 'porta-origem': 'vivo', 'porta-directa': 'atrasado', 'passagem-origem': 'zero', 'passagem-directa': 'houve_passagem', tesouraria: usdc > 0 ? 'aceso' : 'zero', ...o }).map(([nome, estado]) => ({ nome, estado })) });

function conferir(src, html, css, sql) {
  const m = carregar(src), estados = (b, t = AGORA) => Array.from(m.rede(b, t).pecas, (p) => p.estado);
  let r = m.rede(batida(), AGORA);
  assert.deepEqual(estados(batida()), ['vivo', 'vivo', 'atrasado', 'zero', 'houve_passagem', 'zero']);
  assert.deepEqual(Array.from(r.pecas, (p) => p.cor), ['verde', 'verde', 'verde', 'laranja', 'laranja', 'laranja']);
  assert.equal(r.linha, '2 de 3 verdes acordados. Calor: por acender. Batida há 4 min.');
  r = m.rede(batida({}, 1.5), AGORA); assert.equal(r.pecas[5].estado, 'aceso'); assert.ok(r.linha.includes('aceso, 1,5 USDC de fora'));
  // só a tesouraria acende, e só com valor; um verde nunca acende nem um laranja vive de presença
  assert.equal(estados(batida({ tesouraria: 'aceso' }, 0))[5], 'lisa'); assert.equal(estados(batida({ 'passagem-origem': 'aceso' }, 2))[3], 'lisa');
  assert.equal(estados(batida({ pulso: 'aceso' }, 2))[0], 'lisa'); assert.equal(estados(batida({ tesouraria: 'vivo' }))[5], 'lisa');
  // sem leitura não é zero; velha, do futuro ou torta não diz estados
  assert.equal(estados(batida({ pulso: 'sem_leitura' }))[0], 'lisa'); assert.ok(m.rede(batida({}, null), AGORA).linha.includes('Calor: por ler'));
  for (const b of [null, {}, batida({}, 0, AGORA - 31 * MIN), batida({}, 3, AGORA + 9 * MIN), { ...batida(), agentes: 'x' }]) { assert.ok(estados(b).every((e) => e === 'lisa')); assert.doesNotMatch(m.rede(b, AGORA).linha, /acender|aceso|acordados/); }
  assert.equal(m.rede(null, AGORA).linha, 'A rede: por ler.'); assert.ok(m.rede(batida({}, 0, AGORA - 31 * MIN), AGORA).linha.includes('dorme'));
  // só lê, só a vista pública, sem escrever HTML
  assert.doesNotMatch(src, /innerHTML|method:|sb_secret_|localStorage/); assert.ok(m.VISTA.includes('/rest/v1/ora_rede_publica?'));
  assert.ok(html.includes('id="rede"') && html.includes('id="redeLinha"') && html.includes('<script src="/rede-v1.js" defer></script>') && html.includes('Liso: por ler. O laranja só acende com um pagamento de fora confirmado na cadeia'));
  for (const c of ['e-vivo', 'e-atrasado', 'e-zero', 'e-houve_passagem', 'e-aceso', 'e-lisa']) assert.ok(css.includes('.rede .' + c + ' i{') || css.includes('.rede .' + c + ' i,'), c);
  assert.ok(css.includes('body.motion-paused .rede i{animation:none!important}') && css.includes('.rede i{animation:none!important}}'));
  // a base: privada, só acrescenta, e o calor vem só do sustento externo
  assert.ok(sql.includes('from ora_sustento_diario') && sql.includes('sum(usdc_recebido)')); assert.doesNotMatch(sql, /http_post|http_get|\bdelete\b|\bupdate\b|usdc_movimento_total/i);
  assert.ok(sql.includes('enable row level security') && sql.includes('revoke all on function public.ora_rede_bater() from public, anon, authenticated') && sql.includes('revoke all on public.ora_rede_batidas from public, anon, authenticated'));
  assert.equal((sql.match(/grant /gi) ?? []).join(), 'grant '); assert.ok(sql.includes("check ((calor = 'aceso') = (coalesce(usdc_externo, 0) > 0))"));
}
const real = [ler('rede-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.css'), ler('supabase/migrations/20261226093913_ora_rede_batidas.sql')];
conferir(...real);
const estragos = [
  [0, 'SONO = 30 * 60000', 'SONO = 9e9'], [0, 'idade >= -ADIANTE', 'true'], [0, "a[0] === 'tesouraria' && usdc > 0", 'true'], [0, "a[0] === 'tesouraria' && ", ''], [0, ' && usdc > 0)', ')'],
  [0, 'lido && PODE[a[1]][lido.estado]', 'lido'], [0, ": 'lisa';\n", ": 'zero';\n"], [0, "usdc === null ? 'por ler'", "usdc === null ? 'por acender'"], [0, "p.estado === 'vivo'", 'true'], [0, 'textContent = p.nome', 'innerHTML = p.nome'],
  [1, 'id="rede"', 'id="x"'], [1, 'O laranja só acende com um pagamento de fora confirmado na cadeia', 'Acende com presença'], [2, '.rede .e-zero i{', '.x{'], [2, 'body.motion-paused .rede i', '.x'],
  [3, 'sum(usdc_recebido)', 'sum(usdc_movimento_total)'], [3, 'revoke all on public.ora_rede_batidas', 'grant all on public.ora_rede_batidas'], [3, 'enable row level security', 'disable row level security'], [3, "check ((calor = 'aceso')", "check (('x' = 'aceso')"],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), `estrago sem alvo: ${de}`);
  const x = [...real]; x[i] = x[i].replace(de, () => para);
  assert.throws(() => conferir(...x), undefined, `estrago não apanhado: ${de}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
