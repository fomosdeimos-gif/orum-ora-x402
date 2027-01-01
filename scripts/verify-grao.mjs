// Verifica grao-v1.js, a migração do grão e o seu lugar na casa: só conta o que veio de fora, por ler não é zero, a previsão é anterior ao dia. Sem rede.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const AGORA = Date.parse('2026-12-28T20:00:00Z'), MIN = 60000, H = 60 * MIN;
const base = (o = {}) => ({ lido_em: '2026-12-28T19:59:00+00:00', usdc_externo: 0.002, pagamentos_externos: 1, pagadores_externos: 1, primeiro_em: '2026-12-28T18:24:00+00:00', pagamentos_internos: 26, por_classificar: 0,
  previsao: { dia: '2026-12-29', probabilidade: 0.0625, dias_lidos: 30, dias_com_grao: 1, registado_em: '2026-12-28T19:57:57+00:00' }, prova: { conferidas: 0, com_grao: 0, brier: null, brier_sempre_zero: null }, ...o });
function conferir(js, html, sql, tes, obs, css, semanaSql) {
  const m = { exports: {} }; vm.runInNewContext(js, { module: m, Date, isFinite, Math, String }); const { grao, VISTA } = m.exports;
  let r = grao(base(), AGORA);
  assert.equal(r.linha, '1 pagamento, de 1 pagador. O primeiro grão chegou a 28/12/2026. 26 testes nossos à parte.');
  assert.equal(r.valor, '0,002'); for (const x of [null, -1, '2']) assert.equal(grao(base({ usdc_externo: x }), AGORA).valor, '—'); assert.equal(grao(base({ usdc_externo: 0 }), AGORA).valor, '0');
  assert.equal(r.previsao, '6,3%'); assert.equal(r.regra, 'Amanhã, 29/12/2026: a hipótese de chegar um pagamento de fora. Houve grão em 1 dos últimos 30 dias.'); assert.equal(r.prova, 'Nenhuma previsão conferida ainda.');
  assert.ok(grao(base({ pagamentos_externos: 0, pagadores_externos: 0, primeiro_em: null }), AGORA).linha.startsWith('Ainda nada de fora. 26'));
  // Bitcoin: diz-se em sats, só quando a conta e o valor existem
  const B = { pagamentos_btc_externos: 1, sats_externos: 790 };
  assert.ok(grao(base(B), AGORA).linha.includes(' Em Bitcoin: 1 pagamento, 790 sats. 26')); assert.ok(grao(base({ ...B, pagamentos_externos: 0, pagadores_externos: 0, primeiro_em: null }), AGORA).linha.startsWith('Nada de fora em USDC. Em Bitcoin: 1'));
  for (const x of [{ sats_externos: 0 }, { sats_externos: '9' }, { pagamentos_btc_externos: 0 }, { pagamentos_btc_externos: null }]) assert.doesNotMatch(grao(base({ ...B, ...x }), AGORA).linha, /Bitcoin/);
  // o regresso: só se diz com leitura, e só depois de ter vindo alguém
  assert.ok(grao(base({ pagadores_que_voltaram: 0 }), AGORA).linha.includes('28/12/2026. Ninguém voltou noutro dia. 26')); assert.ok(grao(base({ pagadores_que_voltaram: 1 }), AGORA).linha.includes(' 1 voltou noutro dia.')); assert.ok(grao(base({ pagadores_que_voltaram: 2 }), AGORA).linha.includes(' 2 voltaram noutro dia.'));
  for (const g of [{}, { pagadores_que_voltaram: null }, { pagadores_que_voltaram: -1 }, { pagamentos_externos: 0, pagadores_externos: 0, pagadores_que_voltaram: 0 }]) assert.doesNotMatch(grao(base(g), AGORA).linha, /volt/);
  assert.ok(grao(base({ por_classificar: 2 }), AGORA).linha.includes('2 entradas esperam confirmação.'));
  // sem leitura, velha, do futuro ou torta: por ler, nunca zero
  for (const g of [null, {}, base({ lido_em: '2026-12-28T19:40:00Z' }), base({ lido_em: '2026-12-28T20:20:00Z' })]) { r = grao(g, AGORA); assert.equal(r.previsao, '—'); for (const k of ['linha', 'regra', 'prova']) assert.match(r[k], /por ler/); }
  for (const x of [null, -1, 1.5, '1']) assert.match(grao(base({ pagamentos_externos: x }), AGORA).linha, /por ler/);
  // as sete marcas: sete dias seguidos que acabam hoje; torta, velha ou com pagamentos a mais fica por ler, e zero é cova, não falta
  const S = (ns, fim = '2026-12-28') => ({ pagamentos_externos: 4, pagadores_externos: 3, pagamentos_btc_externos: 0, sats_externos: 0, sete_dias: ns.map((pagamentos, i) => ({ dia: new Date(Date.parse(fim) - (6 - i) * 24 * H).toISOString().slice(0, 10), pagamentos })) });
  const igual = (x, y) => assert.equal(JSON.stringify(x), JSON.stringify(y));
  r = grao(base(S([0, 0, 0, 0, 1, 2, 1])), AGORA); igual(r.semana, [0, 0, 0, 0, 1, 2, 1]); assert.equal(r.semanaLinha, 'Sete dias: 4 pagamentos de fora.');
  assert.equal(grao(base(S([0, 0, 0, 0, 0, 0, 0])), AGORA).semanaLinha, 'Sete dias: nada de fora.'); igual(grao(base({ ...S([0, 0, 0, 0, 1, 2, 2]), pagamentos_btc_externos: 1, sats_externos: 9 }), AGORA).semana, [0, 0, 0, 0, 1, 2, 2]);
  for (const g of [{}, S([0, 0, 0, 1, 2, 1]), S([0, 0, 0, 0, 0, 1, 2, 1]), S([0, 0, 0, 0, 1, 2, 1], '2026-12-27'), S([0, 0, 0, 0, 1, 2, 2]), S([0, 0, 0, 0, 1, -1, 1]), { ...S([0, 0, 0, 0, 1, 2, 1]), lido_em: '2026-12-28T19:40:00Z' }]) { r = grao(base(g), AGORA); assert.equal(r.semana, null); assert.equal(r.semanaLinha, 'Sete dias: por ler.'); }
  { const pecas = {}, marcas = { children: Array.from({ length: 7 }, () => ({})), setAttribute: (k, v) => { marcas[k] = v; } }, doc = { getElementById: (id) => (id === 'graoSemana' ? marcas : (pecas[id] ??= {})) }, classes = () => marcas.children.map((x) => x.className).join();
    m.exports.mostrar(doc, grao(base({ ...S([0, 0, 0, 1, 2, 3, 9]), pagamentos_externos: 15 }), AGORA)); assert.equal(classes(), 'd0,d0,d0,d1,d2,d3,d3'); assert.ok(marcas['aria-label'].endsWith(': 0, 0, 0, 1, 2, 3, 9.')); assert.equal(pecas.graoSemanaLinha.textContent, 'Sete dias: 15 pagamentos de fora.');
    m.exports.mostrar(doc, grao(null, AGORA)); assert.equal(classes(), ',,,,,,'); assert.match(marcas['aria-label'], /por ler/); m.exports.mostrar({ getElementById: () => null }, grao(null, AGORA)); }
  assert.match(html, /id="graoSemana" role="img" aria-label="[^"]*por ler\."><i><\/i>(<i><\/i>){6}<\/span>/);
  const corDe = (seletor) => css.split('\n').filter((l) => l.startsWith(seletor)).join(); assert.match(corDe('#graoSemana .d1'), /#ff9a2e/); assert.doesNotMatch(corDe('#graoSemana .d0') + corDe('#graoSemana i'), /#ff|laranja/, 'sem pagamento não há laranja');
  assert.ok(semanaSql.includes("classificacao = 'externo_confirmado' and (registado_em at time zone 'UTC')::date = s.dia") && semanaSql.includes("cl = 'externo_confirmado' and (registado_em at time zone 'UTC')::date = s.dia"));
  // quem pagou e quem voltou: uma peça por pagador, as de quem voltou primeiro; uma conta impossível fica por ler
  const Q = (n, p, v) => grao(base({ pagamentos_externos: n, pagadores_externos: p, pagadores_que_voltaram: v }), AGORA);
  igual(Q(7, 5, 2).quem, [5, 2]); assert.equal(Q(7, 5, 2).quemLinha, '5 pagadores de fora; 2 voltaram noutro dia.'); assert.equal(Q(2, 1, 1).quemLinha, '1 pagador de fora; 1 voltou noutro dia.'); assert.equal(Q(1, 1, 0).quemLinha, '1 pagador de fora; ninguém voltou noutro dia.'); assert.equal(Q(0, 0, 0).quemLinha, 'Ainda ninguém de fora pagou em USDC.');
  for (const q of [[6, 5, 2], [9, 2, 3], [3, 0, 0], [0, 1, 0], [7, 5, null], [7, 5, -1], [7, 5.5, 1]]) { assert.equal(Q(...q).quem, null, q.join()); assert.equal(Q(...q).quemLinha, 'Quem pagou: por ler.'); }
  assert.equal(grao(null, AGORA).quemLinha, 'Quem pagou: por ler.');
  { const pecas = { children: Array.from({ length: 12 }, () => ({})) }, doc = { getElementById: (id) => (id === 'graoQuem' ? pecas : null) }, ver = (...q) => { m.exports.mostrar(doc, Q(...q)); return pecas.children.map((x) => x.className).join(''); };
    assert.equal(ver(7, 5, 2), 'vvppp'); assert.equal(ver(20, 13, 2), ''); assert.equal(ver(7, 5, null), ''); }
  assert.match(html, /id="graoQuem" aria-hidden="true">(<i><\/i>){12}<\/span> <span id="graoQuemLinha">Quem pagou: por ler\./); assert.match(corDe('#graoQuem .v'), /#f6d680/);
  // a previsão: só de hoje ou de amanhã, escrita antes de o dia começar, e nunca 0 nem 1
  const P = (o, t = AGORA, lido = t) => grao(base({ lido_em: new Date(lido).toISOString(), previsao: { ...base().previsao, ...o } }), t);
  assert.ok(P({}, AGORA + 5 * H).regra.startsWith('Hoje, 29/12/2026')); assert.equal(P({}, AGORA + 29 * H).previsao, '—');
  for (const o of [{ registado_em: '2026-12-29T00:00:01Z' }, { probabilidade: 0 }, { probabilidade: 1 }, { dia: '2026-12-31' }, { dias_lidos: null }]) assert.equal(P(o).previsao, '—');
  assert.equal(grao(base({ prova: { conferidas: 3, com_grao: 1, brier: 0.31, brier_sempre_zero: 0.333333 } }), AGORA).prova, '3 previsões conferidas, 1 com grão. Erro 0,31; dizer sempre «nada» daria 0,333333.');
  assert.doesNotMatch(js, /innerHTML|method:|sb_secret_|localStorage/); assert.ok(VISTA.includes('/rest/v1/ora_grao_publico?'));
  for (const id of ['graoLinha', 'graoPrevisao', 'graoRegra', 'graoProva']) for (const h of [html, obs]) assert.equal(h.split(`id="${id}"`).length, 2, id);
  assert.ok(html.includes('<script src="/grao-v1.js" defer></script>'));
  assert.ok(obs.includes('id="graoValor"') && obs.includes('src="/grao-v1.js"') && obs.indexOf('id="graoValor"') < obs.indexOf('id="successProbability"'), 'no observatório o grão vem antes da série antiga');
  // a base: a previsão é privada, anterior ao dia e só se acrescenta; o externo exige classificação confirmada
  for (const t of ["(registado_em at time zone 'UTC') < dia::timestamp", 'before update or delete on public.ora_grao_previsoes', 'before truncate on public.ora_grao_previsoes', 'enable row level security', 'revoke all on public.ora_grao_previsoes from anon, authenticated', 'public.ora_grao_prever() from public, anon, authenticated', "where cl = 'externo_confirmado') as usdc_externo", "where cl not in ('externo_confirmado','interno')) as por_classificar", "p.status = 'verificado_onchain'"]) assert.ok(sql.includes(t), t);
  assert.ok(tes.includes('ora_grao_publico') && !tes.includes('ultimo_snapshot'), 'a contabilidade tem de ler o registo vivo');
}
const real = [ler('grao-v1.js'), ler('casa-fonte.html'), ler('supabase/migrations/20261228201000_grao_de_fora.sql'), ler('api/tesouraria.js'), ler('observatorio.html'), ler('verdelaranja.css'), ler('supabase/migrations/20261230111500_grao_sete_dias.sql')];
conferir(...real);
const estragos = [[0, 'p + v <= n && ', ''], [0, 'v <= p && ', ''], [0, ' && (p > 0) === (n > 0)', ''], [0, 'r.quem[0] <= pecas.children.length', 'true'], [0, "k < cabe[1] ? 'v'", "k < 0 ? 'v'"], [1, 'id="graoQuem"', 'id="x"'], [0, 'VELHA = 15 * 60000', 'VELHA = 9e9'], [0, "Date.parse(p.registado_em) < inicio && ", ''], [0, 'agoraMs < inicio + DIA && ', ''], [0, 'inicio - agoraMs <= DIA && ', ''], [0, 'p.probabilidade > 0 && ', ''], [0, "Math.floor(x) === x", 'true'], [0, "'Ainda nada de fora.'", "'Zero.'"], [0, 'e.textContent = x[1]', 'e.innerHTML = x[1]'],
  [1, 'id="graoPrevisao"', 'id="x"'], [2, "where cl = 'externo_confirmado') as usdc_externo", ') as usdc_externo'], [2, 'before update or delete', 'before delete'], [2, 'enable row level security', 'disable row level security'], [2, "< dia::timestamp", '< now()'], [3, 'ora_grao_publico?', 'ora_aprendizagem_ultimo_snapshot_publica?'], [4, 'id="graoValor"', 'id="x"'], [0, 'g.usdc_externo >= 0', 'true'], [0, '!== (hoje - 6 + i) * DIA', '=== 1'], [0, 'w.length !== 7 || ', ''], [0, 'soma <= g.pagamentos_externos + g.pagamentos_btc_externos', 'true'], [0, ' || !conta(w[i].pagamentos)', ''], [0, 'Math.min(r.semana[i], 3)', '1'], [1, 'id="graoSemana"', 'id="x"'], [5, '#graoSemana .d0{background:#6e4122', '#graoSemana .d0{background:#ff9a2e'], [6, "cl = 'externo_confirmado' and (reg", '(reg'], [0, 'g.pagamentos_btc_externos > 0 && g.sats_externos > 0', 'true'], [0, 'conta(g.sats_externos) && ', ''], [0, 'g.pagamentos_externos > 0 && conta(g.pagadores_que_voltaram)', 'true']];
for (const [i, de, para] of estragos) { assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de); const x = [...real]; x[i] = x[i].replaceAll(de, () => para); assert.throws(() => conferir(...x), undefined, 'estrago não apanhado: ' + de); }
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
