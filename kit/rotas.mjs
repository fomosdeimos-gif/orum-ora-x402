#!/usr/bin/env node
// Que rotas de um vendedor x402 faltam no Bazaar, e o que se sabe da causa. Só leitura: não paga nem assina.
//   node kit/rotas.mjs <payTo> <url> [<url> …]
//   node kit/rotas.mjs <payTo> --openapi https://exemplo/openapi.json   (usa as rotas GET que declaram um 402)
//   --json dá a resposta inteira. Atrás de um proxy: NODE_USE_ENV_PROXY=1
// Saída: 0 todas listadas; 1 há rotas em falta; 2 algo ficou por determinar ou o pedido é inválido.
import { createRequire } from 'node:module';
const { diagnosticar } = createRequire(import.meta.url)('../api/_diagnostico-rotas.js');

export function rotasDoOpenapi(doc, url) {
  const base = String((doc.servers && doc.servers[0] && doc.servers[0].url) || '/');
  const raiz = new URL(base, url).href.replace(/\/+$/, '');
  return Object.entries(doc.paths || {}).filter(([, v]) => v && v.get && v.get.responses && v.get.responses['402']).map(([p]) => raiz + p);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  try {
    const args = process.argv.slice(2).filter((a) => a !== '--json');
    const payTo = args.shift();
    let rotas = args;
    if (args[0] === '--openapi') {
      const r = await fetch(args[1], { signal: AbortSignal.timeout(20000) });
      if (r.status !== 200) throw new Error(`openapi: HTTP ${r.status}`);
      rotas = rotasDoOpenapi(await r.json(), args[1]);
    }
    const d = await diagnosticar({ payTo, rotas });
    if (process.argv.includes('--json')) console.log(JSON.stringify(d, null, 2));
    else {
      console.log(`${d.resumo.declaradas} declaradas · ${d.resumo.listadas} listadas · ${d.resumo.em_falta} em falta · ${d.resumo.indeterminadas} por determinar`);
      for (const r of d.rotas) console.log(`${r.estado}  ${r.rota}${r.estado === 'LISTADA' && !r.causa ? '' : `\n    causa ${r.certeza}: ${r.causa || '-'} · ${r.detalhe}`}`);
      if (d.listadas_nao_declaradas.length) console.log(`listadas mas não declaradas: ${d.listadas_nao_declaradas.length}`);
    }
    process.exitCode = d.resumo.indeterminadas ? 2 : d.resumo.em_falta ? 1 : 0;
  } catch (e) { console.error(e.message); process.exitCode = 2; }
}
