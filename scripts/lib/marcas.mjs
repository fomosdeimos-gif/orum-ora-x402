// Marcas de conflito do git esquecidas num ficheiro. A 26/12/2026 três delas chegaram ao main pelo PR 506 (livro 2204).
// Só contam os sinais no princípio da linha e seguidos de espaço: uma linha de sete "=" pode ser um título, por isso não acusa sozinha.
export function marcasDeConflito(texto) {
  return texto.split('\n').flatMap((l, i) => (/^(<{7}|>{7}|\|{7}) \S/.test(l) ? [i + 1] : []));
}
