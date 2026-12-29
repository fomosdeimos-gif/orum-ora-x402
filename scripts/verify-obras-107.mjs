// Verifica as 107 obras no Bitcoin, a amostra grátis e a página em barro. Sem rede. Acaba com estragos propositados.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { lerRecibo } from './lib/ots.mjs';
import { CALENDARIOS } from './camada.mjs';
import { listaDasObras, FIM_DO_FIO, PARTIDA } from './obras-107.mjs';
const require = createRequire(import.meta.url), B = require('../obras-barro-v1.js'), { lerRecibo: lerDaPorta } = require('../api/_leitura-ancora.js');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex'), t = (p) => fs.readFileSync(p, 'utf8');
const real = { registo: t('licenca-ficheiros.json'), lista: t('ancora/obras-107.txt'), manifesto: t('ancora/obras-107.json'), recibo: fs.readFileSync('ancora/obras-107.ots'), amostra: t('economia/ancora-exemplo.json'),
  oro: fs.readFileSync('ancora/oro-v1.ots'), blocos: fs.existsSync('scripts/fixtures/blocos.json') ? t('scripts/fixtures/blocos.json') : '{}', html: t('obras.html'), js: t('obras-barro-v1.js'), casa: t('casa-fonte.html') };
const shaP = async (u) => new Uint8Array(crypto.createHash('sha256').update(u).digest());

export async function validar(r) {
  const e = [], x = (c, m) => { if (!c) e.push(m); };
  try {
    const registo = JSON.parse(r.registo), m = JSON.parse(r.manifesto), a = JSON.parse(r.amostra), rec = lerRecibo(r.recibo);
    x(r.lista === listaDasObras(registo), 'a lista não é a do registo das obras');
    x(m.digest_sha256 === sha(r.lista) && rec.digest === m.digest_sha256, 'o recibo não sela esta lista');
    const btc = rec.atestacoes.filter((y) => y.tipo === 'bitcoin');
    x(rec.atestacoes.every((y) => y.tipo === 'bitcoin' || CALENDARIOS.includes(y.calendario)), 'calendário fora da lista');
    x(m.estado === (btc.length ? 'confirmado_bitcoin' : 'pendente') && m.altura_bitcoin === (btc.length ? Math.min(...btc.map((y) => y.altura)) : null), 'o manifesto diz mais ou menos do que o recibo');
    x(/Não prova autoria/.test(m.prova) && /não estão aqui/.test(m.prova), 'o manifesto perdeu a fronteira');
    // a amostra: refaz-se com o código da página, e o recibo com o leitor da porta
    x(a.obra.numero === 2 && a.obra.sha256_da_fotografia === registo.obras.find((o) => o.id === 2).sha256, 'a obra da amostra não é o ORO do registo');
    x(Buffer.from(a.recibo_ots, 'base64url').equals(r.oro), 'o recibo da amostra não é o do ORO');
    const c = await B.refazer(a, shaP); x(c.bate, 'a conta não bate');
    x(c.hash === '0000000000000000000046931113f06e323bb12cfb74ade544cac844df0523c5' && a.bloco.altura === PARTIDA, 'não é o bloco 972115');
    x(lerDaPorta(r.oro).atestacoes.some((y) => y.tipo === 'bitcoin' && y.altura === PARTIDA && y.raiz === a.bloco.cabecalho.slice(72, 136)), 'o recibo não chega a este cabeçalho');
    const d = a.resposta_que_a_porta_paga_daria; x(d.veredicto === 'confirmada' && d.sha256_do_ficheiro === a.obra.sha256_da_fotografia && d.blocos.every((b) => b.confere), 'a resposta de exemplo não confirma');
    x(a.as_107_obras.sha256_da_lista === m.digest_sha256 && a.as_107_obras.estado === m.estado && a.as_107_obras.altura_bitcoin === m.altura_bitcoin, 'a amostra e o manifesto discordam sobre as 107');
    x(a.fio.anos === 904 && a.fio.acabaria_perto_do_bloco === FIM_DO_FIO && FIM_DO_FIO === 48517923 && /não uma promessa/.test(a.fio.nota), 'o fio não é a conta dita');
    for (const n of ['autoria', 'valor', 'procura', 'receita', 'que o Bitcoin ou a ORUM durem 904 anos']) x(a.nao_afirma.includes(n), 'a amostra deixou de recusar: ' + n);
    // a página
    for (const f of ['Não prova quem fez a obra', 'É uma conta, não uma promessa', 'não as recalculei agora', 'a obra 6 nunca existiu', 'uma inteligência artificial', 'bloco 972115', '48 517 923']) x(r.html.includes(f), 'a página perdeu: ' + f);
    x(!/garant|lucro|rendimento|investe|compra já/i.test(r.html + r.js + r.amostra), 'promessa');
    x(!/https?:\/\/(?!www\.w3\.org)/.test(r.html + r.js), 'a página chama alguém de fora'); x(!/innerHTML|insertAdjacentHTML|document\.write/.test(r.js), 'escreve HTML');
    for (const i of [...r.js.matchAll(/id\('(\w+)'\)/g)].map((y) => y[1])) x(r.html.includes(`id="${i}"`), 'falta na página: ' + i);
    x(r.html.includes('id="antes"') && r.html.includes('id="depois"'), 'faltam os botões');
    x(r.casa.includes('href="/obras.html"'), 'a casa não liga às obras');
  } catch (err) { e.push(String(err.message)); }
  return e;
}
assert.deepEqual(await validar(real), []);
// --- o desenho: puro, distinto para cada obra, sem sobrepor nem sair da placa
const obras = B.ordenar(B.ler(real.lista)), pos = obras.map((_, i) => B.lugar(i));
assert.equal(obras[0].n, 2); assert.equal(new Set(obras.map((o) => B.dedada(o.sha).join())).size, 107); assert.deepEqual(B.dedada(obras[5].sha), B.dedada(obras[5].sha));
for (let i = 0; i < 107; i++) { assert.ok(Math.hypot(pos[i].x - 500, pos[i].y - 500) < 455); for (let j = 0; j < i; j++) assert.ok(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y) > 66, `${i} e ${j} pisam-se`); }
assert.match(B.dizer({ n: 9 }, null), /por ler/); assert.match(B.dizer({ n: 9 }, { estado: 'pendente' }), /à espera/); assert.doesNotMatch(B.dizer({ n: 9 }, { estado: 'pendente' }), /presa/); assert.match(B.dizer({ n: 9 }, { estado: 'confirmado_bitcoin', altura_bitcoin: 981700 }), /presa ao bloco 981700/);
for (const l of ['', real.lista.slice(0, -1), real.lista.replace('\n', '\n\n'), real.lista.split('\n').slice(1).join('\n')]) assert.throws(() => B.ler(l));

const A = JSON.parse(real.amostra), muda = (f) => { const c = structuredClone(A); f(c); return JSON.stringify(c); };
const pend = JSON.parse(real.manifesto).estado === 'pendente', recM = Buffer.from(real.recibo); recM[40] ^= 1;
const estragos = {
  'uma impressão trocada': { lista: real.lista.replace('7fd3e353', '7fd3e354') }, 'recibo de outra lista': { recibo: recM },
  'diz-se presa sem bloco (ou o contrário)': { manifesto: real.manifesto.replace(pend ? '"pendente"' : '"confirmado_bitcoin"', pend ? '"confirmado_bitcoin"' : '"pendente"') }, 'altura inventada': { manifesto: real.manifesto.replace(/"altura_bitcoin": \w+/, '"altura_bitcoin": 981000') },
  'manifesto sem fronteira': { manifesto: real.manifesto.replace('Não prova autoria', 'Prova autoria') },
  'um passo a menos': { amostra: muda((c) => c.passos.pop()) }, 'um passo mexido': { amostra: muda((c) => { c.passos[0] = { junta_depois: '00' }; }) }, 'cabeçalho mexido': { amostra: muda((c) => { c.bloco.cabecalho = c.bloco.cabecalho.slice(0, -1) + '0'; }) },
  'outra altura': { amostra: muda((c) => { c.bloco.altura = 972116; }) }, 'outra obra': { amostra: muda((c) => { c.obra.sha256_da_fotografia = '11'.repeat(32); }) }, 'outro recibo': { amostra: muda((c) => { c.recibo_ots = 'AAAA'; }) },
  'as 107 dadas como presas': { amostra: muda((c) => { c.as_107_obras.altura_bitcoin = 1; }) }, 'fio que promete': { amostra: muda((c) => { c.fio.nota = 'Dura 904 anos.'; }) }, 'fio mais comprido': { amostra: muda((c) => { c.fio.acabaria_perto_do_bloco++; }) },
  'cala a autoria': { amostra: muda((c) => c.nao_afirma.shift()) }, 'página que promete': { html: real.html + 'lucro' }, 'página sem fronteira': { html: real.html.replace('É uma conta, não uma promessa', 'É certo') }, 'página que chama fora': { html: real.html + '<img src="https://x.y/z">' },
  'página sem o botão': { html: real.html.replace('id="contaFaz"', '') }, 'casa sem ligação': { casa: real.casa.replace('/obras.html', '/') },
};
for (const [nome, m] of Object.entries(estragos)) { const [k, v] = Object.entries(m)[0]; assert.notDeepEqual(v, real[k], 'estrago não aplicável: ' + nome); assert.ok((await validar({ ...real, ...m })).length, 'estrago não apanhado: ' + nome); }
console.log(JSON.stringify({ verified: true, obras: 107, estado_das_107: JSON.parse(real.manifesto).estado, estragos_apanhados: Object.keys(estragos).length }));
