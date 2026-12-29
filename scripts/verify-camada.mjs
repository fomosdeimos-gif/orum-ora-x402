// Verifica a logística leve (scripts/camada.mjs) com a prova real da camada 47, sem rede, e estraga-a de propósito.
// O recibo pendente é o que foi selado (commit ab35866); as respostas dos calendários são os bytes que o recibo confirmado ganhou.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { lerRecibo } from './lib/ots.mjs';
import { juntarCamada, selarCamada, perguntar, CALENDARIOS, BLOCOS_LIDOS } from './camada.mjs';

const pendente = fs.readFileSync('scripts/fixtures/camada-47-pendente.ots');
const confirmado = fs.readFileSync('ancora/raiz-registos-47.ots');
const manifesto = JSON.parse(fs.readFileSync('ancora/raiz-registos-47.json', 'utf8'));
const bloco = { id: '00000000000000000000fa3049be4d0d78037700693d34704d63c6032e99d3ec', merkle_root: 'b725655fe7ec87a8be3f7d69b3a0f7b86be1eaf89b0a92f59be271760e1cebe4', timestamp: 1796034802 };

const ramo = (buf, cal) => { const u = Buffer.from(cal); const i = buf.indexOf(u); return { inicio: i - 11, fim: i + u.length }; };
const a = ramo(pendente, CALENDARIOS[0]), b = ramo(pendente, CALENDARIOS[1]);
const meio = pendente.subarray(a.fim, b.inicio), cauda = pendente.subarray(b.fim);
const m = confirmado.indexOf(meio, a.inicio);
const RESPOSTAS = { [CALENDARIOS[0]]: confirmado.subarray(a.inicio, m), [CALENDARIOS[1]]: confirmado.subarray(m + meio.length, confirmado.length - cauda.length) };

const calendarios = (mapa = RESPOSTAS) => async (url) => { const cal = CALENDARIOS.find((c) => url.startsWith(`${c}/timestamp/`)); return mapa[cal] ? { status: 200, bytes: mapa[cal] } : { status: 404 }; };
const cadeia = (mut = {}) => async (url, json) => { const fonte = url.includes('blockstream') ? 'blockstream' : 'mempool'; if (!json) return bloco.id; return { height: 978180, ...bloco, ...(mut[fonte] ?? {}) }; };

function pasta() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'camada-'));
  fs.mkdirSync(path.join(d, 'ancora')); fs.mkdirSync(path.join(d, 'scripts/fixtures'), { recursive: true });
  fs.writeFileSync(path.join(d, 'ancora/raiz-registos-47.ots'), pendente);
  fs.writeFileSync(path.join(d, 'ancora/raiz-registos-47.json'), JSON.stringify({ ...manifesto, estado: 'pendente', altura_bitcoin: null, nao_verificado: ['bloco'] }, null, 2) + '\n');
  return d;
}
const foto = (d) => ['ancora/raiz-registos-47.ots', 'ancora/raiz-registos-47.json', BLOCOS_LIDOS].map((p) => (fs.existsSync(path.join(d, p)) ? fs.readFileSync(path.join(d, p)).toString('base64') : null));

// 1. O caso real: dá exactamente o recibo que está no repositório.
const d = pasta();
const r = await juntarCamada(47, { dir: d, pedir: calendarios(), fetcher: cadeia() });
assert.equal(r.estado, 'confirmado_bitcoin'); assert.equal(r.altura, 978180); assert.equal(r.juntas, 2); assert.equal(r.por_juntar, 1);
assert.ok(fs.readFileSync(path.join(d, 'ancora/raiz-registos-47.ots')).equals(confirmado), 'o recibo junto tem de ser o do repositório, byte a byte');
const lido = JSON.parse(fs.readFileSync(path.join(d, 'ancora/raiz-registos-47.json'), 'utf8'));
assert.deepEqual([lido.estado, lido.altura_bitcoin, lido.nao_verificado], ['confirmado_bitcoin', 978180, []]);
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, BLOCOS_LIDOS), 'utf8'))['978180'], bloco);

// 2. Sem prova não se escreve nada.
let estragos = 0;
const d0 = pasta(), antes0 = foto(d0);
const sem = await juntarCamada(47, { dir: d0, pedir: calendarios({}), fetcher: cadeia() });
assert.equal(sem.estado, 'sem_prova'); assert.deepEqual(foto(d0), antes0); estragos++;

// 3. Cada mentira lança e deixa tudo como estava.
async function recusa(nome, opcoes, preparar = () => {}) {
  const x = pasta(); preparar(x); const antes = foto(x);
  await assert.rejects(() => juntarCamada(47, { dir: x, pedir: calendarios(), fetcher: cadeia(), ...opcoes }), undefined, `estrago não apanhado: ${nome}`);
  assert.deepEqual(foto(x), antes, `escreveu apesar de falhar: ${nome}`); estragos++;
}
const mudado = (buf) => { const c = Buffer.from(buf); c[40] ^= 1; return c; };
await recusa('prova de um calendário alterada num byte', { pedir: calendarios({ ...RESPOSTAS, [CALENDARIOS[0]]: mudado(RESPOSTAS[CALENDARIOS[0]]) }) });
await recusa('provas trocadas entre calendários', { pedir: calendarios({ [CALENDARIOS[0]]: RESPOSTAS[CALENDARIOS[1]], [CALENDARIOS[1]]: RESPOSTAS[CALENDARIOS[0]] }) });
await recusa('lixo devolvido pelo calendário', { pedir: calendarios({ [CALENDARIOS[0]]: Buffer.from('ok') }) });
await recusa('uma fonte com outra raiz de Merkle', { fetcher: cadeia({ mempool: { merkle_root: '0'.repeat(64) } }) });
await recusa('as duas fontes com a mesma raiz errada', { fetcher: cadeia({ mempool: { merkle_root: 'a'.repeat(64) }, blockstream: { merkle_root: 'a'.repeat(64) } }) });
await recusa('uma fonte em baixo', { fetcher: async (url, json) => { if (url.includes('mempool')) throw new Error('503'); return cadeia()(url, json); } });
await recusa('manifesto com outra raiz', {}, (x) => fs.writeFileSync(path.join(x, 'ancora/raiz-registos-47.json'), JSON.stringify({ ...manifesto, raiz_sha256: '0'.repeat(64) })));
await assert.rejects(() => perguntar(Buffer.from(pendente.toString('latin1').replace('alice.btc.calendar', 'alice.xtc.calendar'), 'latin1'), calendarios()), /fora da lista/); estragos++;

// 4. Selar: pára antes de enviar se o segundo cálculo discordar ou o corpo não tiver 32 bytes; não monta com menos de dois calendários.
async function recusaSelo(nome, { outra, compromisso = 'ab'.repeat(32), status = 200, aceitam = 3 }, esperado) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'selo-'));
  const feitos = []; let enviados = 0;
  const correr = (cmd, args) => {
    feitos.push(args.join(' '));
    if (args.includes('preparar')) { fs.writeFileSync(path.join(tmp, 'estado.json'), JSON.stringify({ raiz_sha256: 'cd'.repeat(32), compromisso })); return ''; }
    if (args.includes('scripts/raiz-cruzar.py')) return `${outra ?? 'cd'.repeat(32)}\n`;
    return '';
  };
  await assert.rejects(() => selarCamada(999, { correr, tmp, pedir: calendarios({}), enviar: async () => { enviados++; if (enviados > aceitam) throw new Error('sem resposta'); return { status, bytes: Buffer.from('x') }; } }), undefined, nome);
  assert.ok(!feitos.some((f) => f.includes('montar')), `montou apesar de falhar: ${nome}`);
  assert.equal(enviados, esperado, `envios: ${nome}`); estragos++;
}
await recusaSelo('o cálculo independente discorda', { outra: 'ee'.repeat(32) }, 0);
await recusaSelo('corpo que não tem 32 bytes', { compromisso: '' }, 0);
await recusaSelo('todos os calendários recusam', { status: 500 }, 3);
await recusaSelo('só um calendário aceita', { aceitam: 1 }, 3);

// 5. Com um calendário em baixo sela-se com os outros dois, e o recibo e o manifesto dizem quem faltou. Corre o montador real numa pasta à parte.
const cal = (url, marca) => { const u = Buffer.from(url), p = Buffer.concat([Buffer.from([u.length]), u]); return Buffer.concat([Buffer.from([0xf0, 1, marca, 0x00]), Buffer.from('83dfe30d2ef90c8e', 'hex'), Buffer.from([p.length]), p]); };
function montar(respostas) {
  const x = fs.mkdtempSync(path.join(os.tmpdir(), 'montar-'));
  fs.mkdirSync(path.join(x, 'ancora')); fs.writeFileSync(path.join(x, 'ancora/raiz-registos-998.json'), '{}');
  fs.writeFileSync(path.join(x, 'e.json'), JSON.stringify({ camada: 999, commit_base: 'x', ficheiros: [], raiz_sha256: 'cd'.repeat(32), nonce: '00'.repeat(16) }));
  const f = respostas.map((r, i) => { const p = path.join(x, `${i}.b64`); fs.writeFileSync(p, r.toString('base64')); return p; });
  execFileSync('node', [path.resolve('scripts/raiz-ots.mjs'), 'montar', path.join(x, 'e.json'), ...f], { cwd: x, stdio: 'pipe' });
  return { m: JSON.parse(fs.readFileSync(path.join(x, 'ancora/raiz-registos-999.json'), 'utf8')), r: lerRecibo(fs.readFileSync(path.join(x, 'ancora/raiz-registos-999.ots'))) };
}
const [A, B, F] = CALENDARIOS.map((u, i) => cal(u, i));
const dois = montar([A, F]);
assert.deepEqual(dois.r.atestacoes.map((q) => q.calendario), [CALENDARIOS[0], CALENDARIOS[2]]); assert.deepEqual(dois.m.calendarios_que_nao_aceitaram, [CALENDARIOS[1].replace('https://', '')]);
const tres = montar([A, B, F]); assert.equal(tres.r.atestacoes.length, 3); assert.equal('calendarios_que_nao_aceitaram' in tres.m, false);
for (const mau of [[A], [A, A], [A, cal('https://alice.btc.calendar.exemplo.org', 1)], [A, Buffer.from('ok')]]) { assert.throws(() => montar(mau)); estragos++; }

console.log(`Logística das camadas verificada com a prova real da 47. Estragos propositados apanhados: ${estragos}.`);
