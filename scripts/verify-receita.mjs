// Verifica kit/RECEITA.txt: segue o texto com o SHA-256 do Node, cruza-o com a cápsula, o manifesto e o recibo do ORO, e estraga-o de propósito.
// Se houver python3, corre também kit/receita.py, que não usa nada nosso além do texto. Sem rede. Não confere que o bloco está na cadeia (kit/blocos.mjs).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerRecibo } from './lib/ots.mjs';

const raiz = new URL('../', import.meta.url), ler = (f) => readFileSync(new URL(f, raiz));
const texto = ler('kit/RECEITA.txt').toString('utf8'), capsula = JSON.parse(ler('sensacoes/oro-v1.json')), manifesto = JSON.parse(ler('ancora/oro-v1.json'));
const sha = (b) => createHash('sha256').update(b).digest();

function conferir(t) {
  const linhas = t.split('\n').map((l) => l.trim().split(/\s+/)), um = (n) => { const l = linhas.filter((x) => x.length === 2 && x[0] === n); assert.equal(l.length, 1, n); return Buffer.from(l[0][1], 'hex'); };
  assert.deepEqual(um('ENSAIO'), sha('abc')); assert.equal(um('OBRA').toString('hex'), capsula.integrity.sha256);
  assert.ok(t.includes(`resumo dos ${capsula.integrity.bytes} bytes`));
  let mao = um('OBRA'), passos = 0;
  for (const [op, x, ...resto] of linhas) {
    if (op === 'RESUMO' && x === undefined) mao = sha(mao); else if (op === 'DEPOIS' && /^([0-9a-f]{2})+$/.test(x) && !resto.length) mao = Buffer.concat([mao, Buffer.from(x, 'hex')]);
    else if (op === 'ANTES' && /^([0-9a-f]{2})+$/.test(x) && !resto.length) mao = Buffer.concat([Buffer.from(x, 'hex'), mao]); else continue;
    passos += 1;
  }
  assert.ok(t.includes(`Segue as ${passos} linhas`), 'o texto diz outro número de passos');
  const bloco = um('BLOCO'), b = manifesto.verificacao_bloco.blocos[0];
  assert.equal(bloco.length, 80); assert.deepEqual(bloco.subarray(36, 68), mao, 'o caminho não chega ao bloco');
  assert.ok(lerRecibo(ler(manifesto.recibo)).atestacoes.some((a) => a.altura === b.altura && a.raiz_a_comparar_com_o_bloco === mao.toString('hex')), 'o recibo não diz o mesmo');
  assert.equal(sha(sha(bloco)).reverse().toString('hex'), b.hash); assert.equal(bloco.readUInt32LE(68) * 1000, Date.parse(b.hora_utc));
  assert.ok(t.includes(`bloco ${b.altura} do Bitcoin`) && t.includes('19 de Outubro de 2026, 06:58:28'));
  // a verdade do sustento: o número, o que são os ensaios e a regra não podem cair
  for (const f of ['SUSTENTO_DE_FORA 0 USDC', 'ENSAIOS_NOSSOS 18.882 USDC em 23 pagamentos', 'não são sustento', 'alguém de fora, sem ligação a nós', 'acrescenta uma linha com data e prova, e não apaga esta', 'Não prova quem fez a obra']) assert.ok(t.includes(f), f);
  return passos;
}
const passos = conferir(texto);
const troca = (a, b) => { assert.ok(texto.includes(a), `estrago sem alvo: ${a}`); return texto.replace(a, () => b); };
const fio = [['OBRA 0295', 'OBRA 0296'], ['ENSAIO ba', 'ENSAIO bb'], ['  RESUMO\n', ''], ['  RESUMO\n  ANTES ', '  RESUMO\n  DEPOIS '], ['BLOCO 0040', 'BLOCO 0041'], ['BLOCO 00', 'BLOCO ']].map(([a, b]) => troca(a, b));
const palavras = [['FORA 0 USDC', 'FORA 18.882 USDC'], ['não são sustento', 'são sustento'], ['sem ligação a nós', 'ou nosso'], ['bloco 972115 do', 'bloco 972116 do'], ['06:58:28', '06:58:29'], ['140542', '140543'], ['Não prova quem fez a obra', 'Prova quem fez a obra']].map(([a, b]) => troca(a, b));
for (const t of [...fio, ...palavras]) assert.throws(() => conferir(t));

let python = 'por correr: não há python3 aqui';
if (spawnSync('python3', ['--version']).status === 0) {
  const pasta = mkdtempSync(join(tmpdir(), 'receita-')), corre = (t) => { const f = join(pasta, 'r.txt'); writeFileSync(f, t); return spawnSync('python3', ['-I', fileURLToPath(new URL('kit/receita.py', raiz)), f], { encoding: 'utf8' }); };
  try {
    const r = corre(texto); assert.equal(r.status, 0, r.stdout + r.stderr); assert.ok(r.stdout.includes(`${passos} passos`) && r.stdout.includes(manifesto.verificacao_bloco.blocos[0].hash));
    for (const t of fio) assert.equal(corre(t).status, 1); python = 'passa';
  } finally { rmSync(pasta, { recursive: true }); }
}
console.log(JSON.stringify({ verified: true, passos, estragos_apanhados: fio.length + palavras.length, segundo_leitor_python: python }));
