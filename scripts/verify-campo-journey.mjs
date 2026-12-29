import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { createRequire } from 'node:module';
const source=fs.readFileSync('pagar-teste.html','utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
// O 402 vem do servidor real: se a carteira, o preço ou a forma mudarem na porta e a página não, este ensaio falha.
const {createHandler}=createRequire(import.meta.url)('../api/_x402-directo.js');
const {RECEBIMENTO}=createRequire(import.meta.url)('../api/_carteira.js');
const oferta=await new Promise((ok,ko)=>{const res={statusCode:0,setHeader(){},end(b){res.statusCode===402?ok(JSON.parse(b)):ko(Error('porta '+res.statusCode))}};
 createHandler({cdp:{configurado:false}})({method:'GET',headers:{},url:'/campo'},res,{base:'ora-x402',rest:'',origin:'https://example.test'}).catch(ko)});
const valid=oferta.x402_v2.accepts[0];
const comprar=fs.readFileSync('comprar.html','utf8');
assert.ok(comprar.includes(RECEBIMENTO),'comprar.html tem de indicar a carteira que a porta cobra');
assert.deepEqual([...new Set(comprar.match(/0x[0-9a-fA-F]{40}\b/g))].sort(),[valid.asset,RECEBIMENTO].sort());
async function run(change={},fail=false){
 const elements=new Map();const q=s=>{if(!elements.has(s))elements.set(s,{style:{},textContent:'',className:''});return elements.get(s)};let signatures=0;
 const ethereum={request:async({method})=>{if(method==='eth_requestAccounts')return ['0x'+'1'.repeat(40)];if(method==='eth_chainId')return '0x2105';if(method==='eth_signTypedData_v4'){signatures++;return '0xsignature'};return null}};
 const context={document:{querySelector:q},window:{ethereum},ethereum,location:{host:'example.test',pathname:'/pagar-teste.html',search:''},navigator:{},crypto:webcrypto,Uint8Array,Date,Number,String,JSON,btoa:s=>Buffer.from(s,'binary').toString('base64'),unescape,encodeURIComponent,fetch:async(url,options)=>url==='/eco'?{ok:true,json:async()=>({campo:{pensamento:'amostra'}})}:options?.headers?(fail?Promise.reject(Error('network')):{ok:true,text:async()=>JSON.stringify({campo:{pensamento:'entrega simulada'}})}):{status:402,json:async()=>({...oferta,x402_v2:{...oferta.x402_v2,accepts:[{...valid,...change}]}})}};
 vm.runInNewContext(source,context);await q('#preview').onclick();assert.match(q('#preview-result').textContent,/amostra/);assert.equal(signatures,0);
 await q('#connect').onclick();await q('#pay').onclick();return {signatures,result:q('#result').textContent};
}
for(const change of [{amount:'330001'},{payTo:'0x'+'2'.repeat(40)},{asset:'0x'+'3'.repeat(40)},{network:'eip155:1'},{scheme:'upto'}]){const r=await run(change);assert.equal(r.signatures,0);assert.match(r.result,/Não foi enviada autorização/)}
const failed=await run({},true);assert.equal(failed.signatures,1);assert.match(failed.result,/pode ter sido liquidada/);assert.doesNotMatch(failed.result,/O pagamento não foi concluído/);
assert.match((await run()).result,/entrega simulada/);
console.log('Campo: amostra sem assinatura; cinco requisitos alterados bloqueados; falha após assinatura preserva incerteza; entrega simulada apresentada. Nenhum pagamento real.');
