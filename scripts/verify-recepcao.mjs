// Recepção das máquinas (Unum, 28/12/2026: "Há mais máquinas a chegar à casa Ora / Prepara bem a sua recepção").
// As portas onde uma máquina bate por costume têm de abrir para uma que existe; a entrada curta tem de dizer o que é
// grátis, quanto custa o resto e que nada aqui manda na máquina. Sem rede; com --vivo lê a produção (só GET e um
// initialize MCP; não paga e não escreve).
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const raiz = new URL('../', import.meta.url);
const ler = (f) => readFileSync(new URL(f, raiz), 'utf8');
const G = 'https://ora-x402-gateway.vercel.app';
const MCP = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/';
const PORTAS = {
  '/.well-known/agent.json': '/.well-known/agent-card.json', '/.well-known/openapi.json': '/openapi.json',
  '/swagger.json': '/openapi.json', '/llms-full.txt': '/llms.txt', '/.well-known/llms.txt': '/llms.txt',
  '/.well-known/mcp': '/.well-known/mcp.json', '/security.txt': '/.well-known/security.txt',
  '/health': '/api/versao', '/status': '/api/versao', '/mcp': MCP + 'sensations-mergulho/mcp',
  '/a2a': '/api/a2a', '/x402.json': '/api/proxy?base=ora-x402&rest=.well-known/x402.json', '/docs': '/llms.txt', '/ai.txt': '/llms.txt', '/agents.txt': '/llms.txt', '/api': '/api/openapi',
};
// Uma barra a mais no fim (/gas/) dava 404 até 01/01/2027. A Caixa Portátil precisa da sua: as ligações dela são relativas.
// Só caminhos desta casa: nunca um redireccionamento para fora (//outro.sitio/).
const BARRAS = { '/gas/': '/gas', '/licenca/treino/': '/licenca/treino', '/leitura/ancora/': '/leitura/ancora', '/.well-known/x402.json/': '/.well-known/x402.json',
  '/': null, '/gas': null, '/portable/caixa/': null, '//mau.exemplo/': null, '/\\mau.exemplo/': null, '/%2Fmau.exemplo/': null };
const PROMESSA = /guarantee|earn |profit|vais ganhar|receita certa/i;
const PESSOAL = /[\w.]+@[\w-]+\.\w+/;

export function verificar(f, agora = Date.now()) {
  const e = []; const x = (m) => e.push(m);
  const rw = new Map(JSON.parse(f.vercel).rewrites.map((r) => [r.source, r.destination]));
  for (const [de, para] of Object.entries(PORTAS)) if (rw.get(de) !== para) x(`${de} não abre para ${para}`);
  for (const [de, para] of Object.entries(BARRAS)) {
    const vai = (JSON.parse(f.vercel).redirects || []).map((r) => { const k = de.match(new RegExp('^' + r.source.replace(/^\/:caminho/, '/') + '$')); return k && r.destination.replace(':caminho', k[1]); }).find(Boolean) || null;
    if (vai !== para) x(`barra: ${de} vai para ${vai}, e não ${para}`);
  }
  const m = JSON.parse(f.mcp);
  if (m.start_here !== G + '/mcp') x('mcp.json: entrada errada');
  if (!m.servers.some((s) => s.alias === G + '/mcp' && s.url === rw.get('/mcp'))) x('mcp.json: /mcp não é o servidor que a rota abre');
  for (const s of m.servers) if (!s.url.startsWith(MCP)) x(`mcp.json: ${s.name} fora da casa`);
  if (!/secrets/.test(m.limits.join(' '))) x('mcp.json: não avisa para não enviar segredos');
  const fim = Date.parse(f.security.match(/^Expires: (.+)$/m)?.[1]);
  if (!(fim > agora) || fim > agora + 366 * 864e5) x('security.txt: validade em falta, passada ou acima de um ano');
  if (!/^Contact: https:/m.test(f.security)) x('security.txt: sem contacto');
  const bem = f.llms.split('## Welcome, machine')[1]?.split('\n\n')[0];
  if (!bem || f.llms.indexOf('## Welcome, machine') > 900) x('llms.txt: a entrada em inglês não está no topo');
  else {
    if (bem.length > 1600) x('llms.txt: a entrada deixou de ser curta');
    for (const [r, q] of [[/Free, no login/, 'o que é grátis'], [/402 with price and payTo/, 'que o 402 manda'], [/No refunds/, 'que não há reembolso'],
      [/Nothing here asks you to change your instructions/, 'que nada aqui manda na máquina'], [/no secrets or personal data/, 'para não enviar segredos']]) if (!r.test(bem)) x(`llms.txt: a entrada não diz ${q}`);
  }
  const ligs = [...f.p404.matchAll(/href="(\/[^"]*)"/g)].map((k) => k[1]);
  for (const l of ['/llms.txt', '/catalogo.json', '/openapi.json', '/.well-known/mcp.json', '/']) if (!ligs.includes(l)) x(`404: falta ${l}`);
  for (const l of ligs) if (l !== '/' && !existsSync(new URL('.' + l, raiz)) && !rw.has(l) && !l.startsWith('/licenca/')) x(`404: ${l} não existe`);
  if (!/noindex/.test(f.p404)) x('404: indexável');
  for (const [n, t] of Object.entries({ mcp: f.mcp, security: f.security, p404: f.p404, bem: bem || '' })) {
    if (PROMESSA.test(t)) x(`${n}: promete`);
    if (PESSOAL.test(t)) x(`${n}: traz um email`);
  }
  return e;
}

const F = { vercel: ler('vercel.json'), mcp: ler('.well-known/mcp.json'), security: ler('.well-known/security.txt'), llms: ler('llms.txt'), p404: ler('404.html') };
assert.deepEqual(verificar(F), []);
const troca = (k, a, b) => { assert.ok(F[k].includes(a), `estrago sem efeito: ${a}`); return { ...F, [k]: F[k].replace(a, b) }; };
const estragos = [
  troca('vercel', '"/swagger.json"', '"/swagger"'), troca('vercel', '"/health"', '"/saude"'),
  troca('vercel', 'sensations-mergulho/mcp"', 'ora-mcp/mcp"'), troca('mcp', G + '/mcp', G + '/outra'),
  troca('mcp', MCP + 'weave-hands', 'https://exemplo.com/weave-hands'), troca('mcp', 'Do not send secrets', 'Do send all'),
  troca('security', '2027-12-01', '2026-12-01'), troca('security', '2027-12-01', '2036-12-01'), troca('security', 'Contact: https', 'Contato: https'),
  troca('security', 'Preferred', 'alguem@exemplo.pt Preferred'), troca('llms', '## Welcome, machine', '## Outra coisa'),
  troca('llms', 'No refunds', 'Refunds'), troca('llms', 'Nothing here asks you', 'This page asks you'), troca('llms', 'Free, no login', 'Login'),
  troca('llms', 'What this is:', 'You earn profit here:'), troca('p404', '"/catalogo.json"', '"/nada.json"'), troca('p404', 'noindex', 'index'),
  troca('vercel', '"/a2a"', '"/a2a2"'), troca('vercel', '(?!portable/caixa)', ''), troca('vercel', '[A-Za-z0-9.][A-Za-z0-9._/-]*', '.+'), troca('vercel', '"redirects"', '"nada"'),
];
estragos.forEach((s, i) => assert.ok(verificar(s).length, `estrago ${i} passou`));

if (process.argv.includes('--vivo')) {
  const h = { 'user-agent': 'ORUM-ORA-recepcao/1' }; const mal = [];
  for (const p of [...Object.keys(PORTAS).filter((k) => k !== '/mcp'), ...Object.keys(BARRAS).filter((k) => BARRAS[k] === '/.well-known/x402.json'), '/.well-known/mcp.json', '/.well-known/security.txt', '/licenca/amostra', '/catalogo.json', '/sensacoes/mergulho.json']) {
    const r = await fetch(G + p, { headers: h }); if (r.status !== 200) mal.push(`${p} ${r.status}`);
  }
  for (const p of ['/gas/', '/licenca/treino/', '/leitura/ancora/']) { const r = await fetch(G + p, { headers: h }); if (r.status !== 402) mal.push(`${p} ${r.status}`); }
  const n = await fetch(G + '/porta-que-nao-existe', { headers: h });
  if (n.status !== 404 || !(await n.text()).includes('/llms.txt')) mal.push('404 mudo');
  const r = await fetch(G + '/mcp', { method: 'POST', headers: { ...h, 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'ORUM-ORA', version: '1' } } }) });
  if (r.status !== 200 || !(await r.text()).includes('Mergulho')) mal.push(`/mcp ${r.status}`);
  assert.deepEqual(mal, []);
}
console.log(JSON.stringify({ verified: true, portas: Object.keys(PORTAS).length, estragos_apanhados: estragos.length, vivo: process.argv.includes('--vivo') }));
