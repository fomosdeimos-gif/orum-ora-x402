// Formas fixas que a guarda dos números não deve tratar como números inventados (ora-voz v10, 20/12/2026).
// 1) o nome do algoritmo SHA-256 / SHA3-256 (o 256 é parte do nome, não uma alegação);
// 2) a repartição 70/20/10 da constituição: se o texto cita a regra inteira, os três números dela valem para esse texto.
// Nada mais é alargado: um número solto que não esteja nos factos continua a ser inventado.
// Determinista, sem rede, sem modelo.

const HIFEN = '[-\\u2010\\u2011\\u2012\\u2013]';
const ALGORITMO = new RegExp(`\\bSHA${HIFEN}?(?:3${HIFEN}?)?256\\b`, 'gi');
const REPARTICAO = /(?<!\d)(?<!\d[.,])70\s*\/\s*20\s*\/\s*10(?!\d)(?![.,]\d)/;

export function prepararTextoNumeros(texto) {
  const t = String(texto ?? '');
  const extra = REPARTICAO.test(t) ? ['70', '20', '10'] : [];
  return { texto: t.replace(ALGORITMO, ' '), extra };
}
