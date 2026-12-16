// Verifica widget/widget.js (a cópia do widget Android «ORUM MCP ORA», publicado em claude.ai) sem rede:
// as três palavras do dia saem iguais às de kit/dia.mjs, e o que o widget diz sobre vida e pagamentos é o que leu.
// Não vê a versão publicada no claude.ai nem um telemóvel. Unum, 16/12/2026: "Sim ora" (livro ora_mudancas).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { PALAVRAS, linhaDeHash } from '../kit/dia.mjs';

const raiz = new URL('../', import.meta.url);
const fonte = readFileSync(new URL('widget/widget.js', raiz), 'utf8');
const meta = JSON.parse(readFileSync(new URL('widget/widget.json', raiz), 'utf8'));
const AGORA = Date.parse('2026-12-16T12:00:00Z');
const HASH = createHash('sha256').update('bloco de teste').digest('hex');

// Um anfitrião de mentira: tudo o que é desenho responde a tudo; só o texto e a rede contam.
function carregar(src, respostas = {}) {
  const textos = [];
  const tudo = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : tudo), apply: () => tudo });
  const ctx = { console: { log() {} }, Text: (t) => { textos.push(t); return tudo; }, items: (linhas, _, fn) => linhas.map(fn),
    fetch: async (url) => {
      const v = respostas[url];
      if (v === undefined) return { ok: false, status: 500 };
      return { ok: true, status: 200, json: async () => v, text: async () => String(v) };
    } };
  for (const n of ['Modifier', 'FontWeight', 'Alignment', 'ColorProvider', 'Canvas', 'Path', 'Size', 'CornerRadius', 'Stroke', 'StrokeCap', 'Offset', 'TextOverflow', 'RoundedCornerShape', 'Box', 'Row', 'Column', 'FilledIconButton', 'IconButtonDefaults', 'Icon', 'Arrangement', 'CircleShape', 'Spacer', 'LazyColumn', 'Surface', 'openUrl', 'action']) ctx[n] = tudo;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, textos };
}

const ORUM = 'https://ora-x402-gateway.vercel.app';
const CADEIAS = ['https://mempool.space/api', 'https://blockstream.info/api'];
function rede({ idade = 60, usdc = 0, disponivel = true, visto = '2026-12-16T09:00:00Z', hash2 = HASH } = {}) {
  const r = { [`${ORUM}/pulso`]: { sentinela: { verificado_ha_s: idade } },
    [`${ORUM}/economia/tesouraria.json`]: { evidence: { external_confirmed_usdc: usdc, source: { available: disponivel, observed_at: visto } } } };
  CADEIAS.forEach((c, i) => { r[`${c}/blocks/tip/height`] = '980406'; r[`${c}/block-height/980400`] = i ? hash2 : HASH; });
  return r;
}

async function dizer(src, respostas, largura = 374) {
  const { ctx, textos } = carregar(src, respostas);
  const estado = { pieces: [], total: 0, physical: 0, dedications: 0, at: 0, day: null };
  await ctx.day({ state: estado, now: AGORA });
  ctx.widget.render({ state: estado, now: AGORA, size: largura < 250 ? 'small' : 'large', width: largura, height: 419, fontScale: 1 });
  return { dia: estado.day, texto: textos.join(' | ') };
}

async function conferir(src) {
  const { ctx } = carregar(src);
  for (let i = 0; i < 200; i++) {
    const h = createHash('sha256').update(`bloco ${i}`).digest('hex');
    assert.equal(ctx.sha256(h), createHash('sha256').update(h).digest('hex'), 'sha256');
    assert.equal(ctx.line(h), linhaDeHash(h), 'a linha difere da de kit/dia.mjs');
  }
  let r = await dizer(src, rede());
  assert.match(r.texto, /Vivo · ninguém de fora pagou/);
  assert.equal(r.dia.words, linhaDeHash(HASH), 'palavras do bloco');
  assert.match((await dizer(src, rede(), 179)).texto, /Vivo · nada de fora/);
  assert.match((await dizer(src, rede({ usdc: 3 }))).texto, /3 USDC/);
  for (const sem of [rede({ disponivel: false }), rede({ visto: '2026-12-10T00:00:00Z' }), {}]) {
    r = await dizer(src, sem);
    assert.equal(r.dia.paid, null, 'sem leitura não é zero');
    assert.doesNotMatch(r.texto, /ninguém de fora|nada de fora/);
  }
  assert.doesNotMatch((await dizer(src, {})).texto, /Vivo/);
  assert.match((await dizer(src, rede({ idade: 7200 }))).texto, /Atrasado/);
  assert.equal((await dizer(src, rede({ hash2: HASH.replace(/^./, HASH[0] === 'a' ? 'b' : 'a') }))).dia.words, null, 'as fontes discordam');
}

await conferir(fonte);
assert.deepEqual(meta.connector, null, 'um widget com conector não pode ler a web');
for (const u of [ORUM, ...CADEIAS, 'https://ywabnlhkmhbyewqhbsjm.supabase.co']) assert.ok(meta.hosts.includes(new URL(u).host), `falta o host ${u}`);
for (const p of PALAVRAS) assert.ok(fonte.includes(`"${p}"`), `falta a palavra ${p}`);

// Cada estrago tem de ser apanhado.
const estragos = [
  ['"custódia"];', '"custodia"];'],
  ['free.splice(', 'free.slice('],
  ['r(e, 25)', 'r(e, 24)'],
  ['paid: null, words', 'paid: 0, words'],
  ['age < 3600', 'age < 999999'],
  ['t?.source?.available === true && ', ''],
  [' && ctx.now - Date.parse(t.source.observed_at) < 86400000', ''],
  [' && hashes[0] === hashes[1]', ''],
  ['"ninguém de fora pagou"', '"pago"'],
  ['Math.min(...tips) - 6', 'Math.min(...tips) - 5'],
];
for (const [de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago sem alvo: ${de}`);
  await assert.rejects(conferir(fonte.replace(de, para)), undefined, `estrago não apanhado: ${de} -> ${para}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
