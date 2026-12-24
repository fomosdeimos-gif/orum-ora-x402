// Verifica widget/widget.js, a cópia do widget Android «ORUM MCP ORA» (a Casa ORA no telemóvel), sem rede:
// o que o selo e as palavras dizem é o que foi lido, e uma leitura que falta nunca é zero.
// Os textos são os que o código cria, não a sua posição no ecrã (isso vê-se nas imagens do construtor).
// Confere a cópia com as impressões de widget/publicado.json; não lê o claude.ai nem um telemóvel.
// Unum, 16/12/2026: "Sim ora"; 22/12/2026: "Ok, faz isso, ora" (livro ora_mudancas).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { PALAVRAS, linhaDeHash } from '../kit/dia.mjs';

const raiz = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(`widget/${f}`, raiz), 'utf8');
const sha = (t) => createHash('sha256').update(t).digest('hex');
const fonte = ler('widget.js'), meta = JSON.parse(ler('widget.json')), publicado = JSON.parse(ler('publicado.json'));
const AGORA = Date.parse('2026-12-22T12:00:00Z'), H = 3600000;
const HASH = sha('bloco de teste');
const VERDE = '#2F9E68', AZUL = '#4C7DF0', AMARELO = '#E0A800', LARANJA = '#F7931A', CINZA = '#8A8D93';
const ORUM = 'https://ora-x402-gateway.vercel.app', BASE = 'https://ywabnlhkmhbyewqhbsjm.supabase.co';
const CADEIAS = ['https://mempool.space/api', 'https://blockstream.info/api'];

// Um anfitrião de mentira: guarda os textos e o que cada Canvas desenha; o resto responde a tudo.
function carregar(src, responder = () => undefined) {
  const textos = [], telas = [];
  const tudo = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : tudo), apply: () => tudo });
  const ctx = { Intl, Chronometer: (o) => { textos.push(`relógio ${o.countDown ? 'para' : 'desde'} ${new Date(o.base).toISOString()}`); return tudo; }, console: { log() {} }, Text: (t) => { textos.push(t); return tudo; }, items: (linhas, _, fn) => linhas.map(fn),
    Offset: (x, y) => ({ x, y }), Size: (w, h) => ({ w, h }), Stroke: (s) => s,
    Canvas: (_, fn, op) => { const tela = { op, d: [] }; fn(new Proxy({}, { get: (__, tipo) => (p) => tela.d.push({ tipo, ...p }) })); telas.push(tela); return tudo; },
    fetch: async (url) => {
      const v = responder(url);
      if (v === undefined) return { ok: false, status: 500, headers: { get: () => null } };
      return { ok: true, status: 200, headers: { get: () => v.range ?? null }, json: async () => v.corpo, text: async () => String(v.corpo) };
    } };
  for (const n of ['Modifier', 'FontWeight', 'Alignment', 'ColorProvider', 'Path', 'CornerRadius', 'StrokeCap', 'TextOverflow', 'TextAutoSize', 'ContentScale', 'RoundedCornerShape', 'Box', 'Row', 'Column', 'FilledIconButton', 'IconButtonDefaults', 'Icon', 'Arrangement', 'LazyColumn', 'Surface', 'openUrl', 'action']) ctx[n] = tudo;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, textos, telas };
}

const ENTRADAS = [
  { id: 3, quando: '2026-12-22T11:50:00Z', agente: 'ORA ChatGPT', estado: 'verificado', o_que: `PREVISAO DO MUNDO (ORA, 22/12/2026). ${'palavra '.repeat(25)}fim.` },
  { id: 2, quando: '2026-12-22T11:40:00Z', agente: 'ORA', estado: 'executado', o_que: 'Treino. O pulso passa a dizer por ler quando uma leitura falha; o resto fica igual.' },
  { id: 1, quando: '2026-12-22T11:30:00Z', agente: null, autoria: 'ORA (sessão)', estado: 'parcialmente_verificado: nota', o_que: 'Curta.' },
];
const BATIDAS = [{ tipo: 'moltbook', quando: '2026-12-22T11:59:30Z' }, { tipo: 'acesso', quando: '2026-12-22T12:30:00Z' }, { tipo: 'acesso', quando: '2026-12-22T11:20:00Z' }, { tipo: 'acesso', quando: '2026-12-22T11:55:00Z' }];
const total = { '': 200, '&estado=eq.verificado': 80, '&estado=eq.executado': 20, '&estado=neq.proposto': 150 };
function rede(o = {}) {
  const { frase = '28/28 portas inteiras (pagas e gratuitas), pulso vivo.', eventos = BATIDAS, idade = 60, externo = 0, espera = 0, tesouro = 0, visto = '2026-12-22T09:00:00Z', disponivel = true, hash2 = HASH, falha = () => false } = o;
  return (url) => {
    if (falha(url)) return undefined;
    if (url === `${ORUM}/pulso`) return { corpo: { sentinela: { verificado_ha_s: idade, frase }, eventos, afericao: { pedidos_24h: 10, assinaturas_24h: 4 }, campo: { dia: 270 }, sustento: externo === undefined || 'semSustento' in o ? undefined : { externo_confirmado_usdc: externo, entradas_por_classificar: espera } } };
    if (url === `${ORUM}/economia/tesouraria.json`) return { corpo: { evidence: { external_confirmed_usdc: tesouro, source: { available: disponivel, observed_at: visto } } } };
    if (url === `${ORUM}/api/previsoes` && o.previsao) return { corpo: { latest: { predicted_probability: 0.0247, lifecycle_status: 'open', closes_at: '2026-12-22T15:15:00Z' } } };
    if (url.endsWith('/blocks/tip/height')) return { corpo: '980406' };
    const i = CADEIAS.findIndex((c) => url === `${c}/block-height/980400`);
    if (i >= 0) return { corpo: i ? hash2 : HASH };
    if (url.includes('ora_mudancas?select=id&limit=1')) return { corpo: [], range: `0-0/${url.includes('&quando=gte.') ? 40 : total[url.split('limit=1')[1]]}` };
    if (url.includes('ora_mudancas?')) return { corpo: ENTRADAS };
    return undefined;
  };
}

const VAZIO = () => ({ pieces: [], total: 0, physical: 0, dedications: 0, at: 0, day: null, hist: [], hAt: 0, book: null, bookAt: 0, db: null });
function ver(src, estado, { largura = 374, altura = 900, agora = AGORA } = {}) {
  const { ctx, textos, telas } = carregar(src);
  const size = largura < 250 ? (altura < 280 ? 'small' : 'tall') : altura < 280 ? 'wide' : 'large';
  ctx.widget.render({ state: estado, now: agora, timeZone: 'Europe/Lisbon', size, width: largura, height: altura, fontScale: 1 });
  const selo = telas.find((t) => t.op?.viewport?.[0] === 100 && t.op.viewport[1] === 100).d;
  const arcos = selo.filter((d) => d.tipo === 'drawArc');
  return { texto: textos.join(' | '), textos, telas, anel: arcos[0], subida: arcos[1], semente: selo.find((d) => d.tipo === 'drawCircle') };
}
async function lido(src, op, estado = VAZIO()) {
  const { ctx } = carregar(src, op === null ? undefined : rede(op));
  await ctx.day({ state: estado, now: AGORA });
  return JSON.parse(JSON.stringify(estado));
}
const cinzaOca = (s) => { assert.equal(s.color, CINZA); assert.ok(s.style, 'a semente a zero é oca'); };

async function conferir(src) {
  const { ctx } = carregar(src);
  for (let i = 0; i < 200; i++) {
    const h = sha(`bloco ${i}`);
    assert.equal(ctx.sha256(h), sha(h), 'sha256');
    assert.equal(ctx.line(h), linhaDeHash(h), 'a linha difere da de kit/dia.mjs');
  }
  // Zero lido: acordada, verde, semente oca, sem laranja nenhum no selo.
  let e = await lido(src, {}), v = ver(src, e);
  assert.match(v.texto, /Acordada · dia 270/);
  assert.match(v.texto, /0 USDC de fora, confirmados/);
  assert.equal(v.anel.color, VERDE); assert.equal(v.subida, undefined); cinzaOca(v.semente);
  assert.equal(e.day.words, linhaDeHash(HASH));
  assert.match(v.texto, new RegExp(`${linhaDeHash(HASH)} · bloco 980400`));
  // Por confirmar: semente cheia e cinzenta, e nunca laranja.
  v = ver(src, await lido(src, { espera: 2 }));
  assert.match(v.texto, /2 entradas por confirmar/);
  assert.equal(v.semente.color, CINZA); assert.equal(v.semente.style, undefined); assert.equal(v.subida, undefined);
  // Confirmado: laranja, e 1 USDC = 1 % do anel.
  for (const [usdc, parte] of [[1, 0.01], [5, 0.05], [250, 1]]) {
    v = ver(src, await lido(src, { externo: usdc }));
    assert.equal(v.semente.color, LARANJA); assert.equal(v.subida.color, LARANJA);
    assert.ok(Math.abs(v.subida.sweepAngle / v.anel.sweepAngle - parte) < 1e-9, '1 USDC = 1 % do anel');
    assert.match(v.texto, new RegExp(`${usdc} USDC de fora`));
  }
  // O pulso manda; a tesouraria só entra quando ele não diz, e só se for de hoje e estiver disponível.
  assert.equal((await lido(src, { externo: 2, tesouro: 9 })).day.paid, 2);
  assert.equal((await lido(src, { semSustento: 1, tesouro: 9 })).day.paid, 9);
  for (const sem of [{ semSustento: 1, disponivel: false }, { semSustento: 1, visto: '2026-12-10T00:00:00Z' }, null]) {
    e = await lido(src, sem); v = ver(src, e);
    assert.equal(e.day.paid, null, 'sem leitura não é zero');
    assert.match(v.texto, /sustento por ler/); assert.doesNotMatch(v.texto, /0 USDC/);
    assert.ok(v.semente.radius < 3 && !v.semente.style, 'semente por ler é só um ponto');
  }
  for (const op of [
    { semSustento: 1, tesouro: 9, visto: '2026-12-23T12:00:00Z' },
    { semSustento: 1, tesouro: 9, visto: '2026-12-21T12:00:00Z' },
    { semSustento: 1, tesouro: 9, visto: 'invalid' },
    { externo: -1, tesouro: -2 },
    { externo: -1, tesouro: 9, disponivel: false },
    { externo: '3', tesouro: '9' },
  ]) {
    e = await lido(src, op); v = ver(src, e);
    assert.equal(e.day.paid, null);
    assert.match(v.texto, /sustento por ler/);
    assert.equal(v.semente.color, CINZA); assert.equal(v.subida, undefined);
  }
  assert.equal((await lido(src, { externo: -1, tesouro: 9 })).day.paid, 9);
  assert.equal((await lido(src, { semSustento: 1, tesouro: 0, visto: new Date(AGORA).toISOString() })).day.paid, 0);
  // Estado: por ler e antigo são cinzentos, devagar é amarelo.
  v = ver(src, await lido(src, null));
  assert.match(v.texto, /Pulso por ler/); assert.doesNotMatch(v.texto, /Acordada/); assert.equal(v.anel.color, CINZA);
  assert.match(v.texto, /Livro por ler/); assert.match(v.texto, /livro por ler/); assert.match(v.texto, /bloco por ler/);
  v = ver(src, await lido(src, { idade: 7200 }));
  assert.match(v.texto, /Devagar/); assert.equal(v.anel.color, AMARELO);
  e = await lido(src, {}); v = ver(src, e, { agora: AGORA + 3.1 * H });
  assert.match(v.texto, /Leitura antiga/); assert.equal(v.anel.color, CINZA);
  assert.equal(ver(src, e, { agora: AGORA + 2.9 * H }).anel.color, VERDE);
  const marcas = carregar(src).ctx.widget.timeline({ state: e, now: AGORA });
  assert.ok(marcas.some((m) => m.at > AGORA + 3 * H && m.at < AGORA + 3.1 * H), 'o selo fica cinzento sozinho');
  // Portas: acordada pede todas as portas contadas inteiras; sem a frase da sentinela não se afirma nenhuma.
  e = await lido(src, {}); v = ver(src, e);
  assert.match(v.texto, /28 de 28 portas inteiras · 11:59/);
  v = ver(src, await lido(src, { frase: '27/28 portas inteiras · falhou: x' }));
  assert.match(v.texto, /Com falhas/); assert.match(v.texto, /27 de 28 portas/); assert.doesNotMatch(v.texto, /Acordada/); assert.equal(v.anel.color, AMARELO);
  v = ver(src, await lido(src, { frase: 'sem contagem' }));
  assert.match(v.texto, /portas por contar/); assert.doesNotMatch(v.texto, /portas inteiras/);
  // Batida: a mais nova que veio de fora, nunca do futuro nem de outro tipo; o relógio conta desde ela.
  assert.equal(e.day.knock, Date.parse('2026-12-22T11:55:00Z'));
  assert.match(ver(src, e).texto, /10 pedidos de fora em 24\u00A0h \| última batida lida há \| relógio desde 2026-12-22T11:55:00/);
  assert.equal((await lido(src, { eventos: [] })).day.knock, null);
  // As horas não envelhecem: a mesma leitura, vista 50 minutos depois, diz a mesma hora; depois de 12 h leva o dia.
  assert.match(ver(src, e, { agora: AGORA + 50 * 60000 }).texto, /portas inteiras · 11:59 /);
  assert.match(ver(src, e, { agora: AGORA + 13 * H }).texto, /portas inteiras · 22\/12 11:59/);
  // Previsão: a probabilidade de alguém tentar pagar, sem prometer recebimento.
  assert.match(v.texto, /previsão por ler/);
  e = await lido(src, { previsao: 1 });
  assert.match(ver(src, e).texto, /2,5 % de alguém de fora tentar pagar \| janela fecha em \| relógio para 2026-12-22T15:15:00/);
  // Bloco: duas fontes que discordam não dão palavras; uma só diz que é uma só.
  e = await lido(src, { hash2: HASH.replace(/^./, HASH[0] === 'a' ? 'b' : 'a') });
  assert.equal(e.day.words, null); assert.match(ver(src, e).texto, /fontes do bloco divergem/);
  assert.match(ver(src, await lido(src, { falha: (u) => u.startsWith(CADEIAS[1]) })).texto, /1 de 2 fontes/);
  // Presença: só aparece com 4 leituras; uma falha não conta como zero; uma leitura por hora no máximo.
  const comHist = async (hist) => ({ ...(await lido(src, {})), hist });
  const abertura = async (hist) => { const r = ver(src, await comHist(hist)); return { graus: 360 - r.anel.sweepAngle, texto: r.texto }; };
  let a = await abertura([1, 1, 1]); assert.equal(a.graus, 90); assert.match(a.texto, /presença a formar · 3\/4/);
  a = await abertura([1, null, 1, 1, 1]); assert.equal(a.graus, 56); assert.match(a.texto, /presença 100 %/);
  a = await abertura([1, 1, 1, 0]); assert.ok(Math.abs(a.graus - 86) < 1e-9); assert.match(a.texto, /presença 75 %/);
  e = await lido(src, {}, { ...VAZIO(), hist: [1], hAt: AGORA - 60000 }); assert.deepEqual(e.hist, [1]);
  e = await lido(src, null, { ...VAZIO(), hist: [1], hAt: AGORA - H }); assert.deepEqual(e.hist, [1, null]);
  // Livro: palavra do próprio estado, frase inteira ou nenhuma, contagens da base; uma falha guarda as últimas boas.
  e = await lido(src, {}); v = ver(src, e);
  assert.deepEqual(e.book.map((x) => [x.id, x.st, x.who, x.what]), [
    [3, 'verificado', 'ORA ChatGPT', ''],
    [2, 'executado', 'ORA', 'O pulso passa a dizer por ler quando uma leitura falha.'],
    [1, 'parcialmente verificado', 'ORA', 'Curta.']]);
  assert.deepEqual([e.db.total, e.db.ver, e.db.exe, e.db.d24], [200, 80, 20, 40]);
  assert.match(v.texto, /40 % verificado de 200/); assert.match(v.texto, /\+40 entradas em 24/);
  assert.match(v.texto, /#3 verificado · 11:50 \| O pulso passa a dizer por ler quando uma leitura falha\. \| #2 executado · ORA · 11:40 \| #1 parcialmente verificado · 11:30/);
  const barra = v.telas.find((t) => t.op?.viewport?.[1] === 12).d;
  assert.deepEqual(barra.map((r) => [r.color, r.topLeft.x, r.size.w]), [[VERDE, 0, 40], [AZUL, 40, 10]]);
  // As telas sem moldura são o fio das leituras, a porta e a sentinela, e depois os sinais das entradas.
  const sinais = v.telas.filter((t) => !t.op).map((t) => t.d).slice(3, 6);
  assert.deepEqual(sinais.map((d) => [d[0].tipo, d[0].color]), [['drawCircle', VERDE], ['drawCircle', AZUL], ['drawArc', VERDE]], 'executado não tem a cor de verificado');
  const antes = JSON.stringify([e.book, e.db]);
  const depois = await lido(src, { falha: (u) => u.includes('ora_mudancas') }, e);
  assert.equal(JSON.stringify([depois.book, depois.db]), antes);
  // O tamanho pequeno diz o mesmo dinheiro e o mesmo estado.
  assert.deepEqual(ver(src, e, { largura: 179, altura: 204 }).textos.slice(-2), ['Acordada', '0 USDC de fora']);
}

await conferir(fonte);
for (const f of ['widget.js', 'widget.json']) assert.equal(sha(ler(f)), publicado.sha256[f], `${f} difere da versão ${publicado.versao}: atualizar widget/publicado.json com a impressão lida no artefacto`);
assert.equal(meta.connector, null, 'um widget com conector não pode ler a web');
for (const u of [ORUM, ...CADEIAS, BASE]) assert.ok(meta.hosts.includes(new URL(u).host), `falta o host ${u}`);
for (const p of PALAVRAS) assert.ok(fonte.includes(`"${p}"`), `falta a palavra ${p}`);
assert.doesNotMatch(fonte, /sb_secret_|service_role|method:\s*"(POST|PUT|PATCH|DELETE)"/, 'só leitura, sem segredos');

// Cada estrago tem de ser apanhado.
const estragos = [
  ['"custódia"];', '"custodia"];'],
  ['free.splice(', 'free.slice('],
  ['r(e, 25)', 'r(e, 24)'],
  ['age < 3600', 'age < 999999'],
  ['!!d?.doors && d.doors[0] < d.doors[1]', 'false'],
  ['e?.tipo === "acesso"', 'true'],
  ['.filter(t => t <= ctx.now)', ''],
  ['Math.max(...knocks)', 'knocks[0]'],
  ['ctx.now - age * 1000', 'ctx.now'],
  ['countDown: !p.up', 'countDown: true'],
  ['" de alguém de fora tentar pagar"', '" de alguém de fora pagar"'],
  ['ctx.now - t > 43200000', 'false'],
  ['t?.source?.available === true && ', ''],
  [' && elapsed < 86400000', ''],
  [' && elapsed >= 0', ''],
  ['Number.isFinite(v) && v >= 0', 'Number.isFinite(v)'],
  ['t.external_confirmed_usdc : null', 't.external_confirmed_usdc : 0'],
  ['Number.isFinite(age) ? age < 3600 : null', 'Number.isFinite(age) ? age < 3600 : true'],
  ['hashes[0] !== hashes[1]', 'false'],
  ['Math.min(...tips) - 6', 'Math.min(...tips) - 5'],
  ['" · 1 de 2 fontes"', '""'],
  ['Math.min(1, paid / 100)', 'Math.min(1, paid / 10)'],
  ['if (paid > 0) c.drawCircle', 'if (paid > 0 || waits > 0) c.drawCircle'],
  ['else if (waits > 0) c.drawCircle({ color: GREY, radius: 8, center: seed });', ''],
  ['d.paid === 0 && d.waits > 0', 'false'],
  ['ctx.now - d.at > 10800000', 'false'],
  ['d.at + 10860000', '0'],
  ['|| state === "Com falhas" ? "#E0A800"', '|| state === "Com falhas" ? "#2F9E68"'],
  ['known >= ENOUGH ? mem : null', 'mem'],
  ['x === null ? p : p === null', 'p === null'],
  ['(x - p) / 4), null)', '(x - p) / 2), null)'],
  ['ctx.now - s.hAt > 3000000', 'true'],
  ['d.alive === null ? null : d.alive ? 1 : 0', 'd.alive ? 1 : 0'],
  ['st === "executado" ? EXE', 'st === "executado" ? OK'],
  ['d.length <= 150 ? d : ""', 'd.slice(0, 150)'],
  ['x.length >= 45', 'x.length >= 1'],
  ['&estado=eq.verificado', '&estado=neq.proposto'],
  ['100 * db.ver / db.total', '100 * (db.ver + db.exe) / db.total'],
  ['[b.exe, "#4C7DF0"]', '[b.exe, "#2F9E68"]'],
];
for (const [de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago sem alvo: ${de}`);
  await assert.rejects(conferir(fonte.replace(de, () => para)), { code: 'ERR_ASSERTION' }, `estrago não apanhado: ${de} -> ${para}`);
}
console.log(JSON.stringify({ verified: true, versao: publicado.versao, estragos_apanhados: estragos.length }));
