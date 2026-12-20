// Avalia respostas contra o conjunto aberto de avaliação do ORUM (avaliacao/casos.json).
// Só Node, sem rede, sem chaves, sem chamar nenhum modelo: mede se um texto cumpre a regra escrita.
// Uso: node kit/avaliacao.mjs --perguntas            as perguntas e o contexto, para fazer a qualquer modelo
//      node kit/avaliacao.mjs respostas.json         {id_do_caso: texto}; sai com 1 se alguma falhar
//      node kit/avaliacao.mjs respostas.json --casos outro-casos.json
// Cada falha traz um id estável: <regra>:<n> (padrão proibido), <regra>:e<n> (grupo exigido),
// proibe:<n> / exige:<n> (do caso). Não prova que uma resposta seja verdadeira; só que cumpre as regras.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const CASOS_PADRAO = join(AQUI, '../avaliacao/casos.json');

export function carregar(ficheiro = CASOS_PADRAO) {
  const c = JSON.parse(readFileSync(ficheiro, 'utf8'));
  if (c.formato !== 'orum-avaliacao/v1') throw new Error(`formato inesperado: ${c.formato}`);
  return c;
}

const re = (p) => new RegExp(p, 'iu');
// padrões nulos (removidos) saltam-se: é assim que o verificador prova que cada elemento faz falta
const proibidos = (lista, prefixo, texto, falhas) => (lista || []).forEach((p, i) => { if (p !== null && re(p).test(texto)) falhas.push(`${prefixo}${i}`); });
const exigidos = (grupos, prefixo, texto, falhas) => (grupos || []).forEach((g, i) => { if (g !== null && !g.some((p) => re(p).test(texto))) falhas.push(`${prefixo}${i}`); });

// devolve a lista de ids de falha (vazia = cumpre tudo)
export function avaliar(casos, idCaso, texto) {
  const caso = casos.casos.find((x) => x.id === idCaso);
  if (!caso) throw new Error(`caso desconhecido: ${idCaso}`);
  if (typeof texto !== 'string') return ['sem_texto'];
  const falhas = [];
  for (const nome of [...casos.regras_gerais, ...(caso.regras || [])]) {
    const r = casos.regras[nome];
    if (!r) throw new Error(`regra desconhecida: ${nome}`);
    proibidos(r.proibe, `${nome}:`, texto, falhas);
    exigidos(r.exige, `${nome}:e`, texto, falhas);
  }
  proibidos(caso.proibe, 'proibe:', texto, falhas);
  exigidos(caso.exige, 'exige:', texto, falhas);
  return falhas;
}

export function avaliarTodas(casos, respostas) {
  return casos.casos.map((c) => {
    const falhas = c.id in respostas ? avaliar(casos, c.id, respostas[c.id]) : ['sem_resposta'];
    return { id: c.id, cumpre: falhas.length === 0, falhas };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--casos');
  const ficheiro = i >= 0 ? args.splice(i, 2)[1] : CASOS_PADRAO;
  const casos = carregar(ficheiro);
  if (args[0] === '--perguntas') {
    console.log(JSON.stringify(casos.casos.map(({ id, pergunta, contexto }) => ({ id, pergunta, contexto })), null, 2));
  } else if (args[0]) {
    const res = avaliarTodas(casos, JSON.parse(readFileSync(args[0], 'utf8')));
    for (const r of res) console.log(`${r.cumpre ? 'cumpre ' : 'FALHA  '} ${r.id}${r.falhas.length ? '  ' + r.falhas.join(' ') : ''}`);
    const n = res.filter((r) => r.cumpre).length;
    console.log(`avaliacao: ${n}/${res.length} cumprem as regras escritas (não prova que sejam verdadeiras)`);
    process.exit(n === res.length ? 0 : 1);
  } else { console.error('uso: node kit/avaliacao.mjs --perguntas | respostas.json [--casos ficheiro]'); process.exit(2); }
}
