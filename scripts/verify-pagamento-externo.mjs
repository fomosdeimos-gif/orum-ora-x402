// Verifica a regra de Unum (30/12/2026): todo o pagamento é externo, salvo das carteiras de teste ou das sagradas. Lê a migração e a cláusula; sem rede.
// O comportamento na base foi ensaiado numa transacção desfeita (HANDOFF, 30/12/2026).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
function conferir(sql, md, celulas, porta) {
  const sem = (s) => s.replace(/--.*$/gm, '');
  const s = sem(sql), bloco = (n) => { const i = s.indexOf(n); assert.ok(i >= 0, n); return s.slice(i, s.indexOf('$$;', i) > 0 ? s.indexOf('$$;', i) : undefined); };
  const usdc = bloco('function public.ora_pagador_externo_por_regra()'), btc = bloco('function orum_porta.contar_pagamento()');
  for (const t of ["new.status = 'verificado_onchain'", 'and not exists (select 1 from public.ora_carteiras_classificacao', "'externo_confirmado'", 'on conflict (endereco) do nothing', 'return new;']) assert.ok(usdc.includes(t), t);
  assert.ok(s.includes('before insert or update of status on public.ora_pagamentos'), 'a classe existe antes do aviso');
  // um teste declarado antes não volta a externo, e contar nunca trava a entrega
  assert.ok(btc.includes('do update set txid = excluded.txid, sats = excluded.sats;') && btc.includes('exception when others then raise warning'));
  assert.ok(s.includes("new.estado in ('PAGO','PAGO_TARDE') and old.estado not in ('PAGO','PAGO_TARDE')"));
  for (const t of ['alter table public.ora_pagamentos_btc enable row level security', 'revoke all on public.ora_pagamentos_btc from public, anon, authenticated', "check (classificacao = 'interno' or (sats > 0 and coalesce(cardinality(txid), 0) > 0))"]) assert.ok(s.includes(t), t);
  for (const f of ['public.ora_pagador_externo_por_regra()', 'orum_porta.contar_pagamento()']) assert.ok(s.includes(`revoke all on function ${f} from public, anon, authenticated`), f);
  // só o externo soma
  assert.equal((s.match(/from public\.ora_pagamentos_btc where classificacao = 'externo_confirmado'/g) ?? []).length, 2); assert.ok(s.includes("where b.classificacao = 'externo_confirmado' and (b.registado_em"));
  assert.ok(s.includes("l.tx_hash = 'btc:' || b.chave and b.classificacao = 'externo_confirmado'") && porta.includes('`btc:pedido:${p.id}`') && s.includes("'pedido:' || new.id"), 'a chave da licença e a do pagamento casam');
  assert.ok(s.includes("'0x8fbeacae7245b2a06018319bcfa01b24f5b785f1', 'interno'")); assert.doesNotMatch(s, /\bgrant\b|net\.http|vault\./i);
  // o resto das células não mudou desde 27/12
  const cel = (x) => { const i = x.indexOf('function public.ora_celulas_contar() returns jsonb'); return sem(x.slice(i, x.indexOf('$$;', i))).replace(/\s+/g, ' '); };
  assert.equal(cel(sql).replace(/ union select c\.id from ora_coleccao_fisica c join ora_licencas_fisicas l on l\.obra_id::text = c\.id::text join ora_pagamentos_btc b on [^)]*?'externo_confirmado'/, ''), cel(celulas));
  const c = md.slice(md.indexOf('## Todo o pagamento é receita externa')).split('\n## ')[0];
  for (const t of ['todos os pagamentos são considerados receita externa desde que não venham das carteiras de teste ou das sagradas', 'Todos os pagamentos devem ser considerados externos a não ser que seja um teste das ORA ou que eu diga que o pagamento é meu', 'Aplica a todos os pagamentos inclusive os da base', 'não prova quem pagou', 'Unum pode revogar']) assert.ok(c.includes(t), t);
}
const real = [ler('supabase/migrations/20261230094000_pagamento_externo_por_regra.sql'), ler('CLAUDE.md'), ler('supabase/migrations/20261227091500_ora_celulas.sql'), ler('supabase/functions/ora-licenca/porta-btc.ts')];
conferir(...real);
const estragos = [[0, "new.status = 'verificado_onchain' and ", ''], [0, 'and not exists (select 1 from public.ora_carteiras_classificacao', 'and exists (select 1 from public.ora_carteiras_classificacao'], [0, 'on conflict (endereco) do nothing;\n  end if', 'on conflict (endereco) do update set classificacao = excluded.classificacao;\n  end if'], [0, 'before insert or update of status', 'after insert or update of status'],
  [0, 'sats = excluded.sats;', "sats = excluded.sats, classificacao = 'externo_confirmado';"], [0, 'enable row level security', 'disable row level security'], [0, "'btc:' || b.chave and b.classificacao = 'externo_confirmado'", "'btc:' || b.chave"], [0, "public.ora_pagamentos_btc where classificacao = 'externo_confirmado') as sats", 'public.ora_pagamentos_btc) as sats'],
  [0, "'pedido:' || new.id", "'p:' || new.id"], [0, "b785f1', 'interno'", "b785f1', 'externo_confirmado'"], [0, 'u on u.aceite', 'u on true'], [0, 'exception when others then raise warning \'porta: pagamento', "exception when no_data then raise warning 'porta: pagamento"],
  [1, 'não prova quem pagou', 'prova quem pagou'], [1, 'desde que não venham das carteiras de teste ou das sagradas', '']];
for (const [i, de, para] of estragos) { assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de); const x = [...real]; x[i] = x[i].replaceAll(de, () => para); assert.throws(() => conferir(...x), undefined, 'estrago não apanhado: ' + de); }
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length }));
