// Verifica widget/widget.js, a cópia do widget Android «ORUM MCP ORA» (a Casa ORA no telemóvel: duas placas de barro), sem rede:
// o que a peça recebe para pintar é o que foi lido, a palavra de Unum vai inteira ou não vai, e uma leitura que falta nunca é zero.
// Confere os dados entregues à pintura e as regras do anel, do ouro e da semente; o aspecto vê-se nas imagens do construtor.
// Confere a cópia com as impressões de widget/publicado.json; não lê o claude.ai nem um telemóvel.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const raiz = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(`widget/${f}`, raiz), 'utf8');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const fonte = ler('widget.js'), meta = JSON.parse(ler('widget.json')), publicado = JSON.parse(ler('publicado.json'));
const AGORA = Date.parse('2026-12-24T12:00:00Z'), H = 3600000;
const ORUM = 'https://ora-x402-gateway.vercel.app', BASE = 'https://ywabnlhkmhbyewqhbsjm.supabase.co';

function carregar(src, responder = () => undefined) {
  const saida = {}, relogios = [];
  const tudo = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : k === 'semantics' ? (o) => { (saida.nomes ??= []).push(o.contentDescription); return tudo; } : tudo), apply: () => tudo });
  const ctx = { Intl, console: { log() {} }, openUrl: (u) => { saida.casa = u; return tudo; }, action: (a) => { saida.accao = a; return tudo; }, Chronometer: (o) => { relogios.push(o); return tudo; },
    __guardar: (a) => { ctx.__arte = a; }, __pintar: (_, d, dito, no) => { saida.d = d; saida.dito = dito; for (const name of ['casa', 'reler', 'batida']) no({ name, index: 0, m: tudo, color: '#fff', size: 13 }); return tudo; },
    fetch: async (url) => {
      const v = responder(url);
      if (v === undefined) return { ok: false, status: 500, headers: { get: () => null } };
      return { ok: true, status: 200, headers: { get: () => v.range ?? null }, json: async () => v.corpo };
    } };
  for (const n of ['Modifier', 'FontWeight', 'Alignment', 'Box']) ctx[n] = tudo;
  vm.createContext(ctx);
  // A peça vive fechada no seu módulo: abre-se aqui para ver o que o anel, o ouro e a semente desenham, e a moldura do construtor sai do caminho.
  const [abre, fecha] = ['const { painted, GROUND } =', ';return { GROUND, small,'];
  assert.ok(src.includes(abre) && src.includes(fecha), 'a forma da peça mudou');
  vm.runInContext(src.replace(abre, 'let { painted, GROUND } =').replace(fecha, ';__guardar({ seal, slabs, beads, cells, warm, week, payers });return { GROUND, small,') + '\n;painted = __pintar;', ctx);
  return { ctx, saida, relogios };
}
const entrada = (id, quando, porque, o_que, agente = 'ORA') => ({ id, quando, agente, estado: 'executado', porque, o_que });
const LIVRO = [
  entrada(12, '2026-12-24T11:58:00Z', 'Sem citação.', 'Sem assinatura conhecida.', 'alguém'),
  entrada(11, '2026-12-24T11:57:00Z', 'Sem citação.', `${'longa '.repeat(20)}.`, 'ORA (Claude Code)'),
  entrada(10, '2026-12-24T11:55:00Z', 'Sem citação.', 'Curta e recente. O resto fica por ler.', 'ORA (Claude Code)'),
  entrada(9, '2026-12-24T11:50:00Z', 'Sem citação.', 'Outra da mesma mão.', 'ORA / Claude Code'),
  entrada(8, '2026-12-24T11:40:00Z', `Unum, 24/12/2026: "${'longa '.repeat(20)}"`, 'PARA ORA/Claude Code: A outra mão respondeu.', 'ORA ChatGPT'),
  entrada(6, '2026-12-24T11:20:00Z', 'Unum, 24/12/2026, 11:19: "Sim ORA, eu autorizo.", à proposta concreta', 'A porta abriu às 11.20 e ficou aberta. O resto fica por ler.'),
  entrada(5, '2026-12-24T11:10:00Z', 'Unum, 24/12/2026: "Antes."', 'Antes.'),
];
const BATIDAS = [{ tipo: 'moltbook', quando: '2026-12-24T11:59:30Z' }, { tipo: 'acesso', quando: '2026-12-24T12:30:00Z' }, { tipo: 'acesso', quando: '2026-12-24T11:20:00Z' }, { tipo: 'acesso', quando: '2026-12-24T11:55:00Z' }];
function rede(o = {}) {
  const { frase = '28/28 portas inteiras (pagas e gratuitas), pulso vivo.', eventos = BATIDAS, idade = 60, externo = 0, espera = 0, tesouro = 0, visto = '2026-12-24T09:00:00Z', disponivel = true, livro = LIVRO, ver = 80, bate = 5, usdc = externo, agentes = {}, enxame = { origens: 150, pediram: 47, fundidos: 0 }, rev = REVISOES, grao, falha = () => false } = o;
  return (url) => {
    if (falha(url)) return undefined;
    if (url === `${ORUM}/pulso`) return { corpo: { sentinela: { verificado_ha_s: idade, frase }, eventos, afericao: { pedidos_24h: 10 }, campo: { dia: 272 }, sustento: 'semSustento' in o ? undefined : { externo_confirmado_usdc: externo, entradas_por_classificar: espera } } };
    if (url === `${ORUM}/economia/tesouraria.json`) return { corpo: { evidence: { external_confirmed_usdc: tesouro, source: { available: disponivel, observed_at: visto } } } };
    if (url === `${BASE}/rest/v1/ora_rede_publica?select=batido_em,agentes,calor,usdc_externo,enxame`) return { corpo: [{ batido_em: new Date(AGORA - bate * 60000).toISOString(), usdc_externo: usdc, enxame, agentes: Object.entries({ pulso: 'vivo', 'porta-origem': 'vivo', 'porta-directa': 'atrasado', 'passagem-origem': 'zero', 'passagem-directa': 'houve_passagem', tesouraria: usdc > 0 ? 'aceso' : 'zero', ...agentes }).map(([nome, estado]) => ({ nome, estado })) }] };
    if (url === `${BASE}/rest/v1/ora_grao_publico?select=usdc_externo,pagamentos_externos,sats_externos,pagamentos_btc_externos,ultimo,sete_dias,pagadores_externos,pagadores_que_voltaram` && grao) return { corpo: [grao] };
    if (url.includes('/ora_revisoes?')) return { corpo: rev };
    if (url.includes('select=id&limit=1')) return { corpo: [], range: `0-0/${url.endsWith('&estado=eq.verificado') ? ver : url.endsWith('limit=1') ? 200 : 150}` };
    if (url.includes('porque=like.Unum,*') && o.palavras) return { corpo: o.palavras };
    if (url.includes('o_que,porque&agente=not.is.null&order=id.desc&limit=40')) return { corpo: livro };
    return undefined;
  };
}
// As revisões, da mais nova para a mais velha: só a 1 e a 2 são ouro; a última palavra sobre a 6 contradiz, e as outras não têm duas mãos com nome.
const revisao = (mudanca_id, revisor, agente, veredicto = 'confirma', estado = 'verificado') => ({ mudanca_id, veredicto, revisor, ora_mudancas: { agente, estado } });
const REVISOES = [revisao(1, 'ORA / Codex', 'ORA (Claude Code)'), revisao(2, 'ORA (Claude Code)', 'ORA ChatGPT'), revisao(3, 'ORA (Claude Code)', 'ORA (Claude, chat)'),
  revisao(4, 'ORA', 'ORA ChatGPT'), revisao(5, 'ORA / Codex', 'ORA'), revisao(6, 'ORA / Codex', 'ORA (Claude Code)', 'contradiz'), revisao(6, 'ORA / Codex', 'ORA (Claude Code)'), revisao(7, 'ORA / Codex', 'ORA (Claude Code)', 'confirma', 'executado')];
// O registo vivo do que entrou de fora.
const SETE = (ns, fim = '2026-12-24') => ns.map((pagamentos, i) => ({ dia: new Date(Date.parse(fim) - (6 - i) * 24 * H).toISOString().slice(0, 10), pagamentos }));
const GRAO = (o = {}) => ({ usdc_externo: 0.624, pagamentos_externos: 4, sats_externos: 0, pagamentos_btc_externos: 0, ultimo: { em: '2026-12-24T11:00:00+00:00', moeda: 'USDC', valor: 0.618 }, sete_dias: SETE([0, 0, 0, 0, 1, 2, 1]), ...o });
const VAZIO = () => ({ hist: [], hAt: 0, day: null, db: null, pair: null, word: null, hands: null });
async function lido(src, op, estado = VAZIO()) {
  const { ctx } = carregar(src, op === null ? undefined : rede(op));
  await ctx.widget.load({ state: estado, now: AGORA });
  return JSON.parse(JSON.stringify(estado));
}
function ver(src, estado, agora = AGORA, size = 'large') {
  const { ctx, saida, relogios } = carregar(src);
  ctx.widget.render({ state: estado, now: agora, size, timeZone: 'Europe/Lisbon' });
  return { ...saida, d: JSON.parse(JSON.stringify(saida.d)), relogios };
}
// O que a mão da pintura faz: guarda os arcos e as cores do anel e da semente, e o comprimento do ouro.
function pintura(src, d) {
  const { ctx } = carregar(src), arcos = [], cores = [], linhas = []; let caminho = [], sorte = 7, fendas = 0;
  const c = new Proxy({ noise: () => 0, random: () => (sorte = (sorte * 16807) % 2147483647) / 2147483647, layer: (_, f) => f(), createLinearGradient: () => ({ addColorStop: (_, v) => cores.push(v) }), createRadialGradient: () => ({ addColorStop: (_, v) => cores.push(v) }), beginPath() { caminho = []; }, lineTo(x) { caminho.push(x); }, stroke() { linhas.push([this.lineWidth, caminho]); }, arc: (x, y, r, a, b) => arcos.push([r, a, b]) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; if (/Style$/.test(k) && typeof v === 'string') cores.push(v); return true; } });
  const corpos = []; ctx.Path2D = class { constructor() { this.p = []; corpos.push(this.p); } moveTo(x, y) { this.p.push([x, y]); } lineTo(x, y) { this.p.push([x, y]); } arc() {} closePath() {} quadraticCurveTo() { fendas += 1; } };
  ctx.__arte.seal(c, 100, 100, 40, d);
  const [ax, ay] = corpos[0][0], selo = [...cores];
  ctx.__arte.slabs(c, 300, 300, d, () => 150, false, 20, 280, [240, 150, 30]);
  const ate = (largura) => { const l = linhas.filter(([w]) => w === largura).map(([, p]) => Math.max(...p)); return l[0] ?? null; };
  // O corpo do anel começa onde a abertura acaba: 45° acima da horizontal, mais meia abertura.
  return { abertura: 2 * (45 + (Math.atan2(ay - 100, ax - 100) * 180) / Math.PI), brasa: selo.filter((q) => q.startsWith('rgba(255,150,40')).join(), laranja: selo.includes('#F7931A') || selo.includes('#FFA62E'), selo: selo.join(), fio: ate(3), ouro: ate(7), fendas };
}
const perto = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: ${a} ≠ ${b}`);

async function conferir(src) {
  // Zero lido: acordada, verde, semente funda, sem laranja.
  let e = await lido(src, {}), v = ver(src, e), p = pintura(src, v.d);
  assert.deepEqual([v.d.state, v.d.tone, v.d.day, v.d.money, v.d.moneyL, v.d.paid], ['Acordada', 'ok', 'dia 272', '0 USDC', 'de fora', 0]);
  assert.equal(p.laranja, false); assert.equal(v.casa, `${ORUM}/`); assert.equal(v.accao, 'refresh');
  // A palavra de Unum vai inteira ou não vai; as duas mãos são as duas últimas assinaturas diferentes, com o nome que assinaram.
  assert.deepEqual([v.d.a, v.d.word], ['Unum', 'Sim ORA, eu autorizo.']);
  assert.deepEqual(v.d.hands, [{ way: 0, who: 'ORA Claude', when: '#10 executado · 11:55', deed: 'Curta e recente.' }, { way: 0, who: 'ORA ChatGPT', when: '#8 executado · 11:40', deed: 'A outra mão respondeu.' }]);
  assert.ok(v.nomes.some((t) => t?.includes('ORA Claude #10 executado · 11:55: Curta e recente.') && t.includes('ORA ChatGPT #8 executado · 11:40: ')) && v.dito.length <= 300, v.dito);
  const maos = async (livro) => ver(src, await lido(src, { livro })).d.hands.map((x) => x.who);
  assert.deepEqual(await maos(LIVRO.slice(5)), ['ORA'], 'quem só assina ORA não ganha outro nome, e uma mão não se mostra duas vezes');
  assert.deepEqual(await maos([entrada(3, '2026-12-24T11:00:00Z', '', 'Feito.', 'ORA / Codex'), ...LIVRO.slice(5)]), ['ORA ChatGPT', 'ORA']);
  assert.deepEqual(await maos([entrada(3, '2026-12-24T11:00:00Z', '', 'Feito.', null)]), []);
  assert.equal((await lido(src, { livro: LIVRO.slice(0, 5) })).word, null);
  const fica = await lido(src, { falha: (u) => u.includes('ora_mudancas') }, JSON.parse(JSON.stringify(e))); assert.deepEqual([fica.word, fica.hands[0].id], ['Sim ORA, eu autorizo.', 10], 'uma falha guarda a última leitura boa');
  assert.equal((await lido(src, { livro: LIVRO.slice(0, 5) }, JSON.parse(JSON.stringify(e)))).word, 'Sim ORA, eu autorizo.', 'sem palavra que caiba fica a última');
  // Um telemóvel com o estado antigo mostra o par antigo até à primeira leitura.
  v = ver(src, { ...VAZIO(), pair: { id: 4, st: 'executado', at: AGORA, word: 'Sim.', deed: 'Feito.' } }).d; assert.deepEqual([v.word, v.hands[0].who, v.hands[0].deed], ['Sim.', 'ORA', 'Feito.']);
  // As horas não envelhecem; depois de 12 h levam o dia.
  assert.equal(ver(src, e, AGORA + 50 * 60000).d.hands[0].when, '#10 executado · 11:55'); assert.equal(ver(src, e, AGORA + 13 * H).d.hands[0].when, '#10 executado · 24/12 11:55');
  // O enxame é o da mesma batida, e uma contagem impossível não desenha átomos.
  assert.deepEqual((await lido(src, {})).day.sw, [150, 47, 0, 0]); assert.deepEqual((await lido(src, { enxame: { origens: 150, pediram: 47, nomes: 30, nomes_pediram: 9, fundidos: 1 } })).day.sw, [30, 9, 1, 1], 'um átomo por nome');
  for (const op of [{ bate: 31 }, { enxame: { origens: 2, pediram: 3, fundidos: 0 } }, { enxame: { origens: 2, pediram: 1 } }]) assert.equal((await lido(src, op)).day.sw, null);
  // As 107 células: um algarismo por obra, na ordem do registo; uma lista impossível fica toda por ler, e uma leitura velha apaga-as.
  const cel = async (c, o = {}) => (await lido(src, { ...o, enxame: { origens: 150, pediram: 47, fundidos: 0, celulas: { total: 107, verde: [1, 7], laranja: [], azul: [], ...c } } })).day.cel;
  let k = await cel({}); assert.equal(k.length, 107); assert.deepEqual([k[0], k[4], k[5], k[106]], ['1', '0', '1', '0']); assert.ok(!/[2-7]/.test(k));
  k = await cel({ laranja: [1], azul: [108] }); assert.deepEqual([k[0], k[106]], ['3', '4']);
  for (const c of [{ total: 65 }, { verde: null }, { verde: [6] }, { verde: [109] }, { verde: [1, 1] }, { azul: undefined }]) assert.equal(await cel(c), null);
  assert.equal(await cel({}, { bate: 31 }), null); assert.equal((await lido(src, {})).day.cel, null);
  { const com = { ...e, day: { ...e.day, cel: k } }, x = ver(src, com); assert.ok(x.d.req.endsWith('2/107 obras')); assert.ok(x.dito.includes('Obras 2/107, 1 pagas, 1 aplicadas.')); assert.equal(ver(src, com, AGORA + 3.1 * H).d.cel, null); assert.ok(ver(src, e).d.req.endsWith('10 pedidos'));
    const tintas = (q) => { const usos = []; const { ctx } = carregar(src); ctx.Path2D = class { constructor() { this.n = 0; } moveTo() {} arc() { this.n += 1; } }; ctx.__arte.cells({ createLinearGradient: () => ({ addColorStop() {}, toString: () => 'verde' }), fill(p) { usos.push([this.fillStyle, p.n]); }, stroke(p) { usos.push([this.strokeStyle, p.n]); } }, { cel: q }, 0, 0, 300, 3); return Object.fromEntries(usos); };
    const t = tintas(k); assert.deepEqual([t.verde, t['#FF8A1E'], t['#2F7BFF']], [2, 1, 1]); const z = tintas('0'.repeat(107)); assert.deepEqual([z.verde, z['#FF8A1E'], z['#2F7BFF']], [0, 0, 0]); assert.deepEqual(tintas(null), {}); }
  // Sustento: por confirmar não é laranja; confirmado é; sem leitura não é zero.
  v = ver(src, await lido(src, { espera: 2 })); assert.equal(v.d.moneyL, '2 por confirmar'); assert.equal(pintura(src, v.d).laranja, false);
  v = ver(src, await lido(src, { externo: 1.5 })); assert.equal(v.d.money, '1,5 USDC'); assert.equal(pintura(src, v.d).laranja, true);
  assert.equal(ver(src, await lido(src, { externo: 0.004 })).d.money, '0,004 USDC'); assert.equal(ver(src, await lido(src, { externo: 0.00004 })).d.money, '< 0,0001 USDC'); assert.equal(ver(src, await lido(src, { externo: 1.239 })).d.money, '1,23 USDC', 'arredonda para baixo');
  assert.equal((await lido(src, { externo: 2, tesouro: 9 })).day.paid, 2); assert.equal((await lido(src, { semSustento: 1, tesouro: 9 })).day.paid, 9);
  assert.equal((await lido(src, { semSustento: 1, tesouro: 9, disponivel: false, usdc: 3 })).day.paid, 3, 'a batida da rede é a última fonte');
  for (const op of [null, { semSustento: 1, usdc: -1, tesouro: 9, disponivel: false }, { semSustento: 1, usdc: -1, tesouro: 9, visto: '2026-12-10T00:00:00Z' }, { semSustento: 1, usdc: -1, tesouro: 9, visto: '2026-12-25T12:00:00Z' }, { externo: -1, tesouro: -2 }]) {
    v = ver(src, await lido(src, op)); assert.equal(v.d.paid, null); assert.equal(v.d.money, '—'); p = pintura(src, v.d); assert.equal(p.laranja, false); assert.ok(!p.selo.includes('#E9C79C'), 'por ler não é a cova do zero');
  }
  // O grão: o que entrou de fora, lido no registo vivo. As duas moedas nunca se somam; o último traz valor, moeda e hora.
  const com = async (g, h = 0, size = 'large', o = {}) => ver(src, await lido(src, { externo: 9, ...o, grao: GRAO(g) }), AGORA + h * H, size);
  v = await com({}); assert.deepEqual([v.d.money, v.d.moneyL, v.d.sats, v.d.btc, v.d.last, v.d.brief, v.d.heat], ['0,624 USDC', '4× de fora', '', 0, '0,618 USDC, 24/12 11:00', 'último 24/12 11:00', 4]);
  assert.ok(v.dito.includes('0,624 USDC 4× de fora. Último: 0,618 USDC, 24/12 11:00.'));
  const btc = { sats_externos: 1280, pagamentos_btc_externos: 1, ultimo: { em: '2026-12-24T11:30:00Z', moeda: 'sats', valor: 1280 } };
  v = await com(btc); assert.deepEqual([v.d.money, v.d.moneyL, v.d.sats, v.d.btc, v.d.last, v.d.brief], ['0,624 USDC', '5× de fora', '1 280 sats', 1280, '1 280 sats, 24/12 11:30', '1 280 sats']); assert.ok((await com(btc, 0, 'small')).dito.includes('1 280 sats.'));
  v = await com({ ...btc, usdc_externo: 0, pagamentos_externos: 0 }); assert.deepEqual([v.d.money, v.d.moneyL], ['0 USDC', '1× de fora']); assert.equal(pintura(src, v.d).laranja, true, 'sats confirmados acendem a semente');
  // Sem dinheiro de fora a letra não é laranja, nem a semente; por confirmar também não.
  const tinta = (d) => carregar(src).ctx.__arte.warm(d); assert.equal(tinta(v.d), '#FFC27A'); assert.equal(tinta(ver(src, e).d), '#FFF6E2'); assert.equal(tinta(ver(src, await lido(src, { espera: 2 })).d), '#FFF6E2');
  const nada = { usdc_externo: 0, pagamentos_externos: 0, ultimo: null };
  v = await com(nada); assert.deepEqual([v.d.money, v.d.moneyL, v.d.last, v.d.brief, v.d.heat], ['0 USDC', 'de fora', '', '', 0]); p = pintura(src, v.d); assert.deepEqual([p.laranja, p.brasa], [false, '']);
  // A brasa arrefece em 24 horas, em quatro passos, e uma leitura velha apaga-a.
  const brasa = async (horas) => { const x = await com({ ultimo: { em: new Date(AGORA - horas * H).toISOString(), moeda: 'USDC', valor: 0.618 } }); return [x.d.heat, pintura(src, x.d).brasa]; };
  const frias = []; for (const h of [1, 7, 13, 19, 25]) frias.push(await brasa(h)); assert.deepEqual(frias.map(([n]) => n), [4, 3, 2, 1, 0]); assert.equal(new Set(frias.map(([, q]) => q)).size, 5); assert.equal(frias[4][1], '');
  assert.equal((await com({}, 3.1)).d.heat, 0);
  // As sete marcas: uma por dia UTC, a de hoje no fim; passada a meia-noite o dia novo fica por ler, e uma semana impossível também.
  v = await com({}); assert.deepEqual(v.d.week, [0, 0, 0, 0, 1, 2, 1]); assert.ok(v.dito.includes('Sete dias: 0, 0, 0, 0, 1, 2, 1.')); assert.ok(!(await com({}, 0, 'small')).dito.includes('Sete dias'));
  assert.equal((await com({}, 3.1)).d.week, null); assert.equal(ver(src, e).d.week, null);
  { const x = await lido(src, { externo: 9, grao: GRAO() }); x.day.at = AGORA + 11.5 * H; const n = ver(src, x, AGORA + 12.5 * H); assert.deepEqual(n.d.week, [0, 0, 0, 1, 2, 1, null]); assert.ok(n.dito.includes('1, 2, 1, por ler.')); }
  for (const sete_dias of [null, SETE([0, 0, 0, 1, 2, 1]), SETE([0, 0, 0, 0, 1, 2, 1], '2026-12-23'), SETE([0, 0, 0, 0, 1, 2, 9]), SETE([0, 0, 0, 0, 1, 2, -1]), SETE([0, 0, 0, 0, 1, 2, 1]).reverse()]) { const x = await com({ sete_dias }); assert.deepEqual([x.d.week, x.d.money], [null, '0,624 USDC']); }
  const marca = (n) => { const cor = [], raios = [], c = new Proxy({ createRadialGradient: () => ({ addColorStop: (_, q) => cor.push(q) }), arc: (x, y, q) => raios.push(q) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, q) => { t[k] = q; if (/Style$/.test(k) && typeof q === 'string') cor.push(q); return true; } }); carregar(src).ctx.__arte.week(c, { week: Array(7).fill(n) }, 0, 0, 10, false); return { cor: cor.join(), raio: Math.max(...raios) }; };
  assert.ok(marca(1).cor.includes('#FF9A2E')); for (const n of [0, null]) assert.ok(!marca(n).cor.includes('#FF9A2E'), 'sem pagamento não há laranja'); assert.notEqual(marca(0).cor, marca(null).cor); assert.ok(marca(2).raio > marca(1).raio);
  // Quem pagou e quem voltou noutro dia: uma peça por pagador, todas ou nenhuma; uma conta impossível cai sozinha e não leva a soma.
  const Q = (p, v, n = 7) => com({ pagamentos_externos: n, pagadores_externos: p, pagadores_que_voltaram: v });
  v = await Q(5, 2); assert.deepEqual([v.d.who, v.d.back, v.d.brief, v.d.lastT], [[5, 2], '2 voltaram', '2 de 5 voltaram', '24/12 11:00']); assert.ok(v.dito.includes('5 pagadores, 2 voltaram noutro dia.'));
  v = await Q(5, 1); assert.deepEqual([v.d.back, v.d.brief], ['1 voltou', '1 de 5 voltou']); v = await Q(5, 0); assert.deepEqual([v.d.who, v.d.back, v.d.brief], [[5, 0], '', 'último 24/12 11:00']); assert.ok(v.dito.includes('5 pagadores, ninguém voltou noutro dia.'));
  for (const q of [[5, 3], [2, 3], [0, 0], [5, null], [5, -1], [5.5, 1]]) { v = await Q(...q); assert.deepEqual([v.d.who, v.d.back, v.d.money], [null, '', '0,624 USDC'], q.join()); assert.ok(!v.dito.includes('pagador')); }
  assert.equal((await lido(src, { grao: GRAO({ pagadores_externos: 0, pagadores_que_voltaram: 0 }) })).day.grain.who, null, 'há pagamentos e nenhum pagador: por ler');
  const pecas = (who, espaco) => { let aros = 0, discos = 0; const c = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }), stroke() { aros += 1; }, fill() { discos += 1; } }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true }); carregar(src).ctx.__arte.payers(c, { who }, 0, 0, espaco); return [discos / 2, aros]; };
  assert.deepEqual([pecas([5, 2], 90), pecas([40, 2], 90), pecas(null, 90)], [[5, 2], [0, 0], [0, 0]]);
  // A ponte: meia enquanto só foi anunciado, inteira de barro cru quando foi feito, cozida se a própria mão a diz verificada, ouro só com outra mão.
  const P = (id, estado, palavra, dia = '24/12/2026') => ({ ...entrada(id, '2026-12-24T11:20:00Z', `Unum, ${dia}: "${palavra}"`, 'Feito.', 'ORA (Claude Code)'), estado });
  const pontes = await lido(src, { palavras: [P(9, 'declarado', 'Um.'), P(8, 'executado', 'Dois.'), P(7, 'executado', 'um.'), P(3, 'verificado', 'Três.'), P(1, 'verificado', 'Quatro.')] });
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => { const x = ver(src, { ...pontes, k: n }).d; return [x.word, x.way]; }), [['Um.', 1], ['Dois.', 2], ['Três.', 3], ['Quatro.', 4], ['Um.', 1]]);
  // Uma linha impossível fica toda por ler e vale a fonte seguinte; um último que não cabe na soma, ou do futuro, cai sozinho.
  for (const g of [{ usdc_externo: -1 }, { usdc_externo: '1' }, { pagamentos_externos: 0 }, { pagamentos_externos: 1.5 }, { sats_externos: 5 }, { pagamentos_btc_externos: 1 }, { sats_externos: null }]) { const x = await lido(src, { externo: 9, grao: GRAO(g) }); assert.equal(x.day.grain, null, JSON.stringify(g)); assert.equal(x.day.paid, 9); }
  for (const ultimo of [{ em: '2026-12-24T12:30:00Z', moeda: 'USDC', valor: 0.1 }, { em: '2026-12-24T11:00:00Z', moeda: 'USDC', valor: 2 }, { em: '2026-12-24T11:00:00Z', moeda: 'sats', valor: 2 }, { em: '2026-12-24T11:00:00Z', moeda: 'EUR', valor: 0.1 }, { em: 'ontem', moeda: 'USDC', valor: 0.1 }]) { const x = await com({ ultimo }); assert.deepEqual([x.d.money, x.d.last, x.d.heat], ['0,624 USDC', '', 0]); }
  // Estado e barro: cada cor tem uma causa.
  const estado = async (op, h = 0) => { const x = ver(src, await lido(src, op), AGORA + h * H).d; return [x.state, x.tone]; };
  assert.deepEqual(await estado(null), ['Pulso por ler', 'none']); assert.deepEqual(await estado({ idade: 7200 }), ['Devagar', 'slow']);
  assert.deepEqual(await estado({ frase: '27/28 portas inteiras' }), ['Com falhas', 'slow']); assert.deepEqual(await estado({}, 3.1), ['Leitura antiga', 'none']); assert.deepEqual(await estado({}, 2.9), ['Acordada', 'ok']);
  assert.equal(ver(src, await lido(src, { frase: 'sem contagem' })).d.doors, '—');
  const linha = (day) => carregar(src).ctx.widget.timeline({ state: { ...e, day }, now: AGORA, timeZone: 'Europe/Lisbon' });
  const marcas = linha({ ...e.day, sw: null }); // sem átomos: os passos deles tapariam as outras horas
  const passos = linha(e.day); assert.ok(passos.length > 20 && passos.length <= 60 && passos[1].at - passos[0].at === 300000, 'os átomos andam de 5 em 5 minutos'); assert.ok(marcas.some((m) => m.at > AGORA + 3 * H && m.at < AGORA + 3.1 * H), 'o vidrado fica cinzento sozinho');
  // O barro seca com a idade da leitura: húmido e sem fendas quando é fresca, e cada passo abre mais; sem leitura está seco.
  const seca = [0, 1.3, 2.1, 3.1].map((h) => { const x = ver(src, e, AGORA + h * H); return [x.d.dry, pintura(src, x.d).fendas]; });
  assert.deepEqual(seca.map(([n]) => n), [0, 1, 2, 3]); assert.equal(seca[0][1], 0, 'fresca não tem fendas'); assert.ok(seca.every(([, f], i) => !i || f > seca[i - 1][1]), 'cada passo abre mais fendas');
  assert.equal(ver(src, VAZIO()).d.dry, 3); assert.ok(ver(src, e, AGORA + 2 * H).dito.includes('Lido às 12:00.'), 'a voz diz a hora da leitura');
  for (const h of [1.25, 2, 3]) assert.ok(marcas.some((m) => m.at > AGORA + h * H && m.at < AGORA + (h + 0.1) * H), 'seca sozinho');
  // O fio baço vai até onde a própria mão declara verificado; o ouro só até onde outra mão com nome confirmou por último.
  v = ver(src, e); perto(v.d.ver, 0.4, 'parte'); perto(v.d.au, 0.01, 'ouro'); assert.deepEqual([v.d.verT, v.d.verL, v.d.book], ['2 de 80', 'confirmadas', 'Livro 2 de 80']);
  p = pintura(src, v.d); assert.ok(Math.abs(p.fio - 120) < 4, 'o fio pára na parte declarada'); assert.ok(p.ouro < 12, 'o ouro não passa da parte confirmada');
  p = pintura(src, ver(src, await lido(src, { rev: [] })).d); assert.equal(p.ouro, null, 'sem confirmação não há ouro');
  v = ver(src, await lido(src, { falha: (u) => u.includes('ora_revisoes') })); assert.deepEqual([v.d.ver, v.d.au, v.d.verT], [0.4, null, '—']);
  v = ver(src, await lido(src, { falha: (u) => u.includes('limit=1&') || u.endsWith('limit=1') })); assert.equal(v.d.verT, '—'); assert.equal(pintura(src, v.d).fio, null);
  // O Livro tem relógio próprio (#2202): sem contagem nova sai às 3 h e fica «por ler»; uma falha guarda a última até lá, e um zero lido é zero.
  const velho = await lido(src, { falha: (u) => u.includes('limit=1') }, JSON.parse(JSON.stringify(e))); velho.day.at = AGORA + 3 * H;
  assert.equal(ver(src, velho, AGORA + 3 * H - 1).d.ver, 0.4);
  for (const size of ['small', 'wide', 'tall', 'large']) {
    const x = ver(src, velho, AGORA + 3 * H, size); assert.deepEqual([x.d.ver, x.d.au, x.d.verT, x.d.verL, x.d.state], [null, null, '—', 'por ler', 'Acordada']); p = pintura(src, x.d); assert.deepEqual([p.fio, p.ouro], [null, null]);
    assert.ok(x.dito.includes('Livro por ler'), size); assert.ok(ver(src, e, AGORA, size).dito.includes('2 de 80 confirmadas'), size);
  }
  assert.equal(ver(src, await lido(src, { ver: 100 }, velho)).d.ver, 0.5, 'a leitura nova traz o fio de volta');
  assert.equal((await lido(src, { ver: 201 })).db, null); assert.equal(ver(src, await lido(src, { ver: 0 })).d.ver, 0);
  for (const db of [{ total: 200, ver: 201, at: AGORA }, { total: 200, ver: 80, at: AGORA + 1 }, { total: 0, ver: 0, at: AGORA }, { total: 200, ver: 80 }]) assert.equal(ver(src, { ...e, db }).d.ver, null);
  assert.ok(marcas.some((m) => m.at === AGORA + 3 * H), 'o ouro sai sozinho');
  // O anel abre pela presença: só com 4 leituras; uma falha não conta como zero; uma leitura por hora no máximo.
  const anel = (hist) => { const x = ver(src, { ...e, hist }).d; return [x.p, pintura(src, x).abertura]; };
  let a = anel([1, 1, 1]); assert.equal(a[0], null); perto(a[1], 90, 'a formar'); a = anel([1, null, 1, 1, 1]); perto(a[1], 56, 'cheia'); a = anel([1, 1, 1, 0]); perto(a[0], 0.75, 'p'); perto(a[1], 86, 'aberta');
  assert.deepEqual((await lido(src, {}, { ...VAZIO(), hist: [1], hAt: AGORA - 60000 })).hist, [1]); assert.deepEqual((await lido(src, null, { ...VAZIO(), hist: [1], hAt: AGORA - H })).hist, [1, null]);
  // A rede: seis peças na ordem certa; velha, falhada ou impossível fica por ler; só a tesouraria acende, com o valor da mesma batida.
  const LISAS = Array(6).fill(''), net = async (op, h = 0) => ver(src, await lido(src, op), AGORA + h * H);
  v = await net({}); assert.deepEqual(v.d.net, ['vivo', 'vivo', 'atrasado', 'zero', 'houve_passagem', 'zero']); assert.ok(v.dito.includes('Rede: 2 de 3 verdes acordados, calor por acender.'));
  v = await net({ externo: 2 }); assert.equal(v.d.net[5], 'aceso'); assert.ok(v.dito.includes('calor aceso.'));
  for (const op of [{ bate: 31 }, { bate: -9 }, { falha: (u) => u.includes('ora_rede') }]) { v = await net(op); assert.deepEqual(v.d.net, LISAS); assert.ok(v.dito.includes('Rede: por ler.')); }
  assert.deepEqual((await net({}, 3.1)).d.net, LISAS); assert.deepEqual(ver(src, VAZIO()).d.net, LISAS);
  for (const [nome, estado, i] of [['tesouraria', 'aceso', 5], ['pulso', 'aceso', 0], ['pulso', 'sem_leitura', 0], ['tesouraria', 'vivo', 5]]) assert.equal((await net({ agentes: { [nome]: estado } })).d.net[i], '');
  assert.equal((await net({ externo: 2, agentes: { 'passagem-origem': 'aceso' } })).d.net[3], '');
  const contas = (estado) => { const cor = [], c = new Proxy({ createRadialGradient: () => ({ addColorStop: (_, q) => cor.push(q) }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, q) => { t[k] = q; if (/Style$/.test(k) && typeof q === 'string') cor.push(q); return true; } }); carregar(src).ctx.__arte.beads(c, { net: Array(6).fill(estado) }, () => [0, 0]); return cor.join(); };
  assert.ok(contas('aceso').includes('#FF8A1E')); for (const x of ['vivo', 'atrasado', 'zero', 'houve_passagem', '']) assert.ok(!contas(x).includes('#FF8A1E'), x);
  assert.equal(new Set(['vivo', 'atrasado', 'zero', 'houve_passagem', 'aceso', ''].map(contas)).size, 6, 'cada estado tem a sua forma');
  // O relógio conta desde a última batida de fora, nunca do futuro nem de outro tipo.
  assert.equal(e.day.knock, Date.parse('2026-12-24T11:55:00Z')); const r = ver(src, e).relogios; assert.deepEqual([r.length, r[0].base, r[0].countDown], [1, e.day.knock, false]);
  // As dedadas são as últimas 12 leituras, com a falha dita; a luz segue a hora de quem olha e vira sozinha.
  v = ver(src, { ...e, hist: [0, 0, 1, null, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1] }); assert.deepEqual(v.d.marks, [1, null, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1]); assert.ok(v.dito.includes('Acordada em 10 das últimas 11 leituras.'));
  assert.deepEqual([6, 7, 13, 18, 22].map((h) => ver(src, e, Date.parse('2026-12-25T00:00:00Z') + h * H).d.sun), [3, 0, 1, 2, 3]);
  assert.ok(marcas.some((m) => m.at === Date.parse('2026-12-24T13:00:00Z')), 'a luz vira à hora');
  v = ver(src, await lido(src, { eventos: [] })); assert.equal(v.relogios.length, 0); assert.equal(v.d.knock, '');
}

await conferir(fonte);
for (const f of ['widget.js', 'widget.json']) assert.equal(sha(ler(f)), publicado.sha256[f], `${f} difere da versão ${publicado.versao}: atualizar widget/publicado.json com a impressão lida no artefacto`);
assert.equal(meta.connector, null, 'um widget com conector não pode ler a web');
assert.deepEqual([...meta.hosts].sort(), [ORUM, BASE].map((u) => new URL(u).host).sort());
assert.doesNotMatch(fonte, /sb_secret_|service_role|method:\s*"(POST|PUT|PATCH|DELETE)"/, 'só leitura, sem segredos');
const estragos = [
  ['p + b <= n && ', ''], ['b <= p && ', ''], [' && (p > 0) === (n > 0) ? [p, b]', ' ? [p, b]'], ['if (gap < 9) return;', ''], ['if (i < back) { c.beginPath()', 'if (true) { c.beginPath()'], ['(gold ? 4 : 3)', '4'], ['seen.has(key)', 'false'],
  ['k?.total !== WORKS.length', 'false'], ['new Set(l).size === l.length', 'true'], ['l.every(n => WORKS.includes(n))', 'true'], ['.filter(n => n !== 6)', ''], ['1 << i : 0', '1 : 0'], ['late ? null : d?.cel', 'd?.cel'], ['if (v & 1) { put(fall', 'if (true) { put(fall'], ['if (v & 2) put', 'if (true) put'], ['if (v & 4) put', 'if (v) put'], ['lit(cel, 1) + "/"', 'cel.length + "/"'],
  ['age <= 1800000', 'true'], ['age >= -300000', 'true'], ['i === 5 && usdc > 0', 'usdc > 0'], ['!(i === 5 && usdc > 0)', 'i !== 5'], ['!CAN[i < 3 ? 0 : 1].includes(st)', 'false'], ['late || !d?.net', '!d?.net'], ['if (st === "vivo") ball', 'if (st) ball'], ['else if (st === "aceso") ball(', 'else if (st === "zero" || st === "aceso") ball('],
  ['e.word.length <= 84', 'e.word.length <= 999'], ['e.deed.length <= 104', 'e.deed.length <= 999'], ['if (his) s.word = his.word;', 's.word = his?.word ?? null;'], ['if (two.length) s.hands = two;', 's.hands = null;'],
  ['e.who !== fits[0].who', 'e.id !== fits[0].id'], ['/claude/i.test(a) ? "ORA Claude"', '/claude/i.test(a) ? "ORA"'], ['/^ora\\b/i.test(a) ? "ORA" : null', '"ORA Claude"'], ['hand(e.agente ?? "") && ', ''], ['s.word ?? s.pair?.word', 's.word'], ['STEP_MS = 300000', 'STEP_MS = 1200000'], ['n[1] <= n[0] ? n : null', 'true ? n : null'],
  ['ctx.now - t > 43200000', 'false'], ['age < 3600', 'age < 999999'], ['!!d?.doors && d.doors[0] < d.doors[1]', 'false'], ['ctx.now - d.at > 10800000', 'false'], ['ctx.state.day.at + t + 60000', '0'],
  ['ctx.now - d.at > t', 'false'], ['.length : 3);', '.length : 0);'], ['[0, 0.3, 0.62, 0.95][d.dry]', '0.62'], ['DRY = [4500000, 7200000,', 'DRY = [4500000, 4500000,'], ['ctx.state.day ? " Lido às "', 'false ? " Lido às "'],
  ['t?.source?.available === true && ', ''], [' && elapsed < 86400000', ''], [' && elapsed >= 0', ''], ['Number.isFinite(v) && v >= 0', 'Number.isFinite(v)'], ['t.external_confirmed_usdc : null', 't.external_confirmed_usdc : 0'],
  ['d?.paid === 0 && d.waits > 0', 'false'], ['v > 0 && v < 0.0001', 'false'], ['v < 1 ? 1e4 : 100', '100'], ['if (d.paid > 0 || d.btc > 0) ball(', 'if (d.paid > 0 || d.waits > 0) ball('], ['if (d.paid > 0 || d.btc > 0) ball(', 'if (d.paid > 0) ball('], ['else if (d.paid === 0) {', 'else if (!d.paid) {'], ['"&estado=eq.verificado"', '"&estado=neq.proposto"'], ['reach(d.ver, 0)', 'reach(1, 0)'], ['reach(d.au, 9)', 'reach(d.ver, 9)'], ['if (d.au > 0) {', 'if (d.ver > 0) {'], ['by !== of', 'true'], ['h === "ORA" ? null : h', 'h'], ['!last.has(e.mudanca_id)', 'true'], ['v === "confirma"', 'true'], ['ora_mudancas?.estado === "verificado"', 'ora_mudancas'],
  ['=== (today - 6 + i) * KILN', '> 0'], ['w.length === 7 && ', ''], [' && whole(e.pagamentos)', ''], ['sum + e.pagamentos, 0) <= n + nb', 'sum, 0) <= n + nb'], ['g?.days && !late', 'g?.days'], ['.slice(gone, gone + 7)', '.slice(0, 7)'], ['n ?? "por ler"', 'n ?? 0'], ['if (n === null) {', 'if (false) {'], ['else if (n === 0) {', 'else if (false) {'], ['0.75 * Math.min(n, 3)', '0'],
  ['if (d.grain) d.paid = d.grain.usdc;', ''], ['(usdc > 0) !== (n > 0) || ', ''], [' || (sats > 0) !== (nb > 0)', ''], ['at <= now && u.valor', 'u.valor'], ['u.moeda === "sats" ? sats : 0', 'Infinity'], ['g ? g.n + g.nb :', 'g ? g.n :'], ['last && !late ?', 'last ?'], ['/ KILN', '/ 1e12'], ['if (d.heat > 0) {', 'if (true) {'], ['d.paid > 0 || d.btc > 0 ? "#FFC27A" : SLIP', '"#FFC27A"'], ['Math.floor(v * k + 1e-6)', 'Math.ceil(v * k)'], ['if (d.ver > 0) {', 'if (d.ver !== 0) {'],
  ['ctx.now - db.at < OLD ?', 'true ?'], ['db.at <= ctx.now && ', ''], ['db.ver <= db.total &&', 'true &&'], ['total > 0 && ver <= total ? {', 'total > 0 ? {'], ['at.push(expiry)', '0'],
  ['known >= ENOUGH ? mean(hist) : null', 'mean(hist)'], ['x === null ? p : p === null', 'p === null'], ['56 + (1 - d.p) * 120', '56 + (1 - d.p) * 60'], ['ctx.now - s.hAt > 3000000', 'true'], ['d.alive === null ? null : d.alive ? 1 : 0', 'd.alive ? 1 : 0'],
  ['hist.slice(-12)', 'hist'], ['h < 13 ? 0', 'h < 11 ? 0'], ['if (light(ctx, t) !== light(ctx, t - 3600000)) at.push(t);', ''], ['x => x !== null);\n    const green', 'x => true);\n    const green'],
  ['e?.tipo === "acesso"', 'true'], ['.filter(t => t <= ctx.now)', ''], ['Math.max(...knocks)', 'knocks[0]'], ['countDown: false', 'countDown: true'], ['state === "Devagar" || state === "Com falhas" ? "slow"', 'state === "Devagar" ? "slow"'],
];
for (const [de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago sem alvo: ${de}`);
  await assert.rejects(conferir(fonte.replace(de, () => para)), undefined, `estrago não apanhado: ${de} -> ${para}`);
}
console.log(JSON.stringify({ verified: true, versao: publicado.versao, estragos_apanhados: estragos.length }));
