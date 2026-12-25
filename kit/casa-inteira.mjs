// A Casa inteira num só pedido: junta a casa-fonte.html o estilo, os scripts, o selo e as camadas da pedra, e escreve o index.html, que é o que se serve.
// Edita-se a casa-fonte.html e os ficheiros que ela liga, nunca o index.html. Depois: node kit/casa-inteira.mjs --escrever
// Só Node, sem dependências nem rede. Verificador: scripts/verify-casa-inteira.mjs.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RAIZ = new URL('../', import.meta.url);
export const lerCasa = (f) => readFileSync(new URL(f, RAIZ), 'utf8');
const AVISO = '<!-- Gerado por kit/casa-inteira.mjs a partir de casa-fonte.html. Não editar aqui. -->\n';

export function casaInteira(ler = lerCasa) {
  const scripts = [];
  // um fecho de etiqueta dentro do texto partiria a página: recusa em vez de escapar às cegas
  const dentro = (f, etiqueta) => { const t = ler(f); if (new RegExp('</' + etiqueta + '|<!--', 'i').test(t)) throw new Error(f + ' não cabe dentro da página'); return t.trim(); };
  let p = ler('casa-fonte.html');
  p = p.replace(/<link rel="stylesheet" href="\/([\w-]+\.css)">/g, (_, f) => '<style>\n' + dentro(f, 'style') + '\n</style>');
  // defer corre pela ordem, com a página lida: aqui, pela mesma ordem, no fim do corpo; um bloco por ficheiro, para um erro não calar os outros
  p = p.replace(/[ \t]*<script src="\/([\w-]+\.js)" defer><\/script>\n/g, (_, f) => { scripts.push('<script>\n' + dentro(f, 'script') + '\n</script>\n'); return ''; });
  p = p.replace(/<img ([^>]*)src="\/([\w/-]+\.svg)"/g, (_, a, f) => '<img ' + a + 'src="data:image/svg+xml;base64,' + Buffer.from(ler(f)).toString('base64') + '"');
  // os dados que são do repositório vão escritos na página, tal como estão no ficheiro
  p = p.replace(/(<script type="application\/json" [^>]*data-de="\/([\w/-]+\.json)">)(<\/script>)/g, (_, a, f, z) => a + '\n' + dentro(f, 'script') + '\n' + z);
  const fim = p.lastIndexOf('</body>');
  if (fim < 0 || !scripts.length) throw new Error('casa-fonte.html sem corpo ou sem scripts');
  p = p.slice(0, fim) + scripts.join('') + p.slice(fim);
  if (/<script[^>]*\ssrc=|<link rel="stylesheet"|@import|<img[^>]*src="(?!data:)|data-de="[^"]*"><\/script>/.test(p)) throw new Error('ficou um estilo, script, imagem ou registo por juntar');
  return p.replace(/^(<!doctype html>\n)/i, (d) => d + AVISO);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = casaInteira();
  if (process.argv.includes('--escrever')) { writeFileSync(new URL('index.html', RAIZ), p); console.log('index.html escrito, ' + Buffer.byteLength(p) + ' bytes'); }
  else { const igual = lerCasa('index.html') === p; console.log(igual ? 'index.html igual à fonte' : 'index.html diferente da fonte: correr com --escrever'); process.exitCode = igual ? 0 : 1; }
}
