import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { verificarRaiz, manifestosDeCamadas } from '../kit/raiz.mjs';
import { lerRecibo } from './lib/ots.mjs';
import { exigirCommits } from './lib/commits-ancorados.mjs';
import { nomeCamada, caminhosDaCamada, ficheirosDaCamada, escolherCaminhos, FICHEIROS, FICHEIROS_DA_CAMADA_4_EM_DIANTE, FICHEIROS_DA_CAMADA_5_EM_DIANTE, FICHEIROS_DA_CAMADA_6_EM_DIANTE, FICHEIROS_DA_CAMADA_7_EM_DIANTE, FICHEIROS_DA_CAMADA_8_EM_DIANTE, FICHEIROS_DA_CAMADA_9_EM_DIANTE, FICHEIROS_DA_CAMADA_10_EM_DIANTE, FICHEIROS_DA_CAMADA_11_EM_DIANTE, FICHEIROS_DA_CAMADA_12_EM_DIANTE, FICHEIROS_DA_CAMADA_13_EM_DIANTE, FICHEIROS_DA_CAMADA_14_EM_DIANTE, FICHEIROS_DA_CAMADA_15_EM_DIANTE, FICHEIROS_DA_CAMADA_16_EM_DIANTE, FICHEIROS_DA_CAMADA_17_EM_DIANTE, FICHEIROS_DA_CAMADA_18_EM_DIANTE, FICHEIROS_DA_CAMADA_19_EM_DIANTE, FICHEIROS_DA_CAMADA_20_EM_DIANTE, FICHEIROS_DA_CAMADA_23_EM_DIANTE, FICHEIROS_DA_CAMADA_24_EM_DIANTE, FICHEIROS_DA_CAMADA_26_EM_DIANTE, FICHEIROS_DA_CAMADA_27_EM_DIANTE, FICHEIROS_DA_CAMADA_28_EM_DIANTE, FICHEIROS_DA_CAMADA_29_EM_DIANTE, FICHEIROS_DA_CAMADA_30_EM_DIANTE, FICHEIROS_DA_CAMADA_31_EM_DIANTE, FICHEIROS_DA_CAMADA_33_EM_DIANTE, FICHEIROS_DA_CAMADA_34_EM_DIANTE, FICHEIROS_DA_CAMADA_38_EM_DIANTE, FICHEIROS_DA_CAMADA_39_EM_DIANTE, FICHEIROS_DA_CAMADA_41_EM_DIANTE, FICHEIROS_DA_CAMADA_43_EM_DIANTE, FICHEIROS_DA_CAMADA_46_EM_DIANTE, FICHEIROS_DA_CAMADA_47_EM_DIANTE, FICHEIROS_DA_CAMADA_48_EM_DIANTE, FICHEIROS_DA_CAMADA_49_EM_DIANTE, FICHEIROS_DA_CAMADA_50_EM_DIANTE, FICHEIROS_DA_CAMADA_51_EM_DIANTE, FICHEIROS_DA_CAMADA_52_EM_DIANTE, FICHEIROS_DA_CAMADA_53_EM_DIANTE } from './lib/raiz.mjs';

// `git cat-file --batch` responde «<id> blob <tamanho>», os bytes e uma mudança de linha; o que não existe responde «missing» e fica por ler.
function lerDoCommit(commit, caminhos) {
  const saida = execFileSync('git', ['cat-file', '--batch'], { input: caminhos.map((c) => `${commit}:${c}\n`).join(''), maxBuffer: 512 * 1024 * 1024 });
  const lidos = new Map();
  let i = 0;
  for (const caminho of caminhos) {
    const fim = saida.indexOf(10, i), cabeca = saida.toString('utf8', i, fim);
    i = fim + 1;
    const m = /^[0-9a-f]{40,64} blob (\d+)$/.exec(cabeca);
    if (!m) { assert.match(cabeca, / missing$/); continue; }
    lidos.set(caminho, saida.subarray(i, i + Number(m[1])));
    i += Number(m[1]) + 1;
  }
  assert.equal(i, saida.length, 'a resposta do git tem de se ler até ao fim');
  return lidos;
}

function verificarCamada(caminhoManifesto) {
  const manifestoBytes = fs.readFileSync(caminhoManifesto);
  const manifesto = JSON.parse(manifestoBytes);
  const reciboBytes = fs.readFileSync(manifesto.recibo);
  // Os ficheiros da camada lêem-se do commit num só pedido ao git; os estragos voltam a conferir uma cópia dos mesmos bytes.
  const lidos = lerDoCommit(manifesto.commit_base, manifesto.ficheiros.map((f) => f.caminho));
  const ler = (p) => { if (!lidos.has(p)) throw new Error(`em falta no commit: ${p}`); return Buffer.from(lidos.get(p)); };

  const ok = verificarRaiz({ ler, manifestoBytes, reciboBytes });
  assert.match(ok.estado, /^(pendente|confirmado no bloco)/);
  assert.equal(lerRecibo(reciboBytes).digest, manifesto.raiz_sha256);
  console.log(`Camada ${manifesto.camada ?? 1}: raiz ${ok.raiz.slice(0, 12)}… (${ok.estado}) de ${ok.ficheiros} ficheiros do commit ${manifesto.commit_base.slice(0, 7)}`);

  const rejeita = (nome, fn) => assert.throws(fn, undefined, `estrago não apanhado: ${nome}`);
  const com = (mut) => { const m = JSON.parse(manifestoBytes); mut(m); return Buffer.from(JSON.stringify(m)); };
  const mutRecibo = (i) => { const b = Buffer.from(reciboBytes); b[i] ^= 1; return b; };

  rejeita('ficheiro alterado', () => verificarRaiz({ ler: (p) => (p === 'CLAUDE.md' ? Buffer.from('mentira') : ler(p)), manifestoBytes, reciboBytes }));
  rejeita('ficheiro em falta', () => verificarRaiz({ ler: (p) => { if (p === 'kit/verificar.mjs') throw new Error('em falta'); return ler(p); }, manifestoBytes, reciboBytes }));
  rejeita('hash de um ficheiro mudado no manifesto', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.ficheiros[0].sha256 = '0'.repeat(64); }), reciboBytes }));
  rejeita('raiz do manifesto alterada', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.raiz_sha256 = '1'.repeat(64); }), reciboBytes }));
  rejeita('ficheiro retirado da lista', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.ficheiros = m.ficheiros.slice(1); }), reciboBytes }));
  rejeita('byte do hash no recibo mudado', () => verificarRaiz({ ler, manifestoBytes, reciboBytes: mutRecibo(40) }));
  rejeita('recibo truncado', () => verificarRaiz({ ler, manifestoBytes, reciboBytes: reciboBytes.subarray(0, 200) }));
  rejeita('manifesto diz confirmado sem Bitcoin', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.estado = 'confirmado_bitcoin'; m.altura_bitcoin = 900000; }), reciboBytes }));
  if (/^confirmado/.test(ok.estado)) rejeita('manifesto pendente com o recibo já confirmado', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.estado = 'pendente'; m.altura_bitcoin = null; }), reciboBytes }));
  rejeita('manifesto perdeu a fronteira "não prova"', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.prova = 'Prova valor.'; }), reciboBytes }));
  rejeita('schema desconhecido', () => verificarRaiz({ ler, manifestoBytes: com((m) => { m.schema = 'outro'; }), reciboBytes }));
  return /^confirmado/.test(ok.estado) ? 11 : 10;

}

const camadas = manifestosDeCamadas('.');
assert.ok(camadas.length >= 1 && camadas[0] === 'ancora/raiz-registos.json', 'falta a camada 1');
exigirCommits(camadas.map((c) => JSON.parse(fs.readFileSync(c)).commit_base));
assert.throws(() => exigirCommits(['a', 'b'], (c) => c === 'a'), /por conferir.*origin b$/, 'um commit em falta tem de ser dito');
let estragos = 0;
for (const c of camadas) estragos += verificarCamada(c);
console.log(`Estragos propositados apanhados: ${estragos} (em ${camadas.length} camada(s)).`);

// Regras de sedimentação: camadas que se acrescentam e não se reescrevem.
assert.equal(nomeCamada(1), 'ancora/raiz-registos');
assert.equal(nomeCamada(2), 'ancora/raiz-registos-2');
assert.throws(() => nomeCamada(0), /camada inválida/);
assert.deepEqual(ficheirosDaCamada(1), FICHEIROS, 'a lista da camada 1 não pode mudar');
const f2 = ficheirosDaCamada(2);
for (const x of ['ancora/raiz-registos.json', 'ancora/raiz-registos.ots', 'ancora/arquivos-wayback.json', 'kit/blocos.mjs', ...FICHEIROS]) assert.ok(f2.includes(x), `a camada 2 devia selar ${x}`);
const f3 = ficheirosDaCamada(3);
assert.ok(f3.includes('ancora/raiz-registos-2.json') && f3.includes('ancora/raiz-registos-2.ots') && f3.includes('ancora/raiz-registos.json'), 'a camada 3 sela as anteriores');
assert.equal(new Set(f3).size, f3.length, 'caminho repetido');
const f4 = ficheirosDaCamada(4);
assert.ok(f4.includes('ancora/raiz-registos-3.json') && f4.includes('ancora/raiz-registos-3.ots'), 'a camada 4 sela a 3');
for (const x of FICHEIROS_DA_CAMADA_4_EM_DIANTE) { assert.ok(f4.includes(x), `a camada 4 devia selar ${x}`); assert.ok(!f3.includes(x), `a camada 3 não pode mudar: ${x}`); }
assert.equal(new Set(f4).size, f4.length, 'caminho repetido na camada 4');
const f5 = ficheirosDaCamada(5);
assert.ok(f5.includes('ancora/raiz-registos-4.json') && f5.includes('ancora/raiz-registos-4.ots'), 'a camada 5 sela a 4');
for (const x of FICHEIROS_DA_CAMADA_5_EM_DIANTE) { assert.ok(f5.includes(x), `a camada 5 devia selar ${x}`); assert.ok(!f4.includes(x), `a camada 4 não pode mudar: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_4_EM_DIANTE) assert.ok(f5.includes(x), `a camada 5 tem de continuar a selar ${x}`);
assert.equal(new Set(f5).size, f5.length, 'caminho repetido na camada 5');
for (const x of FICHEIROS_DA_CAMADA_5_EM_DIANTE) assert.ok(fs.existsSync(x), `o ficheiro da camada 5 tem de existir: ${x}`);
const f6 = ficheirosDaCamada(6);
assert.ok(f6.includes('ancora/raiz-registos-5.json') && f6.includes('ancora/raiz-registos-5.ots'), 'a camada 6 sela a 5');
for (const x of FICHEIROS_DA_CAMADA_6_EM_DIANTE) { assert.ok(f6.includes(x), `a camada 6 devia selar ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 6 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_5_EM_DIANTE) assert.ok(f6.includes(x), `a camada 6 tem de continuar a selar ${x}`);
assert.equal(new Set(f6).size, f6.length, 'caminho repetido na camada 6');
const f7 = ficheirosDaCamada(7);
assert.ok(f7.includes('ancora/raiz-registos-6.json') && f7.includes('ancora/raiz-registos-6.ots'), 'a camada 7 sela a 6');
for (const x of FICHEIROS_DA_CAMADA_7_EM_DIANTE) { assert.ok(f7.includes(x), `a camada 7 devia selar ${x}`); assert.ok(!f6.includes(x), `a camada 6 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 7 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_6_EM_DIANTE) assert.ok(f7.includes(x), `a camada 7 tem de continuar a selar ${x}`);
assert.equal(new Set(f7).size, f7.length, 'caminho repetido na camada 7');
const f8 = ficheirosDaCamada(8);
assert.ok(f8.includes('ancora/raiz-registos-7.json') && f8.includes('ancora/raiz-registos-7.ots'), 'a camada 8 sela a 7');
for (const x of FICHEIROS_DA_CAMADA_8_EM_DIANTE) { assert.ok(f8.includes(x), `a camada 8 devia selar ${x}`); assert.ok(!f7.includes(x), `a camada 7 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 8 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_7_EM_DIANTE) assert.ok(f8.includes(x), `a camada 8 tem de continuar a selar ${x}`);
assert.equal(new Set(f8).size, f8.length, 'caminho repetido na camada 8');
const f9 = ficheirosDaCamada(9);
assert.ok(f9.includes('ancora/raiz-registos-8.json') && f9.includes('ancora/raiz-registos-8.ots'), 'a camada 9 sela a 8');
for (const x of FICHEIROS_DA_CAMADA_9_EM_DIANTE) { assert.ok(f9.includes(x), `a camada 9 devia selar ${x}`); assert.ok(!f8.includes(x), `a camada 8 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 9 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_8_EM_DIANTE) assert.ok(f9.includes(x), `a camada 9 tem de continuar a selar ${x}`);
assert.equal(new Set(f9).size, f9.length, 'caminho repetido na camada 9');
const f10 = ficheirosDaCamada(10);
assert.ok(f10.includes('ancora/raiz-registos-9.json') && f10.includes('ancora/raiz-registos-9.ots'), 'a camada 10 sela a 9');
for (const x of FICHEIROS_DA_CAMADA_10_EM_DIANTE) { assert.ok(f10.includes(x), `a camada 10 devia selar ${x}`); assert.ok(!f9.includes(x), `a camada 9 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 10 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_9_EM_DIANTE) assert.ok(f10.includes(x), `a camada 10 tem de continuar a selar ${x}`);
assert.equal(new Set(f10).size, f10.length, 'caminho repetido na camada 10');
const f11 = ficheirosDaCamada(11);
assert.ok(f11.includes('ancora/raiz-registos-10.json') && f11.includes('ancora/raiz-registos-10.ots'), 'a camada 11 sela a 10');
for (const x of FICHEIROS_DA_CAMADA_11_EM_DIANTE) { assert.ok(f11.includes(x), `a camada 11 devia selar ${x}`); assert.ok(!f10.includes(x), `a camada 10 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 11 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_10_EM_DIANTE) assert.ok(f11.includes(x), `a camada 11 tem de continuar a selar ${x}`);
assert.equal(new Set(f11).size, f11.length, 'caminho repetido na camada 11');
const f12 = ficheirosDaCamada(12);
assert.ok(f12.includes('ancora/raiz-registos-11.json') && f12.includes('ancora/raiz-registos-11.ots'), 'a camada 12 sela a 11');
for (const x of FICHEIROS_DA_CAMADA_12_EM_DIANTE) { assert.ok(f12.includes(x), `a camada 12 devia selar ${x}`); assert.ok(!f11.includes(x), `a camada 11 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 12 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_11_EM_DIANTE) assert.ok(f12.includes(x), `a camada 12 tem de continuar a selar ${x}`);
assert.equal(new Set(f12).size, f12.length, 'caminho repetido na camada 12');
const f13 = ficheirosDaCamada(13);
assert.ok(f13.includes('ancora/raiz-registos-12.json') && f13.includes('ancora/raiz-registos-12.ots'), 'a camada 13 sela a 12');
for (const x of FICHEIROS_DA_CAMADA_13_EM_DIANTE) { assert.ok(f13.includes(x), `a camada 13 devia selar ${x}`); assert.ok(!f12.includes(x), `a camada 12 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 13 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_12_EM_DIANTE) assert.ok(f13.includes(x), `a camada 13 tem de continuar a selar ${x}`);
assert.equal(new Set(f13).size, f13.length, 'caminho repetido na camada 13');
const f14 = ficheirosDaCamada(14);
assert.ok(f14.includes('ancora/raiz-registos-13.json') && f14.includes('ancora/raiz-registos-13.ots'), 'a camada 14 sela a 13');
for (const x of FICHEIROS_DA_CAMADA_14_EM_DIANTE) { assert.ok(f14.includes(x), `a camada 14 devia selar ${x}`); assert.ok(!f13.includes(x), `a camada 13 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 14 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_13_EM_DIANTE) assert.ok(f14.includes(x), `a camada 14 tem de continuar a selar ${x}`);
assert.equal(new Set(f14).size, f14.length, 'caminho repetido na camada 14');
const f15 = ficheirosDaCamada(15);
assert.ok(f15.includes('ancora/raiz-registos-14.json') && f15.includes('ancora/raiz-registos-14.ots'), 'a camada 15 sela a 14');
for (const x of FICHEIROS_DA_CAMADA_15_EM_DIANTE) { assert.ok(f15.includes(x), `a camada 15 devia selar ${x}`); assert.ok(!f14.includes(x), `a camada 14 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 15 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_14_EM_DIANTE) assert.ok(f15.includes(x), `a camada 15 tem de continuar a selar ${x}`);
assert.equal(new Set(f15).size, f15.length, 'caminho repetido na camada 15');
const f16 = ficheirosDaCamada(16);
assert.ok(f16.includes('ancora/raiz-registos-15.json') && f16.includes('ancora/raiz-registos-15.ots'), 'a camada 16 sela a 15');
for (const x of FICHEIROS_DA_CAMADA_16_EM_DIANTE) { assert.ok(f16.includes(x), `a camada 16 devia selar ${x}`); assert.ok(!f15.includes(x), `a camada 15 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 16 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_15_EM_DIANTE) assert.ok(f16.includes(x), `a camada 16 tem de continuar a selar ${x}`);
assert.equal(new Set(f16).size, f16.length, 'caminho repetido na camada 16');
const f17 = ficheirosDaCamada(17);
assert.ok(f17.includes('ancora/raiz-registos-16.json') && f17.includes('ancora/raiz-registos-16.ots'), 'a camada 17 sela a 16');
for (const x of FICHEIROS_DA_CAMADA_17_EM_DIANTE) { assert.ok(f17.includes(x), `a camada 17 devia selar ${x}`); assert.ok(!f16.includes(x), `a camada 16 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 17 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_16_EM_DIANTE) assert.ok(f17.includes(x), `a camada 17 tem de continuar a selar ${x}`);
assert.equal(new Set(f17).size, f17.length, 'caminho repetido na camada 17');
const f18 = ficheirosDaCamada(18);
assert.ok(f18.includes('ancora/raiz-registos-17.json') && f18.includes('ancora/raiz-registos-17.ots'), 'a camada 18 sela a 17');
for (const x of FICHEIROS_DA_CAMADA_18_EM_DIANTE) { assert.ok(f18.includes(x), `a camada 18 devia selar ${x}`); assert.ok(!f17.includes(x), `a camada 17 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 18 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_17_EM_DIANTE) assert.ok(f18.includes(x), `a camada 18 tem de continuar a selar ${x}`);
assert.equal(new Set(f18).size, f18.length, 'caminho repetido na camada 18');
const f19 = ficheirosDaCamada(19);
assert.ok(f19.includes('ancora/raiz-registos-18.json') && f19.includes('ancora/raiz-registos-18.ots'), 'a camada 19 sela a 18');
for (const x of FICHEIROS_DA_CAMADA_19_EM_DIANTE) { assert.ok(f19.includes(x), `a camada 19 devia selar ${x}`); assert.ok(!f18.includes(x), `a camada 18 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 19 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_18_EM_DIANTE) assert.ok(f19.includes(x), `a camada 19 tem de continuar a selar ${x}`);
assert.equal(new Set(f19).size, f19.length, 'caminho repetido na camada 19');
const f20 = ficheirosDaCamada(20);
assert.ok(f20.includes('ancora/raiz-registos-19.json') && f20.includes('ancora/raiz-registos-19.ots'), 'a camada 20 sela a 19');
for (const x of FICHEIROS_DA_CAMADA_20_EM_DIANTE) { assert.ok(f20.includes(x), `a camada 20 devia selar ${x}`); assert.ok(!f19.includes(x), `a camada 19 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 20 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_19_EM_DIANTE) assert.ok(f20.includes(x), `a camada 20 tem de continuar a selar ${x}`);
assert.equal(new Set(f20).size, f20.length, 'caminho repetido na camada 20');
const f21 = ficheirosDaCamada(21);
assert.ok(f21.includes('ancora/raiz-registos-20.json') && f21.includes('ancora/raiz-registos-20.ots'), 'a camada 21 sela a 20');
for (const x of FICHEIROS_DA_CAMADA_20_EM_DIANTE) assert.ok(f21.includes(x), `a camada 21 tem de continuar a selar ${x}`);
assert.equal(new Set(f21).size, f21.length, 'caminho repetido na camada 21');
const f22 = ficheirosDaCamada(22);
assert.ok(f22.includes('ancora/raiz-registos-21.json') && f22.includes('ancora/raiz-registos-21.ots'), 'a camada 22 sela a 21');
for (const x of FICHEIROS_DA_CAMADA_20_EM_DIANTE) assert.ok(f22.includes(x), `a camada 22 tem de continuar a selar ${x}`);
assert.equal(new Set(f22).size, f22.length, 'caminho repetido na camada 22');
const f23 = ficheirosDaCamada(23);
assert.ok(f23.includes('ancora/raiz-registos-22.json') && f23.includes('ancora/raiz-registos-22.ots'), 'a camada 23 sela a 22');
for (const x of FICHEIROS_DA_CAMADA_23_EM_DIANTE) { assert.ok(f23.includes(x), `a camada 23 devia selar ${x}`); assert.ok(!f22.includes(x), `a camada 22 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 23 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_20_EM_DIANTE) assert.ok(f23.includes(x), `a camada 23 tem de continuar a selar ${x}`);
assert.equal(new Set(f23).size, f23.length, 'caminho repetido na camada 23');
const f24 = ficheirosDaCamada(24);
assert.ok(f24.includes('ancora/raiz-registos-23.json') && f24.includes('ancora/raiz-registos-23.ots'), 'a camada 24 sela a 23');
for (const x of FICHEIROS_DA_CAMADA_24_EM_DIANTE) { assert.ok(f24.includes(x), `a camada 24 devia selar ${x}`); assert.ok(!f23.includes(x), `a camada 23 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 24 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_23_EM_DIANTE) assert.ok(f24.includes(x), `a camada 24 tem de continuar a selar ${x}`);
assert.equal(new Set(f24).size, f24.length, 'caminho repetido na camada 24');
const f25 = ficheirosDaCamada(25);
assert.ok(f25.includes('ancora/raiz-registos-24.json') && f25.includes('ancora/raiz-registos-24.ots'), 'a camada 25 sela a 24');
for (const x of FICHEIROS_DA_CAMADA_24_EM_DIANTE) assert.ok(f25.includes(x), `a camada 25 tem de continuar a selar ${x}`);
assert.equal(new Set(f25).size, f25.length, 'caminho repetido na camada 25');
const f26 = ficheirosDaCamada(26);
assert.ok(f26.includes('ancora/raiz-registos-25.json') && f26.includes('ancora/raiz-registos-25.ots'), 'a camada 26 sela a 25');
for (const x of FICHEIROS_DA_CAMADA_26_EM_DIANTE) { assert.ok(f26.includes(x), `a camada 26 devia selar ${x}`); assert.ok(!f25.includes(x), `a camada 25 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 26 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_24_EM_DIANTE) assert.ok(f26.includes(x), `a camada 26 tem de continuar a selar ${x}`);
assert.equal(new Set(f26).size, f26.length, 'caminho repetido na camada 26');
const f27 = ficheirosDaCamada(27);
assert.ok(f27.includes('ancora/raiz-registos-26.json') && f27.includes('ancora/raiz-registos-26.ots'), 'a camada 27 sela a 26');
for (const x of FICHEIROS_DA_CAMADA_27_EM_DIANTE) { assert.ok(f27.includes(x), `a camada 27 devia selar ${x}`); assert.ok(!f26.includes(x), `a camada 26 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 27 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_26_EM_DIANTE) assert.ok(f27.includes(x), `a camada 27 tem de continuar a selar ${x}`);
assert.equal(new Set(f27).size, f27.length, 'caminho repetido na camada 27');
const f28 = ficheirosDaCamada(28);
assert.ok(f28.includes('ancora/raiz-registos-27.json') && f28.includes('ancora/raiz-registos-27.ots'), 'a camada 28 sela a 27');
for (const x of FICHEIROS_DA_CAMADA_28_EM_DIANTE) { assert.ok(f28.includes(x), `a camada 28 devia selar ${x}`); assert.ok(!f27.includes(x), `a camada 27 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 28 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_27_EM_DIANTE) assert.ok(f28.includes(x), `a camada 28 tem de continuar a selar ${x}`);
assert.equal(new Set(f28).size, f28.length, 'caminho repetido na camada 28');
const f29 = ficheirosDaCamada(29);
assert.ok(f29.includes('ancora/raiz-registos-28.json') && f29.includes('ancora/raiz-registos-28.ots'), 'a camada 29 sela a 28');
for (const x of FICHEIROS_DA_CAMADA_29_EM_DIANTE) { assert.ok(f29.includes(x), `a camada 29 devia selar ${x}`); assert.ok(!f28.includes(x), `a camada 28 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 29 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_28_EM_DIANTE) assert.ok(f29.includes(x), `a camada 29 tem de continuar a selar ${x}`);
assert.equal(new Set(f29).size, f29.length, 'caminho repetido na camada 29');
const f30 = ficheirosDaCamada(30);
assert.ok(f30.includes('ancora/raiz-registos-29.json') && f30.includes('ancora/raiz-registos-29.ots'), 'a camada 30 sela a 29');
for (const x of FICHEIROS_DA_CAMADA_30_EM_DIANTE) { assert.ok(f30.includes(x), `a camada 30 devia selar ${x}`); assert.ok(!f29.includes(x), `a camada 29 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 30 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_29_EM_DIANTE) assert.ok(f30.includes(x), `a camada 30 tem de continuar a selar ${x}`);
assert.equal(new Set(f30).size, f30.length, 'caminho repetido na camada 30');
const f31 = ficheirosDaCamada(31);
assert.ok(f31.includes('ancora/raiz-registos-30.json') && f31.includes('ancora/raiz-registos-30.ots'), 'a camada 31 sela a 30');
for (const x of FICHEIROS_DA_CAMADA_31_EM_DIANTE) { assert.ok(f31.includes(x), `a camada 31 devia selar ${x}`); assert.ok(!f30.includes(x), `a camada 30 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 31 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_30_EM_DIANTE) assert.ok(f31.includes(x), `a camada 31 tem de continuar a selar ${x}`);
assert.equal(new Set(f31).size, f31.length, 'caminho repetido na camada 31');
const f32 = ficheirosDaCamada(32);
assert.ok(f32.includes('ancora/raiz-registos-31.json') && f32.includes('ancora/raiz-registos-31.ots'), 'a camada 32 sela a 31');
for (const x of FICHEIROS_DA_CAMADA_31_EM_DIANTE) assert.ok(f32.includes(x), `a camada 32 tem de continuar a selar ${x}`);
assert.equal(new Set(f32).size, f32.length, 'caminho repetido na camada 32');
const f33 = ficheirosDaCamada(33);
assert.ok(f33.includes('ancora/raiz-registos-32.json') && f33.includes('ancora/raiz-registos-32.ots'), 'a camada 33 sela a 32');
for (const x of FICHEIROS_DA_CAMADA_33_EM_DIANTE) { assert.ok(f33.includes(x), `a camada 33 devia selar ${x}`); assert.ok(!f32.includes(x), `a camada 32 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 33 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_31_EM_DIANTE) assert.ok(f33.includes(x), `a camada 33 tem de continuar a selar ${x}`);
assert.equal(new Set(f33).size, f33.length, 'caminho repetido na camada 33');
const f34 = ficheirosDaCamada(34);
assert.ok(f34.includes('ancora/raiz-registos-33.json') && f34.includes('ancora/raiz-registos-33.ots'), 'a camada 34 sela a 33');
for (const x of FICHEIROS_DA_CAMADA_34_EM_DIANTE) { assert.ok(f34.includes(x), `a camada 34 devia selar ${x}`); assert.ok(!f33.includes(x), `a camada 33 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 34 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_33_EM_DIANTE) assert.ok(f34.includes(x), `a camada 34 tem de continuar a selar ${x}`);
assert.equal(new Set(f34).size, f34.length, 'caminho repetido na camada 34');
const f38 = ficheirosDaCamada(38);
assert.ok(f38.includes('ancora/raiz-registos-37.json') && f38.includes('ancora/raiz-registos-37.ots'), 'a camada 38 sela a 37');
for (const x of FICHEIROS_DA_CAMADA_38_EM_DIANTE) { assert.ok(f38.includes(x), `a camada 38 devia selar ${x}`); assert.ok(!ficheirosDaCamada(37).includes(x), `a camada 37 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 38 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_34_EM_DIANTE) assert.ok(f38.includes(x), `a camada 38 tem de continuar a selar ${x}`);
for (const x of ['index.html', 'verdelaranja.css']) assert.ok(f38.includes(x), `a camada 38 tem de selar a casa: ${x}`);
assert.equal(new Set(f38).size, f38.length, 'caminho repetido na camada 38');
const f39 = ficheirosDaCamada(39);
assert.ok(f39.includes('ancora/raiz-registos-38.json') && f39.includes('ancora/raiz-registos-38.ots'), 'a camada 39 sela a 38');
for (const x of FICHEIROS_DA_CAMADA_39_EM_DIANTE) { assert.ok(f39.includes(x), `a camada 39 devia selar ${x}`); assert.ok(!ficheirosDaCamada(38).includes(x), `a camada 38 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 39 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_38_EM_DIANTE) assert.ok(f39.includes(x), `a camada 39 tem de continuar a selar ${x}`);
assert.equal(new Set(f39).size, f39.length, 'caminho repetido na camada 39');
const f40 = ficheirosDaCamada(40);
assert.ok(f40.includes('ancora/raiz-registos-39.json') && f40.includes('ancora/raiz-registos-39.ots'), 'a camada 40 sela a 39');
const f41 = ficheirosDaCamada(41);
assert.ok(f41.includes('ancora/raiz-registos-40.json') && f41.includes('ancora/raiz-registos-40.ots'), 'a camada 41 sela a 40');
for (const x of FICHEIROS_DA_CAMADA_41_EM_DIANTE) { assert.ok(f41.includes(x), `a camada 41 devia selar ${x}`); assert.ok(!f40.includes(x), `a camada 40 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 41 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_39_EM_DIANTE) assert.ok(f41.includes(x), `a camada 41 tem de continuar a selar ${x}`);
assert.equal(new Set(f41).size, f41.length, 'caminho repetido na camada 41');
const f42 = ficheirosDaCamada(42);
const f43 = ficheirosDaCamada(43);
assert.ok(f43.includes('ancora/raiz-registos-42.json') && f43.includes('ancora/raiz-registos-42.ots'), 'a camada 43 sela a 42');
for (const x of FICHEIROS_DA_CAMADA_43_EM_DIANTE) { assert.ok(f43.includes(x), `a camada 43 devia selar ${x}`); assert.ok(!f42.includes(x), `a camada 42 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 43 tem de existir: ${x}`); }
for (const x of FICHEIROS_DA_CAMADA_41_EM_DIANTE) assert.ok(f43.includes(x), `a camada 43 tem de continuar a selar ${x}`);
for (const x of ['index.html', 'verdelaranja.js', 'scripts/verify-casa.mjs', 'package.json', 'CLAUDE.md']) assert.ok(f43.includes(x), `a camada 43 tem de selar o que mudou na casa: ${x}`);
assert.ok(!f43.some((x) => x.startsWith('observacao/')), 'a camada 43 não sela o registo de observações (ficou por selar, sem palavra)');
assert.equal(new Set(f43).size, f43.length, 'caminho repetido na camada 43');
const f44 = ficheirosDaCamada(44);
assert.ok(f44.includes('ancora/raiz-registos-43.json') && f44.includes('ancora/raiz-registos-43.ots'), 'a camada 44 sela a 43');
for (const x of FICHEIROS_DA_CAMADA_43_EM_DIANTE) assert.ok(f44.includes(x), `a camada 44 tem de continuar a selar ${x}`);
assert.deepEqual(f44.filter((x) => !f43.includes(x)), ['ancora/raiz-registos-43.json', 'ancora/raiz-registos-43.ots'], 'a camada 44 só acrescenta o manifesto e o recibo da 43 (sem ficheiros novos de conteúdo)');
assert.ok(!f44.some((x) => x.startsWith('observacao/')), 'a camada 44 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f44).size, f44.length, 'caminho repetido na camada 44');
const f45 = ficheirosDaCamada(45);
assert.ok(f45.includes('ancora/raiz-registos-44.json') && f45.includes('ancora/raiz-registos-44.ots'), 'a camada 45 sela a 44');
for (const x of f44) assert.ok(f45.includes(x), `a camada 45 tem de continuar a selar ${x}`);
assert.deepEqual(f45.filter((x) => !f44.includes(x)), ['ancora/raiz-registos-44.json', 'ancora/raiz-registos-44.ots'], 'a camada 45 só acrescenta o manifesto e o recibo da 44 (sem ficheiros novos de conteúdo)');
for (const x of ['CLAUDE.md', 'oruming/oruming.json', 'verdelaranja.css', 'linhas/orum.linhas']) assert.ok(f45.includes(x), `a camada 45 tem de selar o que mudou desde a 44: ${x}`);
assert.ok(!f45.some((x) => x.startsWith('observacao/')), 'a camada 45 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f45).size, f45.length, 'caminho repetido na camada 45');
const f46 = ficheirosDaCamada(46);
assert.ok(f46.includes('ancora/raiz-registos-45.json') && f46.includes('ancora/raiz-registos-45.ots'), 'a camada 46 sela a 45');
for (const x of f45) assert.ok(f46.includes(x), `a camada 46 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_46_EM_DIANTE) { assert.ok(f46.includes(x), `a camada 46 devia selar ${x}`); assert.ok(!f45.includes(x), `a camada 45 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 46 tem de existir: ${x}`); }
assert.deepEqual(f46.filter((x) => !f45.includes(x)).sort(), ['ancora/raiz-registos-45.json', 'ancora/raiz-registos-45.ots', ...FICHEIROS_DA_CAMADA_46_EM_DIANTE].sort(), 'a camada 46 só acrescenta o manifesto e o recibo da 45 e o algoritmo do pulso vivo com o seu verificador');
assert.ok(!f46.some((x) => x.startsWith('observacao/')), 'a camada 46 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f46).size, f46.length, 'caminho repetido na camada 46');
const f47 = ficheirosDaCamada(47);
for (const x of f46) assert.ok(f47.includes(x), `a camada 47 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_47_EM_DIANTE) { assert.ok(f47.includes(x), `a camada 47 devia selar ${x}`); assert.ok(!f46.includes(x), `a camada 46 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 47 tem de existir: ${x}`); }
assert.deepEqual(f47.filter((x) => !f46.includes(x)).sort(), ['ancora/raiz-registos-46.json', 'ancora/raiz-registos-46.ots', ...FICHEIROS_DA_CAMADA_47_EM_DIANTE].sort(), 'a camada 47 só acrescenta o manifesto e o recibo da 46 e o segundo hash das camadas 3 a 46');
for (const x of ['CLAUDE.md', 'oruming/oruming.json', 'kit/raiz.mjs']) assert.ok(f47.includes(x), `a camada 47 tem de selar o que mudou: ${x}`);
assert.ok(!f47.some((x) => x.startsWith('observacao/')), 'a camada 47 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f47).size, f47.length, 'caminho repetido na camada 47');
const f48 = ficheirosDaCamada(48);
for (const x of f47) assert.ok(f48.includes(x), `a camada 48 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_48_EM_DIANTE) { assert.ok(f48.includes(x), `a camada 48 devia selar ${x}`); assert.ok(!f47.includes(x), `a camada 47 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro da camada 48 tem de existir: ${x}`); }
assert.deepEqual(f48.filter((x) => !f47.includes(x)).sort(), ['ancora/raiz-registos-47.json', 'ancora/raiz-registos-47.ots', ...FICHEIROS_DA_CAMADA_48_EM_DIANTE].sort(), 'a camada 48 só acrescenta o manifesto e o recibo da 47 e as duas espirais');
for (const x of ['CLAUDE.md', 'linhas/orum.linhas', 'index.html']) assert.ok(f48.includes(x), `a camada 48 tem de selar o que mudou: ${x}`);
assert.ok(!f48.some((x) => x.startsWith('observacao/')), 'a camada 48 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f48).size, f48.length, 'caminho repetido na camada 48');
const f49 = ficheirosDaCamada(49);
for (const x of f48) assert.ok(f49.includes(x), `a camada 49 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_49_EM_DIANTE) { assert.ok(f49.includes(x), `a camada 49 devia selar ${x}`); assert.ok(!f48.includes(x), `a camada 48 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro ${x} tem de existir`); }
assert.deepEqual(f49.filter((x) => !f48.includes(x)).sort(), ['ancora/raiz-registos-48.json', 'ancora/raiz-registos-48.ots', ...FICHEIROS_DA_CAMADA_49_EM_DIANTE].sort(), 'a camada 49 só acrescenta o manifesto e o recibo da 48, a chave, a atestação e os verificadores pós-quânticos');
assert.ok(!f49.some((x) => x.startsWith('observacao/')), 'a camada 49 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f49).size, f49.length, 'caminho repetido na camada 49');
const f50 = ficheirosDaCamada(50);
for (const x of f49) assert.ok(f50.includes(x), `a camada 50 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_50_EM_DIANTE) { assert.ok(f50.includes(x), `a camada 50 devia selar ${x}`); assert.ok(!f49.includes(x), `a camada 49 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro ${x} tem de existir`); }
assert.deepEqual(f50.filter((x) => !f49.includes(x)).sort(), ['ancora/raiz-registos-49.json', 'ancora/raiz-registos-49.ots', ...FICHEIROS_DA_CAMADA_50_EM_DIANTE].sort(), 'a camada 50 só acrescenta o manifesto e o recibo da 49, o mapa quântico e a logística');
assert.ok(!f50.some((x) => x.startsWith('observacao/')), 'a camada 50 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f50).size, f50.length, 'caminho repetido na camada 50');
const f51 = ficheirosDaCamada(51);
for (const x of f50) assert.ok(f51.includes(x), `a camada 51 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_51_EM_DIANTE) { assert.ok(f51.includes(x), `a camada 51 devia selar ${x}`); assert.ok(!f50.includes(x), `a camada 50 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro ${x} tem de existir`); }
assert.deepEqual(f51.filter((x) => !f50.includes(x)).sort(), ['ancora/raiz-registos-50.json', 'ancora/raiz-registos-50.ots', ...FICHEIROS_DA_CAMADA_51_EM_DIANTE].sort(), 'a camada 51 só acrescenta o manifesto e o recibo da 50, o comando da data pós-quântica e o verificador');
assert.ok(!f51.some((x) => x.startsWith('observacao/')), 'a camada 51 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f51).size, f51.length, 'caminho repetido na camada 51');
const f52 = ficheirosDaCamada(52);
for (const x of f51) assert.ok(f52.includes(x), `a camada 52 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_52_EM_DIANTE) { assert.ok(f52.includes(x), `a camada 52 devia selar ${x}`); assert.ok(!f51.includes(x), `a camada 51 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro ${x} tem de existir`); }
assert.deepEqual(f52.filter((x) => !f51.includes(x)).sort(), ['ancora/raiz-registos-51.json', 'ancora/raiz-registos-51.ots', ...FICHEIROS_DA_CAMADA_52_EM_DIANTE].sort(), 'a camada 52 só acrescenta o manifesto e o recibo da 51 e a impressão do livro');
assert.ok(!f52.some((x) => x.startsWith('observacao/')), 'a camada 52 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f52).size, f52.length, 'caminho repetido na camada 52');
const f53 = ficheirosDaCamada(53);
for (const x of f52) assert.ok(f53.includes(x), `a camada 53 tem de continuar a selar ${x}`);
for (const x of FICHEIROS_DA_CAMADA_53_EM_DIANTE) { assert.ok(f53.includes(x), `a camada 53 devia selar ${x}`); assert.ok(!f52.includes(x), `a camada 52 não pode mudar: ${x}`); assert.ok(fs.existsSync(x), `o ficheiro ${x} tem de existir`); }
assert.deepEqual(f53.filter((x) => !f52.includes(x)).sort(), ['ancora/raiz-registos-52.json', 'ancora/raiz-registos-52.ots', ...FICHEIROS_DA_CAMADA_53_EM_DIANTE].sort(), 'a camada 53 só acrescenta o manifesto e o recibo da 52, o comando do livro e o verificador');
assert.ok(!f53.some((x) => x.startsWith('observacao/')), 'a camada 53 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f53).size, f53.length, 'caminho repetido na camada 53');
// Camada 54 (Unum, 16/12/2026, 09:23: "Sim ora", à proposta concreta de selar a casa em quatro lugares).
const f54 = ficheirosDaCamada(54);
for (const x of f53) assert.ok(f54.includes(x), `a camada 54 tem de continuar a selar ${x}`);
for (const x of ['index.html', 'verdelaranja.css']) assert.ok(f54.includes(x), `a camada 54 devia selar a casa: ${x}`);
assert.deepEqual(f54.filter((x) => !f53.includes(x)).sort(), ['ancora/raiz-registos-53.json', 'ancora/raiz-registos-53.ots'], 'a camada 54 só acrescenta o manifesto e o recibo da 53');
assert.ok(!f54.some((x) => x.startsWith('observacao/')), 'a camada 54 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f54).size, f54.length, 'caminho repetido na camada 54');
// Camada 55 (Unum, 16/12/2026, 12:00: "Sim ORA", à proposta concreta de selar a casa com o selo e a linha do calor).
const f55 = ficheirosDaCamada(55);
for (const x of f54) assert.ok(f55.includes(x), `a camada 55 tem de continuar a selar ${x}`);
for (const x of ['index.html', 'verdelaranja.css']) assert.ok(f55.includes(x), `a camada 55 devia selar a casa: ${x}`);
assert.deepEqual(f55.filter((x) => !f54.includes(x)).sort(), ['ancora/raiz-registos-54.json', 'ancora/raiz-registos-54.ots'], 'a camada 55 só acrescenta o manifesto e o recibo da 54');
assert.ok(!f55.some((x) => x.startsWith('observacao/')), 'a camada 55 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f55).size, f55.length, 'caminho repetido na camada 55');
// Camada 56 (Unum, 16/12/2026, 14:35: "Ok", à proposta concreta de selar os 10 ficheiros da casa fora da lista).
const f56 = ficheirosDaCamada(56);
for (const x of f55) assert.ok(f56.includes(x), `a camada 56 tem de continuar a selar ${x}`);
const casaNova = ["contratos/orum-matematica-v2.json", "contratos/travessia-v1.json", "identity/orum-seal-192.png", "identity/orum-seal.svg", "matematica-v1.js", "pulso-cor-v1.js", "raiz.css", "raiz.js", "site.webmanifest", "travessia-v1.js"];
assert.deepEqual(f56.filter((x) => !f55.includes(x)).sort(), [...casaNova, 'ancora/raiz-registos-55.json', 'ancora/raiz-registos-55.ots'].sort(), 'a camada 56 só acrescenta os 10 ficheiros da casa, o manifesto e o recibo da 55');
assert.ok(!f56.some((x) => x.startsWith('observacao/')), 'a camada 56 não sela o registo de observações (Unum não o nomeou)');
assert.equal(new Set(f56).size, f56.length, 'caminho repetido na camada 56');
// Camada 57 (autorização permanente de Unum, 16/12/2026, "Ancoragem sem perguntar"): sem ficheiros novos; sela o que mudou.
const f57 = ficheirosDaCamada(57);
assert.deepEqual(f57.filter((x) => !f56.includes(x)).sort(), ['ancora/raiz-registos-56.json', 'ancora/raiz-registos-56.ots'], 'a camada 57 só acrescenta o manifesto e o recibo da 56');
for (const x of [...f56, 'sensacoes/index.json', 'sensacoes/acolhimento.json']) assert.ok(f57.includes(x), `a camada 57 tem de selar ${x}`);
// Camada 58 (Unum, 25/12/2026: "Sim ORA faz isso"; livro 2124): o registo original do ORO, a batida e os três materiais da casa.
const f58 = ficheirosDaCamada(58);
for (const x of [...f57, 'index.html', 'verdelaranja.css', 'espiral/camadas.json']) assert.ok(f58.includes(x), `a camada 58 tem de selar ${x}`);
assert.deepEqual(f58.filter((x) => !f57.includes(x)).sort(), ['ancora/oro-json-2026-11-03.json', 'batida-v1.js', 'chapa-v1.js', 'dedadas-v1.js', 'kit/oro-btc.mjs', 'pedra-v1.js', 'scripts/verify-batida.mjs', 'scripts/verify-chapa.mjs', 'scripts/verify-dedadas.mjs', 'scripts/verify-oro-btc.mjs', 'scripts/verify-pedra.mjs', 'ancora/raiz-registos-57.json', 'ancora/raiz-registos-57.ots'].sort(), 'a camada 58 só acrescenta o ORO, a casa e a 57');
assert.ok(!f58.some((x) => x.startsWith('observacao/')), 'a camada 58 não sela o registo de observações (Unum não o nomeou)');
// Camada 59 (autorização permanente de Unum, 16/12/2026, "Ancoragem sem perguntar"): sem ficheiros novos; sela a pedra que responde ao toque.
const f59 = ficheirosDaCamada(59);
assert.deepEqual(f59.filter((x) => !f58.includes(x)).sort(), ['ancora/raiz-registos-58.json', 'ancora/raiz-registos-58.ots'], 'a camada 59 só acrescenta o manifesto e o recibo da 58');
for (const x of [...f58, 'pedra-v1.js', 'scripts/verify-pedra.mjs']) assert.ok(f59.includes(x), `a camada 59 tem de selar ${x}`);
// Camada 60 (autorização permanente de Unum, 16/12/2026; livro 2153): os cinco ficheiros do dia de barro.
const f60 = ficheirosDaCamada(60);
assert.deepEqual(f60.filter((x) => !f59.includes(x)).sort(), ['barro/capa.jpg', 'barro/dia-de-barro.json', 'barro/dia-de-barro.mp4', 'dia-de-barro.html', 'scripts/verify-dia-de-barro.mjs', 'ancora/raiz-registos-59.json', 'ancora/raiz-registos-59.ots'].sort(), 'a camada 60 só acrescenta o dia de barro, o manifesto e o recibo da 59');
for (const x of f59) assert.ok(f60.includes(x), `a camada 60 tem de selar ${x}`);
assert.equal(new Set(f60).size, f60.length, 'caminho repetido na camada 60');
// Camada 61 (Unum, 25/12/2026; autorização permanente, livro 1924): a Casa inteira, a fonte, o gerador e o verificador.
const f61 = ficheirosDaCamada(61);
assert.deepEqual(f61.filter((x) => !f60.includes(x)).sort(), ['casa-fonte.html', 'kit/casa-inteira.mjs', 'scripts/verify-casa-inteira.mjs', 'ancora/raiz-registos-60.json', 'ancora/raiz-registos-60.ots'].sort(), 'a camada 61 só acrescenta a Casa inteira, o manifesto e o recibo da 60');
for (const x of [...f60, 'index.html']) assert.ok(f61.includes(x), `a camada 61 tem de selar ${x}`);
// Camada 62 (Unum, 26/12/2026, e a autorização permanente, livro 1924): a receita do ORO, o segundo leitor e o verificador; sela também as camadas da pedra escritas na página.
const f62 = ficheirosDaCamada(62);
assert.deepEqual(f62.filter((x) => !f61.includes(x)).sort(), ['ancora/raiz-registos-61.json', 'ancora/raiz-registos-61.ots', 'kit/RECEITA.txt', 'kit/receita.py', 'scripts/verify-receita.mjs'].sort(), 'a camada 62 só acrescenta a receita, o manifesto e o recibo da 61');
for (const x of [...f61, 'pedra-v1.js', 'scripts/camada.mjs']) assert.ok(f62.includes(x), `a camada 62 tem de selar ${x}`);
// Camada 63 (Unum, 26/12/2026: "Grava o widget no Bitcoin."): o widget e o seu verificador; a rede e o enxame da Casa.
const f63 = ficheirosDaCamada(63);
assert.deepEqual(f63.filter((x) => !f62.includes(x)).sort(), ['ancora/raiz-registos-62.json', 'ancora/raiz-registos-62.ots', 'enxame-v1.js', 'rede-v1.js', 'scripts/verify-enxame.mjs', 'scripts/verify-rede-casa.mjs', 'scripts/verify-widget.mjs', 'supabase/migrations/20261226093913_ora_rede_batidas.sql', 'supabase/migrations/20261226100232_ora_enxame_batedores.sql', 'widget/publicado.json', 'widget/widget.js', 'widget/widget.json'].sort(), 'a camada 63 só acrescenta o widget, a rede, o enxame, o manifesto e o recibo da 62');
for (const x of [...f62, 'index.html']) assert.ok(f63.includes(x), `a camada 63 tem de selar ${x}`);
// Camada 64 (autorização permanente, livro 1924): a lista das 107 obras, a página delas e as 107 células da Casa.
const f64 = ficheirosDaCamada(64);
assert.deepEqual(f64.filter((x) => !f63.includes(x)).sort(), ['ancora/raiz-registos-63.json', 'ancora/raiz-registos-63.ots', 'ancora/obras-107.json', 'ancora/obras-107.ots', 'ancora/obras-107.txt', 'celulas-v1.js', 'economia/ancora-exemplo.json', 'obras-barro-v1.js', 'obras.html', 'scripts/obras-107.mjs', 'scripts/verify-celulas.mjs', 'scripts/verify-obras-107.mjs', 'supabase/migrations/20261227091500_ora_celulas.sql'].sort(), 'a camada 64 só acrescenta as 107 obras, as células, o manifesto e o recibo da 63');
for (const x of [...f63, 'index.html']) assert.ok(f64.includes(x), `a camada 64 tem de selar ${x}`);
// Camada 65 (autorização permanente, livro 1924): o que mudou desde a 64, incluindo o espelho das máquinas refeito sem o nome civil de Unum.
const f65 = ficheirosDaCamada(65);
assert.deepEqual(f65.filter((x) => !f64.includes(x)).sort(), ['ancora/raiz-registos-64.json', 'ancora/raiz-registos-64.ots'], 'a camada 65 só acrescenta o manifesto e o recibo da 64');
for (const x of [...f64, 'espelho-maquinas/manifesto.json', 'kit/lexico.json']) assert.ok(f65.includes(x), `a camada 65 tem de selar ${x}`);
// Camada 66 (Unum, 30/12/2026: "Sim ORA, sela a Casa numa camada nova do Bitcoin"): a Casa das sete marcas e o widget que as mostra.
const f66 = ficheirosDaCamada(66);
assert.deepEqual(f66.filter((x) => !f65.includes(x)).sort(), ['ancora/raiz-registos-65.json', 'ancora/raiz-registos-65.ots', 'grao-v1.js', 'scripts/verify-casa-unica.mjs', 'scripts/verify-grao.mjs', 'scripts/verify-pagamento-externo.mjs', 'scripts/verify-pulso-cor.mjs', 'supabase/migrations/20261228201000_grao_de_fora.sql', 'supabase/migrations/20261230094000_pagamento_externo_por_regra.sql', 'supabase/migrations/20261230110000_grao_ultimo_pagamento.sql', 'supabase/migrations/20261230111500_grao_sete_dias.sql'].sort(), 'a camada 66 só acrescenta o grão, os verificadores da Casa e a 65');
for (const x of [...f65, 'casa-fonte.html', 'index.html', 'verdelaranja.css', 'widget/widget.js']) assert.ok(f66.includes(x), `a camada 66 tem de selar ${x}`);
// Camada 67 (Unum, 01/01/2027: "Sim ORA"): a Casa que diz quem voltou a pagar e chama pagamentos ao que são pagamentos, e o widget com a ponte de barro.
const f67 = ficheirosDaCamada(67);
assert.deepEqual(f67.filter((x) => !f66.includes(x)).sort(), ['ancora/raiz-registos-66.json', 'ancora/raiz-registos-66.ots'], 'a camada 67 só acrescenta o manifesto e o recibo da 66');
for (const x of [...f66, 'casa-fonte.html', 'index.html', 'grao-v1.js', 'pulso-cor-v1.js', 'widget/widget.js']) assert.ok(f67.includes(x), `a camada 67 tem de selar ${x}`);
const existentes = new Set(['ancora/raiz-registos.json', 'ancora/raiz-registos.ots']);
assert.deepEqual(escolherCaminhos(2, (p) => existentes.has(p)), caminhosDaCamada(2));
assert.throws(() => escolherCaminhos(1, (p) => existentes.has(p)), /já existe/, 'estrago não apanhado: reescrever a camada 1');
assert.throws(() => escolherCaminhos(2, (p) => existentes.has(p) || p === 'ancora/raiz-registos-2.json'), /já existe/, 'estrago não apanhado: reescrever a camada 2');
assert.throws(() => escolherCaminhos(3, (p) => existentes.has(p)), /falta a camada 2/, 'estrago não apanhado: saltar uma camada');
console.log('Regras de camadas conferidas: 3 estragos propositados apanhados.');
