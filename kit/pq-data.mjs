// Confere de uma vez: (1) a assinatura pós-quântica de produção, (2) que a atestação e a chave estão na camada 49,
// (3) que a raiz dessa camada está num bloco do Bitcoin. Só Node e git; não precisa da ORA nem de segredos.
// Uso: node kit/pq-data.mjs              lê o cabeçalho do bloco agora, em blockstream.info e mempool.space
//      node kit/pq-data.mjs --sem-rede   usa o cabeçalho guardado em scripts/fixtures/blocos.json (prova mais fraca)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { conferirCopia } from './pq.mjs';
import { verificarRaiz, lerDoGit } from './raiz.mjs';
import { conferirBlocos, FONTES } from './blocos.mjs';
import { sha256 } from '../scripts/lib/raiz.mjs';

export const CAMADA = 49;
// Num manifesto de camada, só estes campos mudam quando a âncora passa de pendente a confirmada.
export const CAMPOS_DA_CONFIRMACAO = ['estado', 'altura_bitcoin', 'nao_verificado'];
const E_MANIFESTO = /^ancora\/raiz-registos(-\d+)?\.json$/;

const semConfirmacao = (bytes) => { const o = JSON.parse(bytes); for (const c of CAMPOS_DA_CONFIRMACAO) delete o[c]; return o; };

// Cada ficheiro assinado está na camada byte a byte, ou é um manifesto de camada onde só mudou a confirmação.
export function classificarAssinados({ ficheiros, naCamada, lerAssinado, lerSelado }) {
  return ficheiros.map((f) => {
    if (naCamada.get(f.caminho) === f.sha256) return { caminho: f.caminho, na_camada: 'igual' };
    if (!E_MANIFESTO.test(f.caminho) || !naCamada.has(f.caminho)) throw new Error(`${f.caminho}: o ficheiro assinado não está na camada ${CAMADA}`);
    if (!isDeepStrictEqual(semConfirmacao(lerAssinado(f.caminho)), semConfirmacao(lerSelado(f.caminho)))) throw new Error(`${f.caminho}: mudou mais do que a confirmação entre a assinatura e a camada`);
    return { caminho: f.caminho, na_camada: 'so_mudou_a_confirmacao' };
  });
}

// ler(commit, caminho) devolve bytes; fetcher e fontes são os de kit/blocos.mjs.
export async function conferirPqComData({ atestacaoBytes, chaveBytes, manifestoBytes, reciboBytes, ler, fetcher, fontes = FONTES }) {
  const { verificar } = await import('../scripts/lib/pq.mjs');
  const assinatura = verificar({ atestacaoBytes, ler, registo: JSON.parse(chaveBytes) });
  if (assinatura.tipo !== 'producao' || !assinatura.autoridade) throw new Error('a atestação não é de produção');

  const m = JSON.parse(manifestoBytes);
  if (m.camada !== CAMADA) throw new Error(`o manifesto não é o da camada ${CAMADA}`);
  const camada = verificarRaiz({ ler: (p) => ler(m.commit_base, p), manifestoBytes, reciboBytes });
  if (m.estado !== 'confirmado_bitcoin') throw new Error('a camada ainda não está num bloco');

  const naCamada = new Map(m.ficheiros.map((f) => [f.caminho, f.sha256]));
  // São estes dois que levam a data: têm de ser, byte a byte, os que a camada selou.
  for (const [caminho, b] of [['ancora/atestacao-pq.json', atestacaoBytes], ['ancora/chave-pq.json', chaveBytes]]) {
    if (naCamada.get(caminho) !== sha256(b)) throw new Error(`${caminho} não é o que a camada ${CAMADA} selou`);
  }

  const assinados = classificarAssinados({
    ficheiros: JSON.parse(atestacaoBytes).ficheiros, naCamada,
    lerAssinado: (p) => ler(assinatura.commit_base, p), lerSelado: (p) => ler(m.commit_base, p),
  });

  const blocos = await conferirBlocos(reciboBytes, { fetcher, fontes });
  const bloco = blocos.find((b) => b.altura === m.altura_bitcoin);
  if (!bloco) throw new Error('a altura do manifesto não está entre as atestações conferidas');
  return { chave_publica: assinatura.chave_publica, raiz: camada.raiz, camada: CAMADA, bloco, assinados };
}

// Cabeçalhos guardados: servem para conferir sem rede, e valem só o que vale o repositório.
export function fetcherGuardado(blocos) {
  return async (url, json = false) => {
    const porAltura = url.match(/^guardado:\/block-height\/(\d+)$/);
    if (porAltura) { const b = blocos[porAltura[1]]; if (!b) throw new Error(`bloco ${porAltura[1]} não guardado`); return b.id; }
    const hash = url.match(/^guardado:\/block\/([0-9a-f]{64})$/)?.[1];
    const achado = Object.entries(blocos).find(([, b]) => b.id === hash);
    if (!json || !achado) throw new Error(`pedido não guardado: ${url}`);
    return { ...achado[1], height: Number(achado[0]) };
  };
}

export const fetcherReal = async (url, json = false) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return json ? r.json() : r.text();
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const f = (p) => fs.readFileSync(path.join(aqui, p));
  const semRede = process.argv.includes('--sem-rede');
  try {
    // A integridade da biblioteca copiada vem primeiro, antes de a importar.
    conferirCopia(f, JSON.parse(f('kit/pq/VENDOR.json')));
    const r = await conferirPqComData({
      atestacaoBytes: f('ancora/atestacao-pq.json'), chaveBytes: f('ancora/chave-pq.json'),
      manifestoBytes: f(`ancora/raiz-registos-${CAMADA}.json`), reciboBytes: f(`ancora/raiz-registos-${CAMADA}.ots`),
      ler: lerDoGit(aqui),
      ...(semRede ? { fetcher: fetcherGuardado(JSON.parse(f('scripts/fixtures/blocos.json'))), fontes: { guardado: 'guardado:' } } : { fetcher: fetcherReal }),
    });
    console.log(`OK  1. assinatura SLH-DSA válida, chave ${r.chave_publica.slice(0, 16)}…`);
    console.log(`OK  2. atestação e chave iguais às que a camada ${r.camada} selou (raiz ${r.raiz.slice(0, 16)}…)`);
    for (const a of r.assinados) console.log(`    ${a.caminho}: ${a.na_camada === 'igual' ? 'igual na camada' : 'na camada só mudou a confirmação; a versão assinada tem o hash escrito na atestação'}`);
    console.log(`OK  3. raiz no bloco ${r.bloco.altura} (cabeçalho com a hora ${new Date(r.bloco.timestamp * 1000).toISOString()}), ${semRede ? 'cabeçalho GUARDADO no repositório, não relido agora' : `lido agora em ${r.bloco.fontes.join(' e ')}`}`);
    console.log('Logo: a atestação já existia quando este bloco foi minado (a hora do cabeçalho é aproximada).');
  } catch (e) {
    console.error(`FALHA  ${e.message}`);
    process.exitCode = 1;
  }
  console.log('Não prova autoria, valor, procura nem receita. A âncora do Bitcoin não é em si pós-quântica, e a assinatura não guarda fundos.');
}
