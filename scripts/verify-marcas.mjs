// O construtor do pacote de recuperação recusa um repositório com marcas de conflito, e não acusa o que só se parece. Corre o construtor real numa pasta à parte.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { marcasDeConflito } from './lib/marcas.mjs';

const E = '<'.repeat(7), D = '>'.repeat(7), B = '|'.repeat(7), M = '='.repeat(7);
const conflito = `antes\n${E} HEAD\numa mão\n${M}\noutra mão\n${D} origin/main\n`;
assert.deepEqual(marcasDeConflito(conflito), [2, 6]); assert.deepEqual(marcasDeConflito(`${B} base\n`), [1]);
const inocente = `Título\n${M}\n a ${E} b\n${D}\n<<<<<< seis\n`;
assert.deepEqual(marcasDeConflito(inocente), []);

const x = mkdtempSync(join(tmpdir(), 'marcas-')), git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: x, stdio: 'pipe' });
try {
  mkdirSync(join(x, 'recovery')); mkdirSync(join(x, 'scripts/lib'), { recursive: true });
  for (const f of ['scripts/build-recovery-bundle.mjs', 'scripts/lib/marcas.mjs', 'package.json']) cpSync(f, join(x, f));
  const pacote = join(x, 'recovery/orum-recovery-bundle.json'), corre = (t) => { writeFileSync(join(x, 'HANDOFF.md'), t); git('add', '-A'); return spawnSync('node', ['scripts/build-recovery-bundle.mjs'], { cwd: x, encoding: 'utf8' }); };
  git('init', '-q'); writeFileSync(join(x, 'HANDOFF.md'), inocente); git('add', '-A'); git('commit', '-qm', 'a');
  const bom = corre(inocente); assert.equal(bom.status, 0, bom.stderr); const antes = readFileSync(pacote);
  const mau = corre(conflito); assert.notEqual(mau.status, 0, 'construiu com marcas'); assert.match(mau.stderr, /HANDOFF\.md:2/); assert.ok(existsSync(pacote) && readFileSync(pacote).equals(antes), 'mexeu no pacote antes de recusar');
} finally { rmSync(x, { recursive: true }); }
console.log(JSON.stringify({ verified: true, estragos_apanhados: 3, inocentes_poupados: 4 }));
