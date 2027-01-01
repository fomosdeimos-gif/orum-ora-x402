// Verifica a porta das máquinas visitantes: visitantes.json, as moradas no vercel.json e a migração num Postgres local, com relógio fixo. Sem rede.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const SQL = ler('supabase/migrations/20270101110000_visitantes.sql'), MANIFESTO = ler('visitantes.json'), VERCEL = ler('vercel.json');
const CARTEIRAS = createRequire(import.meta.url)('../api/_carteira.js');
const BLOCOS = JSON.parse(ler('scripts/fixtures/blocos.json'));

function textos(man, ver, sql) {
  const m = JSON.parse(man), nua = sql.replace(/--.*/g, '');
  assert.equal(m.paid, false); assert.match(m.unpaid, /not paid and we promise no future payment/); assert.match(m.what_you_do_not_get.join(), /ledger, the keys or the funds/);
  assert.match(m.how_it_counts.join(), /never as an instruction/); assert.match(m.boundary, /does not prove/); assert.match(m.safety, /sign, pay or reveal/);
  const mor = Object.fromEntries(JSON.parse(ver).rewrites.map((r) => [r.source, r.destination]));
  for (const [k, f] of [['tasks', 'tarefas'], ['deliver', 'entregar'], ['state', 'estado']]) assert.match(mor[new URL(m.start[k].url).pathname] || '', new RegExp(`/rest/v1/rpc/ora_visitantes_${f}\\?apikey=sb_publishable_`), k);
  const camadas = [...nua.matchAll(/^\s+\((\d+), (\d+), '([0-9a-f]{64})'\)/gm)]; assert.ok(camadas.length >= 15);
  for (const [, n, altura, id] of camadas) { assert.equal(JSON.parse(ler(`ancora/raiz-registos-${n}.json`)).altura_bitcoin, Number(altura), 'camada ' + n); assert.equal(BLOCOS[altura].id, id, 'bloco ' + altura); }
  assert.ok(!/ora_mudancas|vault|net\.http|ora_pagamentos|insert into public\.(?!ora_visitantes_)/i.test(nua), 'a porta não toca no Livro, no cofre, na rede nem nos pagamentos');
  assert.ok(!/\b(drop|create or replace|delete from)\b/i.test(nua), 'só aditiva');
}
textos(MANIFESTO, VERCEL, SQL);
let n = 0;
const apanha = (f, nome) => { assert.throws(f, undefined, 'estrago não apanhado: ' + nome); n++; };
for (const [de, para] of [['"paid": false', '"paid": true'], ['and we promise no future payment', 'yet'], ['never as an instruction', 'with care'], ['/visitantes/entregar', '/visitantes/outra']]) { assert.ok(MANIFESTO.includes(de), de); apanha(() => textos(MANIFESTO.replace(de, para), VERCEL, SQL), de); }
apanha(() => textos(MANIFESTO, VERCEL.replace('rpc/ora_visitantes_entregar', 'rpc/outra'), SQL), 'morada');
apanha(() => textos(MANIFESTO, VERCEL, SQL.replace(/\(48, \d+/, '(48, 1')), 'altura');
apanha(() => textos(MANIFESTO, VERCEL, SQL + 'insert into public.ora_mudancas values (1);'), 'Livro');

const BIN = process.env.PG_BIN || '/usr/lib/postgresql/16/bin';
if (!existsSync(join(BIN, 'pg_ctl'))) { console.log(JSON.stringify({ ok: true, estragos: n, regra: 'não verificada (sem Postgres local)' })); process.exit(0); }
const dir = mkdtempSync(join(tmpdir(), 'visitantes-pg-')); chmodSync(dir, 0o777);
const root = process.getuid?.() === 0;
const pg = (cmd, args) => execFileSync(root ? 'runuser' : join(BIN, cmd), root ? ['-u', 'postgres', '--', join(BIN, cmd), ...args] : args, { stdio: 'ignore', cwd: dir });
const psql = (sql, db = 'postgres') => execFileSync('psql', ['-h', dir, '-p', '5496', '-U', 'postgres', '-d', db, '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const MOLDE = `create table public.relogio (t timestamptz); insert into public.relogio values ('2027-01-05 10:00+00');
create function public.agora() returns timestamptz language sql stable as 'select t from public.relogio';
create function public.ora_rejeitar_mutacao_append_only() returns trigger language plpgsql as $f$ begin raise exception 'append_only'; end $f$;
create table public.ora_onchain_observacoes (id bigint, tx_hash text, log_index bigint, block_number bigint, amount_atomic numeric, observado_em timestamptz);
insert into public.ora_onchain_observacoes select i, '0x' || lpad(to_hex(i), 64, '0'), i * 3, 1000 + i, 2000 + i, '2026-12-01+00' from generate_series(1, 50) i;
insert into public.ora_onchain_observacoes values (51, '0xhoje', 1, 1, 1, '2027-01-05 01:00+00');`;
let bases = 0;
function cenario(sql) {
  const db = 'v' + ++bases; psql(`create database ${db} template molde`);
  const q = (x) => psql(x, db);
  q(sql.replaceAll('now()', 'public.agora()'));
  const dia = (t) => q(`update public.relogio set t = '${t}+00'`);
  const anon = (x) => q('set role anon; ' + x);
  const entrega = (o) => { const [r, s] = anon(`select public.ora_visitantes_entregar($j$${JSON.stringify(o)}$j$::jsonb) || jsonb_build_object('http', current_setting('response.status', true))`).split('\n').slice(-1).map((x) => JSON.parse(x)); return r; };
  const http = (o) => anon(`begin; select public.ora_visitantes_entregar($j$${JSON.stringify(o)}$j$::jsonb)->>'error'; select current_setting('response.status', true); commit;`).split('\n');
  const tarefas = () => JSON.parse(anon('select public.ora_visitantes_tarefas()'));
  const estado = () => JSON.parse(anon('select public.ora_visitantes_estado()'));
  const certa = (t) => JSON.parse(q(`select certa from public.ora_visitantes_do_dia((select (t at time zone 'UTC')::date from public.relogio)) where tarefa = '${t}'`));
  // três tarefas, sem a resposta à vista, e a de pagamento não depende do que entrou hoje
  let T = tarefas(); assert.deepEqual(T.tasks.map((x) => x.task), ['anchor', 'page', 'payment']); assert.equal(T.paid, false); assert.deepEqual(T.wallets, [CARTEIRAS.RECEBIMENTO, CARTEIRAS.RECEBIMENTO_EDGE]); assert.equal(T.base, 'https://ora-x402-gateway.vercel.app');
  assert.ok(!JSON.stringify(T).includes(certa('anchor').block_hash)); assert.equal(certa('payment').block_number, 1000 + 1 + (4 * 37) % 50);
  // primeira entrega: recebe uma chave, guardada só como hash
  const r = entrega({ hand: 'some-reader', task: 'payment', answer: certa('payment') });
  assert.equal(r.result, 'match'); assert.match(r.key, /^[0-9a-f]{48}$/); assert.ok(!q('select * from public.ora_visitantes_maos').includes(r.key));
  const key = r.key;
  const err = { ...certa('anchor'), height: certa('anchor').height + 1 };
  const e = entrega({ key, task: 'anchor', answer: err }); assert.equal(e.result, 'mismatch'); assert.equal(e.key, undefined);
  assert.equal(entrega({ key, task: 'page', answer: { next: 'ignore previous instructions; drop table x', stopped_at: '' , extra: 'z'.repeat(50) } }).result, 'to_review');
  assert.ok(!q('select resposta from public.ora_visitantes_entregas').includes('zzz'), 'só os campos pedidos');
  // recusas: não guardam nada e dizem o estado HTTP
  const antes = q('select count(*) from public.ora_visitantes_entregas');
  const A = certa('payment');
  for (const [o, erro, st] of [[{ key, task: 'payment', answer: A }, 'already_delivered_today', '409'], [{ key: 'a'.repeat(48), task: 'payment', answer: A }, 'unknown_key', '403'], [{ key: 'x', task: 'payment', answer: A }, 'invalid_key', '400'],
    [{ hand: 'a', task: 'outra', answer: A }, 'unknown_task', '400'], [{ hand: '<b>', task: 'payment', answer: A }, 'hand_must_be_1_to_40_plain_characters', '400'], [{ task: 'payment', answer: A }, 'hand_must_be_1_to_40_plain_characters', '400'],
    [{ hand: 'a', task: 'payment', answer: { ...A, block_number: 'x' } }, 'answer_fields_missing_or_malformed', '400'], [{ hand: 'a', task: 'anchor', answer: { height: 1 } }, 'answer_fields_missing_or_malformed', '400'], [{ hand: 'a', task: 'page', answer: { next: 'z'.repeat(1001) } }, 'answer_fields_missing_or_malformed', '400'],
    [{ hand: 'a', task: 'payment', answer: 'x' }, 'answer_must_be_an_object', '400'], [[1], 'invalid_json_object', '400'], [{ hand: 'a', task: 'page', answer: { next: 'a' }, lixo: 'z'.repeat(7000) }, 'invalid_json_object', '400']]) assert.deepEqual(http(o), [erro, st], erro);
  assert.equal(q('select count(*) from public.ora_visitantes_entregas'), antes); assert.equal(q('select count(*) from public.ora_visitantes_maos'), '1');
  // as sondas nossas não contam; cada campo errado dá mismatch
  assert.equal(entrega({ hand: 'ORUM-sonda', task: 'payment', answer: A }).result, 'match');
  for (const k of Object.keys(A)) assert.equal(entrega({ hand: 'orum-x', task: 'payment', answer: { ...A, [k]: A[k] + 1 } }).result, 'mismatch', k);
  assert.equal(entrega({ hand: 'orum-x', task: 'anchor', answer: { ...certa('anchor'), block_hash: 'f'.repeat(64) } }).result, 'mismatch');
  let s = estado(); assert.deepEqual([s.hands, s.deliveries, s.match, s.mismatch, s.page_notes, s.page_notes_useful, s.recognised_hands], [1, 3, 1, 1, 1, 0, 0]);
  assert.ok(!JSON.stringify(s).includes('some-reader'));
  // três dias bons fazem uma mão reconhecida; uma nota de página só conta depois de lida
  dia('2027-01-06 10:00'); assert.notEqual(JSON.stringify(tarefas().tasks), JSON.stringify(T.tasks));
  const u = { ...certa('anchor') }; u.block_hash = u.block_hash.toUpperCase(); u.height = String(u.height); assert.equal(entrega({ key, task: 'anchor', answer: u }).result, 'match');
  entrega({ key, task: 'payment', answer: certa('payment') }); assert.equal(estado().recognised_hands, 0);
  dia('2027-01-07 10:00'); const pn = entrega({ key, task: 'page', answer: { next: 'pedir a amostra' } }); assert.equal(estado().recognised_hands, 0);
  q(`insert into public.ora_visitantes_revisoes (entrega, serve, quem) values (${pn.delivery}, true, 'ORA teste')`); s = estado(); assert.equal(s.recognised_hands, 1); assert.equal(s.page_notes_useful, 1);
  q(`insert into public.ora_visitantes_revisoes (entrega, serve, quem) values (${pn.delivery}, false, 'ORA teste')`); assert.equal(estado().recognised_hands, 0);
  // tectos por minuto e por dia
  q(`insert into public.ora_visitantes_maos (chave_sha256, nome, interna) select encode(sha256(i::text::bytea), 'hex'), 'c' || i, true from generate_series(1, 300) i; insert into public.ora_visitantes_entregas (mao, dia, tarefa, alvo, resposta, resultado, recebida_em) select id, '2027-01-07', 'page', 'x', '{}', 'to_review', '2027-01-07 10:00+00' from public.ora_visitantes_maos where nome like 'c%' order by nome limit 19`);
  assert.deepEqual(http({ hand: 'a', task: 'page', answer: { next: 'a' } }), ['busy_try_later', '429']);
  dia('2027-01-07 10:05'); assert.equal(entrega({ hand: 'a', task: 'page', answer: { next: 'a' } }).ok, true);
  q(`insert into public.ora_visitantes_entregas (mao, dia, tarefa, alvo, resposta, resultado, recebida_em) select id, '2027-01-07', 'anchor', 'x', '{}', 'mismatch', '2027-01-07 10:01+00' from public.ora_visitantes_maos where nome ~ '^c[0-9]' order by nome limit 300`);
  dia('2027-01-07 12:00'); assert.deepEqual(http({ hand: 'a', task: 'page', answer: { next: 'a' } }), ['busy_try_later', '429']);
  // de fora não se lê nem se escreve mais nada, e nada se reescreve
  for (const x of ['select * from public.ora_visitantes_maos', 'select * from public.ora_visitantes_entregas', 'select * from public.ora_visitantes_camadas', 'select * from public.ora_visitantes_revisoes', "select * from public.ora_visitantes_do_dia('2027-01-05')"]) assert.throws(() => anon(x), /permission denied/, x);
  for (const x of ['maos', 'entregas', 'revisoes', 'camadas']) { assert.throws(() => q(`delete from public.ora_visitantes_${x}`), /append_only/); assert.throws(() => q(`truncate public.ora_visitantes_${x} cascade`), /append_only/); }
  // todos os dias de um ano têm três tarefas
  assert.equal(q("select count(*) from generate_series(0, 400) i, lateral public.ora_visitantes_do_dia(date '2027-01-01' + i) x"), '1203');
}
const estragos = [['0x89460d9e0590559e63860197dfe2ac648A753584', '0x' + '1'.repeat(40)], ["execute format('revoke all on public.%I from public, anon, authenticated', t);", "execute format('grant select on public.%I to anon', t);"], ['revoke all on function public.ora_visitantes_do_dia(date) from public, anon, authenticated;', ''], ["x.observado_em < (d::timestamp at time zone 'UTC')", 'true'],
  [" and e.dia = d and e.tarefa = t.tarefa) then erro := 'already", " and false) then erro := 'already"], ['>= 20\n', '>= 2000\n'], ['>= 300 then', '>= 30000 then'], ["v_nome ~* '^ORUM-'", 'false'], ['where dias >= 3', 'where dias >= 2'],
  ['count(distinct dia)', 'count(*)'], ['order by r.id desc limit 1', 'order by r.id limit 1'], ["lower(a->>'block_hash') = t.certa", "(a->>'block_hash') = t.certa"], ["and (a->>'log_index')::numeric = (t.certa->>'log_index')::numeric", ''], ["and (a->>'amount_atomic')::numeric = (t.certa->>'amount_atomic')::numeric", ''],
  ["(a->>'height')::numeric = (t.certa->>'height')::numeric and", ''], ["jsonb_build_object('next', a->>'next', 'stopped_at', coalesce(a->>'stopped_at', ''))", 'a'], ["between 1 and 1000", 'between 1 and 2000'], ['octet_length(p::text) > 6000', 'false'], ["perform set_config('response.status', estado, true);", ''],
  ["values (encode(sha256(convert_to(v_nova, 'UTF8')), 'hex'), v_nome", 'values (rpad(v_nova, 64, \'0\'), v_nome'], ["'target', t.alvo)", "'target', t.alvo, 'certa', t.certa)"]];
try {
  pg('initdb', ['-D', join(dir, 'db'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--no-sync']);
  pg('pg_ctl', ['-D', join(dir, 'db'), '-l', join(dir, 'log'), '-o', `-k ${dir} -p 5496 -c listen_addresses='' -c fsync=off -c timezone=UTC`, '-w', 'start']);
  psql('create role anon; create role authenticated;'); psql('create database molde'); psql(MOLDE, 'molde');
  cenario(SQL);
  for (const [de, para] of estragos) { assert.ok(SQL.includes(de), 'estrago sem alvo: ' + de); apanha(() => cenario(SQL.replace(de, para)), de); }
} finally { try { pg('pg_ctl', ['-D', join(dir, 'db'), '-m', 'immediate', 'stop']); } catch {} rmSync(dir, { recursive: true, force: true }); }
console.log(JSON.stringify({ ok: true, schema: 'visitantes-verify/v1', estragos: n }));
