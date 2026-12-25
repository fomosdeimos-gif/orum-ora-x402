// Verifica chapa-v1.js: cada ponto no aço é uma resposta registada, zero é traço e o que a vista não cobre fica liso. Sem rede.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const T = Date.parse('2026-12-25T09:00:00Z'), e = (quando, kind = 'reply') => ({ quando, kind });
async function conferir(js, html, css) {
  const module = { exports: {} }; vm.runInNewContext(js, { module, Date, Math, Array, Infinity });
  const C = module.exports, igual = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m), n = (r) => Array.from(C.dias(r, T), (d) => d.n);
  const poucos = [e('2026-12-25T02:15:00Z'), e('2026-12-23T14:00:00Z', 'comment_reply'), e('2026-12-23T00:00:00Z'), e('2026-12-23T10:00:00Z', 'post'), e('2026-12-25T10:00:00Z'), e('x'), null];
  igual(n(poucos), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 1]);
  igual(Array.from(C.dias(poucos, T), (d) => d.dia), [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  igual(n([e('2026-12-24T10:00:00Z')]).slice(-2), [1, null], 'hoje sem respostas ainda não é zero');
  const cheia = Array.from({ length: 30 }, (_, i) => e(new Date(T - i * 6 * 3600000).toISOString()));
  igual(n(cheia).slice(0, 8), [null, null, null, null, null, null, null, 4], 'o dia cortado pela vista fica liso');
  for (const r of [null, undefined, {}, []]) assert.ok(n(r).every((x) => x === null), 'sem leitura não é zero');
  assert.equal(C.linha(C.dias(poucos, T)), 'Respondemos lá 3 vezes nos últimos 14 dias.');
  assert.equal(C.linha(C.dias(cheia, T)), 'Respondemos lá 26 vezes nos últimos 7 dias.');
  assert.equal(C.linha(C.dias(null, T)), 'As respostas de lá: por ler.');
  const no = () => ({ filhos: [], get firstChild() { return this.filhos[0]; }, removeChild() { this.filhos.shift(); }, appendChild(x) { this.filhos.push(x); } });
  const els = { chapa: no(), chapaDias: no(), chapaLinha: no() }, doc = { getElementById: (id) => els[id], createElement: no };
  const oito = Array.from({ length: 8 }, (_, i) => e(`2026-12-24T0${i}:00:00Z`));
  let pedido; const responder = async (corpo, ok = true) => {
    C.ligar({ document: doc, Date: class extends Date { constructor() { super(T); } }, setInterval() {}, ORUMDedadas: { luz: () => 'ocaso' }, fetch: async (u, o) => { pedido = [u, o]; return { ok, json: async () => corpo }; } });
    await new Promise((r) => setTimeout(r, 0));
  };
  await responder(oito);
  assert.equal(els.chapaDias.filhos.length, 14, 'reler não duplica'); assert.equal(els.chapa.className, 'chapa ocaso');
  const [pontos] = els.chapaDias.filhos[12].filhos; assert.deepEqual([pontos.className, pontos.filhos.length], ['pontos', 6], 'até seis pontos');
  assert.equal(els.chapaDias.filhos[11].filhos[0].className, 'traco'); assert.equal(els.chapaDias.filhos[13].filhos[0].className, 'pontos');
  assert.equal(els.chapaLinha.textContent, 'Respondemos lá 8 vezes nos últimos 14 dias.', 'a conta não pára nos seis');
  assert.ok(pedido[0].endsWith('ora_moltbook_publica?select=quando,kind') && !pedido[1].method, 'só lê hora e tipo');
  await responder(oito, false); assert.equal(els.chapaLinha.textContent, 'As respostas de lá: por ler.');
  assert.doesNotMatch(js, /localStorage|sb_secret_|service_role|innerHTML|moltbook\.com/);
  assert.match(html, /<a class="chapa" id="chapa" href="https:\/\/www\.moltbook\.com\/u\/ora-orum" rel="external noreferrer" aria-label=/);
  assert.match(html, /id="chapaDias" aria-hidden="true"/); assert.match(html, /id="chapaLinha">As respostas de lá: por ler\./); assert.match(html, /Traço: nenhuma\. Liso: por ler\. Quem lá responde é a voz automática da ORA\./);
  assert.ok(html.indexOf('/dedadas-v1.js') < html.indexOf('/chapa-v1.js') && html.includes('<script src="/chapa-v1.js" defer></script>'), 'a luz vem das dedadas');
  for (const c of ['.chapa.tarde{', '.chapa.ocaso{', '.chapa.noite{', '.traco::before{', '.chapa i{']) assert.ok(css.includes(c), 'falta ' + c);
}
const real = [ler('chapa-v1.js'), ler('casa-fonte.html'), ler('verdelaranja.css')];
await conferir(...real);
const estragos = [
  [0, 'e.t <= agoraMs', 'e.t'], [0, "e.k !== 'post' && ", ''], [0, 'registos.length < LIMITE', 'true'], [0, '/ DIA) + 1;', '/ DIA);'], [0, '!r || !r.length ? Infinity', '!r || !r.length ? -Infinity'], [0, 'n === 0 && d === hoje ? null : n', 'n'],
  [0, 'Math.min(d.n || 0, PONTOS)', '(d.n || 0)'], [0, "d.n === 0 ? 'traco'", "!d.n ? 'traco'"], [0, 'while (grelha.firstChild) grelha.removeChild(grelha.firstChild);', ''], [0, 'if (!r.ok) throw', 'if (false) throw'], [0, "'As respostas de lá: por ler.'", "'Respondemos lá 0 vezes.'"], [0, 'select=quando,kind', 'select=*'],
  [1, '/u/ora-orum', '/u/outra'], [1, ' rel="external noreferrer"', ''], [1, 'Quem lá responde é a voz automática da ORA.', ''], [2, '.traco::before{', '.x::before{'],
];
for (const [i, de, para] of estragos) {
  assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de);
  const c = [...real]; c[i] = c[i].replace(de, () => para);
  await assert.rejects(conferir(...c), undefined, 'estrago não apanhado: ' + de);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
