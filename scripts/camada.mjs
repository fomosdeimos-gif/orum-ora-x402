// A logística leve das camadas (Unum, 30/11/2026: "cria uma logística leve e faz tudo de uma forma mais simples").
//   node scripts/camada.mjs estado [N]   o que cada camada pendente tem nos calendários (só leitura)
//   node scripts/camada.mjs juntar N     junta as provas, confere o bloco em duas fontes e actualiza manifesto, fio, espirais e Casa
//   node scripts/camada.mjs selar N      sela a camada N a partir de um commit limpo (a lista em scripts/lib/raiz.mjs já a decide)
// Não escreve nada se alguma conferência falhar. Escolher o que se sela continua a ser uma decisão, feita na lista.
// Fica por escrever à mão o que é prosa: CLAUDE.md, HANDOFF.md e o livro.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { lerRecibo } from './lib/ots.mjs';
import { caminhosDaCamada } from './lib/raiz.mjs';
import { juntar } from './ots-juntar.mjs';
import { conferirBlocos } from '../kit/blocos.mjs';

export const CALENDARIOS = ['https://alice.btc.calendar.opentimestamps.org', 'https://bob.btc.calendar.opentimestamps.org', 'https://finney.calendar.eternitywall.com'];
export const BLOCOS_LIDOS = 'scripts/fixtures/blocos.json';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const pendentes = (recibo) => lerRecibo(recibo).atestacoes.filter((a) => a.tipo === 'pendente');

// pedir(url) devolve { status, bytes }. Só pergunta a calendários da lista, nunca a um URL escrito no recibo.
export async function perguntar(recibo, pedir) {
  const saida = [];
  for (const a of pendentes(recibo)) {
    if (!CALENDARIOS.includes(a.calendario)) throw new Error(`calendário fora da lista: ${a.calendario}`);
    let r;
    try { r = await pedir(`${a.calendario}/timestamp/${a.compromisso}`); } catch (e) { r = { status: 0, erro: e.message }; }
    saida.push({ calendario: a.calendario, status: r.status, bytes: r.status === 200 ? r.bytes : null });
  }
  return saida;
}

export async function juntarCamada(n, { dir = '.', pedir, fetcher }) {
  const em = (p) => path.join(dir, p);
  const c = caminhosDaCamada(n);
  const manifesto = JSON.parse(fs.readFileSync(em(c.manifesto), 'utf8'));
  let recibo = fs.readFileSync(em(c.recibo));
  if (lerRecibo(recibo).digest !== manifesto.raiz_sha256) throw new Error(`camada ${n}: o recibo não sela a raiz do manifesto`);
  const respostas = await perguntar(recibo, pedir);
  let juntas = 0;
  for (const r of respostas.filter((x) => x.bytes)) { recibo = juntar(recibo, r.calendario, r.bytes, sha(r.bytes)); juntas++; }
  if (!lerRecibo(recibo).atestacoes.some((a) => a.tipo === 'bitcoin')) return { camada: n, estado: 'sem_prova', juntas: 0, calendarios: respostas.map(({ calendario, status }) => ({ calendario, status })) };
  // A única coisa que faz uma âncora: o cabeçalho real, igual em duas fontes. Lança antes de qualquer escrita.
  const blocos = await conferirBlocos(recibo, { fetcher });
  const altura = Math.min(...blocos.map((b) => b.altura));
  const guardados = fs.existsSync(em(BLOCOS_LIDOS)) ? JSON.parse(fs.readFileSync(em(BLOCOS_LIDOS), 'utf8')) : {};
  for (const b of blocos) guardados[b.altura] = { id: b.hash, merkle_root: b.merkle_root, timestamp: b.timestamp };
  Object.assign(manifesto, { estado: 'confirmado_bitcoin', altura_bitcoin: altura, nao_verificado: [] });
  fs.writeFileSync(em(c.recibo), recibo);
  fs.writeFileSync(em(c.manifesto), JSON.stringify(manifesto, null, 2) + '\n');
  fs.writeFileSync(em(BLOCOS_LIDOS), JSON.stringify(guardados, null, 2) + '\n');
  return { camada: n, estado: 'confirmado_bitcoin', altura, alturas: blocos.map((b) => b.altura), juntas, por_juntar: pendentes(recibo).length };
}

// enviar(url, corpo) devolve { status, bytes }.
export async function selarCamada(n, { correr, enviar, pedir, tmp }) {
  const estado = path.join(tmp, 'estado.json');
  correr('node', ['scripts/raiz-ots.mjs', 'preparar', estado, String(n)]);
  const e = JSON.parse(fs.readFileSync(estado, 'utf8'));
  const outra = String(correr('python3', ['-I', 'scripts/raiz-cruzar.py', estado])).trim();
  if (outra !== e.raiz_sha256) throw new Error(`o cálculo independente deu outra raiz (${outra.slice(0, 16)}…): nada foi enviado`);
  const corpo = Buffer.from(e.compromisso, 'hex');
  if (corpo.length !== 32) throw new Error('o corpo a enviar não tem 32 bytes: nada foi enviado');
  // dois calendários independentes chegam: uma só prova ancora, e a segunda cobre a falta de um. Menos do que dois não se monta.
  const ficheiros = [], recusaram = [];
  for (const [i, cal] of CALENDARIOS.entries()) {
    let r;
    try { r = await enviar(`${cal}/digest`, corpo); } catch (e) { r = { status: 0 }; }
    if (r.status !== 200 || !r.bytes?.length) { recusaram.push({ calendario: cal, status: r.status }); continue; }
    ficheiros.push(path.join(tmp, `${i}.b64`));
    fs.writeFileSync(ficheiros.at(-1), r.bytes.toString('base64'));
  }
  if (ficheiros.length < 2) throw new Error(`só ${ficheiros.length} calendário(s) aceitaram o compromisso: recibo não montado`);
  correr('node', ['scripts/raiz-ots.mjs', 'montar', estado, ...ficheiros]);
  const reconhecem = [];
  for (const a of pendentes(fs.readFileSync(caminhosDaCamada(n).recibo))) {
    const r = await pedir(`${a.calendario}/timestamp/${a.compromisso}`);
    reconhecem.push({ calendario: a.calendario, status: r.status, diz: r.texto?.slice(0, 80) ?? '' });
  }
  return { camada: n, estado: 'pendente', raiz_sha256: e.raiz_sha256, commit_base: e.commit_base, ficheiros: e.ficheiros.length, recusaram, reconhecem };
}

const ACEITA = { accept: 'application/vnd.opentimestamps.v1', 'user-agent': 'orum-camada/1' };
const resposta = async (r) => { const bytes = Buffer.from(await r.arrayBuffer()); return { status: r.status, bytes, texto: bytes.toString('utf8') }; };
const pedirReal = async (url) => resposta(await fetch(url, { headers: ACEITA, signal: AbortSignal.timeout(20000) }));
const enviarReal = async (url, corpo) => resposta(await fetch(url, { method: 'POST', headers: { ...ACEITA, 'content-type': 'application/x-www-form-urlencoded' }, body: corpo, signal: AbortSignal.timeout(30000) }));
const fetcherReal = async (url, json = false) => { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return json ? r.json() : r.text(); };
const correrReal = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , comando, arg] = process.argv;
  const n = Number(arg);
  if (comando === 'estado') {
    for (let i = arg ? n : 2; fs.existsSync(caminhosDaCamada(i).manifesto); i++) {
      const m = JSON.parse(fs.readFileSync(caminhosDaCamada(i).manifesto, 'utf8'));
      if (m.estado === 'pendente') console.log(JSON.stringify({ camada: i, calendarios: (await perguntar(fs.readFileSync(caminhosDaCamada(i).recibo), pedirReal)).map((r) => ({ calendario: r.calendario, prova: r.status === 200 ? 'por_juntar' : `sem prova (HTTP ${r.status})` })) }));
      if (arg) break;
    }
  } else if (comando === 'juntar' && n >= 2) {
    const r = await juntarCamada(n, { pedir: pedirReal, fetcher: fetcherReal });
    console.log(JSON.stringify(r));
    if (r.estado !== 'confirmado_bitcoin') process.exit(2);
    for (const a of [['scripts/linhas-gerar.mjs'], ['kit/sensations-btc.mjs', '--gerar'], ['kit/espiral.mjs', '--escrever'], ['kit/espiral-viva.mjs', '--escrever'], ['kit/casa-inteira.mjs', '--escrever']]) process.stdout.write(correrReal('node', a));
  } else if (comando === 'selar' && n >= 2) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orum-camada-'));
    console.log(JSON.stringify(await selarCamada(n, { correr: correrReal, enviar: enviarReal, pedir: pedirReal, tmp }), null, 1));
    for (const a of [['scripts/linhas-gerar.mjs'], ['kit/espiral.mjs', '--escrever'], ['kit/espiral-viva.mjs', '--escrever'], ['kit/casa-inteira.mjs', '--escrever']]) process.stdout.write(correrReal('node', a));
  } else { console.error('uso: node scripts/camada.mjs estado [N] | juntar N | selar N'); process.exit(1); }
}
