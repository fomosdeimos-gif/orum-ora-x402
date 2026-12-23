// Runs the deployed handler code with isolated in-memory database, Storage and
// settlement adapters. No network, production records, wallets or payments.
// Ed25519 selection/certificate signatures are real; payer verification is mocked.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';
import { createHash, createPrivateKey, createPublicKey, sign, verify, webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';

const root = new URL('../supabase/functions/ora-licenca/', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const seed = Buffer.alloc(32, 7); // synthetic, never a live key
const key = createPrivateKey({ key: Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]), format: 'der', type: 'pkcs8' });
const pub = createPublicKey(key);
const rawPub = pub.export({ format: 'der', type: 'spki' }).subarray(-32);
const ed = { etc: {}, getPublicKeyAsync: async () => rawPub, signAsync: async b => sign(null, b, key), verifyAsync: async (s, b) => verify(null, b, pub, s) };
const payer = '0x1111111111111111111111111111111111111111';
const payTo = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5';
const asset = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const bytes = Buffer.from('private photograph fixture, work 2');
const second = Buffer.from('private photograph fixture, work 37');
const works = [
  { id: 2, titulo: 'ORO', ano: null, descricao_visivel: 'fixture', sha256: sha(bytes), bytes_na_arca: true, caminho_arca: '2.jpg' },
  { id: 37, titulo: 'Second', ano: null, descricao_visivel: 'fixture', sha256: sha(second), bytes_na_arca: true, caminho_arca: '37.jpg' },
];
const objects = new Map([['2.jpg', bytes], ['37.jpg', second]]);
const tables = { ora_licencas_fisicas: [], ora_pagamentos: [], x402_orders: [], ora_arca_fisica_acessos_assinados: [], ora_acessos_log: [] };
let rpcCalls = 0, settleCalls = 0, corrupt = false, signingFails = false, insertFails = false, activeTx = '', now = Date.now();
const recusas = [];
let handler, lastMessage = '', failDownloadAfter = 0;
// Estragos propositados (scripts/verify-entrega-licenca.mjs): cada um tem de fazer falhar esta corrida.
const estrago = process.env.ESTRAGO ? JSON.parse(process.env.ESTRAGO) : null;
const response = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const matched = (table, params) => (tables[table] || []).filter(row => [...params].every(([k,v]) => !v.startsWith('eq.') || String(row[k]) === v.slice(3)));
const sb = {
  rpc: async name => ({ data: name === 'orum_oro_attestor_keys' ? [{ seed_hex: seed.toString('hex') }] : name === 'orum_cdp_keys' ? [{ key_id: 'test', key_secret: Buffer.alloc(64, 7).toString('base64') }] : null }),
  storage: { from: () => ({
    download: async path => (failDownloadAfter && --failDownloadAfter === 0) ? { data: null, error: 'fixture' } : ({ data: objects.has(path) ? new Blob([corrupt ? Buffer.from('corrupt') : objects.get(path)]) : null, error: null }),
    createSignedUrl: async path => ({ data: signingFails ? null : { signedUrl: 'https://fixture.invalid/image/' + path }, error: signingFails ? 'fixture failure' : null }),
  }) },
  from: table => {
    const filters = [];
    const query = { select: () => query, eq: (k,v) => { filters.push([k,v]); return query; },
      maybeSingle: async () => ({ data: (tables[table] || []).find(r => filters.every(([k,v]) => r[k] === v)) || null }),
      single: async () => ({ data: (tables[table] || []).find(r => filters.every(([k,v]) => r[k] === v)) || null }),
    }; return query;
  },
};
async function fakeFetch(input, init = {}) {
  const url = new URL(input);
  if (url.hostname === 'fixture.invalid') return new Response(objects.get(url.pathname.split('/').at(-1)));
  if (url.hostname === 'api.cdp.coinbase.com') {
    if (url.pathname.endsWith('/verify')) return response({ isValid: true });
    if (url.pathname.endsWith('/settle')) { settleCalls++; return response({ success: true, transaction: activeTx }); }
    throw Error('unhandled CDP fixture');
  }
  if (url.hostname === 'mainnet.base.org') {
    rpcCalls++;
    assert.equal(JSON.parse(init.body).method, 'eth_getTransactionReceipt');
    return response({ result: { status: '0x1', logs: [{ address: asset,
      topics: ['0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', '0x' + payer.slice(2).padStart(64, '0'), '0x' + payTo.slice(2).padStart(64, '0')], data: '0x' + (1618000).toString(16) }] } });
  }
  assert.equal(url.hostname, 'ywabnlhkmhbyewqhbsjm.supabase.co', 'unexpected network attempt');
  const table = url.pathname.split('/').at(-1);
  if (init.method === 'POST') {
    const body = JSON.parse(init.body);
    if (table === 'ora_pagamentos') assert(!('via' in body), 'payment table has no via column');
    if (table === 'ora_pagamentos' && tables[table].some(r => r.tx_hash === body.tx_hash)) return response({},409);
    if (table === 'ora_licencas_fisicas' && insertFails) return response({error:'fixture'},500);
    const row = { id: webcrypto.randomUUID(), revogada_em: null, ...body };
    (tables[table] ||= []).push(row); return response([row],201);
  }
  if (init.method === 'PATCH') {
    for (const row of matched(table,url.searchParams)) Object.assign(row,JSON.parse(init.body));
    return response({});
  }
  if (table === 'ora_coleccao_fisica') {
    const id = url.searchParams.get('id');
    return response(id ? works.filter(w => String(w.id) === id.slice(3)) : works);
  }
  if (table === 'x402_services') return response([{id:'service-fixture'}]);
  return response(matched(table,url.searchParams));
}
class Clock extends Date { static now() { return now; } }
const context = vm.createContext({ AbortSignal, Response, Request, Headers, URL, URLSearchParams, TextEncoder, TextDecoder, Uint8Array, Blob, Buffer,
  atob, btoa, crypto:webcrypto, console, setTimeout, clearTimeout, Date: Clock, fetch: fakeFetch,
  Math: Object.assign(Object.create(Math), { random: () => 0 }),
  Deno: { env:{get:()=> 'synthetic'}, serve: fn => {handler=fn;} },
});
const cache = new Map();
function synthetic(name, values) { return new vm.SyntheticModule(Object.keys(values), function(){for(const [k,v] of Object.entries(values))this.setExport(k,v);}, {context,identifier:name}); }
async function moduleFor(spec) {
  if(cache.has(spec)) return cache.get(spec);
  let mod;
  if(spec.includes('edge-runtime')) mod=synthetic(spec,{});
  else if(spec.includes('supabase-js')) mod=synthetic(spec,{createClient:()=>sb});
  else if(spec.includes('@noble/ed25519')) mod=synthetic(spec,ed);
  else if(spec.includes('viem')) mod=synthetic(spec,{http:()=>null,fallback:()=>null,createPublicClient:()=>({verifyMessage:async({address,signature,message})=>{lastMessage=message;return address===payer&&signature==='0xaabb';}})});
  else {
    let fonte=await readFile(new URL(spec.replace('./',''),root),'utf8');
    if(estrago&&spec.replace('./','')===estrago.ficheiro){assert(fonte.includes(estrago.de),'estrago sem alvo: '+estrago.de);fonte=fonte.replace(estrago.de,estrago.para);}
    mod=new vm.SourceTextModule(stripTypeScriptTypes(fonte,{mode:'strip'}),{context,identifier:spec,importModuleDynamically:async name=>{const m=await moduleFor(name);if(m.status==='unlinked')await m.link(moduleFor);if(m.status==='linked')await m.evaluate();return m;}});
  }
  cache.set(spec,mod); return mod;
}
const main=await moduleFor('index.ts'); await main.link(moduleFor);await main.evaluate();
const base='https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-licenca';
const call=(url,opts={})=>handler(new Request(url,{...opts,headers:{'x-ora-host':'ora-x402-gateway.vercel.app',...opts.headers}}));
const tx=n=>'0x'+n.toString(16).padStart(64,'0');
const header=o=>({'X-PAYMENT':btoa(JSON.stringify(o))});
const proof=(hash,extra={})=>header({transactionHash:hash,issued_at:Math.floor(now/1000),nonce:webcrypto.randomUUID(),signature:'0xaabb',...extra});
const payment=n=>proof(tx(n));
const sample=await (await call(base+'/amostra')).json();
for(const link of sample.licenciar){const u=new URL(link.endpoint);assert.equal(u.searchParams.get('obra'),String(sample.obra.id));assert.equal(u.searchParams.get('sha256'),sample.obra.sha256);}
const initial=await call(sample.licenciar[0].endpoint);assert.equal(initial.status,307);
const selectedUrl=initial.headers.get('location');assert(new URL(selectedUrl).searchParams.get('selection'));
const initialLog = tables.ora_acessos_log.at(-1).x402_observation;
assert.equal(initialLog.selection, 'issued');
const attempt = initialLog.attempt_id;
assert.match(attempt, /^[0-9a-f-]{36}$/);
const concurrent = await Promise.all([call(sample.licenciar[0].endpoint), call(sample.licenciar[0].endpoint)]);
const concurrentIds = await Promise.all(concurrent.map(async r => (await r.json()).selection.attempt_id));
assert.equal(new Set([attempt, ...concurrentIds]).size, 3, 'same-second selections have unique attempt IDs');
const challenge=await call(selectedUrl);assert.equal(challenge.status,402);
const c=await challenge.json();assert.equal(c.selection.work_id,String(sample.obra.id));assert.equal(c.selection.sha256,sample.obra.sha256);assert.equal(c.resource.url,selectedUrl);
assert.equal(JSON.parse(Buffer.from(challenge.headers.get('payment-required'),'base64')).resource.url,selectedUrl);
// V53.1: o 402 diz qual obra se compra, sem expor o caminho nem os bytes, e coerente com a selecao assinada
assert.deepEqual(Object.keys(c.obra).sort(),['ano','descricao_visivel','fotografia_publica','id','nota','sha256','titulo']);
assert.equal(c.obra.id,sample.obra.id);assert.equal(c.obra.titulo,sample.obra.titulo);assert.equal(c.obra.descricao_visivel,sample.obra.descricao_visivel);
assert.equal(String(c.obra.id),c.selection.work_id);assert.equal(c.obra.sha256,c.selection.sha256);assert.equal(c.obra.fotografia_publica,false);
assert.match(c.obra.nota,/\?obra=<id numerico>/);
assert.ok(!JSON.stringify(c).includes('.jpg'),'the 402 never carries the private storage path');
assert.deepEqual(JSON.parse(Buffer.from(challenge.headers.get('payment-required'),'base64')).accepts,c.accepts,'accepts in the header and in the body agree');
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.attempt_id, attempt);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.challenge, true);
const bad = new URL(selectedUrl);
const parts = bad.searchParams.get('selection').split('.');
const payload = JSON.parse(Buffer.from(parts[0], 'base64url'));
payload.attempt_id = webcrypto.randomUUID();
bad.searchParams.set('selection', Buffer.from(JSON.stringify(payload)).toString('base64url')+'.'+parts[1]);
assert.equal((await call(bad)).status, 409);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.attempt_id, null, 'unverified IDs are never attributed');
const legacy = new URL(selectedUrl); delete payload.attempt_id;
const legacyBytes = Buffer.from(JSON.stringify(payload));
legacy.searchParams.set('selection', legacyBytes.toString('base64url')+'.'+sign(null,legacyBytes,key).toString('base64url'));
assert.equal((await call(legacy)).status, 402, 'old signed selections remain valid');
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.attempt_id, null, 'no invented historical attempt');
const malformed = new URL(selectedUrl); payload.attempt_id = 'invalid';
const malformedBytes = Buffer.from(JSON.stringify(payload));
malformed.searchParams.set('selection', malformedBytes.toString('base64url')+'.'+sign(null,malformedBytes,key).toString('base64url'));
assert.equal((await call(malformed)).status, 409);
const invalidProof = await call(selectedUrl,{headers:{'X-PAYMENT':'invalid'}});
assert.equal(invalidProof.status,402);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.proof_received,true);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.settlement,'not_observed');
const before=rpcCalls+settleCalls;
for(const mutate of [u=>u.searchParams.set('obra','37'),u=>u.searchParams.set('sha256','f'.repeat(64)),u=>u.searchParams.append('obra','2'),u=>u.pathname=u.pathname.replace('consulta','treino'),u=>{const t=u.searchParams.get('selection');u.searchParams.set('selection',t.slice(0,-4)+'AAAA');}]){
  const u=new URL(selectedUrl);mutate(u);assert([400,409].includes((await call(u,{headers:payment(1)})).status));
}
assert.equal((await call(base+'/consulta?obra=999')).status,404);
{ const early=await call(base+'/consulta?obra=2',{headers:payment(1)});assert.equal(early.status,409);
  const eb=await early.json();assert.equal(eb.erro,'selection_required');assert.equal(eb.payment_executed_by_this_request,false);
  assert.equal(eb.retry_without_payment_header,true);const ru=new URL(eb.retry_url);
  assert.equal(ru.origin+ru.pathname,'https://ora-x402-gateway.vercel.app/licenca/consulta','retry_url is the canonical public URL');
  assert.equal(ru.searchParams.get('obra'),'2');assert(!ru.searchParams.has('selection'),'retry_url carries no selection');
  const r1=await call(eb.retry_url);assert.equal(r1.status,307,'retry_url without payment header redirects');
  const r2=await call(r1.headers.get('location'));assert.equal(r2.status,402,'following the redirect reaches a valid 402');
  const before=tables.ora_licencas_fisicas.length;
  const bad=await(await call(base+'/consulta?obra=abc',{headers:payment(1)})).json();assert(!new URL(bad.retry_url).searchParams.has('obra'),'invalid obra is not echoed');
  const none=await(await call(base+'/consulta',{headers:payment(1)})).json();assert(!new URL(none.retry_url).searchParams.has('obra'));
  assert.equal(tables.ora_licencas_fisicas.length,before,'no license issued on 409'); }
corrupt=true;assert.equal((await call(selectedUrl,{headers:payment(1)})).status,503);corrupt=false;
objects.delete('2.jpg');assert.equal((await call(selectedUrl,{headers:payment(1)})).status,503);objects.set('2.jpg',bytes);
works[0].sha256='e'.repeat(64);assert.equal((await call(selectedUrl,{headers:payment(1)})).status,503);works[0].sha256=sha(bytes);
now+=1801000;assert.equal((await call(selectedUrl,{headers:payment(1)})).status,409);now-=1801000;
assert.equal(rpcCalls+settleCalls,before,'invalid selection must stop before settlement');
// So quem pagou reclama: o hash sozinho, outra assinatura ou uma assinatura velha nao entregam nem gastam o pagamento.
const nu=await call(selectedUrl,{headers:header({transactionHash:tx(1)})});assert.equal(nu.status,402);
assert.equal(nu.headers.get('x-orum-payment-reason'),'wallet_signature_required');
const pedido=(await nu.json()).assinar;for(const parte of [tx(1),'Work: '+sample.obra.id,sample.obra.sha256,'/licenca/consulta','Nonce: '+pedido.nonce])assert(pedido.message.includes(parte),parte);
const alheio=await call(selectedUrl,{headers:proof(tx(1),{signature:'0xbbcc'})});assert.equal(alheio.status,401);assert.equal((await alheio.json()).acesso,undefined);
for(const part of [tx(1),'Work: '+sample.obra.id,sample.obra.sha256,'/licenca/consulta'])assert(lastMessage.includes(part),part);
assert.equal((await call(selectedUrl,{headers:proof(tx(1),{issued_at:Math.floor(now/1000)-301})})).status,402,'stale signature');
assert.equal(tables.ora_pagamentos.length,0,'no claim without the payer signature');
recusas.push(await call(selectedUrl,{headers:header({transactionHash:tx(1)})}));assert.equal(tables.ora_licencas_fisicas.length,0);
const paid=await call(selectedUrl,{headers:payment(1)});assert.equal(paid.status,200);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.attempt_id, attempt);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.settlement, 'confirmed');
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.delivery, 'response_ready');
const receipt=await paid.json();const license=tables.ora_licencas_fisicas[0];
assert.equal(license.obra_id,sample.obra.id);assert.equal(license.obra_sha256,sample.obra.sha256);
assert.equal(receipt.licenca.selecao.work_id,String(license.obra_id));assert.equal(receipt.licenca.prova_pagamento.tx_hash,license.tx_hash);
assert.equal(tables.x402_orders[0].payment_tx_hash,license.tx_hash);
const delivered=await fakeFetch(receipt.licenca.acesso_a_fotografia.url);assert.equal(sha(Buffer.from(await delivered.arrayBuffer())),license.obra_sha256);
assert.equal((await call(selectedUrl,{headers:payment(1)})).status,402,'no duplicate redemption');
recusas.push(await call(selectedUrl,{headers:payment(1)}));
activeTx='';const hex='0x'+'ab'.repeat(32);
assert.equal((await call(selectedUrl,{headers:proof(hex)})).status,200);
assert.equal((await call(selectedUrl,{headers:proof('0x'+'AB'.repeat(32))})).status,402,'uppercase hex cannot redeem twice');
const other=(await call(base+'/consulta?obra=37')).headers.get('location');
assert.equal((await call(other,{headers:payment(1)})).status,402,'same transaction cannot redeem a second work');
const renewal=await(await call(base+'/reacesso?tx='+tx(1))).json();
const renewalBody={transactionHash:tx(1),issued_at:renewal.issued_at,nonce:renewal.nonce,signature:'0xaabb'};
assert.equal((await call(base+'/reacesso',{method:'POST',body:JSON.stringify({...renewalBody,signature:'0xbbcc'})})).status,401);
const renewed=await call(base+'/reacesso',{method:'POST',body:JSON.stringify(renewalBody)});assert.equal(renewed.status,200);
const renewedBody=await renewed.json();assert.equal(renewedBody.obra_id,license.obra_id);assert.equal(renewedBody.sha256,license.obra_sha256);assert.equal(renewedBody.pagamento_novo,false);
assert.equal(sha(Buffer.from(await(await fakeFetch(renewedBody.acesso_a_fotografia.url)).arrayBuffer())),license.obra_sha256);
corrupt=true;assert.equal((await call(base+'/reacesso',{method:'POST',body:JSON.stringify(renewalBody)})).status,503);corrupt=false;
signingFails=true;assert.equal((await call(selectedUrl,{headers:payment(2)})).status,503);signingFails=false;
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.settlement,'confirmed');
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.delivery,'failed');
assert.equal((await call(selectedUrl,{headers:payment(2)})).status,402,'licence exists: recovery is /reacesso');
insertFails=true;assert.equal((await call(selectedUrl,{headers:payment(3)})).status,503);insertFails=false;
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.settlement,'confirmed');
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.delivery,'failed');
// Falhas depois de pago e antes da licenca: recupera-se com o mesmo pagamento, uma so vez.
const licencas=()=>tables.ora_licencas_fisicas.length, claims=n=>tables.ora_pagamentos.filter(r=>r.tx_hash===tx(n)).length;
const antes=licencas();
assert.equal((await call(selectedUrl.replace('/consulta','/consulta'),{headers:proof(tx(3),{signature:'0xbbcc'})})).status,401,'recovery still needs the payer');
const editorial=(await call(base+'/editorial?obra=2')).headers.get('location');
assert.equal((await call(editorial,{headers:payment(3)})).status,402,'a claim for one tier cannot become another');
assert.equal((await call(selectedUrl,{headers:payment(3)})).status,200,'recovered after record failure');
assert.equal(licencas(),antes+1);assert.equal(claims(3),1);
assert.equal((await call(selectedUrl,{headers:payment(3)})).status,402,'recovered only once');
failDownloadAfter=2;const falhou=await call(selectedUrl,{headers:payment(5)});assert.equal(falhou.status,503);
assert.match((await falhou.json()).recuperacao,/mesmo transactionHash/);assert.equal(claims(5),1);
const outra=(await call(base+'/consulta?obra=37')).headers.get('location');
const rec=await call(outra,{headers:payment(5)});assert.equal(rec.status,200,'recovered after storage failure');
assert.equal((await rec.json()).licenca.obra.id,37);assert.equal(claims(5),1);
// Um pagamento reivindicado por outro servico nunca vira licenca.
for(const [n,produto] of [[6,null],[7,'oraculo']]){tables.ora_pagamentos.push({tx_hash:tx(n),payer,status:'verificado_onchain',produto});
  assert.equal((await call(selectedUrl,{headers:payment(n)})).status,402,'foreign claim refused');}
tables.ora_pagamentos.push({tx_hash:tx(8),payer:'0x'+'2'.repeat(40),status:'verificado_onchain',produto:'licenca:consulta'});
assert.equal((await call(selectedUrl,{headers:payment(8)})).status,402,'claim of another payer refused');
activeTx=tx(4);const cdpProof={scheme:'exact',payload:{signature:'synthetic',authorization:{from:payer}}};
const cdp=await call(selectedUrl,{headers:{'PAYMENT-SIGNATURE':btoa(JSON.stringify(cdpProof))}});assert.equal(cdp.status,200);
assert.equal((await cdp.json()).licenca.obra.id,sample.obra.id);assert.equal(settleCalls,1);
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.settlement,'confirmed');
assert.equal(tables.ora_acessos_log.at(-1).x402_observation.delivery,'response_ready');
for (const row of tables.ora_acessos_log) {
  assert.deepEqual(Object.keys(row.x402_observation).sort(), ['schema','attempt_id','selection','challenge','proof_received','settlement','delivery'].sort());
}
console.log('PASS: unique same-second/concurrent attempt IDs; redirect/retry correlation; signed legacy compatibility; tamper rejection; malformed proof; direct/CDP settlement distinct from failed delivery; bounded telemetry without proofs or identity.');
console.log('PASS: sample → signed selection → challenge → simulated direct/CDP payment → stored work/hash → verified bytes → authorized mocked-holder reaccess. Tampering, expiry, duplicate redemption, missing/corrupt bytes and failed delivery/record fail closed. No network or real payment.');

// 23/12/2026: the gateway follows the selection once and answers 402 (verify-licenca-porta.mjs).
// Here the second hop is not a 402, so the canonical redirect must come out untouched.
const proxyModule={exports:{}};let forwarded;
vm.runInNewContext(await readFile(new URL('../api/proxy.js',import.meta.url),'utf8'),{
  module:proxyModule,process:{env:{}},URLSearchParams,require:createRequire(new URL('../api/proxy.js',import.meta.url)),URL,Buffer,
  fetch:async(url,options)=>{forwarded={url,options};return new Response('{}',{status:307,headers:{location:selectedUrl,'cache-control':'no-store'}});},
});
const proxyHeaders={};let proxyBody;
const proxyRes={setHeader:(k,v)=>proxyHeaders[k]=v,end:b=>{proxyBody=b;},statusCode:0};
await proxyModule.exports({method:'GET',query:{base:'ora-licenca',rest:'consulta',obra:'2'},headers:{host:'ora-x402-gateway.vercel.app'}},proxyRes);
assert.equal(forwarded.options.redirect,'manual');assert.equal(proxyRes.statusCode,307);assert.equal(proxyHeaders.location,selectedUrl);assert.equal(proxyBody,'{}');
console.log('PASS: gateway preserves canonical selection redirect and no-store.');
// Pela porta publica, as recusas do pagamento por hash chegam como sao (nao como 503).
for (const origem of recusas) {
  const texto=await origem.clone().text(); let saida;
  const res={setHeader:()=>{},end:b=>{saida=b;},statusCode:0};
  const modulo={exports:{}};
  vm.runInNewContext(await readFile(new URL('../api/proxy.js',import.meta.url),'utf8'),{module:modulo,process:{env:{ORUM_BASE_VIA:'origem'}},URLSearchParams,URL,Buffer,
    require:createRequire(new URL('../api/proxy.js',import.meta.url)),fetch:async()=>new Response(texto,{status:origem.status,headers:origem.headers})});
  await modulo.exports({method:'GET',query:{base:'ora-licenca',rest:'consulta',obra:'2'},headers:{host:'ora-x402-gateway.vercel.app','x-payment':'e30='}},res);
  assert.equal(res.statusCode,402,'the gateway must not turn a refusal into 503: '+texto.slice(0,80));
  assert.match(String(saida),/assinar|tx_hash|pagamento invalido/);
}
console.log('PASS: refusals reach the buyer through the gateway.');

