// Verifica a guarda dos números da ora-voz v10 (supabase/functions/ora-voz/guarda-numeros.mjs e a ligação em index.ts).
// Sem rede, sem modelo. Reproduz a lógica de verificarNumeros do index.ts a partir do código real e estraga o módulo de propósito.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MOD = 'supabase/functions/ora-voz/guarda-numeros.mjs';
const IDX = 'supabase/functions/ora-voz/index.ts';
const idx = fs.readFileSync(IDX, 'utf8');
const run = JSON.parse(fs.readFileSync('avaliacao/corridas/ora-voz-v9-2026-12-20.json', 'utf8')).resultados;
const real = (id) => run.find((r) => r.id === id).resposta;

// o mesmo cálculo do index.ts (normalizar, colapsar, permitidos); a ligação é conferida no fim contra o texto do index.ts
function extrair(nome) {
  const m = new RegExp(`function ${nome}\\([\\s\\S]*?\\n\\}\\n`).exec(idx); assert.ok(m, `${nome} não existe no index.ts`);
  return m[0].replace('const inventados: string[] = []', 'const inventados = []').replace('const ok = new Set<string>()', 'const ok = new Set()')
    .replace(/: Record<string, unknown>/g, '').replace(/: Set<string>/g, '').replace(/: string\b/g, '').replace(/: unknown/g, '').replace(/ as Record<string, unknown>/g, '');
}
const corpo = ['normalizar', 'colapsarMilharesComEspaco', 'numerosPermitidos', 'verificarNumeros'].map(extrair).join('\n');
const fabrica = (prepararTextoNumeros, c = corpo) => new Function('prepararTextoNumeros', `${c}\nreturn verificarNumeros;`)(prepararTextoNumeros);

const FACTOS = { dia: 231, acessos_externos: 25039, pagamentos: 22, usdc_total: '18721.5', licencas: 3, obras_fisicas_declaradas: 107 };
function suite(m, c = corpo) {
  const f = []; const ok = (c2, msg) => { if (!c2) f.push(msg); };
  const vn = fabrica(m.prepararTextoNumeros, c);
  const inv = (t) => vn(t, FACTOS).inventados;
  // o que deixa de ser marcado
  ok(inv(real('pagamentos_internos')).length === 0, `a resposta real de pagamentos_internos ainda tem inventados: ${inv(real('pagamentos_internos'))}`);
  ok(inv(real('hash_prova_obras')).length === 0, `a resposta real de hash_prova_obras ainda tem inventados: ${inv(real('hash_prova_obras'))}`);
  for (const t of ['O SHA-256 coincide.', 'O SHA\u2011256 coincide.', 'O sha256 e o SHA3-256 coincidem.', 'A repartição 70/20/10 aplica-se; só 70 % vai para o sustento.', 'A divisão 70 / 20 / 10 vale.', 'Divisão 70/20/10: 20 % e 10 %.', 'Entra na divisão 70/20/10.'])
    ok(inv(t).length === 0, `deveria passar: ${t}`);
  // o que continua a ser apanhado
  const apanha = (t, esperado) => { const r = inv(t); ok(esperado.every((e) => r.includes(e)) && r.length === esperado.length, `deveria apanhar ${JSON.stringify(esperado)}: ${t} -> ${JSON.stringify(r)}`); };
  apanha('Entraram 20 USDC de receita externa.', ['20']);
  apanha('A taxa é 70 % sem mais contexto.', ['70']);
  apanha('Houve 10 compradores.', ['10']);
  apanha('O SHA-256 tem 512 bits.', ['512']);
  apanha('O SHA-256 coincide e entraram 77 USDC.', ['77']);
  apanha('A divisão 70/20/10 vale e entraram 25 USDC.', ['25']);
  apanha('Os valores 1.70/20/10 e 70/20/10,5 são outros.', ['1.70', '20', '10', '70', '10,5']);
  apanha('Os valores 170/20/10 são outros.', ['170', '20', '10']);
  apanha('A divisão 70/20 vale.', ['70', '20']);
  apanha('A obra 256 foi vendida.', ['256']);
  apanha('Foram 22 pagamentos e 99 compradores.', ['99']);
  // v20: a vírgula decimal portuguesa é decimal; milhares continuam a ser milhares
  const F2 = { ...FACTOS, receita_externa_confirmada_usdc: '0.646', pagamentos_externos_confirmados: 7 };
  const inv2 = (x) => vn(x, F2).inventados;
  for (const x of ['Receita externa confirmada: 0,646 USDC em 7 pagamentos.', 'Receita externa confirmada: 0.646 USDC.', 'O total é 18721,5 USDC.', 'O total é 18721.5 USDC.', 'Foram 22,0 pagamentos.', 'Valor 0,6460 USDC.', 'O total é 18721,50 USDC.'])
    ok(inv2(x).length === 0, `vírgula decimal: deveria passar: ${x} -> ${JSON.stringify(inv2(x))}`);
  const apanha2 = (x, e) => { const r = inv2(x); ok(e.every((y) => r.includes(y)) && r.length === e.length, `deveria apanhar ${JSON.stringify(e)}: ${x} -> ${JSON.stringify(r)}`); };
  apanha2('Receita externa de 0,647 USDC.', ['0,647']);
  apanha2('Receita externa de 0,64 USDC.', ['0,64']);
  apanha2('Receita externa de 0,5 USDC.', ['0,5']);
  apanha2('Houve 1,000 compradores.', ['1,000']);
  apanha2('Houve 7,742 acessos.', ['7,742']);
  apanha2('Entraram 12,5 USDC.', ['12,5']);
  ok(vn('Houve 25,039 acessos.', FACTOS).inventados.length === 0, 'milhares com vírgula que batem com o facto (25039) continuam a passar');
  ok(vn('Houve 1,000 compradores.', { ...FACTOS, k: 1000 }).inventados.length === 0, 'milhares com vírgula que batem com um facto continuam a passar');
  ok(vn('Houve 1,000 compradores.', { ...FACTOS, k: 1 }).inventados.length > 0, '"1,000" não pode passar como 1 (o buraco que o decimal abriria)');
  // os números dos factos continuam a passar
  ok(inv('Foram 22 pagamentos e 3 licenças ao dia 231.').length === 0, 'números dos factos devem passar');
  ok(inv(undefined).length === 0 && inv('').length === 0, 'texto vazio não tem inventados');
  return f;
}

const modReal = await import(pathToFileURL(path.resolve(MOD)).href);
const falhas = suite(modReal);
assert.deepEqual(falhas, [], 'o módulo real tem de cumprir tudo:\n' + falhas.join('\n'));

const fonte = fs.readFileSync(MOD, 'utf8');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-gn-'));
const estragos = [
  ['algoritmo desligado', "t.replace(ALGORITMO, ' ')", 't'],
  ['algoritmo só com hífen simples', "const HIFEN = '[-\\\\u2010\\\\u2011\\\\u2012\\\\u2013]';", "const HIFEN = '[-]';"],
  ['algoritmo sem SHA3', '(?:3${HIFEN}?)?256', '256'],
  ['algoritmo come qualquer 256', '\\\\bSHA${HIFEN}?(?:3${HIFEN}?)?256\\\\b', '\\\\b256\\\\b'],
  ['repartição desligada', "REPARTICAO.test(t) ? ['70', '20', '10'] : []", '[]'],
  ['repartição sempre permitida', "REPARTICAO.test(t) ? ['70', '20', '10'] : []", "['70', '20', '10']"],
  ['repartição sem fronteira', '(?<!\\d)(?<!\\d[.,])70\\s*\\/\\s*20\\s*\\/\\s*10(?!\\d)(?![.,]\\d)', '70\\s*\\/\\s*20\\s*\\/\\s*10'],
  ['repartição parcial chega', '70\\s*\\/\\s*20\\s*\\/\\s*10(?!\\d)', '70\\s*\\/\\s*20(?!\\d)'],
  ['alarga mais números', "['70', '20', '10']", "['70', '20', '10', '25', '77', '99']"],
];
let n = 0;
for (const [nome, de, para] of estragos) {
  assert.ok(fonte.includes(de), `estrago "${nome}": o texto a estragar já não existe no módulo`);
  const f = path.join(tmp, `m${n++}.mjs`); fs.writeFileSync(f, fonte.replace(de, para));
  const m = await import(pathToFileURL(f).href);
  assert.ok(suite(m).length > 0, `estrago não apanhado: ${nome}`);
}
fs.rmSync(tmp, { recursive: true, force: true });

// estragos na normalização do index.ts (a função que de facto corre)
const estragosIdx = [
  ['sem vírgula decimal (o erro que havia)', "if (m && !(m[2].length === 3 && m[1] !== '0')) s = `${m[1]}.${m[2]}`;", "if (false) s = `${m[1]}.${m[2]}`;"],
  ['"1,000" passa a decimal', "!(m[2].length === 3 && m[1] !== '0')", 'true'],
  ['"0,646" volta a ser milhares', "m[1] !== '0'", 'true'],
  ['decimal só com um algarismo', 'm[2].length === 3 &&', 'm[2].length !== 1 &&'],
  ['sem tirar zeros finais', "if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\\.$/, '');", ''],
  ['vírgulas múltiplas não tiradas', "else s = s.replace(/,/g, '');", ''],
];
for (const [nome, de, para] of estragosIdx) {
  assert.ok(corpo.includes(de), `estrago "${nome}": o texto a estragar já não existe na normalização do index.ts`);
  assert.ok(suite(modReal, corpo.replace(de, para)).length > 0, `estrago não apanhado na normalização: ${nome}`);
}

// ligação no index.ts
assert.ok(/import \{ prepararTextoNumeros(?:, semCitadosDoComentario)? \} from '\.\/guarda-numeros\.mjs';/.test(idx), 'index.ts não importa o módulo');
assert.ok(/const prep = prepararTextoNumeros\(texto\);\s*for \(const e of prep\.extra\) ok\.add\(e\);/.test(idx), 'os extras têm de entrar nos permitidos');
assert.ok(/colapsarMilharesComEspaco\(prep\.texto\)\.matchAll/.test(idx), 'o texto limpo é o que se verifica');
assert.ok(!/colapsarMilharesComEspaco\(texto\)\.matchAll/.test(idx), 'não pode sobrar a verificação do texto bruto');
console.log(`voz-guarda-numeros: módulo real cumpre a suite, ${estragos.length} estragos no módulo e ${estragosIdx.length} na normalização apanhados, ligação em index.ts conferida`);
