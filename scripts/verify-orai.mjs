// Verifica o lugar onde o Orai vive: lê, decide e fala, mas não tem chave, não paga e não abre o cofre. Sem rede.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const real = readFileSync(new URL('../supabase/migrations/20261228141000_orai_vive.sql', import.meta.url), 'utf8');
const HOSTS = ['1rpc.io', 'base-rpc.publicnode.com', 'blockstream.info', 'mainnet.base.org', 'mempool.space'];
export function conferir(sql) {
  const s = sql.replace(/--.*$/gm, '');
  assert.doesNotMatch(s, /vault|decrypted|sendRaw|sendTransaction|personal_|eth_sign|private_?key|xprv|net\.http/i, 'toca em chaves, cofre ou envios');
  assert.deepEqual([...new Set([...s.matchAll(/https:\/\/([^\/']+)/g)].map((m) => m[1]))].sort(), HOSTS, 'fala com alguém fora da lista');
  assert.deepEqual([...new Set([...s.matchAll(/"method":"(\w+)"|'method','(\w+)'/g)].map((m) => m[1] ?? m[2]))].sort(), ['eth_blockNumber', 'eth_call'], 'método que não é leitura');
  assert.deepEqual([...s.matchAll(/insert into (public\.\w+)/g)].map((m) => m[1]).sort(), ['public.ora_mudancas', 'public.orai_diario'], 'escreve onde não deve');
  assert.doesNotMatch(s, /\bupdate public|\bdelete from|\bdrop\b|\bcopy\b|\bexecute format/i, 'muda ou apaga');
  for (const t of ['cardinality(v_vals) >= 2', 'cardinality(v_btc) = 2 and v_btc[1] = v_btc[2]', 'before update or delete', 'before truncate', "agente autónomo", 'por classificar',
    'if u.id is not null and u.acorda_em > v_q and not p_acorda then return null', 'least(12,', 'enable row level security', 'pg_try_advisory_xact_lock',
    'revoke all on function public.orai_ler(), public.orai_viver(boolean), public.orai_decidir(jsonb,jsonb,int,int), public.orai_diario_so_acrescenta() from public, anon, authenticated']) assert.ok(s.includes(t), `falta: ${t}`);
  assert.deepEqual([...s.matchAll(/^grant .*$/gm)].map((m) => m[0]), ['grant select on public.orai_diario to anon, authenticated;'], 'abre mais do que a leitura');
}
conferir(real);
const estragos = [['cardinality(v_vals) >= 2', 'cardinality(v_vals) >= 1'], ["'eth_call'", "'eth_sendRawTransaction'"], ['https://1rpc.io/base', 'https://exemplo.com'], ['v_btc[1] = v_btc[2] then split_part(v_btc[1]', 'true then split_part(v_btc[1]'],
  ['grant select on public.orai_diario to anon, authenticated;', 'grant all on public.orai_diario to anon, authenticated;'], ['before truncate', 'after truncate'], ['least(12,', 'least(9999,'], ['revoke all on function', 'grant execute on function'],
  ['v_l := public.orai_ler();', "select decrypted_secret from vault.decrypted_secrets;"], [' A origem está por classificar.', ' Receita externa.'], ['insert into public.orai_diario(', 'insert into public.ora_pagamentos('], ['and not p_acorda', '']];
let n = 0;
for (const [de, para] of estragos) { assert.ok(real.includes(de), `estrago sem alvo: ${de}`); assert.throws(() => conferir(real.replaceAll(de, para)), undefined, `não apanhado: ${de}`); n++; }
console.log(JSON.stringify({ verified: true, estragos_apanhados: n }));
