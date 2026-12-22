// Que funções do Supabase mudaram desde o último registo e desde a cópia cifrada?
//   node kit/funcoes-vivas.mjs lista.json
// lista.json é a resposta de list_edge_functions (conector do Supabase), tal como veio. Sem rede e sem segredos.
// Compara versão, impressão do pacote e verify_jwt; não lê o código, por isso não diz o que mudou.
// Saída 0: nada mudou. 1: há mudanças. 2: a lista não serve para concluir.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function comparar(lista, implantado, indice) {
  const f = lista?.functions;
  if (!Array.isArray(f) || f.length === 0) return { estado: 'nao_lido', porque: 'a lista não traz funções' };
  const vivas = new Map();
  for (const x of f) {
    if (typeof x?.slug !== 'string' || !Number.isInteger(x.version) || !/^[0-9a-f]{64}$/.test(x.ezbr_sha256 ?? '') || typeof x.verify_jwt !== 'boolean') return { estado: 'nao_lido', porque: `linha incompleta (${x?.slug ?? 'sem slug'})` };
    if (vivas.has(x.slug)) return { estado: 'nao_lido', porque: `slug repetido (${x.slug})` };
    vivas.set(x.slug, x);
  }
  const mudou = (a, v) => v.version !== a.versao || v.ezbr_sha256.slice(0, 16) !== a.ezbr_sha256_16 || v.verify_jwt !== a.verify_jwt;
  const contra = (linhas) => linhas.filter((a) => vivas.has(a.slug) && mudou(a, vivas.get(a.slug))).map((a) => `${a.slug}: v${a.versao} -> v${vivas.get(a.slug).version}`).sort();
  const sumiram = (linhas) => linhas.filter((a) => !vivas.has(a.slug)).map((a) => a.slug).sort();
  const registadas = new Set(implantado.funcoes.map((a) => a.slug));
  const r = {
    vivas: vivas.size,
    registo: { mudaram: contra(implantado.funcoes), novas: [...vivas.keys()].filter((s) => !registadas.has(s)).sort(), sumiram: sumiram(implantado.funcoes) },
    // Uma função apagada continua na cópia: é para isso que a cópia serve. Diz-se, e não pede refazê-la.
    copia: { mudaram: contra(indice.funcoes), sumiram: sumiram(indice.funcoes) },
  };
  // Sem cópia nenhuma: nem pasta no repositório nem linha na cópia cifrada.
  const naCopia = new Set(indice.funcoes.map((a) => a.slug)), noRepo = new Set(implantado.funcoes.filter((a) => a.repo).map((a) => a.slug));
  const semCodigo = new Set((indice.sem_codigo ?? []).map((x) => x.slug));
  r.copia.sem_copia_nenhuma = [...vivas.keys()].filter((s) => !naCopia.has(s) && !noRepo.has(s) && !semCodigo.has(s)).sort();
  r.refazer_copia = r.copia.mudaram.length + r.copia.sem_copia_nenhuma.length > 0;
  r.estado = r.refazer_copia || r.registo.mudaram.length + r.registo.novas.length + r.registo.sumiram.length > 0 ? 'mudou' : 'igual';
  return r;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const raiz = new URL('../', import.meta.url), json = (p) => JSON.parse(readFileSync(p, 'utf8'));
  let r;
  try { r = comparar(json(process.argv[2]), json(new URL('supabase/implantado.json', raiz)), json(new URL('economia/copia-funcoes-indice.json', raiz))); } catch (e) { r = { estado: 'nao_lido', porque: String(e.message) }; }
  console.log(JSON.stringify(r, null, 2));
  process.exitCode = { igual: 0, mudou: 1 }[r.estado] ?? 2;
}
