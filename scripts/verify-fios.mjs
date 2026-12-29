// Verifica os fios da casa a terceiros: nenhuma página carrega letras, estilos, scripts, imagens ou molduras de fora,
// e os sítios que as páginas consultam são só os da lista. A lista encurta; para crescer, alguém tem de a mudar aqui. Sem rede.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const raiz = new URL('../', import.meta.url);
const LISTA = {
  'ywabnlhkmhbyewqhbsjm.supabase.co': 'a memória viva', 'ora-x402-gateway.vercel.app': 'a própria casa',
  'mainnet.base.org': 'a rede Base', 'base.llamarpc.com': 'a rede Base', 'base-rpc.publicnode.com': 'a rede Base',
  'mempool.space': 'o Bitcoin', 'blockstream.info': 'o Bitcoin',
};
const CARREGA = [/<(?:script|img|iframe|video|audio|source|embed)\b[^>]*\bsrc\s*=\s*["']?(?:https?:)?\/\//i, /<link\b(?=[^>]*\brel\s*=\s*["']?(?:stylesheet|preconnect|preload|dns-prefetch|modulepreload|icon))[^>]*\bhref\s*=\s*["']?(?:https?:)?\/\//i, /@import\s+(?:url\()?["']?(?:https?:)?\/\//i, /url\(\s*["']?(?:https?:)?\/\//i];
const PEDE = /(?:fetch|EventSource|WebSocket|import|sendBeacon)\(\s*[`"'](?:https?|wss?):\/\/([a-z0-9.-]+)/gi;
function conferir(paginas) {
  for (const [nome, t] of Object.entries(paginas)) {
    for (const r of CARREGA) assert.doesNotMatch(t, r, `${nome} carrega algo de fora`);
    for (const m of t.matchAll(PEDE)) assert.ok(Object.hasOwn(LISTA, m[1].toLowerCase()), `${nome} pede a ${m[1]}, que não está na lista`);
  }
  const css = paginas['letras/letras.css'];
  for (const f of css.matchAll(/url\(\/(letras\/[^)]+)\)/g)) assert.equal(fs.readFileSync(new URL(f[1], raiz)).subarray(0, 4).toString(), 'wOF2', `${f[1]} em falta`);
  assert.equal((css.match(/@font-face/g) ?? []).length, 4);
  for (const f of ['caixa.html', 'orai.html']) assert.ok(paginas[f].includes('href="/letras/letras.css"'), `${f} sem as letras da casa`);
  for (const l of ['LICENCA-plex-mono.txt', 'LICENCA-cormorant.txt']) assert.match(fs.readFileSync(new URL('letras/' + l, raiz), 'utf8'), /SIL Open Font License/);
}
const nomes = [...fs.readdirSync(raiz).filter((f) => /\.(html|js|css)$/.test(f)), 'letras/letras.css'];
const real = Object.fromEntries(nomes.map((f) => [f, fs.readFileSync(new URL(f, raiz), 'utf8')]));
conferir(real);
const estragos = ['<link href="https://fonts.googleapis.com/css2?family=X" rel="stylesheet">', '<script src="https://cdn.exemplo.com/a.js"></script>', '<img alt="" src=//exemplo.com/a.png>', '<iframe src="https://exemplo.com"></iframe>', '<style>@import "https://exemplo.com/a.css"</style>', '<style>a{background:url(https://exemplo.com/a.png)}</style>', "<script>fetch('https://exemplo.com/x')</script>", '<script>fetch(`https://mainnet.base.org.exemplo.com/`)</script>'];
for (const e of estragos) assert.throws(() => conferir({ ...real, 'caixa.html': real['caixa.html'] + e }), undefined, 'estrago não apanhado: ' + e);
assert.throws(() => conferir({ ...real, 'orai.html': real['orai.html'].replace('/letras/letras.css', '/x.css') }));
assert.throws(() => conferir({ ...real, 'letras/letras.css': real['letras/letras.css'].replace('plex-mono-300', 'nada') }));
console.log(`fios: OK, ${nomes.length} ficheiros, ${estragos.length + 2} estragos propositados apanhados`);
