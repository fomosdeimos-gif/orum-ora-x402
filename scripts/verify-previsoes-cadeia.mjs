// Verifica a segunda série de previsões (migração 20270101093000) num Postgres local, com relógio fixo. Sem rede. Acaba com estragos propositados.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const SQL = readFileSync(new URL('../supabase/migrations/20270101093000_previsoes_cadeia.sql', import.meta.url), 'utf8');
const OP = createRequire(import.meta.url)('../api/_carteira.js').RECEBIMENTO.toLowerCase();

function forma(s) {
  const nua = s.replace(/--.*/g, '');
  assert.ok(nua.includes(OP), 'olha para a carteira que recebe');
  assert.ok(!/\b(drop|truncate\s+(table|public)|delete\s+from|update\s+public|alter\s+function|create\s+or\s+replace)\b/i.test(nua), 'só aditiva');
  assert.ok(!/ora_previsoes\b|ora_previsao_resultados|ora_brier/i.test(nua), 'não toca na série antiga');
  assert.equal((nua.match(/enable row level security/g) || []).length, 2);
  assert.match(nua, /revoke all on public\.ora_previsoes_cadeia, public\.ora_previsoes_cadeia_leituras from public, anon, authenticated/);
  assert.match(nua, /revoke all on function public\.ora_previsoes_cadeia_bater\(\) from public, anon, authenticated/);
  assert.deepEqual(nua.match(/grant [^;]+/g), ['grant select on public.ora_previsoes_cadeia_publica to anon, authenticated']);
}
forma(SQL);
const estragosForma = [[OP, '0x' + '0'.repeat(40)], ['alter table public.ora_previsoes_cadeia enable row level security;', ''], ['create function', 'create or replace function'],
  ['grant select on', 'grant select, insert on'], ['revoke all on function public.ora_previsoes_cadeia_bater() from public, anon, authenticated;', ''], ['from public.ora_previsoes_cadeia c where', 'from public.ora_previsoes c where']];
for (const [de, para] of estragosForma) { assert.ok(SQL.includes(de), de); assert.throws(() => forma(SQL.replace(de, para)), undefined, 'estrago não apanhado: ' + de); }

const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin';
if (!existsSync(join(BIN, 'pg_ctl'))) { console.log(JSON.stringify({ ok: true, estragos: estragosForma.length, regra: 'não verificada (sem Postgres local)' })); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), 'cadeia-pg-')); chmodSync(dir, 0o777);
const root = process.getuid?.() === 0;
const pg = (cmd, args) => execFileSync(root ? 'runuser' : join(BIN, cmd), root ? ['-u', 'postgres', '--', join(BIN, cmd), ...args] : args, { stdio: 'ignore', cwd: dir });
const psql = (sql, db = 'postgres') => execFileSync('psql', ['-h', dir, '-p', '5497', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const BASE = `create role anon; create role authenticated;`;
const MOLDE = `create schema cron; create function cron.schedule(text, text, text) returns bigint language sql as 'select 1::bigint';
create table public.relogio (t timestamptz); insert into public.relogio values ('2027-01-01 10:35+00');
create function public.agora() returns timestamptz language sql stable as 'select t from public.relogio';
create function public.ora_rejeitar_mutacao_append_only() returns trigger language plpgsql as $f$ begin raise exception 'append_only'; end $f$;
create table public.ora_pagamentos (payer text, destino text, status text default 'verificado_onchain', currency text default 'USDC', chain_id int default 8453, registado_em timestamptz);
create table public.ora_pagamentos_btc (classificacao text, registado_em timestamptz);
create table public.ora_carteiras_classificacao (endereco text, classificacao text);
create table public.ora_onchain_scan_log (estado text, from_block bigint, to_block bigint, tentativa_em timestamptz);
insert into public.ora_carteiras_classificacao values ('0xEXT', 'externo_confirmado'), ('0xint', 'interno');
insert into public.ora_pagamentos values ('0xext', '${OP}', default, default, default, '2026-12-31 21:36+00');`;
let bases = 0;
function cenario(sql) {
  const db = 'c' + ++bases; psql(`create database ${db} template molde`);
  const q = (x) => psql(x, db);
  q(sql.replaceAll('now()', 'public.agora()'));
  const em = (t) => { q(`update public.relogio set t = '${t}+00'`); return JSON.parse(q('select public.ora_previsoes_cadeia_bater()')); };
  const vista = () => JSON.parse(q('select to_jsonb(v) from public.ora_previsoes_cadeia_publica v'));
  const ponta = (t, blocos = 899, estado = 'OK') => q(`insert into public.ora_onchain_scan_log values ('${estado}', 1, ${1 + blocos}, '${t}+00')`);
  const pag = (t, quem = '0xext', extra = {}) => { const e = { destino: OP, status: 'verificado_onchain', currency: 'USDC', chain_id: 8453, ...extra }; q(`insert into public.ora_pagamentos values ('${quem}', '${e.destino}', '${e.status}', '${e.currency}', ${e.chain_id}, '${t}+00')`); };
  // longe da janela não escreve; nas três horas antes escreve uma só vez, sem contar o passado
  assert.equal(em('2027-01-01 10:35').registadas, 0);
  assert.equal(em('2027-01-01 13:35').registadas, 1); assert.equal(em('2027-01-01 14:35').registadas, 0);
  let v = vista();
  assert.equal(v.lidas, 0); assert.equal(v.brier, null); assert.equal(v.abertas.length, 1);
  assert.equal(Date.parse(v.abertas[0].inicio), Date.parse('2027-01-01T16:00:00Z')); assert.equal(v.abertas[0].probabilidade, 0.5);
  // pagamentos que não contam: de teste, fora da janela, outra moeda, outra rede, outro destino, por confirmar
  pag('2027-01-01 17:00', '0xint'); pag('2027-01-01 15:59:59'); pag('2027-01-02 00:00');
  pag('2027-01-01 18:00', '0xext', { currency: 'EURC' }); pag('2027-01-01 18:00', '0xext', { chain_id: 1 }); pag('2027-01-01 18:00', '0xext', { destino: '0xoutro' }); pag('2027-01-01 18:00', '0xext', { status: 'pendente' });
  assert.equal(em('2027-01-01 21:35').registadas, 1); // 00:00 de dia 2, ainda sem janelas lidas
  // acabou, mas o leitor não chegou ao fim: por ler, não zero
  ponta('2027-01-02 00:02'); ponta('2027-01-02 00:10', 999); ponta('2027-01-02 00:11', 5, 'RPC_INCOMPLETO');
  em('2027-01-02 00:35'); v = vista(); assert.equal(v.lidas, 0); assert.equal(v.por_ler, 1); assert.equal(v.brier_sempre_zero, null);
  ponta('2027-01-02 00:40');
  em('2027-01-02 01:35'); v = vista(); assert.equal(v.lidas, 1); assert.equal(v.com_pagamento, 0); assert.equal(v.por_ler, 0); assert.equal(v.brier, 0.25); assert.equal(v.brier_sempre_zero, 0);
  // janela 00–08: o pagamento das 00:00 em ponto é dela; a previsão seguinte já conta a janela lida
  assert.equal(em('2027-01-02 05:35').registadas, 1);
  assert.equal(vista().abertas.at(-1).probabilidade, 0.3333);
  ponta('2027-01-02 08:10'); em('2027-01-02 08:35'); v = vista();
  assert.equal(v.lidas, 2); assert.equal(v.com_pagamento, 1); assert.equal(v.brier, 0.25); assert.equal(v.brier_sempre_zero, 0.5);
  // por classificar fica por ler; classificado, lê-se; Bitcoin conta
  pag('2027-01-02 09:00', '0xnovo'); ponta('2027-01-02 16:10'); em('2027-01-02 13:35'); em('2027-01-02 16:35');
  assert.equal(vista().por_ler, 1);
  q(`insert into public.ora_carteiras_classificacao values ('0xnovo', 'interno')`);
  q(`insert into public.ora_pagamentos_btc values ('interno', '2027-01-02 10:00+00')`); em('2027-01-02 16:35'); assert.equal(vista().com_pagamento, 1); assert.equal(vista().lidas, 3);
  q(`insert into public.ora_pagamentos_btc values ('externo_confirmado', '2027-01-02 10:00+00')`); em('2027-01-02 17:35'); assert.equal(vista().com_pagamento, 2);
  // Unum diz que um pagamento era dele: entra uma leitura nova, a velha fica, vale a última
  q(`update public.ora_carteiras_classificacao set classificacao = 'interno' where endereco = '0xEXT'`); assert.equal(em('2027-01-02 17:40').lidas, 1); assert.equal(em('2027-01-02 17:45').lidas, 0);
  v = vista(); assert.equal(v.lidas, 3); assert.equal(v.com_pagamento, 1); assert.equal(q('select count(*) from public.ora_previsoes_cadeia_leituras'), '5');
  // a previsão seguinte conta a última leitura de cada janela, não a primeira
  q(`update public.ora_pagamentos_btc set classificacao = 'interno'`); assert.equal(em('2027-01-02 21:35').registadas, 1); assert.equal(vista().abertas.at(-1).probabilidade, 0.2);
  // nada se reescreve, e uma previsão não entra depois de a janela começar
  for (const t of ['ora_previsoes_cadeia', 'ora_previsoes_cadeia_leituras']) for (const x of [`delete from public.${t}`, `update public.${t} set inicio = inicio`, `truncate public.${t} cascade`]) assert.throws(() => q(x), /append_only/);
  const nova = (i) => `insert into public.ora_previsoes_cadeia (inicio, probabilidade, janelas_antes, com_pagamento_antes, metodo) values ('${i}+00', 0.5, 0, 0, 'x')`;
  assert.throws(() => q(nova('2026-12-31 16:00')), /violates/); assert.throws(() => q(nova('2027-01-04 03:00')), /violates/);
  // quem lê de fora vê só a vista
  assert.ok(q('set role anon; select lidas from public.ora_previsoes_cadeia_publica').includes('3'));
  for (const x of ['select * from public.ora_previsoes_cadeia', 'select * from public.ora_previsoes_cadeia_leituras', 'select public.ora_previsoes_cadeia_bater()']) assert.throws(() => q('set role anon; ' + x), /permission denied/);
}
const estragos = [
  ['(s + 1)::numeric / (n + 2)', '(s + 1)::numeric / (n + 3)'], ["interval '3 hours'", "interval '9 hours'"], ['if not completa or (ext = 0 and desconhecidos > 0)', 'if (ext = 0 and desconhecidos > 0)'],
  ['if not completa or (ext = 0 and desconhecidos > 0)', 'if not completa'], ['l.to_block - l.from_block < 999', 'l.to_block - l.from_block < 9999'], ["l.estado = 'OK' and ", ''],
  ["l.tentativa_em >= j.fim + interval '5 minutes'", 'l.tentativa_em >= j.fim'], ["g.status = 'verificado_onchain' and ", ''], ["g.currency = 'USDC' and ", ''], ['g.chain_id = 8453', 'true'],
  ['g.registado_em >= j.inicio', 'g.registado_em > j.inicio'], ['g.registado_em < j.fim', 'g.registado_em <= j.fim'], ['lower(c.endereco) = lower(g.payer)', 'c.endereco = g.payer'],
  ["filter (where c.classificacao = 'externo_confirmado')", ''], ["b.classificacao = 'externo_confirmado' and ", ''], ['ultima is distinct from ext', 'ultima is null'], ['order by l.inicio, l.id desc', 'order by l.inicio, l.id'],
  ['where l.inicio = c.inicio order by l.id desc', 'where l.inicio = c.inicio order by l.id'], ['check (registada_em < inicio)', 'check (true)'], ["check (inicio = date_bin('8 hours', inicio, timestamptz '2000-01-01 00:00:00+00'))", ''],
  ['create trigger so_acrescenta before update or delete on public.ora_previsoes_cadeia_leituras', 'create trigger so_acrescenta before insert on public.ora_previsoes_cadeia_leituras'],
  ['filter (where y is null and inicio', 'filter (where inicio'], ['(probabilidade - y) ^ 2', '(probabilidade - y)'],
];
try {
  pg('initdb', ['-D', join(dir, 'db'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-sync']);
  pg('pg_ctl', ['-D', join(dir, 'db'), '-l', join(dir, 'log'), '-o', `-k ${dir} -p 5497 -c listen_addresses='' -c fsync=off -c timezone=UTC`, '-w', 'start']);
  psql(BASE); psql('create database molde'); psql(MOLDE, 'molde');
  cenario(SQL);
  for (const [de, para] of estragos) { assert.ok(SQL.includes(de), 'estrago sem alvo: ' + de); assert.throws(() => cenario(SQL.replace(de, para)), undefined, 'estrago não apanhado: ' + de); }
} finally {
  try { pg('pg_ctl', ['-D', join(dir, 'db'), '-m', 'immediate', 'stop']); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
console.log(JSON.stringify({ ok: true, schema: 'previsoes-cadeia-verify/v1', estragos: estragosForma.length + estragos.length }));
