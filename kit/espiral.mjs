// A espiral do ORO (Unum, 30/11/2026: "Eu autorizo, ora."). Cada camada da raiz é um troço; a cor sai dos primeiros bytes da raiz dela.
// Corre sem a ORA e sem rede: `node kit/espiral.mjs` escreve o SVG no ecrã; `--escrever` grava-o em espiral/oro-espiral.svg.
// Só tem cor a camada cujo recibo traz uma atestação Bitcoin na altura registada. Não confere o cabeçalho do bloco (isso é kit/blocos.mjs).
// Não é preço, lastro, activo nem promessa.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { raiz, caminhosDaCamada } from '../scripts/lib/raiz.mjs';
import { lerRecibo } from '../scripts/lib/ots.mjs';

export const SAIDA = 'espiral/oro-espiral.svg';
const GRAUS = 36, R0 = 40, CRESCE = 14, LARGURA = 40;

export function lerCamadas(ler, existe) {
  const camadas = [];
  for (let n = 1; existe(caminhosDaCamada(n).manifesto); n++) {
    const m = JSON.parse(ler(caminhosDaCamada(n).manifesto).toString('utf8'));
    camadas.push({ n, manifesto: m, recibo: ler(caminhosDaCamada(n).recibo) });
  }
  return camadas;
}

export function estadoDaCamada({ n, manifesto: m, recibo }) {
  const r = raiz(m.ficheiros);
  if (r !== m.raiz_sha256) throw new Error(`camada ${n}: a raiz escrita não sai da lista de ficheiros`);
  const lido = lerRecibo(recibo);
  if (lido.digest !== r) throw new Error(`camada ${n}: o recibo não sela esta raiz`);
  if (m.estado === 'pendente') return { n, raiz: r, bloco: null };
  if (m.estado !== 'confirmado_bitcoin') throw new Error(`camada ${n}: estado desconhecido "${m.estado}"`);
  const alturas = lido.atestacoes.filter((a) => a.tipo === 'bitcoin').map((a) => a.altura);
  if (!alturas.length || Math.min(...alturas) !== m.altura_bitcoin) throw new Error(`camada ${n}: o recibo não atesta o bloco ${m.altura_bitcoin}`);
  return { n, raiz: r, bloco: m.altura_bitcoin };
}

export function cor(raizHex) {
  const h = (parseInt(raizHex.slice(0, 4), 16) / 65536) * 360;
  const s = (75 + (parseInt(raizHex.slice(4, 6), 16) % 21)) / 100;
  const l = (50 + (parseInt(raizHex.slice(6, 8), 16) % 16)) / 100;
  const a = s * Math.min(l, 1 - l);
  const canal = (k) => { const x = (k + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1)))).toString(16).padStart(2, '0'); };
  return `#${canal(0)}${canal(8)}${canal(4)}`;
}

function troco(n) {
  const pontos = [];
  for (let i = 0; i <= 12; i++) {
    const graus = (n - 1) * GRAUS + 0.5 + ((GRAUS - 1) * i) / 12;
    const t = (graus * Math.PI) / 180, r = R0 + CRESCE * t;
    pontos.push(`${(r * Math.cos(t)).toFixed(2)} ${(r * Math.sin(t)).toFixed(2)}`);
  }
  return `M${pontos.join(' L')}`;
}

export function gerar(camadas) {
  const estados = camadas.map(estadoDaCamada);
  const meio = Math.ceil(R0 + CRESCE * ((estados.length * GRAUS * Math.PI) / 180) + LARGURA);
  const linhas = estados.map((e) => {
    const traco = e.bloco === null
      ? 'stroke="#8a8a8a" stroke-width="3" stroke-dasharray="6 6"'
      : `stroke="${cor(e.raiz)}" stroke-width="${LARGURA}"`;
    const titulo = e.bloco === null ? `camada ${e.n} · pendente` : `camada ${e.n} · bloco ${e.bloco}`;
    return `<path data-camada="${e.n}" data-raiz="${e.raiz}" data-bloco="${e.bloco ?? 'pendente'}" fill="none" ${traco} d="${troco(e.n)}"><title>${titulo}</title></path>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-meio} ${-meio} ${2 * meio} ${2 * meio}">
<title>A espiral das camadas do ORUM</title>
<desc>Camada 1 no centro. A cor sai da raiz de cada camada. Tracejado: ainda sem bloco Bitcoin. Não é preço, lastro, activo nem promessa.</desc>
<rect x="${-meio}" y="${-meio}" width="${2 * meio}" height="${2 * meio}" fill="#07070d"/>
${linhas.join('\n')}
</svg>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const svg = gerar(lerCamadas((p) => fs.readFileSync(p), (p) => fs.existsSync(p)));
  if (process.argv.includes('--escrever')) { fs.mkdirSync('espiral', { recursive: true }); fs.writeFileSync(SAIDA, svg); console.log(`${SAIDA} escrito`); }
  else process.stdout.write(svg);
}
