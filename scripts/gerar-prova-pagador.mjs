// Gera, das fontes, as copias que cada porta usa (as funcoes do Supabase so leem a sua pasta).
import fs from 'node:fs';
const ler = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
export const FUNCOES = ['ora-x402', 'ora-oraculo', 'ora-nft-dedicar-simbolica', 'ora-cdp-teste-payto-cdp'];
export function gerar() {
  const corpo = [ler('./lib/eip191.mjs'), ler('./lib/prova-bitcoin-fonte.mjs'), ler('./lib/prova-pagador-fonte.mjs')].join('\n');
  const cabeca = '// GERADO por scripts/gerar-prova-pagador.mjs; nao editar. Fontes em scripts/lib/.\n';
  const nomes = [...corpo.matchAll(/^export (?:function|const) (\w+)/gm)].map((m) => m[1]);
  const esm = cabeca + corpo;
  const cjs = cabeca + "'use strict';\n" + corpo.replace(/^export /gm, '') + `\nmodule.exports = { ${nomes.join(', ')} };\n`;
  return Object.fromEntries([['api/_prova-pagador.js', cjs], ...FUNCOES.map((f) => [`supabase/functions/${f}/prova-pagador.mjs`, esm])]);
}
if (import.meta.url === `file://${process.argv[1]}`) for (const [p, t] of Object.entries(gerar())) fs.writeFileSync(new URL('../' + p, import.meta.url), t);
