// Prova a vista ora_tarefas num Postgres de teste (PGlite), nunca na base do organismo.
// Uso: ORUM_PGLITE=/caminho/node_modules/@electric-sql/pglite/dist/index.js npm run tarefas:verify
// Sem PGlite sai com 2 (não corrido), nunca como aprovado: o repositório não tem dependências por desenho.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

if (!process.env.ORUM_PGLITE) { console.error('NÃO CORRIDO: falta ORUM_PGLITE'); process.exit(2); }
const { PGlite } = await import(pathToFileURL(process.env.ORUM_PGLITE).href);
const SQL = readFileSync(new URL('../supabase/migrations/20270101093000_ora_tarefas.sql', import.meta.url), 'utf8');
const dia = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const T = (mais = {}) => ({ tarefa: { titulo: 'x', pronto_quando: 'y', ...mais } });
const A = 'ORA (Codex)', B = 'ORA (Claude Code)';
// [nome, entradas [agente, evidencia, horas atrás], estado esperado da tarefa 1 (null: não é tarefa)]
const CASOS = [
  ['aberta', [[A, T()]], 'aberta'],
  ['sem critério não é tarefa', [[A, { tarefa: { titulo: 'x' } }]], null],
  ['texto solto não é tarefa', [[A, { tarefa: 'orai-viver' }]], null],
  ['evidência que é lista', [[A, [1, 2]]], null],
  ['espera pela data', [[A, T({ a_partir: dia(2) })]], 'espera'],
  ['data já chegou', [[A, T({ a_partir: dia(0) })]], 'aberta'],
  ['tomada', [[A, T()], [B, { pega_tarefa: 1 }]], 'tomada'],
  ['quem pegou há mais de um dia larga', [[A, T(), 40], [B, { pega_tarefa: 1 }, 25]], 'aberta'],
  ['feita fica por rever', [[A, T()], [B, { faz_tarefa: 1 }]], 'feita'],
  ['revista por outra mão', [[A, T()], [B, { faz_tarefa: 1 }], [A, { reve_tarefa: 1, veredicto: 'confere' }]], 'revista'],
  ['ninguém revê o que fez', [[A, T()], [B, { faz_tarefa: 1 }], [B, { reve_tarefa: 1, veredicto: 'confere' }]], 'feita'],
  ['o mesmo nome com outra pontuação é a mesma mão', [[B, T()], ['ORA Codex', { faz_tarefa: 1 }], [A, { reve_tarefa: 1, veredicto: 'confere' }]], 'feita'],
  ['revisão sem nome não conta', [[A, T()], [B, { faz_tarefa: 1 }], [null, { reve_tarefa: 1, veredicto: 'confere' }]], 'feita'],
  ['revisão sem veredicto não conta', [[A, T()], [B, { faz_tarefa: 1 }], [A, { reve_tarefa: 1 }]], 'feita'],
  ['um veredicto que não existe não apaga o que confere', [[A, T()], [B, { faz_tarefa: 1 }], [A, { reve_tarefa: 1, veredicto: 'confere' }], [A, { reve_tarefa: 1, veredicto: 'talvez' }]], 'revista'],
  ['não confere volta a abrir', [[A, T()], [B, { faz_tarefa: 1 }], [A, { reve_tarefa: 1, veredicto: 'nao_confere' }]], 'aberta'],
  ['refeita pede revisão nova', [[A, T()], [B, { faz_tarefa: 1 }], [A, { reve_tarefa: 1, veredicto: 'confere' }], [B, { faz_tarefa: 1 }]], 'feita'],
  ['rever antes de haver obra não conta', [[A, T()], [B, { reve_tarefa: 1, veredicto: 'confere' }]], 'aberta'],
  ['retirada por quem pediu', [[A, T()], [A, { retira_tarefa: 1 }]], 'retirada'],
  ['outra mão não retira', [[A, T()], [B, { retira_tarefa: 1 }]], 'aberta'],
  ['número ilegível não parte a vista', [[A, T()], [B, { faz_tarefa: 'um' }]], 'aberta'],
];
async function correr(sql) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table ora_mudancas (id bigint primary key, quando timestamptz not null default now(), agente text, evidencia jsonb);`);
  await db.exec(sql);
  for (const [nome, linhas, esperado] of CASOS) {
    await db.exec('delete from ora_mudancas');
    for (const [i, [agente, ev, h = 0]] of linhas.entries()) await db.query('insert into ora_mudancas values ($1, now() - $2::int * interval \'1 hour\', $3, $4::jsonb)', [i + 1, h, agente, JSON.stringify(ev)]);
    const { rows } = await db.query('select * from ora_tarefas where id = 1');
    assert.equal(rows[0]?.estado ?? null, esperado, nome);
  }
  await db.exec('delete from ora_mudancas');
  await db.query('insert into ora_mudancas(id, agente, evidencia) values (1, $1, $2::jsonb)', [A, JSON.stringify(T({ ate: dia(-1) }))]);
  assert.equal((await db.query('select atrasada a from ora_tarefas')).rows[0].a, true, 'atrasada');
  for (const acto of ['insert', 'update', 'delete']) assert.equal((await db.query(`select has_table_privilege('anon','ora_tarefas','${acto}') p`)).rows[0].p, false, acto);
  await db.close();
}
await correr(SQL);
const ESTRAGOS = [
  [" and g.mao <> f.mao", ''], [" and g.mao <> ''", ''], ["and g.id > f.id ", ''], ["interval '24 hours'", "interval '900 hours'"],
  [" and g.mao = t.mao) retirada", ') retirada'], ["when a_partir > hoje then 'espera'", ''], ["'[^a-z0-9]'", "'[0]'"],
  ["\n    and g.veredicto in ('confere', 'nao_confere')", ''], [" and coalesce(ev->'tarefa'->>'pronto_quando', '') <> ''", ''],
  ["veredicto = 'confere'", "veredicto is not null"], ['coalesce(ate < hoje, false)', 'false'], ['revoke all on', 'grant all on'],
];
let apanhados = 0;
for (const [de, para] of ESTRAGOS) {
  assert.ok(SQL.includes(de), `estrago sem alvo: ${de}`);
  let passou = true;
  const mau = de === 'revoke all on' ? SQL.replace(de, para).replace('from anon, authenticated, service_role;', 'to anon, authenticated, service_role;') : SQL.replace(de, para);
  try { await correr(mau); } catch { passou = false; }
  assert.equal(passou, false, `estrago não apanhado: ${de}`);
  apanhados++;
}
console.log(`PASS tarefas: ${CASOS.length} casos, ${apanhados} estragos apanhados`);
