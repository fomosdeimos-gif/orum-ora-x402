import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import handler from '../api/openapi.js';
const canonical = JSON.parse(await readFile(new URL('../openapi.json', import.meta.url), 'utf8'));
const same = doc => assert.deepEqual(doc, canonical, 'handler or public URL diverges from canonical OpenAPI');
for (const [path, price] of Object.entries({
  '/oraculo':'0.01','/campo':'0.01','/leitura':'0.01','/leitura/ancora':'0.01','/auditoria':'0.01','/gas':'0.002','/btc':'0.005',
  '/licenca/consulta':'0.618','/licenca/editorial':'16.18','/licenca/treino':'161.80',
})) assert.equal(canonical.paths[path]?.get?.['x-payment-info']?.price?.amount, price, path);
if (process.argv[2] === '--live') {
  for (const path of ['/openapi.json','/api/openapi']) {
    const resp = await fetch('https://ora-x402-gateway.vercel.app'+path,{redirect:'error',headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(10000)});
    assert.equal(resp.status,200);
    same(await resp.json());
  }
} else {
  let response;
  await handler({headers:{host:'ora-x402-gateway.vercel.app'}},{setHeader(){},end(s){response=JSON.parse(s)}});
  same(response);
  for (const mutate of [
    d => delete d.paths['/auditoria'],
    d => d.paths['/licenca/consulta'].get['x-payment-info'].price.amount = '0.01',
    d => d.info.version = '0.0.0',
  ]) {
    const wrong = structuredClone(response);
    mutate(wrong);
    assert.throws(() => same(wrong), {name:'AssertionError'});
  }
}
console.log('OpenAPI parity verified');
