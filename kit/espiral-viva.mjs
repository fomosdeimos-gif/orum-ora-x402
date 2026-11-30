// Os dados da espiral viva: uma entrada por camada da raiz, lida das próprias camadas (Unum, 30/11/2026: "liga a espiral ao organismo").
// `node kit/espiral-viva.mjs` mostra-os; `--escrever` grava espiral/camadas.json. Sem rede e sem a ORA.
// A cor sai da raiz; só tem cor a camada cujo recibo atesta o bloco. Não é preço, lastro, activo nem promessa.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lerCamadas, estadoDaCamada, cor } from './espiral.mjs';

export const SAIDA = 'espiral/camadas.json';
export const CINZENTO = '#8c8c99';

export function dados(camadas) {
  const linhas = camadas.map(estadoDaCamada).map((e) => JSON.stringify({ n: e.n, raiz: e.raiz, bloco: e.bloco, cor: e.bloco === null ? CINZENTO : cor(e.raiz) }));
  return `{"formato":"orum-espiral-viva/v1",\n"nao_e":"preço, lastro, activo, produto nem promessa; não confere o cabeçalho dos blocos (kit/blocos.mjs)",\n"camadas":[\n${linhas.join(',\n')}\n]}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = dados(lerCamadas((p) => fs.readFileSync(p), (p) => fs.existsSync(p)));
  if (process.argv.includes('--escrever')) { fs.writeFileSync(SAIDA, s); console.log(`${SAIDA} escrito`); }
  else process.stdout.write(s);
}
