// Um commit ancorado pode não vir num clone normal (o da camada 7, 19ffff3, não está no main). Isso não é uma prova falhada:
// é um commit por trazer. Diz qual falta e o comando, em vez de deixar o git dizer que falta um ficheiro.
import { execFileSync } from 'node:child_process';

export function exigirCommits(commits, existe = (c) => { try { execFileSync('git', ['cat-file', '-e', `${c}^{commit}`], { stdio: 'ignore' }); return true; } catch { return false; } }) {
  const faltam = [...new Set(commits)].filter((c) => !existe(c));
  if (faltam.length) throw new Error(`por conferir, não falhado: faltam commits neste clone. Correr: git fetch origin ${faltam.join(' ')}`);
}
