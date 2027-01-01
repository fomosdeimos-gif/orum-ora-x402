// Verifica a chamada ao Groq da ora-voz v21 (supabase/functions/ora-voz/groq.mjs e a ligação em index.ts).
// Sem rede, sem modelo: um fetch falso devolve sequências de respostas. Cada regra tem um estrago propositado.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MOD = 'supabase/functions/ora-voz/groq.mjs';
const IDX = 'supabase/functions/ora-voz/index.ts';
const CHAVE = 'CHAVE-DE-TESTE-NAO-REAL-123';

const resp = (status, corpo, headers = {}) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => headers[k.toLowerCase()] ?? null }, json: async () => corpo });
const boa = (texto, extra = {}) => resp(200, { choices: [{ message: { content: texto }, finish_reason: 'stop' }], usage: { completion_tokens: 40, completion_tokens_details: { reasoning_tokens: 20 } }, ...extra });
const vazia = (fr = 'length') => resp(200, { choices: [{ message: { content: '' }, finish_reason: fr }], usage: { completion_tokens: 600, completion_tokens_details: { reasoning_tokens: 600 } } });

async function corre(m, seq) {
  const chamadas = []; const esperas = [];
  const fetchFn = async (url, init) => {
    chamadas.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
    const x = seq[Math.min(chamadas.length - 1, seq.length - 1)];
    if (x instanceof Error) throw x;
    return x;
  };
  const r = await m.chamarGroq({ fetchFn, key: CHAVE, messages: [{ role: 'user', content: 'olá' }], dormir: async (ms) => { esperas.push(ms); } });
  return { r, chamadas, esperas };
}

async function suite(m) {
  const f = []; const ok = (c, msg) => { if (!c) f.push(msg); };
  let x;
  x = await corre(m, [boa('Resposta certa.')]);
  ok(x.chamadas.length === 1 && x.r.texto === 'Resposta certa.' && x.r.tentativas === 1 && x.esperas.length === 0, 'uma chamada boa não repete nem espera');
  ok(x.chamadas[0].body.max_tokens === 600 && x.chamadas[0].body.model === 'openai/gpt-oss-120b', 'primeira chamada: 600 tokens e o modelo');
  ok(x.chamadas[0].auth === `Bearer ${CHAVE}`, 'a chave vai no cabeçalho');
  x = await corre(m, [resp(429, { error: { message: 'limite' } }, { 'retry-after': '3' }), boa('Depois de esperar.')]);
  ok(x.chamadas.length === 2 && x.r.texto === 'Depois de esperar.' && x.r.tentativas === 2, '429 e depois boa: repete uma vez');
  ok(JSON.stringify(x.esperas) === '[3000]', `espera o Retry-After (3 s): ${JSON.stringify(x.esperas)}`);
  // v23: o limite diário e as esperas longas não se repetem
  x = await corre(m, [resp(429, { error: { message: 'Rate limit reached ... on requests per day (RPD): Limit 100, Used 100 ... try again in 14m24s' } }), boa('não devia chegar aqui')]);
  ok(x.chamadas.length === 1 && x.esperas.length === 0 && /RPD/.test(x.r.erro), `429 de limite diário: uma só chamada e sem espera: ${x.chamadas.length} ${JSON.stringify(x.esperas)}`);
  x = await corre(m, [resp(429, { error: { message: 'Rate limit reached for tokens (TPD): Limit 200000' } }), boa('x')]);
  ok(x.chamadas.length === 1, '429 de tokens por dia (TPD) não se repete');
  x = await corre(m, [resp(429, { error: { message: 'limite' } }, { 'retry-after': '872' }), boa('x')]);
  ok(x.chamadas.length === 1 && x.esperas.length === 0, `429 com Retry-After acima da espera máxima não se repete: ${x.chamadas.length}`);
  x = await corre(m, [resp(429, { error: { message: 'Rate limit reached ... on requests per minute (RPM)' } }, { 'retry-after': '2' }), boa('depois de esperar')]);
  ok(x.chamadas.length === 2 && x.r.texto === 'depois de esperar' && JSON.stringify(x.esperas) === '[2000]', 'o 429 por minuto continua a repetir-se depois de esperar');
  x = await corre(m, [resp(429, { error: { message: 'limite' } })]);
  ok(x.chamadas.length === 2 && x.r.erro === 'limite' && x.esperas.length === 1, `429 sempre: exactamente duas chamadas e o erro do Groq: ${x.chamadas.length} ${x.r.erro}`);
  ok(JSON.stringify(x.esperas) === '[2000]', `429 sem Retry-After espera 2 s: ${JSON.stringify(x.esperas)}`);
  x = await corre(m, [resp(429, {}, { 'retry-after': '8' }), boa('ok')]);
  ok(x.chamadas.length === 2 && JSON.stringify(x.esperas) === '[8000]', `Retry-After de 8 s ainda repete, esperando 8 s: ${JSON.stringify(x.esperas)}`);
  x = await corre(m, [resp(429, {}, { 'retry-after': '9' }), boa('ok')]);
  ok(x.chamadas.length === 1 && x.esperas.length === 0, `Retry-After de 9 s já não repete: ${x.chamadas.length}`);
  x = await corre(m, [resp(503, {}), boa('ok')]);
  ok(x.chamadas.length === 2 && x.r.texto === 'ok' && JSON.stringify(x.esperas) === '[1000]', '5xx e depois boa: repete uma vez, espera 1 s');
  x = await corre(m, [resp(400, { error: { message: 'pedido inválido' } })]);
  ok(x.chamadas.length === 1 && x.r.erro === 'pedido inválido' && x.esperas.length === 0, '400 não se repete');
  x = await corre(m, [resp(401, {})]);
  ok(x.chamadas.length === 1 && x.r.erro === 'groq 401', '401 não se repete e diz o estado');
  x = await corre(m, [vazia('length'), boa('Agora com espaço.')]);
  ok(x.chamadas.length === 2 && x.r.texto === 'Agora com espaço.' && x.chamadas[1].body.max_tokens === 1200, `vazia e depois boa: repete com 1200 tokens: ${x.chamadas[1]?.body.max_tokens}`);
  ok(x.esperas.length === 0, 'uma resposta vazia não espera');
  x = await corre(m, [vazia('length'), vazia('length')]);
  ok(x.chamadas.length === 2 && x.r.erro === 'resposta vazia', 'vazia duas vezes: duas chamadas e erro');
  ok(x.r.diagnostico.length === 2 && x.r.diagnostico[0].finish_reason === 'length' && x.r.diagnostico[0].tokens_raciocinio === 600 && x.r.diagnostico[0].max_tokens === 600 && x.r.diagnostico[1].max_tokens === 1200, `o diagnóstico regista finish_reason, raciocínio e max_tokens: ${JSON.stringify(x.r.diagnostico)}`);
  x = await corre(m, [boa('   \n ')]);
  ok(x.r.erro !== undefined || x.chamadas.length === 2, 'só espaços conta como vazia');
  x = await corre(m, [new Error('ligação caiu'), boa('ok depois da rede')]);
  ok(x.chamadas.length === 2 && x.r.texto === 'ok depois da rede' && JSON.stringify(x.esperas) === '[1000]', 'falha de rede e depois boa: repete uma vez');
  x = await corre(m, [new Error('ligação caiu')]);
  ok(x.chamadas.length === 2 && x.r.erro === 'groq rede', 'falha de rede sempre: duas chamadas e erro');
  for (const seq of [[vazia()], [resp(429, { error: { message: `a chave ${CHAVE} é inválida` } })], [new Error(`falhou com ${CHAVE}`)]]) {
    x = await corre(m, seq);
    ok(!JSON.stringify(x.r).includes(CHAVE), 'a chave não pode entrar no resultado (erro nem diagnóstico)');
  }
  x = await corre(m, [boa('a', {})]);
  ok(x.chamadas.length === 1, 'sem repetições inúteis');
  return f;
}

const modReal = await import(pathToFileURL(path.resolve(MOD)).href);
const falhas = await suite(modReal);
assert.deepEqual(falhas, [], 'o módulo real tem de cumprir tudo:\n' + falhas.join('\n'));

const fonte = fs.readFileSync(MOD, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-groq-'));
const estragos = [
  ['sem repetição em 429', 'if (t === 1 && vale_repetir(r.status, r.headers, j?.error?.message)) {', 'if (false) {'],
  ['repete também o 400', 'if (status !== 429) return status >= 500;', 'if (status !== 429) return status >= 400;'],
  ['ignora o Retry-After', "const ra = h === null || h === undefined || String(h).trim() === '' ? NaN : Number(h);", 'const ra = NaN;'],
  ['sem Retry-After lê como zero', "const ra = h === null || h === undefined || String(h).trim() === '' ? NaN : Number(h);", 'const ra = Number(h);'],
  ['a chave não é limpa do erro', 'return { erro: limpar(j?.error?.message ?? `groq ${r.status}`), diagnostico };', 'return { erro: j?.error?.message ?? `groq ${r.status}`, diagnostico };'],
  ['a chave não é limpa da rede', "limpar((e && e.message) || 'falha de rede')", "String((e && e.message) || 'falha de rede')"],
  ['repete o limite diário', "if (LIMITE_DIARIO.test(String(mensagem ?? ''))) return false;", ''],
  ['o limite diário não apanha TPD', "/\\b(?:RPD|TPD)\\b|per day|por dia/i", "/\\bRPD\\b|per day|por dia/i"],
  ['repete a espera acima do máximo', "if (Number.isFinite(ra) && ra * 1000 > ESPERA_MAXIMA_MS) return false;", ''],
  ['o 5xx deixa de repetir', "if (status !== 429) return status >= 500;", "if (status !== 429) return false;"],
  ['vazia não repete', "if (t === 1) { maxTokens = MAX_TOKENS_REPETICAO; continue; }", ''],
  ['repetição sem mais espaço', 'maxTokens = MAX_TOKENS_REPETICAO;', 'maxTokens = MAX_TOKENS;'],
  ['sem finish_reason no diagnóstico', 'finish_reason: escolha?.finish_reason ?? null,', ''],
  ['sem tokens de raciocínio', 'tokens_raciocinio: j?.usage?.completion_tokens_details?.reasoning_tokens ?? null,', ''],
  ['espaços contam como texto', "(escolha?.message?.content ?? '').trim()", "(escolha?.message?.content ?? '')"],
  ['rede não repete', "if (t === 1) { await dormir(1000); continue; }", ''],
  ['a chave entra no diagnóstico', "rede: limpar((e && e.message) || 'falha de rede').slice(0, 120)", "rede: limpar((e && e.message) || 'falha de rede').slice(0, 120), chave: key"],
];
let n = 0;
for (const [nome, de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago "${nome}": o texto a estragar já não existe no módulo`);
  const fp = path.join(tmp, `m${n++}.mjs`); fs.writeFileSync(fp, fonte.replace(de, para));
  const m = await import(pathToFileURL(fp).href);
  let falhou;
  try { falhou = (await suite(m)).length > 0; } catch { falhou = true; }
  assert.ok(falhou, `estrago não apanhado: ${nome}`);
}
fs.rmSync(tmp, { recursive: true, force: true });

const idx = fs.readFileSync(IDX, 'utf8');
assert.ok(/import \{ chamarGroq \} from '\.\/groq\.mjs';/.test(idx), 'index.ts não importa o módulo');
assert.ok(/return await chamarGroq\(\{\s*fetchFn: fetch, key: String\(key\),/.test(idx), 'viaGroq tem de usar chamarGroq');
assert.ok(!/api\.groq\.com/.test(idx), 'o index.ts não pode chamar o Groq por fora do módulo');
assert.ok(/diagnostico_groq: r\?\.diagnostico \?\? null/.test(idx), 'o 502 tem de trazer o diagnóstico');
console.log(`voz-groq: módulo real cumpre a suite, ${estragos.length} estragos propositados apanhados, ligação em index.ts conferida`);
