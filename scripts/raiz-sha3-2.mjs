// Gera ancora/raiz-sha3-2.json: o segundo hash (SHA3-256) das camadas que ancora/raiz-sha3.json não cobre.
// Não altera nenhuma camada nem o primeiro complemento. Recusa sobrescrever (wx).
// Uso (clone completo, com as referências dos PR): node scripts/raiz-sha3-2.mjs
import fs from 'node:fs';
import { manifestosDeCamadas, lerDoGit } from '../kit/raiz.mjs';
import { sha256, sha3_256, raiz, raizSha3 } from './lib/raiz.mjs';

const ler = lerDoGit('.');
const cobertas = new Set(JSON.parse(fs.readFileSync('ancora/raiz-sha3.json')).camadas.map((k) => k.camada));
const conteudos = {};
const camadas = [];
for (const manifesto of manifestosDeCamadas('.')) {
  const m = JSON.parse(fs.readFileSync(manifesto));
  const camada = m.camada ?? 1;
  if (cobertas.has(camada)) continue;
  const lista = m.ficheiros.map((f) => {
    const bytes = ler(m.commit_base, f.caminho);
    if (sha256(bytes) !== f.sha256) throw new Error(`camada ${camada}: ${f.caminho} não bate com o sha256 do manifesto`);
    conteudos[f.sha256] = sha3_256(bytes);
    return { caminho: f.caminho, sha256: f.sha256, sha3_256: conteudos[f.sha256] };
  });
  if (raiz(lista) !== m.raiz_sha256) throw new Error(`camada ${camada}: a raiz sha256 não bate`);
  camadas.push({ camada, manifesto, commit_base: m.commit_base, raiz_sha256: m.raiz_sha256, raiz_sha3_256: raizSha3(lista), ficheiros: lista.length });
}
const complemento = {
  schema: 'orum-raiz-sha3/v2',
  objecto: 'Segundo hash (SHA3-256) das camadas da raiz dos registos que ancora/raiz-sha3.json não cobre',
  gerado_em_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  algoritmo: 'Por camada: a lista de ficheiros é a do manifesto; o SHA3-256 (FIPS 202) de cada um está em conteudos, pela chave do seu sha256; a raiz é o SHA3-256 do texto "<caminho>\\t<sha3-256 do ficheiro>\\n" por linha, ordenadas por caminho (bytes).',
  prova: 'Regista que, no momento em que foi gerado, estes ficheiros nos commits das camadas tinham estes SHA3-256. Não prova autoria, valor, procura nem receita.',
  limites: [
    'Não retroage: o SHA3-256 só fica provado como existente a partir do bloco que selar este ficheiro. Até lá é um registo no repositório, sem âncora própria.',
    'A âncora OpenTimestamps continua a ser de SHA-256; este é um segundo compromisso sobre os mesmos bytes.',
    'Não protege as assinaturas e não é uma assinatura pós-quântica.'
  ],
  nao_afirma: ['autoria', 'valor', 'procura', 'receita', 'resistência a qualquer ataque futuro'],
  camadas,
  conteudos: Object.fromEntries(Object.keys(conteudos).sort().map((h) => [h, conteudos[h]]))
};
fs.writeFileSync('ancora/raiz-sha3-2.json', JSON.stringify(complemento, null, 1) + '\n', { flag: 'wx' });
console.log(`camadas ${camadas.length} (${camadas[0].camada} a ${camadas.at(-1).camada}), conteúdos distintos ${Object.keys(conteudos).length}`);
