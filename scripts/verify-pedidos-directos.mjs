// Verifica o registo dos pedidos às rotas pagas (api/_pedidos.js, ligado em api/proxy.js; migração 20261027210000). Sem rede.
// Prova: o registo não leva IP, user-agent, pagador nem hash de origem; a resposta sai sempre, mesmo com a escrita a falhar ou a demorar;
// res.end só corre uma vez; ORUM_PEDIDOS=off desliga; a migração limita a escrita aberta. Depois estraga o código de propósito (cópia em /tmp).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const MIGRACAO = join(RAIZ, 'supabase/migrations/20261027210000_ora_pedidos_directos.sql');

const IP = '203.0.113.77';
const UA = 'SegredoBot-9000/1.2 (+https://exemplo.invalid)';
const PAGADOR = '0x1234567890abcdef1234567890abcdef12345678';
const alvoPago = { tier: { path: '/oraculo' }, kind: 'pago' };
const alvoEco = { tier: { path: '/campo' }, kind: 'eco' };
const prova = (o) => Buffer.from(JSON.stringify(o)).toString('base64');

function fakeRes(extra = {}) {
  const r = { statusCode: 402, cab: { ...extra }, fim: [], getHeader(k) { return this.cab[k.toLowerCase()]; }, end(...a) { this.fim.push(a); } };
  return r;
}
const fakeReq = (headers = {}, method = 'GET') => ({ method, headers: { 'x-forwarded-for': IP, 'user-agent': UA, ...headers } });
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function suite(caminhoApi) {
  const { medir, construir, classe } = require(join(caminhoApi, '_pedidos.js'));
  const ok = (c, m) => assert.ok(c, m);

  // classes: só a classe sai, nunca o user-agent
  assert.equal(classe(''), 'vazio'); assert.equal(classe('ORUM-Sonda-Pagamento/1'), 'orum_declarado'); assert.equal(classe('ORUM-Engineering-MCP/5.0'), 'orum_declarado'); assert.notEqual(classe('Mozilla/5.0 ORUM-x'), 'orum_declarado'); assert.equal(classe('curl/8.5.0'), 'curl'); assert.equal(classe('Mozilla/5.0 (X11)'), 'navegador');
  assert.equal(classe('ORA-SENTINELA/8 (organismo ORUM; vigilancia propria; interno) (variant; SupabaseEdgeRuntime/1.79.1; ref=ywabnlhkmhbyewqhbsjm)'), 'orum_declarado');
  assert.equal(classe('Deno/2.1.4 (variant; SupabaseEdgeRuntime/1.79.1; ref=ywabnlhkmhbyewqhbsjm)'), 'orum_declarado');
  assert.notEqual(classe('Deno/2.1.4 (variant; SupabaseEdgeRuntime/1.79.1; ref=outroprojectoqualquer)'), 'orum_declarado', 'outro projecto continua de fora');
  assert.equal(classe('x402lint/1.0'), 'x402_linter'); assert.equal(classe('x402scan'), 'x402_observador'); assert.equal(classe(UA), 'robot');
  assert.equal(classe('node'), 'node_generico'); assert.equal(classe('coisa-estranha'), 'outro');

  // o registo: campos fixos e nada pessoal
  const res = fakeRes({ 'x-ora-via': 'vercel-directa' });
  const reg = construir(fakeReq({ 'x-payment': prova({ payload: { signature: '0x' + 'ab'.repeat(65), authorization: { from: PAGADOR, to: PAGADOR } } }) }), res, alvoPago);
  assert.deepEqual(Object.keys(reg).sort(), ['classe', 'estado_http', 'metodo', 'motivo', 'rota', 'sinal_pagamento', 'tipo_prova', 'via']);
  const texto = JSON.stringify(reg);
  for (const x of [IP, UA, PAGADOR, 'SegredoBot']) assert.ok(!texto.includes(x), `o registo não pode levar ${x}`);
  assert.equal(reg.via, 'vercel-directa'); assert.equal(reg.tipo_prova, 'eip3009'); assert.equal(reg.sinal_pagamento, true); assert.equal(reg.rota, '/oraculo');
  assert.equal(construir(fakeReq(), fakeRes(), alvoEco).rota, '/campo/eco');
  assert.equal(construir(fakeReq(), fakeRes(), alvoPago).via, 'origem');
  assert.equal(construir(fakeReq(), fakeRes({ 'x-ora-fonte': 'snapshot-desactualizado' }), alvoPago).via, 'snapshot');
  assert.equal(construir(fakeReq({ 'x-payment': prova({ bitcoin: { txid: 'a'.repeat(64) } }) }), fakeRes(), alvoPago).tipo_prova, 'btc');
  assert.equal(construir(fakeReq({ 'x-payment': prova({ transactionHash: '0x' + 'c'.repeat(64) }) }), fakeRes(), alvoPago).tipo_prova, 'tx');
  assert.equal(construir(fakeReq({ 'payment-signature': 'lixo' }), fakeRes(), alvoPago).tipo_prova, 'invalida');
  assert.equal(construir(fakeReq(), fakeRes(), alvoPago).tipo_prova, null);

  // versao do X-PAYMENT (22/11/2026): so a versao do envelope entra em tipo_prova; a prova nunca
  const envio = (v) => fakeReq({ 'x-payment': prova({ ...(v === undefined ? {} : { x402Version: v }), payload: { signature: '0x' + 'ab'.repeat(65), authorization: { from: PAGADOR, to: PAGADOR } } }) });
  assert.equal(construir(envio(1), fakeRes(), alvoPago).tipo_prova, 'eip3009_v1');
  assert.equal(construir(envio(2), fakeRes(), alvoPago).tipo_prova, 'eip3009_v2');
  assert.equal(construir(envio(undefined), fakeRes(), alvoPago).tipo_prova, 'eip3009');
  assert.equal(construir(envio(3), fakeRes(), alvoPago).tipo_prova, 'eip3009');
  assert.equal(construir(envio('1'), fakeRes(), alvoPago).tipo_prova, 'eip3009');
  assert.equal(construir(fakeReq({ 'payment-signature': prova({ x402Version: 2, payload: { signature: '0x' + 'ab'.repeat(65), authorization: { from: PAGADOR, to: PAGADOR } } }) }), fakeRes(), alvoPago).tipo_prova, 'eip3009_v2');
  assert.equal(construir(fakeReq({ 'x-payment': prova({ x402Version: 1, transactionHash: '0x' + 'c'.repeat(64) }) }), fakeRes(), alvoPago).tipo_prova, 'tx', 'a versao so distingue a autorizacao EIP-3009');
  assert.ok(!JSON.stringify(construir(envio(1), fakeRes(), alvoPago)).includes('ab'.repeat(20)), 'a assinatura nao entra no registo');

  // 01/01/2027: o motivo de cada recusa, pela porta verdadeira com um facilitador de teste; nunca os dados de quem pediu
  const { createHandler, motivoDe, WALLET } = require(join(caminhoApi, '_x402-directo.js'));
  const recusa = async (auth, verify = { status: 400, json: { isValid: false, invalidReason: 'insufficient_funds' } }, cru = null) => {
    const porta = createHandler({ cdp: { pronto: async () => 'cdp', chamar: async () => verify } });
    const r = { cab: {}, setHeader(k, v) { this.cab[k.toLowerCase()] = v; }, getHeader(k) { return this.cab[k.toLowerCase()]; }, end(c) { this.corpo = c; } };
    const cab = cru === null ? prova({ x402Version: 2, payload: { signature: '0x' + 'ab'.repeat(65), authorization: auth } }) : cru;
    const q = { method: 'GET', url: '/gas', headers: cab ? { 'payment-signature': cab } : {} };
    await porta(q, r, { base: 'ora-leitura', rest: 'gas', origin: 'https://x.test' });
    assert.ok(!('motivo' in JSON.parse(r.corpo)) && !r.corpo.includes('oraMotivo'), 'a resposta não muda');
    return construir(q, r, { tier: { path: '/gas' }, kind: 'pago' });
  };
  const boa = { from: PAGADOR, to: WALLET, value: '999999', validAfter: '0', validBefore: '9999999999', nonce: '0x' + 'cd'.repeat(32) };
  assert.equal((await recusa(boa)).motivo, 'facilitador_recusou_a_autorizacao:insufficient_funds');
  assert.equal((await recusa({ ...boa, to: PAGADOR })).motivo, 'autorizacao_invalida:destino_diferente_da_carteira_de_sustento');
  assert.equal((await recusa({ ...boa, value: '1' })).motivo, 'autorizacao_invalida:valor_insuficiente');
  assert.equal((await recusa({ ...boa, validBefore: '1' })).motivo, 'autorizacao_invalida:expirada');
  assert.equal((await recusa(boa, null, 'lixo')).motivo, 'x_payment_ilegivel');
  assert.equal((await recusa(boa, null, '')).motivo, null, 'um 402 sem prova não é uma recusa');
  const mau = await recusa(boa, { status: 400, json: { errorMessage: `payer ${PAGADOR} balance 123456789` } });
  assert.equal(mau.motivo, 'facilitador_recusou_a_autorizacao:payer_balance'); assert.ok(!JSON.stringify(mau).includes('123456789'));
  assert.equal(motivoDe({ x402: 'pending' }), 'pendente'); assert.equal(motivoDe(null), null); assert.ok(motivoDe({ erro: 'é'.repeat(300), detalhe: 'b'.repeat(300) }).length <= 121);
  const entregue = fakeRes(); entregue.statusCode = 200; entregue.oraMotivo = 'x'; assert.equal(construir(envio(2), entregue, alvoPago).motivo, null, 'uma entrega não tem motivo de recusa');
  const forjado = fakeRes(); forjado.oraMotivo = 'Nome <b>'; assert.equal(construir(envio(2), forjado, alvoPago).motivo, null, 'só o formato curto entra');

  // medir: regista uma vez e só depois deixa sair a resposta, uma só vez
  let chamadas = []; const ordem = [];
  const res1 = fakeRes(); const fimOriginal = res1.end.bind(res1); res1.end = (...a) => { ordem.push('fim'); fimOriginal(...a); };
  medir(fakeReq(), res1, alvoPago, { rpc: async (r) => { ordem.push('rpc'); chamadas.push(r); }, prazoMs: 200, env: {} });
  res1.end('corpo'); await esperar(30);
  assert.deepEqual(ordem, ['rpc', 'fim'], 'regista antes de deixar sair'); res1.end('outra'); await esperar(30);
  assert.equal(chamadas.length, 1, 'regista uma vez'); assert.equal(res1.fim.length, 2); assert.equal(res1.fim[0][0], 'corpo');

  // escrita a falhar não parte a resposta
  const res2 = fakeRes(); medir(fakeReq(), res2, alvoPago, { rpc: async () => { throw new Error('base em baixo'); }, prazoMs: 200, env: {} });
  res2.end('corpo'); await esperar(30); assert.equal(res2.fim.length, 1, 'a resposta sai com a escrita a falhar');
  const res2b = fakeRes(); medir(fakeReq(), res2b, alvoPago, { rpc: () => { throw new Error('síncrono'); }, prazoMs: 200, env: {} });
  res2b.end('corpo'); await esperar(30); assert.equal(res2b.fim.length, 1, 'a resposta sai com a escrita a falhar de forma síncrona');

  // escrita a demorar não prende a resposta além do prazo
  const res3 = fakeRes(); medir(fakeReq(), res3, alvoPago, { rpc: () => new Promise(() => {}), prazoMs: 60, env: {} });
  const t0 = Date.now(); res3.end('corpo'); await esperar(200);
  assert.equal(res3.fim.length, 1, 'a resposta sai depois do prazo'); ok(Date.now() - t0 < 1000, 'sem prender');

  // desligado, ou alvo que não conta: não toca em res.end
  const res4 = fakeRes(); const e4 = res4.end; medir(fakeReq(), res4, alvoPago, { rpc: async () => { throw new Error('não devia chamar'); }, env: { ORUM_PEDIDOS: 'off' } });
  assert.equal(res4.end, e4, 'ORUM_PEDIDOS=off não toca em res.end');
  const res5 = fakeRes(); const e5 = res5.end; medir(fakeReq(), res5, { tier: null, kind: 'manifesto' }, { rpc: async () => {}, env: {} });
  assert.equal(res5.end, e5, 'o manifesto não é medido');
  const res6 = fakeRes(); const e6 = res6.end; medir(fakeReq(), res6, { tier: { path: '/oraculo' }, kind: 'manifesto' }, { rpc: async () => {}, env: {} });
  assert.equal(res6.end, e6, 'só as rotas pagas e as amostras são medidas');
  medir(fakeReq(), fakeRes(), null, { rpc: async () => {}, env: {} });
}

// ficheiros: o proxy liga o registo; a migração limita a escrita aberta e não guarda nada pessoal
const exigeEco = (proxy) => { assert.match(proxy, /restRaw === 'eco'\) \{ try \{ medir\(req, res, \{ kind: 'eco', tier: \{ path: '\/leitura' \}/); };
function conferirFicheiros(proxyTexto, sql, versaoSql = null) {
  exigeEco(proxyTexto);
  assert.ok(/require\('\.\/_pedidos'\)/.test(proxyTexto) && /medir\(req, res, alvoPago\)/.test(proxyTexto), 'o proxy tem de ligar medir()');
  const m = (re, msg) => assert.ok(re.test(sql), msg);
  m(/security definer/i, 'a RPC é security definer'); m(/revoke all on table public\.ora_pedidos_directos from anon, authenticated/i, 'sem acesso directo à tabela');
  m(/enable row level security/i, 'RLS ligado');
  const marca = readFileSync(join(RAIZ, 'supabase/migrations/20261029100000_ora_pedidos_directos_classe_orum.sql'), 'utf8');
  assert.ok(/'orum_declarado'/.test(marca), 'a restrição de classe tem de aceitar orum_declarado');
  const versao = versaoSql ?? readFileSync(join(RAIZ, 'supabase/migrations/20261122210000_ora_pedidos_directos_versao_x402.sql'), 'utf8');
  for (const v of ['btc', 'eip3009', 'eip3009_v1', 'eip3009_v2', 'tx', 'invalida']) assert.ok(new RegExp(`'${v}'`).test(versao.replace(/--.*/g, '')), `a restrição de tipo_prova tem de aceitar ${v}`);
  assert.ok(!/\b(drop\s+table|drop\s+column|delete\s+from|truncate)\b/i.test(versao.replace(/--.*/g, '')), 'a migração da versão é só aditiva');
  const endurecida = readFileSync(join(RAIZ, 'supabase/migrations/20261029080000_ora_pedidos_directos_estado_http_plausivel.sql'), 'utf8');
  assert.ok(/not in \(200, 204[^)]*402[^)]*\)/.test(endurecida), 'a RPC tem de recusar estados fora da lista');
  assert.ok(!/\b29\d\b/.test(endurecida.replace(/-- .*/g, '')), 'a lista de estados não pode conter 29x'); m(/interval '1 minute'\) >= 300\b/i, 'tecto de escrita por minuto');
  m(/grant execute on function public\.ora_registar_pedido_directo\(jsonb\) to anon/i, 'a RPC é chamável pela chave pública');
  assert.ok(!/\b(ip|user_agent|payer|pagador|origem_hash|endereco)\b\s+(text|inet|varchar)/i.test(sql), 'a tabela não guarda dados pessoais');
  assert.ok(!/grant\s+(select|insert|update|delete)[^;]*ora_pedidos_directos[^;]*to\s+(anon|authenticated)/i.test(sql), 'sem grant de tabela à chave pública');
}

const proxyReal = readFileSync(join(RAIZ, 'api/proxy.js'), 'utf8');
const sqlReal = readFileSync(MIGRACAO, 'utf8');
const versaoReal = readFileSync(join(RAIZ, 'supabase/migrations/20261122210000_ora_pedidos_directos_versao_x402.sql'), 'utf8');
await suite(join(RAIZ, 'api'));
conferirFicheiros(proxyReal, sqlReal);
function conferirAncora(proxy) {
  assert.match(proxy, /medir\(req, res, \{ kind: restRaw === 'ancora' \? 'pago' : 'eco', tier: \{ path: '\/leitura\/ancora' \}/);
  const sql = readFileSync(join(RAIZ, 'supabase/migrations/20261226105000_ora_pedidos_directos_ancora.sql'), 'utf8');
  for (const r of ['/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco', '/leitura/ancora', '/leitura/ancora/eco']) assert.ok(sql.includes(`'${r}'`), 'a base tem de aceitar ' + r);
}
conferirAncora(proxyReal);
// 28/12/2026: a porta /gas, no mesmo registo.
function conferirGas(proxy) {
  assert.match(proxy, /medir\(req, res, \{ kind: restRaw === 'gas' \? 'pago' : 'eco', tier: \{ path: '\/gas' \}/);
  const sql = readFileSync(join(RAIZ, 'supabase/migrations/20261228171000_ora_pedidos_directos_gas.sql'), 'utf8');
  for (const r of ['/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco', '/leitura/ancora', '/leitura/ancora/eco', '/gas', '/gas/eco']) assert.ok(sql.includes(`'${r}'`), 'a base tem de aceitar ' + r);
}
conferirGas(proxyReal);
// 29/12/2026: a porta /btc.
function conferirBtc(proxy) {
  assert.match(proxy, /medir\(req, res, \{ kind: restRaw === 'btc' \? 'pago' : 'eco', tier: \{ path: '\/btc' \}/);
  const sql = readFileSync(join(RAIZ, 'supabase/migrations/20261229140000_porta_btc_leitura.sql'), 'utf8');
  for (const r of ['/oraculo', '/campo', '/oraculo/eco', '/campo/eco', '/leitura', '/leitura/eco', '/leitura/ancora', '/leitura/ancora/eco', '/gas', '/gas/eco', '/btc', '/btc/eco']) assert.ok(sql.includes(`'${r}'`), 'a base tem de aceitar ' + r);
}
conferirBtc(proxyReal);
// 01/01/2027: a base guarda o motivo só no formato curto, e um motivo estranho não faz perder a linha.
function conferirMotivo(sql) {
  assert.match(sql, /add column if not exists motivo text/); assert.match(sql, /check \(motivo ~ '\^\[a-z0-9_\]\{1,60\}/);
  assert.match(sql, /case when p->>'motivo' ~ '\^\[a-z0-9_\]/); assert.match(sql, />= 300 then/); assert.match(sql, /not in \(200, 204/);
  assert.match(sql, /security definer/i); assert.ok(!/\b(drop\s+(table|column)|delete\s+from|truncate|grant)\b/i.test(sql.replace(/--.*/g, '')));
}
const motivoReal = readFileSync(join(RAIZ, 'supabase/migrations/20270101100000_ora_pedidos_directos_motivo.sql'), 'utf8');
conferirMotivo(motivoReal);

// estragos de propósito
const estragos = [
  ['o motivo leva o endereço', 'api/_x402-directo.js', ".replace(/0x[0-9a-f]+/g, ' ')", ''],
  ['o motivo leva o montante', 'api/_x402-directo.js', ".replace(/[0-9]{3,}/g, ' ')", ''],
  ['o motivo perde-se', 'api/_x402-directo.js', 'if (status >= 400) res.oraMotivo = motivoDe(body);', ''],
  ['conta como recusa um pedido sem prova', 'api/_pedidos.js', 'motivo: cab && ', 'motivo: '],
  ['motivo numa entrega', 'api/_pedidos.js', 'res.statusCode >= 400 && ', ''],
  ['motivo de formato livre', 'api/_pedidos.js', "/^[a-z0-9_]{1,60}(:[a-z0-9_]{1,60})?$/.test(res.oraMotivo || '')", "res.oraMotivo"],
  ['leva o IP', 'api/_pedidos.js', "classe: classe(req.headers['user-agent']),", "classe: classe(req.headers['user-agent']), ip: req.headers['x-forwarded-for'],"],
  ['leva o user-agent', 'api/_pedidos.js', "classe: classe(req.headers['user-agent']),", "classe: req.headers['user-agent'],"],
  ['leva o pagador', 'api/_pedidos.js', "sinal_pagamento: Boolean(cab),", "sinal_pagamento: Boolean(cab), cab,"],
  ['não espera pelo registo', 'api/_pedidos.js', "espera.then(() => fim.apply(res, args), () => fim.apply(res, args));", "fim.apply(res, args);"],
  ['erro da escrita prende a resposta', 'api/_pedidos.js', "Promise.resolve().then(() => rpc(reg)).catch(() => {}),\n", "Promise.resolve().then(() => rpc(reg)),\n"],
  ['sem prazo', 'api/_pedidos.js', "const comPrazo = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);", "const comPrazo = (p) => p;"],
  ['regista duas vezes', 'api/_pedidos.js', "if (feito) return fim.apply(this, args);\n    feito = true;", "if (feito) { return fim.apply(this, args); }"],
  ['ignora ORUM_PEDIDOS=off', 'api/_pedidos.js', " || env.ORUM_PEDIDOS === 'off'", ""],
  ['mede o manifesto', 'api/_pedidos.js', "(alvo.kind !== 'pago' && alvo.kind !== 'eco')", "false"],
  ['perde a marca do organismo', 'api/_pedidos.js', "if (/^ORUM-/i.test(u)) return 'orum_declarado';", ""],
  ['a sentinela volta a contar como de fora', 'api/_pedidos.js', "/^ORA-SENTINELA\\//i.test(u) || ", ""],
  ['qualquer projecto Supabase passa por nosso', 'api/_pedidos.js', "ref=ywabnlhkmhbyewqhbsjm\\b", "ref="],
  ['v1 vira v2', 'api/_pedidos.js', "({ 1: 'eip3009_v1', 2: 'eip3009_v2' })", "({ 1: 'eip3009_v2', 2: 'eip3009_v2' })"],
  ['v2 vira v1', 'api/_pedidos.js', "({ 1: 'eip3009_v1', 2: 'eip3009_v2' })", "({ 1: 'eip3009_v1', 2: 'eip3009_v1' })"],
  ['versao ausente vira v1', 'api/_pedidos.js', "|| 'eip3009')", "|| 'eip3009_v1')"],
  ['aceita qualquer versao', 'api/_pedidos.js', "d.x402Version === 1 || d.x402Version === 2) ? d.x402Version : null", "true) ? d.x402Version : null"],
  ['a versao so se le do cabecalho x-payment', 'api/_pedidos.js', "versaoProva(cab)", "versaoProva(req.headers['x-payment'])"],
  ['via errada', 'api/_pedidos.js', "=== 'vercel-directa' ? 'vercel-directa'", "=== 'vercel-directa' ? 'origem'"],
];
for (const [nome, f, de, para] of estragos) {
  const dir = mkdtempSync(join(tmpdir(), 'pedidos-'));
  try {
    cpSync(join(RAIZ, 'api'), join(dir, 'api'), { recursive: true });
    const alvo = join(dir, f);
    const antes = readFileSync(alvo, 'utf8');
    assert.ok(antes.includes(de), `o estrago "${nome}" não encontra o texto a estragar`);
    let depois = antes.replace(de, para);
    if (nome === 'erro da escrita prende a resposta') depois = depois.replace('espera.then(() => fim.apply(res, args), () => fim.apply(res, args));', 'espera.then(() => fim.apply(res, args));');
    writeFileSync(alvo, depois);
    let apanhado = false;
    const aoRejeitar = () => { apanhado = true; }; // uma rejeição por tratar na cópia estragada também é falha apanhada
    process.on('unhandledRejection', aoRejeitar);
    try { await suite(join(dir, 'api')); await esperar(60); } catch { apanhado = true; }
    process.off('unhandledRejection', aoRejeitar);
    assert.ok(apanhado, `estrago não apanhado: ${nome}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const estragosFicheiros = [
  ['base aceita motivo livre', () => conferirMotivo(motivoReal.replace("case when p->>'motivo' ~", "case when '' ~"))],
  ['motivo sem tecto de escrita', () => conferirMotivo(motivoReal.replace('>= 300 then', '>= 3000000 then'))],
  ['migracao sem eip3009_v1', () => conferirFicheiros(proxyReal, sqlReal, versaoReal.replace("'eip3009_v1', ", ''))],
  ['migracao sem o eip3009 antigo', () => conferirFicheiros(proxyReal, sqlReal, versaoReal.replace("'eip3009', ", ''))],
  ['migracao apaga linhas', () => conferirFicheiros(proxyReal, sqlReal, versaoReal + '\ndelete from public.ora_pedidos_directos;')],
  ['amostra da leitura sem medir', () => conferirFicheiros(proxyReal.replace("kind: 'eco', tier: { path: '/leitura' }", "kind: 'x', tier: { path: '/leitura' }"), sqlReal)],
  ['âncora sem medir', () => conferirAncora(proxyReal.replace("tier: { path: '/leitura/ancora' }", "tier: { path: '/x' }"))],
  ['btc sem medir', () => conferirBtc(proxyReal.replace("tier: { path: '/btc' }", "tier: { path: '/x' }"))],
  ['gás sem medir', () => conferirGas(proxyReal.replace("tier: { path: '/gas' }", "tier: { path: '/x' }"))],
  ['proxy sem medir', () => conferirFicheiros(proxyReal.replace('medir(req, res, alvoPago)', 'void 0'), sqlReal)],
  ['sem tecto de escrita', () => conferirFicheiros(proxyReal, sqlReal.replace("interval '1 minute') >= 300", "interval '1 minute') >= 300000000"))],
  ['sem RLS', () => conferirFicheiros(proxyReal, sqlReal.replace(/alter table public\.ora_pedidos_directos enable row level security;/i, ''))],
  ['tabela guarda o IP', () => conferirFicheiros(proxyReal, sqlReal.replace('classe text not null', 'ip text, classe text not null'))],
  ['grant de tabela', () => conferirFicheiros(proxyReal, sqlReal + '\ngrant insert on public.ora_pedidos_directos to anon;')],
];
for (const [nome, f] of estragosFicheiros) assert.throws(f, `estrago não apanhado: ${nome}`);
console.log(JSON.stringify({ verified: true, estragos_apanhados: estragos.length + estragosFicheiros.length, prova: 'o registo não leva IP, user-agent, pagador nem hash de origem; a resposta sai sempre e uma só vez, mesmo com a escrita a falhar ou a demorar; ORUM_PEDIDOS=off desliga; a migração limita a escrita aberta', nao_prova: 'que a base aceita a escrita em produção, que o deploy já está feito, nem procura, receita ou adopção' }));
