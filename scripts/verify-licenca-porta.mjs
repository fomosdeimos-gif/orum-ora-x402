// Verifica que as três licenças respondem 402 no URL simples e que o pagamento leva a selecção à origem (api/_seleccao-licenca.js, api/proxy.js).
// Origem simulada, sem rede nem pagamentos. O percurso com o cliente x402 real e o código real da origem está em verify-sdk-compatibility.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'ora-x402-gateway.vercel.app';
const url = (rest, q) => `https://${HOST}/licenca/${rest}?${new URLSearchParams(q)}`;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
process.env.ORUM_PEDIDOS = 'off';

async function verificar(apiDir) {
  const proxy = createRequire(join(apiDir, 'x'))(join(apiDir, 'proxy.js'));
  const nativo = globalThis.fetch;
  let pedidos, destino, segundoStatus, cai;
  let pagoVelho = false;
  const velhas = { velha: 'selection_expired', partida: 'selection_invalid', outra: 'selection_mismatch' };
  globalThis.fetch = async (u, o = {}) => {
    const x = new URL(u); pedidos.push({ rest: x.pathname.split('/ora-licenca/')[1], q: Object.fromEntries(x.searchParams), headers: o.headers, redirect: o.redirect });
    const pago = o.headers['payment-signature'] || o.headers['x-payment']; const sel = x.searchParams.get('selection');
    const j = (b, status, h = {}) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...h } });
    if (!sel) return pago ? j({ erro: 'selection_required' }, 409) : j({}, 307, { location: destino });
    if (cai && !pago) throw new Error('rede');
    if (velhas[sel] && (!pago || pagoVelho)) return j({ erro: velhas[sel] }, 409);
    if (pago) return j({ entregue: x.searchParams.get('obra') }, 200);
    const corpo = { x402Version: 2, resource: { url: destino }, accepts: [{ amount: '618000', payTo: '0xsagrada' }], obra: { id: 2 } };
    return j(corpo, segundoStatus, { 'payment-required': b64(corpo) });
  };
  const chamar = async (rest, query = {}, headers = {}, method = 'GET') => {
    pedidos = []; const r = { h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(b) { this.body = b; } };
    await proxy({ method, url: `/licenca/${rest}`, query: { base: 'ora-licenca', rest, ...query }, headers: { host: HOST, ...headers } }, r);
    return { status: r.statusCode, h: r.h, body: r.body ? JSON.parse(r.body) : null, pedidos };
  };
  try {
    cai = false; segundoStatus = 402;
    for (const rest of ['consulta', 'editorial', 'treino']) {
      destino = url(rest, { obra: '2', selection: 'tok.sig' });
      const c = await chamar(rest);
      assert.equal(c.status, 402, `${rest} responde logo 402`);
      assert.equal(c.pedidos.length, 2); assert.deepEqual(c.pedidos[1].q, { obra: '2', selection: 'tok.sig' });
      assert.ok(c.pedidos.every((p) => p.redirect === 'manual'));
      assert.equal(c.body.resource.url, destino, 'a selecção continua visível no desafio'); assert.equal(c.h['content-location'], destino);
      assert.equal(c.h.location, undefined); assert.equal(c.h['cache-control'], 'no-store', 'uma selecção não se guarda em cache');
      assert.equal(JSON.parse(Buffer.from(c.h['payment-required'], 'base64')).accepts[0].amount, '618000');
      assert.equal(c.body.accepts[0].payTo, '0xsagrada', 'preço e destino intactos');
      const pago = b64({ x402Version: 2, resource: { url: destino }, payload: {} });
      for (const cab of ['payment-signature', 'x-payment']) {
        const p = await chamar(rest, {}, { [cab]: pago });
        assert.equal(p.status, 200); assert.equal(p.pedidos.length, 1, 'um pagamento só vai uma vez à origem');
        assert.deepEqual(p.pedidos[0].q, { obra: '2', selection: 'tok.sig' }); assert.equal(p.pedidos[0].headers[cab], pago, 'a prova segue intacta');
      }
    }
    destino = url('consulta', { obra: '2', selection: 'tok.sig' });
    const pagar = (u, query = {}) => chamar('consulta', query, { 'payment-signature': b64({ resource: { url: u } }) });
    assert.equal((await pagar(destino, { obra: '2' })).status, 200);
    assert.deepEqual((await pagar(destino, { obra: '2', sha256: 'ab' })).pedidos[0].q, { obra: '2', selection: 'tok.sig', sha256: 'ab' }, 'o hash pedido vai à origem para ser conferido');
    // O que não pode passar: fica o 409 da origem, com um só pedido e nada trocado.
    const com = (o) => url('consulta', { obra: '2', selection: 'tok.sig', ...o });
    for (const [nome, u, query] of [
      ['outra obra', destino, { obra: '37' }], ['outro hash', com({ sha256: 'aa' }), { sha256: 'bb' }], ['outra licença', url('treino', { obra: '2', selection: 't' }), {}],
      ['outro domínio', destino.replace(HOST, 'mau.example'), {}], ['http', destino.replace('https:', 'http:'), {}], ['sem selecção', url('consulta', { obra: '2' }), {}],
      ['parâmetro a mais', com({ admin: '1' }), {}], ['obra repetida', destino + '&obra=37', {}], ['não é URL', 'x', {}],
    ]) {
      const c = await pagar(u, query);
      assert.equal(c.status, 409, nome); assert.equal(c.pedidos.length, 1, nome); assert.deepEqual(c.pedidos[0].q, query, nome);
    }
    assert.equal((await chamar('consulta', {}, { 'x-payment': '{lixo' })).status, 409);
    const jaTraz = await pagar(destino, { obra: '2', selection: 'minha' }); assert.deepEqual(jaTraz.pedidos[0].q, { obra: '2', selection: 'minha' }, 'uma selecção no URL nunca é trocada');
    // Selecção guardada que já não vale: sem pagamento sai o 402 da mesma obra; com pagamento, ou por outro motivo, fica o 409.
    for (const selection of ['velha', 'partida']) {
      const c = await chamar('treino', { obra: '2', sha256: 'h', selection }).catch((e) => e);
      assert.equal(c.pedidos.length, 2 + (c.status === 402)); assert.deepEqual(c.pedidos[1].q, { obra: '2', sha256: 'h' }, 'a obra e o hash mantêm-se');
    }
    destino = url('treino', { obra: '2', selection: 't' });
    { const c = await chamar('treino', { obra: '2', selection: 'velha' }); assert.equal(c.status, 402); assert.equal(c.pedidos.length, 3); assert.equal(c.h['content-location'], destino); }
    { const c = await chamar('treino', { obra: '2', selection: 'velha' }, {}, 'POST'); assert.equal(c.status, 402, 'quem bate com POST é servido como quem bate com GET'); assert.equal(c.h['content-location'], destino); }
    { const c = await chamar('treino', { obra: '2', selection: 'velha', utm_source: 'x' }); assert.equal(c.status, 402, 'uma etiqueta a mais não fecha a porta'); assert.deepEqual(c.pedidos[1].q, { obra: '2' }); }
    { const c = await chamar('treino', {}, {}, 'POST'); assert.equal(c.status, 402); }
    for (const [q, h] of [[{ obra: '2', selection: 'outra' }, {}], [{ selection: 'velha' }, {}]]) {
      const c = await chamar('treino', q, h); assert.equal(c.status, 409); assert.equal(c.pedidos.length, 1);
    }
    pagoVelho = true; { const c = await chamar('treino', { obra: '2', selection: 'velha' }, { 'x-payment': 'e30=' }); assert.equal(c.status, 409); assert.equal(c.pedidos.length, 1, 'com pagamento nunca se troca'); } pagoVelho = false;
    destino = url('consulta', { obra: '2', selection: 't' });
    // Falha segura e fronteiras: sai o 307 da origem tal como veio.
    const intacto = (c, n) => { assert.equal(c.status, 307); assert.equal(c.h.location, destino); assert.equal(c.h['content-location'], undefined); assert.equal(c.pedidos.length, n); };
    segundoStatus = 409; intacto(await chamar('consulta'), 2); segundoStatus = 402;
    cai = true; intacto(await chamar('consulta'), 2); cai = false;
    destino = 'https://mau.example/licenca/consulta?obra=2&selection=t'; intacto(await chamar('consulta'), 1);
    destino = url('consulta', { obra: '2', selection: 't' }); intacto(await chamar('preview'), 1);
  } finally { globalThis.fetch = nativo; }
}

await verificar(join(raiz, 'api'));
const estragos = [
  [null, 'a cópia sã tem de passar, senão os estragos não provam nada'],
  ['_seleccao-licenca.js', 'aceitar outro domínio', 'u.host !== host ||', ''],
  ['_seleccao-licenca.js', 'aceitar http', "u.protocol !== 'https:' ||", ''],
  ['_seleccao-licenca.js', 'aceitar a selecção de outra licença', 'u.pathname !== `/licenca/${rest}` ||', ''],
  ['_seleccao-licenca.js', 'trocar a obra pedida', 'query.obra !== undefined && query.obra !== s.obra', 'false'],
  ['_seleccao-licenca.js', 'trocar o hash pedido', 's.sha256 !== undefined && s.sha256 !== query.sha256', 'false'],
  ['_seleccao-licenca.js', 'esquecer o hash pedido', 's.sha256 = query.sha256;', ''],
  ['_seleccao-licenca.js', 'trocar uma selecção já dada', '|| query.selection !== undefined', ''],
  ['_seleccao-licenca.js', 'deixar passar parâmetros a mais', '|| [...u.searchParams.keys()].some((k) => !CHAVES.includes(k))', ''],
  ['_seleccao-licenca.js', 'aceitar parâmetros repetidos', 'CHAVES.some((k) => u.searchParams.getAll(k).length > 1) ||', ''],
  ['_seleccao-licenca.js', 'esquecer a licença de treino', "'consulta', 'editorial', 'treino'", "'consulta', 'editorial'"],
  ['_seleccao-licenca.js', 'renovar por qualquer motivo', "!['selection_expired', 'selection_invalid'].includes(JSON.parse(text).erro)", 'false'],
  ['_seleccao-licenca.js', 'esquecer o hash ao renovar', ', ...(query.sha256 !== undefined && { sha256: query.sha256 })', ''],
  ['proxy.js', 'renovar com pagamento', '!cabecalhoPago && seleccao.renovar', 'seleccao.renovar'],
  ['proxy.js', 'só servir GET', 'const escolhida = !cabecalhoPago\n', "const escolhida = !cabecalhoPago && req.method === 'GET'\n"],
  ['proxy.js', 'não renovar', 'if (renovada) {', 'if (false) {'],
  ['proxy.js', 'esconder o 307 mesmo sem desafio', 'if (segunda.status === 402)', 'if (true)'],
  ['proxy.js', 'não seguir a selecção', 'if (escolhida) {', 'if (false) {'],
  ['proxy.js', 'ignorar a selecção do pagamento', 'recuperada || q', 'q'],
  ['proxy.js', 'não dizer o URL escolhido', "res.setHeader('content-location', upstream.headers.get('location'));", ''],
  ['proxy.js', 'seguir redireccionamentos às cegas', "redirect: 'manual',", "redirect: 'follow',"],
];
for (const [f, nome, a, b] of estragos) {
  const tmp = mkdtempSync(join(tmpdir(), 'porta-'));
  for (const d of ['api', 'economia', 'presenca']) cpSync(join(raiz, d), join(tmp, d), { recursive: true });
  for (const d of ['licenca-ficheiros.json', 'catalogo.json', 'package.json']) cpSync(join(raiz, d), join(tmp, d));
  if (f === null) { await verificar(join(tmp, 'api')); continue; } // numa pasta só dela: o Node guarda os módulos já lidos
  const alvo = join(tmp, 'api', f); const src = readFileSync(alvo, 'utf8'); assert.ok(src.includes(a), `"${nome}" não encontra o texto`);
  writeFileSync(alvo, src.replace(a, b));
  let apanhado = false; try { await verificar(join(tmp, 'api')); } catch { apanhado = true; }
  assert.ok(apanhado, `ESTRAGO NÃO APANHADO: ${nome}`);
}
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length - 1 }));
