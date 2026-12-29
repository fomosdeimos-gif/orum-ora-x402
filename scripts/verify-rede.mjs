// Confere kit/rede.mjs com leituras de teste (sem rede) e estraga-o de propósito.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const juiz = new URL('../kit/juiz.mjs', import.meta.url).href;
const fonte = readFileSync(new URL('../kit/rede.mjs', import.meta.url), 'utf8').replace("'./juiz.mjs'", `'${juiz}'`);
const carregar = (s) => import(`data:text/javascript;base64,${Buffer.from(s).toString('base64')}`);
const agora = Date.parse('2026-12-26T10:00:00Z');
const dia = (d, toca, pede, traz = 0, passa = 0) => ({ dia: d, medido: true, toca, pede, traz, passa });
const base = (usdc = 0) => ({
  '/pulso': { json: { sentinela: { veredicto: 'OBSERVAR', verificado_em: '2026-12-26T09:50:00Z' } } },
  '/travessia.json': { json: [dia('2026-12-24', 9, 3), { dia: '2026-12-23', medido: false }, dia('2026-12-25', 7, 2)] },
  '/travessia-directa.json': { json: [dia('2026-12-25', 4, 4, 1, 1)] },
  '/economia/tesouraria.json': { json: { evidence: { external_confirmed_usdc: usdc, external_confirmed_buyers: usdc ? 1 : 0, internal_validation_payments: 23, source: { available: true, observed_at: '2026-12-26T09:00:00Z' } } } },
});

async function conferir(m) {
  const de = (l) => { const r = m.tecer(l, agora); return { ...r, a: Object.fromEntries(r.agentes.map((x) => [x.nome, x])) }; };
  let r = de(base());
  assert.equal(r.a.pulso.estado, 'vivo'); assert.equal(r.a['porta-origem'].toca, 7); assert.equal(r.a['porta-origem'].dias_medidos, 2);
  assert.equal(r.a['passagem-origem'].estado, 'zero'); assert.equal(r.a['passagem-origem'].juiz.tentativas, 2);
  assert.equal(r.a['passagem-origem'].juiz.leitura, 'zero_observado_nao_e_taxa_zero');
  assert.equal(r.a['passagem-directa'].estado, 'houve_passagem');
  assert.deepEqual(r.calor, { estado: 'por_acender', usdc_externo: 0 }); // nem passagem nem 23 internos acendem
  assert.deepEqual(de(base(2)).calor, { estado: 'aceso', usdc_externo: 2 });
  for (const mau of [{ erro: 'http 403' }, { json: {} }, undefined]) {
    r = de({ ...base(2), '/economia/tesouraria.json': mau });
    assert.deepEqual(r.calor, { estado: 'sem_leitura', usdc_externo: null }); assert.equal(r.a.pulso.estado, 'vivo');
  }
  const velha = base(2); velha['/economia/tesouraria.json'].json.evidence.source.observed_at = '2026-12-20T09:00:00Z';
  assert.equal(de(velha).calor.estado, 'sem_leitura');
  const semFonte = base(2); semFonte['/economia/tesouraria.json'].json.evidence.source.available = false;
  assert.equal(de(semFonte).calor.estado, 'sem_leitura');
  const parado = base(); parado['/pulso'].json.sentinela.verificado_em = '2026-12-26T07:00:00Z';
  assert.equal(de(parado).a.pulso.estado, 'atrasado');
  const antigo = base(); antigo['/travessia.json'].json = [dia('2026-12-10', 5, 1)];
  assert.equal(de(antigo).a['porta-origem'].estado, 'atrasado');
  const pedidos = [];
  const l = await m.ler('https://x', async (u, o) => { pedidos.push([u, o.method ?? 'GET']); return u.endsWith('/pulso') ? { ok: false, status: 403 } : { ok: true, json: async () => 1 }; });
  assert.equal(l['/pulso'].erro, 'http 403'); assert.equal(pedidos.length, 4); assert.ok(pedidos.every((p) => p[1] === 'GET'));
}

await conferir(await carregar(fonte));
const estragos = [
  ["lida ? {", "true ? {"], ["e.external_confirmed_usdc > 0 ? 'aceso'", "e.external_confirmed_usdc >= 0 ? 'aceso'"],
  ["e.external_confirmed_usdc > 0 ? 'aceso'", "e.internal_validation_payments > 0 ? 'aceso'"],
  ['agora - t > DIA', 'false'], ['agora - t > HORA', 'false'], ['> 3 * DIA', '> 300 * DIA'], ['e?.source?.available === true', 'true'],
  ['d?.medido === true', 'true'], ['d.passa > 0', 'd.traz >= 0'], ["r.ok ? { json", "true ? { json"], ["accept: 'application/json'", "method: 'x' }, method: 'POST', h: {"],
  ['conta(com, m.length)', 'conta(com, s.length)'], ['toca: ultimo.toca', 'toca: m[0].toca'],
];
for (const [de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago sem alvo: ${de}`);
  await assert.rejects(async () => conferir(await carregar(fonte.replace(de, para))), undefined, `estrago passou: ${de} -> ${para}`);
}
console.log(`Rede conferida. Estragos propositados apanhados: ${estragos.length}.`);
