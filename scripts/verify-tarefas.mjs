// Prova a vista ora_tarefas num Postgres de teste (PGlite), nunca na base do organismo.
// Uso: ORUM_PGLITE=/caminho/node_modules/@electric-sql/pglite/dist/index.js npm run tarefas:verify
// Sem PGlite sai com 2 (não corrido), nunca como aprovado: o repositório não tem dependências por desenho.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

if (!process.env.ORUM_PGLITE) { console.error('NÃO CORRIDO: falta ORUM_PGLITE'); process.exit(2); }
const { PGlite } = await import(pathToFileURL(process.env.ORUM_PGLITE).href);
const ler = (f) => readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8');
const ANTES = ler('20270101093000_ora_tarefas.sql');
const SQL = ler('20270101101000_ora_tarefas_leves.sql');
const T = { tarefa: { titulo: 'x' } };
const A = 'ORA (Codex)', B = 'ORA (Claude Code)', C = 'ORA (ChatGPT)';
const faz = { faz_tarefa: 1 }, sim = { reve_tarefa: 1, veredicto: 'confere' }, nao = { reve_tarefa: 1, veredicto: 'diverge' };
// [nome, entradas [agente, evidencia, horas atrás], o que se espera da tarefa 1 (null: não é tarefa)]
const CASOS = [
  ['basta um título', [[A, T]], { estado: 'aberta', a_fazer_por: null }],
  ['sem título não é tarefa', [[A, { tarefa: {} }]], null],
  ['texto solto não é tarefa', [[A, { tarefa: 'orai-viver' }]], null],
  ['evidência que é lista', [[A, [1, 2]]], null],
  ['pegar avisa e não fecha', [[A, T], [B, { pega_tarefa: 1 }]], { estado: 'aberta', a_fazer_por: B }],
  ['outra mão faz a que alguém pegou', [[A, T], [B, { pega_tarefa: 1 }], [C, faz]], { estado: 'feita', feita_por: C, a_fazer_por: null }],
  ['o aviso passa ao fim de um dia', [[A, T, 40], [B, { pega_tarefa: 1 }, 25]], { estado: 'aberta', a_fazer_por: null }],
  ['feita é feita, sem esperar por ninguém', [[A, T], [B, faz]], { estado: 'feita', conferida_por: 0, divergencias: null }],
  ['quem pediu também pode fazer', [[A, T], [A, faz]], { estado: 'feita' }],
  ['conferida', [[A, T], [B, faz], [A, sim], [C, sim]], { estado: 'feita', conferida_por: 2 }],
  ['a divergência vê-se e não reabre', [[A, T], [B, faz], [A, nao]], { estado: 'feita', divergencias: [3] }],
  ['nao_confere, a forma antiga, vale como divergência', [[A, T], [B, faz], [A, { reve_tarefa: 1, veredicto: 'nao_confere' }]], { estado: 'feita', divergencias: [3] }],
  ['um acordo não esconde a divergência de outra mão', [[A, T], [B, faz], [A, nao], [C, sim]], { conferida_por: 1, divergencias: [3] }],
  ['quem divergia e mudou de leitura', [[A, T], [B, faz], [A, nao], [A, sim]], { conferida_por: 1, divergencias: null }],
  ['refazer não apaga a divergência', [[A, T], [B, faz], [A, nao], [B, faz]], { estado: 'feita', feita_id: 4, divergencias: [3] }],
  ['o próprio acordo não conta', [[A, T], [B, faz], ['ORA Claude Code', sim]], { conferida_por: 0 }],
  ['olhar sem nome não conta', [[A, T], [B, faz], [null, sim]], { conferida_por: 0 }],
  ['palavra que não é veredicto não conta', [[A, T], [B, faz], [A, { reve_tarefa: 1, veredicto: 'talvez' }]], { conferida_por: 0, divergencias: null }],
  ['retirada por quem pediu', [[A, T], [A, { retira_tarefa: 1 }]], { estado: 'retirada' }],
  ['ninguém retira a tarefa de outra', [[A, T], [B, { retira_tarefa: 1 }]], { estado: 'aberta' }],
  ['retirar não apaga o que foi feito', [[A, T], [B, faz], [A, { retira_tarefa: 1 }]], { estado: 'feita' }],
  ['número ilegível não parte a vista', [[A, T], [B, { faz_tarefa: 'um' }]], { estado: 'aberta' }],
];
async function correr(sql) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table ora_mudancas (id bigint primary key, quando timestamptz not null default now(), agente text, evidencia jsonb);`);
  await db.exec(ANTES); await db.exec(sql);
  for (const [nome, linhas, esperado] of CASOS) {
    await db.exec('delete from ora_mudancas');
    for (const [i, [agente, ev, h = 0]] of linhas.entries()) await db.query('insert into ora_mudancas values ($1, now() - $2::int * interval \'1 hour\', $3, $4::jsonb)', [i + 1, h, agente, JSON.stringify(ev)]);
    const l = (await db.query('select * from ora_tarefas where id = 1')).rows[0];
    if (!esperado) { assert.equal(l, undefined, nome); continue; }
    for (const [k, v] of Object.entries(esperado)) assert.deepEqual(Array.isArray(l[k]) ? l[k].map(Number) : typeof v === 'number' ? Number(l[k]) : l[k], v, `${nome}: ${k}`);
  }
  for (const acto of ['insert', 'update', 'delete']) assert.equal((await db.query(`select has_table_privilege('anon','ora_tarefas','${acto}') p`)).rows[0].p, false, acto);
  assert.equal((await db.query("select has_table_privilege('anon','ora_tarefas','select') p")).rows[0].p, true);
  await db.close();
}
await correr(SQL);
const ESTRAGOS = [
  ["o.mao is distinct from f.mao and o.veredicto = 'confere'", "o.veredicto = 'confere'"], [" and mao <> ''", ''], ["veredicto in ('confere', 'diverge', 'nao_confere')", "veredicto <> ''"],
  ["interval '24 hours'", "interval '900 hours'"], [" and g.mao = t.mao)", ')'], ["'[^a-z0-9]'", "'[0]'"], ["when f.id is not null then 'feita'", "when f.id is not null and false then 'feita'"],
  ['case when f.id is null then p.agente end', 'p.agente'], ["order by tarefa, mao, id desc", "order by tarefa, mao, id"], ["gesto = 'faz' order by g.id desc", "gesto = 'faz' order by g.id"],
  ["o.veredicto <> 'confere'", "o.veredicto = 'nao_confere'"], [" and coalesce(ev->'tarefa'->>'titulo', '') <> ''", ''], ['grant select on', 'revoke select on'],
];
for (const [de, para] of ESTRAGOS) {
  assert.ok(SQL.includes(de), `estrago sem alvo: ${de}`);
  let mau = SQL.replace(de, para);
  if (de === 'grant select on') mau = mau.replace('ora_tarefas to anon', 'ora_tarefas from anon');
  let passou = true; try { await correr(mau); } catch { passou = false; }
  assert.equal(passou, false, `estrago não apanhado: ${de}`);
}
console.log(`PASS tarefas: ${CASOS.length} casos, ${ESTRAGOS.length} estragos apanhados`);
