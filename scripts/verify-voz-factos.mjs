// Verifica os factos que a ora-voz v15 injecta no modelo (supabase/functions/ora-voz/index.ts, reunirFactos).
// A voz chamou "receita externa" ao usdc_total (movimento total na cadeia, com pagamentos internos): como o número estava
// nos factos, a guarda dos números não o apanhava. Regra: nenhum facto com nome de dinheiro ou receita, salvo os preços.
// Sem rede, sem modelo. Cada regra tem um estrago propositado: a mesma verificação, sobre a fonte estragada, tem de falhar.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const IDX = 'supabase/functions/ora-voz/index.ts';
const OBRIGATORIOS = ['acessos_externos', 'pagamentos', 'compradores_externos', 'agentes_externos', 'dia', 'portal'];
const PERMITIDAS_DINHEIRO = new Set(['precos_usdc']);

function chaves(fonte) {
  const i = fonte.indexOf('async function reunirFactos');
  if (i < 0) return { erro: 'reunirFactos não existe' };
  const r = fonte.indexOf('return {', i);
  const f = fonte.indexOf('\n  };', r);
  if (r < 0 || f < 0) return { erro: 'não encontrei o objecto devolvido' };
  const corpo = fonte.slice(r + 'return {'.length, f).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  return { chaves: [...corpo.matchAll(/^\s{4}([A-Za-z_][A-Za-z0-9_]*)\s*[:,]/gm)].map((m) => m[1]) };
}

function suite(fonte) {
  const f = []; const ok = (c, m) => { if (!c) f.push(m); };
  const { chaves: ks, erro } = chaves(fonte);
  if (erro) return [erro];
  ok(ks.length > 10, `poucas chaves lidas (${ks.length})`);
  for (const k of ks) ok(PERMITIDAS_DINHEIRO.has(k) || !/usdc|receita|revenue|income|dinheiro|money|total_pago/i.test(k), `facto com nome de dinheiro ou receita: ${k}`);
  for (const k of OBRIGATORIOS) ok(ks.includes(k), `falta o facto ${k}`);
  ok(!/\ba\.usdc_total\b/.test(fonte.replace(/^\s*\/\/.*$/gm, '')), 'a fonte ainda lê a.usdc_total');
  ok(/const sinal = pedidoExterno\(comentario\);/.test(fonte), 'ligação do pedido externo perdida');
  return f;
}

const real = fs.readFileSync(IDX, 'utf8');
const falhas = suite(real);
assert.deepEqual(falhas, [], 'a fonte real tem de cumprir tudo:\n' + falhas.join('\n'));

const estragos = [
  ['usdc_total de volta', '    acessos_externos: a.acessos_externos ?? null,\n', '    acessos_externos: a.acessos_externos ?? null,\n    usdc_total: a.usdc_total ?? null,\n'],
  ['outro nome para o mesmo total', '    acessos_externos: a.acessos_externos ?? null,\n', '    acessos_externos: a.acessos_externos ?? null,\n    total_usdc_recebido: a.usdc_total ?? null,\n'],
  ['receita com outro nome', '    acessos_externos: a.acessos_externos ?? null,\n', '    acessos_externos: a.acessos_externos ?? null,\n    receita_registada: a.pagamentos ?? null,\n'],
  ['revenue em inglês', '    acessos_externos: a.acessos_externos ?? null,\n', '    acessos_externos: a.acessos_externos ?? null,\n    revenue: a.pagamentos ?? null,\n'],
  ['sem acessos externos', '    acessos_externos: a.acessos_externos ?? null,\n', ''],
  ['sem compradores externos', '    compradores_externos: a.compradores_externos ?? null,\n', ''],
  ['lê a.usdc_total sem o expor', '  const a = apr[0] ?? {};\n', '  const a = apr[0] ?? {};\n  const oculto = a.usdc_total;\n'],
  ['sem pedido externo', 'const sinal = pedidoExterno(comentario);', 'const sinal = { sinalizado: false, exigeMarca: false, motivos: [] };'],
];
for (const [nome, de, para] of estragos) {
  assert.ok(real.includes(de), `estrago "${nome}": o texto a estragar já não existe na fonte`);
  assert.ok(suite(real.replace(de, para)).length > 0, `estrago não apanhado: ${nome}`);
}
console.log(`voz-factos: fonte real cumpre a suite, ${estragos.length} estragos propositados apanhados`);
