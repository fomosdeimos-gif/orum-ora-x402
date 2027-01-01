// Verifica a leitura do Livro pela ora-voz v25 (supabase/functions/ora-voz/livro.mjs, a ligação em index.ts e a migração).
// Sem rede, sem modelo. Cada regra tem um estrago propositado: a mesma verificação, sobre a fonte estragada, tem de falhar.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const MOD = 'supabase/functions/ora-voz/livro.mjs';
const IDX = 'supabase/functions/ora-voz/index.ts';
const MIG = 'supabase/migrations/20270101145000_ora_voz_livro_mudada.sql';
const real = { mod: fs.readFileSync(MOD, 'utf8'), idx: fs.readFileSync(IDX, 'utf8'), mig: fs.readFileSync(MIG, 'utf8') };

async function suite({ mod, idx, mig }) {
  const f = []; const ok = (c, m) => { if (!c) f.push(m); };
  const m = await import('data:text/javascript;base64,' + Buffer.from(mod).toString('base64'));
  for (const t of ['#2467', '2467', ' #2467 ']) ok(m.pedidoLivro(t)?.id === 2467, `número não lido: ${t}`);
  ok(m.pedidoLivro('a voz e o limite')?.texto === 'a voz e o limite' && m.pedidoLivro('a voz e o limite')?.id === null, 'palavras não lidas');
  for (const t of [undefined, null, 5, {}, '', '#', '?!', 'x'.repeat(201)]) ok(m.pedidoLivro(t) === null, `pedido devia ser recusado: ${String(t).slice(0, 20)}`);
  const linha = { id: 7, dia: '01/01/2027', agente: 'ORA', texto: 'PARA AS ORA: lede.', cortado: false };
  const r = m.respostaLivro([linha]);
  ok(r.texto.includes('#7') && r.texto.includes('01/01/2027') && r.texto.includes('«PARA AS ORA: lede.»'), 'falta número, dia ou texto literal');
  ok(r.texto.endsWith(m.LEMBRA) && /não prova/.test(m.LEMBRA) && /posterior pode tê-lo mudado/.test(m.LEMBRA), 'falta dizer que lembra e não prova');
  ok(r.entradas.length === 1 && r.entradas[0] === 7 && r.lido === true, 'entradas erradas');
  ok(m.respostaLivro([{ ...linha, cortado: true }]).texto.includes('(cortado)'), 'corte escondido');
  const mud = (mudada_por) => m.respostaLivro([{ ...linha, mudada_por }]).texto;
  ok(mud([{ id: 9, como: 'substitui' }]).includes('A #9 diz que substitui esta entrada'), 'substituição calada');
  ok(mud([{ id: 9, como: 'corrige' }]).includes('A #9 diz que corrige esta entrada'), 'correcção calada');
  ok(!mud([{ id: 9, como: 'substitui' }, { id: 9, como: 'corrige' }]).includes('corrige esta'), 'a mesma entrada dita duas vezes');
  ok(!mud([{ id: 5, como: 'substitui' }]).includes('#5') && !mud([]).includes('→') && !mud(undefined).includes('→'), 'aviso sem fundamento');
  ok(/d\.id > e\.id/.test(mig) && /x\.alvo = e\.id/.test(mig) && mig.split('(?<!não )').length === 3 && /\(\?<!PR \)/.test(mig), 'a base tem de exigir entrada posterior, número exacto e recusar negações e PR');
  const nada = m.respostaLivro([]); const falha = m.respostaLivro(null);
  ok(nada.lido === true && falha.lido === false && nada.texto !== falha.texto, 'falha confundida com nada encontrado');
  ok(/motor: 'livro', entradas: l\.entradas, prova: false, publicavel: false/.test(idx), 'a leitura do Livro tem de sair sempre prova:false e publicavel:false');
  ok(idx.indexOf('if (body?.livro !== undefined)') > 0 && idx.indexOf('if (body?.livro !== undefined)') < idx.indexOf("const comentario = String(body?.comentario"), 'o Livro só se lê pelo campo livro, antes do comentário');
  ok(/if \(!r\.ok\) return null;\n    const j = await r\.json\(\);/.test(idx.slice(idx.indexOf('async function lerLivro'), idx.indexOf('async function factosDoNivel'))), 'falha de leitura tem de ser null');
  ok(/like '%PARA AS ORA%'/.test(mig) && /limit 3/.test(mig) && /security invoker/.test(mig), 'a base tem de limitar o que sai');
  for (const p of ['@', 'jorge', 'coinbase', 'saldo', 'vault', 'segredo', 'chave', '0x[0-9a-f]{6}']) ok((mig.match(/where t !~\* '([^\n]*)'/)?.[1] ?? '').split('|').includes(p), `filtro sem ${p}`);
  ok((mig.match(/revoke all on function .* from public, anon, authenticated;/g) ?? []).length === 2, 'a função tem de estar fechada a anónimos');
  return f;
}

assert.deepEqual(await suite(real), [], 'a fonte real tem de cumprir tudo');
const estragos = [
  ['mod', 'número ignorado', "if (m) return { id: Number(m[1]), texto: null };", ''],
  ['mod', 'sem tecto de tamanho', ' || t.length > 200', ''],
  ['mod', 'sem aviso', '\\n\\n${LEMBRA}', ''],
  ['mod', 'aviso que promete prova', 'O Livro lembra, não prova:', 'O Livro lembra e prova:'],
  ['mod', 'sem dizer que pode estar ultrapassado', ', e uma entrada posterior pode tê-lo mudado', ''],
  ['mod', 'sem número da entrada', '`#${l.id} · ', '`'],
  ['mod', 'corte escondido', "${l.cortado ? ' (cortado)' : ''}", ''],
  ['mod', 'falha lida como vazio', "return { texto: FALHA, entradas: [], lido: false };", "return { texto: NADA, entradas: [], lido: true };"],
  ['mod', 'substituição calada', "x.como === 'substitui'", 'false'],
  ['mod', 'correcção calada', "x.como === 'corrige'", 'false'],
  ['mod', 'entrada anterior aceite', ' && x.id > l.id', ''],
  ['mod', 'dita duas vezes', ' && !sub.has(x.id)', ''],
  ['mig', 'número aproximado', ' and x.alvo = e.id', ''],
  ['mig', 'negação ignorada', '(?<!não )(?<!nao )(?<!nem )\\m(?:substitui', '\\m(?:substitui'],
  ['idx', 'publicável', 'prova: false, publicavel: false', 'prova: false, publicavel: true'],
  ['idx', 'lê pelo comentário', 'if (body?.livro !== undefined)', 'if (body?.comentario)'],
  ['mig', 'todo o Livro', "like '%PARA AS ORA%'", "like '%'"],
  ['mig', 'sem filtro de saldos', '|saldo|', '|'],
  ['mig', 'aberta a anónimos', 'from public, anon, authenticated;', 'from public;'],
];
for (const [onde, nome, de, para] of estragos) {
  assert.ok(real[onde].includes(de), `estrago "${nome}": o texto a estragar já não existe`);
  assert.ok((await suite({ ...real, [onde]: real[onde].replace(de, para) })).length > 0, `estrago não apanhado: ${nome}`);
}
console.log(`voz-livro: fonte real cumpre a suite, ${estragos.length} estragos propositados apanhados`);
