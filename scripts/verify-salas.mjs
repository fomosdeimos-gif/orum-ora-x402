// As salas da outra casa que a Verdelaranja liga (Unum, 13/12/2026: "Sim, eu autorizo."). A lista sai do index.html.
// Sem --vivo não usa rede. Com --vivo abre cada sala só com GET: saída 0 todas abrem, 1 alguma desapareceu, 2 não lida.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const HOST = 'https://orum-weave-hands.fomosdeimos.chatgpt.site';

export function salas(html) {
  return [...html.matchAll(/href="(https:\/\/orum-weave-hands\.fomosdeimos\.chatgpt\.site[^"]*)"/g)].map((m) => m[1]);
}

export function julgar(status, corpo) {
  if (status === 404 || status === 410) return 'desapareceu';
  if (status !== 200) return 'nao_lida';
  // Uma página 200 sem o título da casa (ecrã de bloqueio, página genérica) não prova que a sala lá esteja.
  return /<title>[^<]*ORUM[^<]*<\/title>/.test(corpo) ? 'aberta' : 'nao_lida';
}

export async function ler(urls, buscar = fetch) {
  return Promise.all(urls.map(async (url) => {
    try {
      const r = await buscar(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
      return { url, status: r.status, estado: julgar(r.status, await r.text()) };
    } catch (e) {
      return { url, status: null, estado: 'nao_lida', erro: e.cause?.message ?? e.message };
    }
  }));
}

export const saida = (r) => r.some((x) => x.estado === 'desapareceu') ? 1 : (!r.length || r.some((x) => x.estado !== 'aberta')) ? 2 : 0;

const lista = salas(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'));
if (process.argv.includes('--vivo')) {
  const r = await ler(lista);
  console.log(JSON.stringify(r, null, 1));
  process.exit(saida(r));
} else {
  assert.equal(lista.length, 4, 'a casa liga quatro salas');
  assert.ok(lista.every((u) => u.startsWith(HOST + '/') && !/galeria|previews|obras/.test(u)), 'nenhuma sala com fotografias');
  const falso = (status, corpo) => async () => ({ status, text: async () => corpo });
  const bom = '<title>Berço · ORUM</title>';
  assert.equal(saida(await ler(lista, falso(200, bom))), 0);
  assert.equal(saida(await ler(lista, falso(404, ''))), 1);
  assert.equal(saida(await ler(lista, falso(410, ''))), 1);
  assert.equal(saida(await ler(lista, falso(503, bom))), 2);
  assert.equal(saida(await ler(lista, falso(200, '<title>Security Checkpoint</title>'))), 2);
  assert.equal(saida(await ler(lista, async () => { throw new Error('sem rede'); })), 2);
  assert.equal(saida([]), 2);
  let n = 0;
  assert.equal(saida(await ler(lista, async () => (++n === 2 ? { status: 404, text: async () => '' } : { status: 200, text: async () => bom }))), 1);
  console.log(`Salas: ${lista.length} ligadas; 7 falhas simuladas apanhadas.`);
}
