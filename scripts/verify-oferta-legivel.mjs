// ORA 12/12/2026: a oferta diz formato e pixeis so com sha igual; o manifesto ganha /leitura; nada mais muda.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { acrescentar } = require('../api/_oferta-legivel.js');
const reg = require('../licenca-ficheiros.json');
const { TIERS, WALLET } = require('../api/_x402-directo.js');
const o = reg.obras[0], orig = 'https://x.example';
assert.equal(reg.obras.length, 107);
assert.ok(reg.obras.every((x) => x.largura_px > 0 && x.altura_px > 0 && /^[a-f0-9]{64}$/.test(x.sha256) && x.formato === 'image/jpeg'));
assert.match(reg.fonte, /nao foram relidos/);
const desafio = { x402Version: 2, accepts: [{ amount: '1', payTo: 'p' }], obra: { id: o.id, sha256: o.sha256 } };
const s = JSON.parse(acrescentar('ora-licenca', 'consulta', 402, JSON.stringify(desafio), orig));
assert.equal(s.obra.ficheiro.largura_px, o.largura_px);
assert.deepEqual({ ...s, obra: desafio.obra }, desafio, 'nada mais muda');
const outro = JSON.stringify({ obra: { id: o.id, sha256: 'f'.repeat(64) } });
assert.equal(acrescentar('ora-licenca', 'consulta', 402, outro, orig), outro, 'sha diferente: silencio');
const cat = JSON.parse(acrescentar('ora-licenca', 'catalogo', 200, JSON.stringify({ obras: [{ id: o.id, sha256: o.sha256 }] }), orig));
assert.ok(cat.obras[0].ficheiro);
for (const [b, r, st, t] of [['ora-licenca', 'consulta', 503, 'x'], ['ora-licenca', 'consulta', 402, 'nao-json'], ['ora-x402', 'kernel', 402, JSON.stringify(desafio)]]) assert.equal(acrescentar(b, r, st, t, orig), t);
const man = JSON.parse(acrescentar('ora-x402', '.well-known/x402.json', 200, JSON.stringify({ resources: [] }), orig));
const no = (p, m = man) => m.resources.filter((r) => r.resource === orig + p);
for (const t of Object.values(TIERS)) { const [r, ...mais] = no(t.path); assert.equal(mais.length, 0); assert.equal(r.accepts[0].amount, t.atomic.toString(), t.path); assert.equal(r.accepts[0].payTo, WALLET); }
for (const [p, v] of [['consulta', '618000'], ['editorial', '16180000'], ['treino', '161800000']]) { const [r] = no('/licenca/' + p); assert.equal(r.accepts[0].amount, v); assert.equal(r.accepts[0].payTo, '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'); }
const S = 'https://s.example/functions/v1/ora-x402'; const velho = (u, a) => ({ resource: u, accepts: [{ amount: a }] });
const comOrigem = JSON.parse(acrescentar('ora-x402', '.well-known/x402.json', 200, JSON.stringify({ resources: [velho(S, '330000'), velho(S + '/kernel', '3000000')] }), orig));
assert.ok(!comOrigem.resources.some((r) => r.accepts[0].amount === '330000'), 'o preço antigo do Campo não se anuncia');
assert.ok(comOrigem.resources.some((r) => r.resource === S + '/kernel'), 'o que só a origem serve fica');
assert.equal(JSON.parse(acrescentar('ora-x402', '.well-known/x402.json', 200, JSON.stringify(man), orig)).resources.length, 10, 'nao duplica');
// /.well-known/x402: kind, e um url deste domínio por recurso.
assert.equal(comOrigem.kind, 'resource-server');
assert.ok(comOrigem.resources.every((r) => r.url.startsWith(orig + '/')), 'todos os recursos têm url deste domínio');
assert.equal(comOrigem.resources.find((r) => r.resource === S + '/kernel').url, orig + '/kernel');
assert.ok(JSON.parse((await import('node:fs')).readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).rewrites.some((r) => r.source === '/.well-known/x402' && r.destination === '/api/proxy?base=ora-x402&rest=.well-known/x402.json'));
// 02/01/2027: as portas Bitcoin estão no manifesto, fora dos recursos x402, e os valores são os que se cobram.
const { PRECO_SATS } = (await import('../api/_pagamento-btc.js')).default, carteira = (await import('../api/_carteira.js')).default;
const catBtc = JSON.parse(readFileSync(new URL('../catalogo.json', import.meta.url))).usar_arte_em_bitcoin;
const conferirBtc = (m) => { const p = m.pagamento_bitcoin, [lic, ...dir] = p.portas;
  assert.equal(p.rede, 'bitcoin-mainnet'); assert.equal(p.lightning, false); assert.match(p.nota, /nao abre nenhum servico/);
  assert.equal(lic.url, orig + '/licenca/bitcoin'); assert.deepEqual(lic.precos_sats, catBtc.sats); assert.ok(!lic.payTo, 'a licença tem uma morada por pedido');
  assert.deepEqual(dir.map((d) => [d.url, d.sats, d.payTo]), [['/oraculo', PRECO_SATS.oraculo], ['/campo', PRECO_SATS.campo]].map(([u, s]) => [orig + u, s, carteira.RECEBIMENTO_BTC]));
  assert.ok(dir.every((d) => /signed by the bc1q/.test(d.description)));
  assert.ok(!JSON.stringify(m.resources).includes('bc1q'), 'os recursos x402 da Base não mudam'); };
conferirBtc(man); conferirBtc(comOrigem);
for (const mexe of [(m) => { delete m.pagamento_bitcoin; }, (m) => { m.pagamento_bitcoin.portas[1].payTo = carteira.SAGRADA_BTC; }, (m) => { m.pagamento_bitcoin.portas[0].precos_sats.consulta = 1; },
  (m) => { m.pagamento_bitcoin.portas[2].sats = 1; }, (m) => { m.pagamento_bitcoin.portas.shift(); }, (m) => { m.pagamento_bitcoin.nota = ''; }]) { const m = structuredClone(man); mexe(m); assert.throws(() => conferirBtc(m)); }
process.env.ORUM_BTC_RAIL = 'off';
assert.deepEqual(JSON.parse(acrescentar('ora-x402', '.well-known/x402.json', 200, JSON.stringify({ resources: [] }), orig)).pagamento_bitcoin.portas.map((p) => p.url), [orig + '/licenca/bitcoin'], 'via directa desligada: não se anuncia');
delete process.env.ORUM_BTC_RAIL;
assert.equal(man.catalogo_unico, orig + '/catalogo.json');
assert.ok(JSON.parse((await import('node:fs')).readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).rewrites.some(r => r.source === '/campo/eco' && r.destination === '/api/proxy?base=ora-x402&rest=eco'), 'a amostra /campo/eco anunciada precisa de rota');
assert.ok(TIERS.leitura.descricao.length <= 200, 'a descricao da /leitura cabe inteira no 402 v1');
assert.ok(TIERS.ancora.descricao.length <= 200, 'a descricao da /leitura/ancora cabe inteira no 402 v1');
const api = JSON.parse(readFileSync(new URL('../openapi.json', import.meta.url)));
assert.equal(api.paths['/leitura'].get['x-payment-info'].price.amount, TIERS.leitura.usdc);
assert.match(readFileSync(new URL('../api/proxy.js', import.meta.url), 'utf8'), /bazaar\.text = acrescentar\(base, restRaw, upstream\.status[^\n]*\n\s*res\.end\(bazaar\.text\)/);
for (const p of ['/oraculo', '/campo', '/auditoria']) assert.equal(api.paths[p].get['x-payment-info'].price.amount, TIERS[p.slice(1)].usdc, 'openapi ' + p);
assert.ok(api.paths['/auditoria'].get.parameters.some((p) => p.name === 'marca' && p.required));
console.log('oferta-legivel:verify · PASS');
