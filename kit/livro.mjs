// Confere, numa corrida, a cadeia: impressão do livro -> camada da raiz -> recibo OpenTimestamps -> bloco do Bitcoin.
// Uso: node kit/livro.mjs              lê o cabeçalho em duas fontes (precisa de rede)
//      node kit/livro.mjs --sem-rede   usa o cabeçalho guardado em scripts/fixtures/blocos.json
//      node kit/livro.mjs --blocos f   cruza também com o resultado do "sql" da impressão (JSON), para quem lê a base
// Não confere o conteúdo do livro sem a base: a impressão só tem hashes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerRecibo } from '../scripts/lib/ots.mjs';
import { raiz, sha256 } from '../scripts/lib/raiz.mjs';
import { validarImpressao } from '../scripts/lib/livro.mjs';
import { conferirBlocos } from './blocos.mjs';

export const IMPRESSAO = 'livro/impressao-2026-12-14.json';
export const CAMADA = 52;
const inverter = (hex) => Buffer.from(hex, 'hex').reverse().toString('hex');

// ler(caminho) devolve bytes; com `fetcher` o cabeçalho é lido na rede, sem ele vem de `guardados`.
export async function conferirLivro({ ler, fetcher = null, guardados = null, daBase = null }) {
  const bytes = ler(IMPRESSAO);
  const imp = JSON.parse(bytes);
  const erros = validarImpressao(imp);
  if (erros.length) throw new Error(`impressão: ${erros.join('; ')}`);

  const m = JSON.parse(ler(`ancora/raiz-registos-${CAMADA}.json`));
  if (m.camada !== CAMADA) throw new Error('o manifesto é de outra camada');
  const entrada = m.ficheiros.filter((f) => f.caminho === IMPRESSAO);
  if (entrada.length !== 1) throw new Error('a impressão não está na lista da camada');
  if (entrada[0].sha256 !== sha256(bytes)) throw new Error('a impressão não tem os bytes que a camada selou');
  if (raiz(m.ficheiros) !== m.raiz_sha256) throw new Error('a raiz não bate com a lista de ficheiros');

  const reciboBytes = ler(`ancora/raiz-registos-${CAMADA}.ots`);
  const recibo = lerRecibo(reciboBytes);
  if (recibo.digest !== m.raiz_sha256) throw new Error('o recibo não sela a raiz');
  const btc = recibo.atestacoes.filter((a) => a.tipo === 'bitcoin');
  if (!btc.length) throw new Error('o recibo não tem atestação Bitcoin');
  const altura = Math.min(...btc.map((a) => a.altura));
  if (m.estado !== 'confirmado_bitcoin' || m.altura_bitcoin !== altura) throw new Error('a altura do manifesto não é a do recibo');

  let cabecalho;
  if (fetcher) {
    const lidos = await conferirBlocos(reciboBytes, { fetcher });
    const b = lidos.find((x) => x.altura === altura);
    cabecalho = { timestamp: b.timestamp, origem: `lido agora em ${b.fontes.join(' e ')}` };
  } else {
    for (const a of btc) {
      const g = guardados?.[a.altura];
      if (!g) throw new Error(`sem cabeçalho guardado para o bloco ${a.altura}`);
      if (inverter(g.merkle_root) !== a.raiz_a_comparar_com_o_bloco) throw new Error(`a atestação não bate com o cabeçalho do bloco ${a.altura}`);
    }
    cabecalho = { timestamp: guardados[altura].timestamp, origem: 'guardado no repositório, não relido' };
  }
  if (cabecalho.timestamp * 1000 <= Date.parse(imp.lido_em)) throw new Error('o bloco é anterior à leitura da impressão');

  if (daBase) {
    if (daBase.length !== imp.blocos.length) throw new Error(`a base devolve ${daBase.length} blocos, a impressão tem ${imp.blocos.length}`);
    imp.blocos.forEach((b, i) => {
      const x = daBase[i];
      if (Number(x.bloco) !== b.bloco || Number(x.n) !== b.n || x.hash !== b.hash) throw new Error(`bloco ${b.bloco} do livro: a base não coincide`);
    });
  }
  return { raiz: m.raiz_sha256, altura, cabecalho, linhas: imp.linhas, blocos: imp.blocos.length, base: daBase ? 'coincide' : 'não lida' };
}

const fetcherReal = async (url, json = false) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return json ? r.json() : r.text();
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const aqui = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const ler = (f) => fs.readFileSync(path.join(aqui, f));
  const i = process.argv.indexOf('--blocos');
  try {
    const r = await conferirLivro({
      ler,
      fetcher: process.argv.includes('--sem-rede') ? null : fetcherReal,
      guardados: JSON.parse(ler('scripts/fixtures/blocos.json')),
      daBase: i > 0 ? JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8')) : null,
    });
    console.log(`OK  impressão do livro (${r.linhas} linhas, ${r.blocos} blocos) na camada ${CAMADA}, raiz ${r.raiz.slice(0, 16)}…`);
    console.log(`OK  bloco ${r.altura} (${new Date(r.cabecalho.timestamp * 1000).toISOString()}), cabeçalho ${r.cabecalho.origem}`);
    console.log(`Base de dados: ${r.base}.`);
    console.log('Prova só que a impressão existia antes do bloco. Não prova autoria, valor, procura nem receita.');
  } catch (e) {
    console.error(`FALHA  ${e.message}`);
    process.exit(1);
  }
}
