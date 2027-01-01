// Verifica as duas leituras pedidas pelo comprador: saldos de qualquer endereço da Base e confirmação de âncoras no Bitcoin.
// Sem rede: as fontes são simuladas; os recibos .ots são os reais de ancora/. Acaba com estragos propositados.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { carteiraEvm, comAssinatura } from './lib/assinar-teste.mjs';
import { lerRecibo as lerDoRepo } from './lib/ots.mjs';
import { verificarRecibo } from '../kit/recibo.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const NOW = Date.parse('2026-12-26T12:00:00Z');
const ALVO = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5', TOKEN = '0x37f70bccdc2125346a7542fe6e7fc70e33421635';
const w = (n) => '0x' + BigInt(n).toString(16).padStart(64, '0'), q = (n) => '0x' + BigInt(n).toString(16);
const recibos = readdirSync(join(RAIZ, 'ancora')).filter((f) => f.endsWith('.ots')).map((f) => [f, readFileSync(join(RAIZ, 'ancora', f))]);
const sha = (b) => createHash('sha256').update(b).digest(), inv = (b) => Buffer.from(b).reverse().toString('hex');
const OTS = readFileSync(join(RAIZ, 'ancora/raiz-registos-61.ots')), DIG = lerDoRepo(OTS).digest;
const BTC = lerDoRepo(OTS).atestacoes.find((a) => a.tipo === 'bitcoin');
const cab = (raiz) => { const c = Buffer.alloc(80); Buffer.from(raiz, 'hex').copy(c, 36); c.writeUInt32LE(1798227491, 68); return c; };
const pagador = carteiraEvm();
const EXEMPLO = JSON.parse(readFileSync(join(RAIZ, 'economia/ancora-exemplo.json'), 'utf8'));

async function suite(api) {
  const req = createRequire(join(api, 'x.js'));
  const S = req('./_leitura-saldos.js'), A = req('./_leitura-ancora.js'), D = req('./_x402-directo.js');
  const sp = (o) => new URLSearchParams(o);
  // --- pedidos: decididos antes de cobrar
  assert.equal(S.lerPedido(sp({})).pedido, null);
  assert.equal(S.lerPedido(sp({ endereco: ALVO.toLowerCase() })).pedido.endereco, ALVO, 'checksum EIP-55');
  for (const [o, e] of [[{ endereco: '0x12' }, 'endereco_invalido'], [{ endereco: ALVO.replace('FEd', 'fEd') }, 'endereco_invalido'], [{ endereco: '' }, 'endereco_invalido'], [{ contrato: TOKEN }, 'contrato_sem_endereco'], [{ endereco: ALVO, contrato: 'x' }, 'contrato_invalido']]) assert.equal(S.lerPedido(sp(o)).erro, e);
  assert.equal(S.formatar('2976352211822864886784', 18), '2976.352211822864886784'); assert.equal(S.formatar('5', 0), '5'); assert.equal(S.formatar('10', 6), '0.00001');
  // --- saldos
  const base = (cfg = {}) => { const vistos = []; return { vistos, leitor: S.createLeitorSaldos({ now: () => NOW, rpcs: ['a', 'b', 'c'], pausaMs: 0, fetchFn: async (u, i) => {
    const c = { altura: 1000, wei: 5n * 10n ** 17n, usdc: 161000n, token: { result: w(7n) }, casas: { result: w(2) }, hash: w(99), ...(cfg.todos || {}), ...(cfg[u] || {}) };
    if (c.baixo) throw new Error('baixo');
    const l = JSON.parse(i.body); assert.ok(l.length <= 3, 'há RPC públicos que recusam lotes maiores'); if (c.soluco && !vistos.some(([x]) => x === u + '!')) { vistos.push([u + '!', { method: 'eth_blockNumber' }]); throw new Error('soluço'); } vistos.push(...l.map((x) => [u, x]));
    return { json: async () => l.map((x) => ({ id: x.id, ...(x.method === 'eth_blockNumber' ? { result: q(c.altura) } : x.method === 'eth_getBlockByNumber' ? { result: { hash: c.hash, timestamp: q(1798286400) } }
      : x.method === 'eth_getBalance' ? { result: q(c.wei) } : x.params[0].to === S.USDC ? { result: w(c.usdc) } : x.params[0].data === '0x313ce567' ? c.casas : c.token) })).reverse() };
  } }) }; };
  const pede = (cfg, contrato = TOKEN) => base(cfg).leitor.ler(S.lerPedido(sp({ endereco: ALVO, contrato })).pedido);
  const m = base({ b: { altura: 990 } }); const l = await m.leitor.ler({ endereco: ALVO, contrato: TOKEN });
  assert.equal(l.verificado, true); assert.equal(l.bloco.numero, 986); assert.equal(l.eth.valor, '0.5'); assert.equal(l.usdc.valor, '0.161'); assert.equal(l.token.valor, '0.07'); assert.equal(l.fontes_ok.length, 3);
  for (const [, x] of m.vistos) if (x.method !== 'eth_blockNumber') assert.ok(x.params.includes(q(986)), 'tudo no mesmo bloco');
  assert.ok(m.vistos.filter(([, x]) => x.params[0]?.data?.startsWith('0x70a08231')).every(([, x]) => x.params[0].data.endsWith(ALVO.slice(2).toLowerCase())), 'lê o endereço pedido');
  for (const c of [{ b: { wei: 1n } }, { b: { usdc: 1n } }, { b: { token: { result: w(1) } } }, { b: { hash: w(98) } }]) { const x = await pede(c); assert.equal(x.estado, 'discordam'); assert.ok(!x.verificado && !x.eth && !x.usdc && !x.token && !x.bloco); }
  const so = await pede({ b: { baixo: true }, c: { baixo: true } }); assert.equal(so.estado, 'fonte_unica'); assert.equal(so.eth, null); assert.equal(so.fontes_falhadas.length, 2);
  assert.equal((await pede({ b: { baixo: true }, c: { soluco: true } })).estado, 'concordam', 'uma falha passageira repete-se uma vez');
  assert.equal((await pede({ todos: { baixo: true } })).estado, 'sem_fontes');
  for (const t of [{ result: '0x' }, { error: { code: 3, message: 'execution reverted' } }]) { const x = await pede({ todos: { token: t } }); assert.equal(x.verificado, true); assert.equal(x.token.responde_como_erc20, false); assert.equal(x.token.atomico, null); }
  assert.equal((await pede({ todos: { token: { error: { code: -32005, message: 'rate limit' } } } })).estado, 'sem_fontes', 'um limite de uso não vira "não é ERC-20"');
  { const x = await pede({ todos: { casas: { result: '0x' } } }); assert.equal(x.token.atomico, '7'); assert.equal(x.token.valor, null); }
  // --- recibos: o leitor da porta diz o mesmo que o do repositório em todos os recibos reais
  for (const [f, b] of recibos) { const n = A.lerRecibo(b), r = lerDoRepo(b); assert.equal(n.digest, r.digest, f);
    assert.deepEqual(n.atestacoes.filter((a) => a.tipo === 'bitcoin').map((a) => [a.altura, a.raiz]), r.atestacoes.filter((a) => a.tipo === 'bitcoin').map((a) => [a.altura, a.raiz_a_comparar_com_o_bloco]), f); }
  const erro = (o) => A.lerPedido(sp(o)).erro, b64 = (b) => Buffer.from(b).toString('base64url');
  assert.equal(A.lerPedido(sp({})).pedido, null); assert.equal(erro({ sha256: DIG }), 'ots_em_falta');
  // o que se publica como exemplo tem de passar na própria porta (até 01/01/2027 não passava, e quem o copiava levava 400)
  const exA = D.PARAMETROS.ancora.exemplo, lidoA = A.lerPedido(sp(exA)).pedido;
  assert.equal(lidoA.sha256, EXEMPLO.obra.sha256_da_fotografia); assert.equal(lidoA.blocos[0].altura, EXEMPLO.bloco.altura); assert.equal(Buffer.from(EXEMPLO.bloco.cabecalho, 'hex').subarray(36, 68).toString('hex'), lidoA.blocos[0].raiz);
  assert.ok(S.lerPedido(sp(D.PARAMETROS.leitura.exemplo)).pedido);
  assert.equal(A.lerPedido(sp({ ots: '<.ots file in base64url>' })).pedido, null, 'o rótulo antigo, ainda nos catálogos, leva ao 402'); assert.equal(erro({ ots: '<a><b>' }), 'ots_invalido');
  assert.equal(erro({ ots: b64(OTS), sha256: 'a'.repeat(64) }), 'recibo_de_outro_ficheiro'); assert.equal(erro({ ots: b64(OTS), sha256: 'zz' }), 'sha256_invalido');
  assert.equal(A.lerPedido(sp({ ots: b64(OTS), sha256: DIG.toUpperCase() })).pedido.sha256, DIG);
  assert.equal(A.lerPedido(sp(`ots=${OTS.toString('base64')}`)).pedido.sha256, DIG, 'base64 comum, com + e sem escape, também serve');
  for (const o of ['', '!!', b64('nada'), b64(OTS.subarray(0, 90)), b64(Buffer.concat([OTS, Buffer.from([0])])), 'A'.repeat(30000)]) assert.equal(erro({ ots: o }), 'ots_invalido', o.slice(0, 9));
  const cabeca = OTS.subarray(0, 65), pend = Buffer.concat([Buffer.from([0]), Buffer.from('83dfe30d2ef90c8e', 'hex'), Buffer.from([2, 1, 0x61])]);
  assert.equal(erro({ ots: b64(Buffer.concat([cabeca, pend])) }), 'ainda_sem_bloco');
  assert.equal(erro({ ots: b64(Buffer.concat([cabeca, Buffer.alloc(3000, 0xff)])) }), 'ots_invalido', 'ramificação sem fim');
  assert.equal(erro({ ots: b64(Buffer.concat([cabeca, Buffer.alloc(40, 0xf3), pend])) }), 'ots_invalido', 'mensagem que dobra sem fim');
  const at = (alt) => Buffer.concat([Buffer.from([0]), Buffer.from('0588960d73d71901', 'hex'), Buffer.from([1, alt])]);
  const muitos = Buffer.concat([cabeca, ...[1, 2, 3, 4, 5, 6].flatMap((n) => [Buffer.from([0xff]), at(n)]), at(7)]); assert.equal(erro({ ots: b64(muitos) }), 'blocos_a_mais');
  // --- blocos
  const c0 = cab(BTC.raiz_a_comparar_com_o_bloco), falso = cab('11'.repeat(32));
  const btc = (cfg = {}) => { const urls = []; return { urls, leitor: A.createLeitorAncora({ now: () => NOW, fontes: [{ base: 'x' }, { base: 'y' }], fetchFn: async (u) => { urls.push(u);
    const c = { c: c0, ...(cfg.todos || {}), ...(cfg[u[0]] || {}) }; if (c.baixo) throw new Error('baixo'); const t = (s, status = 200) => ({ status, ok: status === 200, text: async () => s + '\n' });
    if (c.nada) return t('Block not found', 404); return u.endsWith('/header') ? t(c.c.toString('hex')) : t(c.hash || inv(sha(sha(c.c)))); } }) }; };
  const pA = A.lerPedido(sp({ ots: b64(OTS) })).pedido, conf = (cfg) => btc(cfg).leitor.ler(pA);
  const bom = btc(), r = await bom.leitor.ler(pA);
  assert.equal(r.veredicto, 'confirmada'); assert.equal(r.verificado, true); assert.equal(r.existia_antes_de.altura, BTC.altura); assert.equal(r.blocos[0].cabecalho, c0.toString('hex')); assert.equal(r.blocos[0].hora_utc, '2026-12-25T19:38:11.000Z');
  assert.ok(bom.urls.every((u) => /^[xy]\/block/.test(u)), 'nunca contacta um endereço escrito no recibo');
  for (const c of [{ todos: { c: falso } }, { todos: { nada: true } }]) { const x = await conf(c); assert.equal(x.veredicto, 'nao_confere'); assert.equal(x.existia_antes_de, null); assert.equal(x.verificado, true); }
  for (const c of [{ y: { c: falso } }, { y: { baixo: true } }, { y: { nada: true } }, { todos: { hash: 'ab'.repeat(32) } }]) { const x = await conf(c); assert.equal(x.veredicto, 'por_ler'); assert.equal(x.verificado, false); assert.equal(x.existia_antes_de, null); assert.equal(x.blocos[0].confere, null); }
  { const x = await btc().leitor.ler({ ...pA, blocos: [...pA.blocos, { altura: BTC.altura + 1, raiz: '22'.repeat(32) }] }); assert.equal(x.veredicto, 'confirmada_em_parte'); }
  // --- a porta: recusa antes de cobrar, entrega com recibo que se confere sozinho, nunca troca de leitura com a mesma tx
  const pad = (h) => '0x' + h.replace(/^0x/, '').toLowerCase().padStart(64, '0'), tx = (n) => '0x' + String(n).repeat(64);
  let rpcs = 0, facil = 0, liga = true;
  const rpc = async (metodo) => { rpcs++; return metodo === 'eth_getTransactionReceipt' ? { status: '0x1', blockNumber: '0x10', logs: [{ address: D.USDC_BASE, topics: [D.TRANSFER_TOPIC, pad(pagador.endereco), pad(D.WALLET)], data: w(10000) }] } : { timestamp: q(NOW / 1000 - 60) }; };
  const h = comAssinatura(D.createHandler({ rpc, now: () => NOW, cdp: { configurado: true, chamar: async () => { facil++; return { status: 500 }; } }, leitor: { ler: async () => ({ formato: 'de-sempre', lido_em: 'x' }) },
    leitorSaldos: { ler: (p) => base(liga ? {} : { todos: { baixo: true } }).leitor.ler(p) }, leitorAncora: { ler: (p) => btc().leitor.ler(p) } }), { evm: pagador });
  const bate = async (rest, query, prova) => { const res = { h: {}, statusCode: 200, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, end(x) { this.body = JSON.parse(x); } };
    assert.notEqual(await h({ url: `/leitura${rest && '/' + rest}?${new URLSearchParams(query)}`, headers: prova ? { 'x-payment': JSON.stringify(prova) } : {} }, res, { base: 'ora-leitura', rest, origin: 'https://o' }), false, rest); return res; };
  const ots = b64(OTS), eip = { payload: { signature: '0x', authorization: {} } };
  for (const [rest, query] of [['', { endereco: '0x1' }], ['ancora', { ots: 'nada' }], ['ancora', { ots, sha256: 'b'.repeat(64) }], ['ancora', {}]]) for (const p of [{ transactionHash: tx(1) }, eip]) { const x = await bate(rest, query, p); assert.equal(x.statusCode, 400); assert.match(x.body.nota, /nada foi liquidado/); }
  assert.equal(rpcs + facil, 0, 'um pedido errado não chega ao pagamento');
  const d1 = await bate('', { endereco: ALVO }); assert.equal(d1.statusCode, 402); assert.equal(d1.body.pedido_entendido.endereco, ALVO); assert.ok(d1.h['payment-required'].length < 6000);
  const rotulo = await bate('ancora', { ots: '<.ots file in base64url>' }); assert.equal(rotulo.statusCode, 402); assert.ok(A.lerPedido(sp(rotulo.body.extensions?.bazaar?.info?.input?.queryParams || rotulo.body.x402_v2.extensions.bazaar.info.input.queryParams)).pedido, 'o exemplo do desafio é um pedido válido');
  assert.ok(String(rotulo.h?.['payment-required'] || rotulo.headers?.['payment-required'] || '').length < 9000, 'o cabeçalho cabe nos clientes');
  { const x = await bate('ancora', { ots: '<.ots file in base64url>' }, eip); assert.equal(x.statusCode, 400); assert.equal(x.body.error, 'ots_em_falta', 'com pagamento, um rótulo não se cobra'); }
  { const x = await bate('ancora', { ots: 'nada' }); assert.equal(x.statusCode, 400); assert.equal(x.body.amostra_gratuita, 'https://o/leitura/ancora/eco'); }
  const d2 = await bate('ancora', {}); assert.equal(d2.statusCode, 402); assert.equal(d2.body.resource.url, 'https://o/leitura/ancora'); assert.equal(d2.body.accepts[0].maxAmountRequired, '10000'); assert.ok(d2.body.extensions.bazaar.schema.properties.input.properties.queryParams.required.includes('ots'));
  { const x = await bate('ancora/eco', {}); assert.equal(x.statusCode, 200); assert.equal(x.body.ancora_verdadeira.bloco.altura, 972115); } assert.equal((await bate('', {}, { transactionHash: tx(5) })).body.leitura.formato, 'de-sempre', 'sem parâmetros fica como estava');
  const e1 = await bate('', { endereco: ALVO }, { transactionHash: tx(2) }); assert.equal(e1.statusCode, 200); assert.equal(e1.body.leitura.usdc.valor, '0.161'); assert.equal(e1.body.recibo.leitura.endereco, ALVO); assert.deepEqual(verificarRecibo(e1.body.recibo).erros, []);
  assert.equal((await bate('', { endereco: ALVO }, { transactionHash: tx(2) })).body.reacesso, true);
  for (const [rest, query] of [['', { endereco: D.WALLET }], ['', {}], ['ancora', { ots }]]) { const x = await bate(rest, query, { transactionHash: tx(2) }); assert.equal(x.statusCode, 402); assert.match(x.body.erro, /ja pagou outra leitura/); }
  const e2 = await bate('ancora', { ots }, { transactionHash: tx(3) }); assert.equal(e2.body.leitura.veredicto, 'confirmada'); assert.deepEqual(verificarRecibo(e2.body.recibo).erros, []);
  liga = false; const f = await bate('', { endereco: ALVO }, { transactionHash: tx(4) }); assert.equal(f.statusCode, 503); assert.match(f.body.nota, /nao pagues de novo/);
  liga = true; assert.equal((await bate('', { endereco: ALVO }, { transactionHash: tx(4) })).statusCode, 200, 'a mesma tx vale depois da falha');
  assert.match((await bate('ancora', { ots }, { bitcoin: { txid: 'a'.repeat(64) } })).body.erro, /via Bitcoin/);
}
await suite(join(RAIZ, 'api'));

const estragos = [
  ['_leitura-saldos.js', "corpo === baixo || corpo === corpo.toUpperCase() || t === certo ? certo : null", 'certo'],
  ['_leitura-saldos.js', "minimo - BigInt(ATRASO_BLOCOS) : 0n", 'minimo : 0n'],
  ['_leitura-saldos.js', 'hash: cab.hash.toLowerCase(), ', "hash: '0x', "],
  ['_leitura-saldos.js', 'wei: BigInt(wei).toString(), usdc', "wei: '0', usdc"],
  ['_leitura-saldos.js', "throw new Error('erro RPC'); }\n    return palavra", "return null; }\n    return palavra"],
  ['_leitura-saldos.js', "alvo.slice(2).toLowerCase().padStart", "USDC.slice(2).toLowerCase().padStart"],
  ['_leitura-saldos.js', 'const POR_LOTE = 3;', 'const POR_LOTE = 9;'],
  ['_leitura-saldos.js', 'try { return await f(); } catch {', 'return f(); try { } catch {'],
  ['_leitura-ancora.js', "=== raiz : null", "!== '' : null"],
  ['_leitura-ancora.js', " || inverter(sha256d(Buffer.from(cab, 'hex')).toString('hex')) !== hash", ''],
  ['_leitura-ancora.js', "hash !== null && hash.toLowerCase() !== recibo.digest", 'false'],
  ['_leitura-ancora.js', "certos.length ? 'confirmada_em_parte'", "certos.length ? 'confirmada'"],
  ['_leitura-ancora.js', "!lidos ? 'por_ler' : ", ''],
  ['_leitura-ancora.js', "if (!r.fim()) throw new Error('bytes a mais depois do recibo');", ''],
  ['_leitura-ancora.js', "if (msg.length > MAX_MSG) throw new Error('recibo demasiado grande');", "if (msg.length > 1e6) msg = msg.subarray(0, 32);"],
  ['_leitura-ancora.js', "if (!blocos.length) return", 'if (false) return'],
  ['_leitura-ancora.js', "if (blocos.length > MAX_BLOCOS) return", 'if (false) return'],
  ['_x402-directo.js', "if (lido.erro) return send(400", "if (lido.erro && !req.headers['x-payment']) return send(400"],
  ['_x402-directo.js', "if (tier.key === 'ancora' && !pedido) return", 'if (false) return'],
  ['_x402-directo.js', "guardada && guardada.chavePedido !== chavePedido", 'false'],
  ['_x402-directo.js', "if (pedido && !leitura.verificado) throw", 'if (false) throw'],
  ['_x402-directo.js', '{ ancora_verdadeira: EXEMPLO_ANCORA }', '{}'],
  ['_x402-directo.js', "rest: 'ancora', path", "path"],
  ['_x402-directo.js', 'ots: ancoras.reciboDoExemplo(EXEMPLO_ANCORA)', "ots: '<.ots file in base64url>'"],
  ['_leitura-ancora.js', "ROTULO.test(sp.get('ots')) ? null : sp.get('ots')", "sp.get('ots')"],
  ['_leitura-ancora.js', 'fim ? 0xf0 : 0xf1', '0xf0'],
  ['_x402-directo.js', " amostra_gratuita: resourceFor(tier, origin) + '/eco',", ''],
];
for (const [ficheiro, de, para] of estragos) {
  const dir = mkdtempSync(join(tmpdir(), 'pedida-'));
  try {
    cpSync(join(RAIZ, 'api'), join(dir, 'api'), { recursive: true }); symlinkSync(join(RAIZ, 'economia'), join(dir, 'economia'));
    const alvo = join(dir, 'api', ficheiro), antes = readFileSync(alvo, 'utf8');
    assert.equal(antes.split(de).length, 2, `estrago sem alvo único: ${de.slice(0, 50)}`);
    writeFileSync(alvo, antes.replace(de, () => para));
    let apanhado = false; try { await suite(join(dir, 'api')); } catch { apanhado = true; }
    assert.ok(apanhado, `estrago não apanhado: ${ficheiro}: ${de.slice(0, 60)}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
console.log(JSON.stringify({ verified: true, recibos_reais_comparados: recibos.length, estragos_apanhados: estragos.length }));
