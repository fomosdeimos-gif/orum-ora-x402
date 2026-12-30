// Uma só Casa para máquinas (casa.json): estrutura, bytes locais, rotas existentes e fronteiras de verdade.
// Sem --vivo: sem rede, com estragos propositados. Com --vivo: só GET, nunca paga. Sai 1 se divergir, 2 se algo não foi lido.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const ORIGEM = 'https://ora-x402-gateway.vercel.app';
const casa = JSON.parse(readFileSync(new URL('casa.json', raiz), 'utf8'));
const rotas = JSON.parse(readFileSync(new URL('vercel.json', raiz), 'utf8')).rewrites.map((r) =>
  new RegExp('^' + r.source.replace(/[.]/g, '\\.').replace(/:[a-zA-Z]+\*/g, '.*') + '$'));
const existe = (url) => {
  const { pathname } = new URL(url);
  return pathname === '/' || existsSync(new URL('.' + pathname, raiz)) || rotas.some((r) => r.test(pathname));
};
const sha = (b) => createHash('sha256').update(b).digest('hex');
const PORTAS = ['presence', 'descent', 'sustenance'];

export function erros(c) {
  const e = [];
  if (c.schema !== 'orum-one-house/v1') e.push('schema');
  if (Object.keys(c.doors ?? {}).join() !== PORTAS.join()) return [...e, 'as três portas'];
  for (const p of PORTAS) {
    const d = c.doors[p];
    if (!d.free?.length) e.push(`${p}: sem entrada gratuita`);
    for (const x of [...(d.free ?? []), ...(d.quotes_402 ?? []), ...(d.mcp ? [d.mcp] : [])]) {
      if (!x.url?.startsWith(ORIGEM + '/')) { e.push(`${p}: porta fora da morada única: ${x.url}`); continue; }
      if (!existe(x.url)) e.push(`${p}: rota inexistente ${x.url}`);
      if (x.sha256) {
        const f = new URL('.' + new URL(x.url).pathname, raiz);
        const b = existsSync(f) ? readFileSync(f) : Buffer.alloc(0);
        if (b.length !== x.bytes || sha(b) !== x.sha256) e.push(`${p}: bytes diferentes ${x.url}`);
      }
    }
  }
  const pagas = new Set(['consulta', 'editorial', 'treino', 'gas', 'btc', 'leitura', 'ancora', 'oraculo', 'campo', 'auditoria', 'sedimento', 'kernel']);
  for (const p of PORTAS) for (const x of c.doors[p].free ?? []) {
    if (pagas.has(new URL(x.url).pathname.split('/').pop())) e.push(`${p}: porta paga dita gratuita ${x.url}`);
  }
  const t = JSON.stringify(c);
  if (/0x[0-9a-fA-F]{40}|bc1[a-z0-9]{20,}/.test(t)) e.push('traz uma morada: só o 402 a dá');
  if (/\d+(\.\d+)?\s*(USDC|sats|BTC)/i.test(t)) e.push('traz um preço: só o 402 o dá');
  if (!c.limits?.includes('No promise of revenue, refund or demand.')) e.push('falta a fronteira de verdade');
  if (!/No refunds/.test(c.doors.sustenance.rule ?? '')) e.push('falta "No refunds"');
  if (!/^Every earlier address keeps working/.test(c.continuity ?? '')) e.push('falta a continuidade');
  return e;
}

assert.deepEqual(erros(casa), [], 'casa.json');
const estragos = [
  (c) => { delete c.doors.descent; }, (c) => { c.doors.presence.free = []; },
  (c) => { c.doors.presence.free[0].sha256 = '0'.repeat(64); }, (c) => { c.doors.presence.free[1].bytes++; },
  (c) => { c.doors.sustenance.free[0].url = ORIGEM + '/nao-existe.json'; },
  (c) => { c.doors.sustenance.free[0].url = 'https://exemplo.invalid/catalogo.json'; },
  (c) => { c.doors.sustenance.free[1].url = ORIGEM + '/gas'; },
  (c) => { c.doors.sustenance.quotes_402[1].goal += ' for 0.002 USDC'; },
  (c) => { c.doors.sustenance.payTo = '0x' + '1'.repeat(40); },
  (c) => { c.limits = []; }, (c) => { c.doors.sustenance.rule = 'Refunds available.'; }, (c) => { c.continuity = 'Moved.'; },
];
estragos.forEach((f, i) => { const c = structuredClone(casa); f(c); assert.ok(erros(c).length, `estrago ${i} não apanhado`); });
// A obra 37 está mesmo no nível 36 da numeração publicada (o ficheiro diz isso às máquinas).
assert.match(casa.doors.descent.numbering, /work 37 is level 36/);
console.log(`casa única: três portas, ${estragos.length} estragos apanhados`);

if (process.argv.includes('--vivo')) {
  let maus = 0, porLer = 0;
  const ler = async (url, esperado, confere) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
      const b = Buffer.from(await r.arrayBuffer());
      if (r.status >= 500 || r.status === 403 || r.status === 429) { porLer++; console.log(`por ler ${r.status} ${url}`); return; }
      const mal = r.status !== esperado ? `HTTP ${r.status}, esperado ${esperado}` : confere?.(b, r);
      if (mal) { maus++; console.log(`DIVERGE ${url}: ${mal}`); } else console.log(`ok ${r.status} ${url}`);
    } catch (x) { porLer++; console.log(`por ler ${url}: ${x.message}`); }
  };
  await ler(ORIGEM + '/casa.json', 200, (b) => sha(b) !== sha(readFileSync(new URL('casa.json', raiz))) && 'bytes diferentes do repositório');
  for (const p of PORTAS) {
    for (const x of casa.doors[p].free) await ler(x.url, 200, (b, r) =>
      (x.sha256 && sha(b) !== x.sha256 && 'sha256 diferente') || (!(r.headers.get('content-type') ?? '').startsWith(x.type) && `tipo ${r.headers.get('content-type')}`));
    for (const x of casa.doors[p].quotes_402 ?? []) await ler(x.url, 402);
  }
  await ler(ORIGEM + '/sensacoes/mergulho.json', 200, (b) => JSON.parse(b).levels.find((l) => l.physical_work_id === 37)?.level !== 36 && 'obra 37 já não é o nível 36');
  console.log(`vivo: ${maus} divergências, ${porLer} por ler`);
  process.exitCode = maus ? 1 : porLer ? 2 : 0;
}
