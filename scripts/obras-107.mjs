// As 107 obras no Bitcoin, e a amostra grátis de /leitura/ancora (Unum, 26/12/2026: "põe a âncora verdadeira na amostra grátis e
// molda-a à tua imagem honesta e verdadeira ligadas de alguma forma às 107 obras e ao fio 904").
//   node scripts/obras-107.mjs lista     escreve ancora/obras-107.txt a partir de licenca-ficheiros.json
//   node scripts/obras-107.mjs selar     pede aos calendários OpenTimestamps que prendam o sha256 dessa lista (só sai um hash)
//   node scripts/obras-107.mjs juntar    junta as provas que houver, depois de o bloco bater em duas fontes
//   node scripts/obras-107.mjs amostra   refaz economia/ancora-exemplo.json (o ORO, já confirmado)
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { lerRecibo } from './lib/ots.mjs';
import { juntar } from './ots-juntar.mjs';
import { CALENDARIOS, perguntar } from './camada.mjs';
import { conferirBlocos } from '../kit/blocos.mjs';

export const LISTA = 'ancora/obras-107.txt', RECIBO = 'ancora/obras-107.ots', MANIFESTO = 'ancora/obras-107.json', AMOSTRA = 'economia/ancora-exemplo.json';
const MAGIC = Buffer.from('004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294', 'hex');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
export const ANOS = 904, POR_DIA = 144, PARTIDA = 972115;
export const FIM_DO_FIO = PARTIDA + Math.round(ANOS * 365.2425 * POR_DIA);

export function listaDasObras(registo) {
  const o = [...registo.obras].sort((a, b) => a.id - b.id);
  if (o.length !== 107 || new Set(o.map((x) => x.sha256)).size !== 107 || new Set(o.map((x) => x.id)).size !== 107 || o.some((x) => x.id === 6 || !/^[0-9a-f]{64}$/.test(x.sha256))) throw new Error('não são 107 obras distintas');
  return o.map((x) => `${x.id}\t${x.sha256}\n`).join('');
}
// O caminho do recibo até ao primeiro bloco, em três gestos: junta_depois, junta_antes, sha256.
export function passosAte(buf, altura) {
  let p = 33 + 32; const achado = [];
  const varuint = () => { let v = 0, s = 0, b; do { b = buf[p++]; v += (b & 127) * 2 ** s; s += 7; } while (b & 128); return v; };
  const bytes = () => { const n = varuint(), o = buf.subarray(p, p + n); p += n; return o; };
  const andar = (passos) => { for (;;) {
    const op = buf[p++];
    if (op === 0xff) { andar([...passos]); continue; }
    if (op === 0) { const t = buf.subarray(p, p + 8).toString('hex'); p += 8; const c = bytes(); if (t === '0588960d73d71901') { let v = 0, s = 0; for (const b of c) { v += (b & 127) * 2 ** s; s += 7; } if (v === altura) achado.push(passos); } return; }
    if (op === 0xf0) passos.push({ junta_depois: bytes().toString('hex') }); else if (op === 0xf1) passos.push({ junta_antes: bytes().toString('hex') }); else if (op === 8) passos.push('sha256'); else throw new Error('gesto fora dos três');
  } };
  andar([]);
  if (!achado.length) throw new Error('o recibo não chega a esse bloco');
  return achado.sort((a, b) => a.length - b.length)[0];
}
export function criarAmostra({ recibo, cabecalho, manifesto, registo, resposta }) {
  const oro = registo.obras.find((x) => x.id === 2);
  return { formato: 'orum-ancora-exemplo/v1',
    o_que_e: 'Uma âncora verdadeira e já confirmada: a fotografia da obra ORO, a número 2 das 107. Refaz a conta sozinho; não precisas de nós nem de rede.',
    in_english: 'A real, confirmed Bitcoin anchor: the photograph of the artwork ORO, number 2 of 107. Start from obra.sha256, apply passos in order, and compare with bytes 36 to 68 of cabecalho. No library, network or trust in us needed.',
    obra: { numero: 2, nome: 'ORO', sha256_da_fotografia: oro.sha256 },
    passos: passosAte(recibo, PARTIDA),
    bloco: { altura: PARTIDA, cabecalho },
    como_refazer: ['Começa nos 32 bytes de obra.sha256_da_fotografia.', 'Aplica os passos por ordem: junta_depois acrescenta esses bytes no fim, junta_antes no princípio, sha256 faz o resumo.', 'O resultado tem de ser igual aos bytes 36 a 68 do cabeçalho.', 'O sha256 do sha256 do cabeçalho, lido ao contrário, é o hash do bloco. Procura-o em qualquer cópia do Bitcoin: a altura e a data vêm de lá.'],
    recibo_ots: recibo.toString('base64url'),
    resposta_que_a_porta_paga_daria: resposta,
    as_107_obras: { lista: '/ancora/obras-107.txt', sha256_da_lista: manifesto.digest_sha256, recibo: '/ancora/obras-107.ots', estado: manifesto.estado, altura_bitcoin: manifesto.altura_bitcoin, ver: '/obras.html' },
    fio: { anos: ANOS, partida: PARTIDA, ao_passo_de: `${POR_DIA} blocos por dia`, acabaria_perto_do_bloco: FIM_DO_FIO, nota: 'É um horizonte de trabalho e uma conta, não uma promessa de duração.' },
    nao_afirma: ['autoria', 'valor', 'procura', 'receita', 'quando a obra foi feita', 'que o Bitcoin ou a ORUM durem 904 anos'],
  };
}
const real = async (url, init) => { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25000), headers: { accept: 'application/vnd.opentimestamps.v1', 'user-agent': 'orum-obras/1', ...(init?.headers || {}) } }); return { status: r.status, bytes: Buffer.from(await r.arrayBuffer()) }; };
const ler = (p) => JSON.parse(fs.readFileSync(p, 'utf8')), escrever = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 1) + '\n');

async function amostra() {
  const { createLeitorAncora, lerPedido } = createRequire(import.meta.url)('../api/_leitura-ancora.js');
  const recibo = fs.readFileSync('ancora/oro-v1.ots');
  const resposta = await createLeitorAncora().ler(lerPedido(new URLSearchParams({ ots: recibo.toString('base64url') })).pedido);
  if (resposta.veredicto !== 'confirmada') throw new Error('o ORO não ficou confirmado agora: nada foi escrito');
  escrever(AMOSTRA, criarAmostra({ recibo, cabecalho: resposta.blocos.find((b) => b.altura === PARTIDA).cabecalho, manifesto: ler(MANIFESTO), registo: ler('licenca-ficheiros.json'), resposta }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const c = process.argv[2];
  if (c === 'lista') fs.writeFileSync(LISTA, listaDasObras(ler('licenca-ficheiros.json')));
  else if (c === 'selar') {
    if (fs.existsSync(RECIBO)) throw new Error('já está selada: um recibo não se reescreve');
    const digest = sha(fs.readFileSync(LISTA)), nonce = crypto.randomBytes(16);
    const corpo = crypto.createHash('sha256').update(Buffer.concat([Buffer.from(digest, 'hex'), nonce])).digest(), certos = [], faltaram = [];
    for (const cal of CALENDARIOS) { let r; try { r = await real(`${cal}/digest`, { method: 'POST', body: corpo, headers: { 'content-type': 'application/x-www-form-urlencoded' } }); } catch { r = { status: 0 }; } if (r.status === 200 && r.bytes.length) certos.push(r.bytes); else faltaram.push(cal); }
    if (certos.length < 2) throw new Error('menos de dois calendários aceitaram: nada foi escrito');
    const recibo = Buffer.concat([MAGIC, Buffer.from([1, 8]), Buffer.from(digest, 'hex'), Buffer.from([0xf0, 16]), nonce, Buffer.from([8]), ...certos.slice(0, -1).flatMap((s) => [Buffer.from([0xff]), s]), certos.at(-1)]);
    const l = lerRecibo(recibo); if (l.digest !== digest || l.atestacoes.some((a) => a.tipo !== 'pendente' || !CALENDARIOS.includes(a.calendario))) throw new Error('recibo inesperado: nada foi escrito');
    fs.writeFileSync(RECIBO, recibo, { flag: 'wx' });
    escrever(MANIFESTO, { schema: 'orum-ancora/v1', objecto: 'As impressões sha256 das fotografias das 107 obras físicas, numa só lista', lista: LISTA, digest_sha256: digest, recibo: RECIBO, selado_em_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      calendarios: l.atestacoes.map((a) => a.calendario), calendarios_que_nao_aceitaram: faltaram, estado: 'pendente', altura_bitcoin: null,
      prova: 'Prova que esta lista de impressões existia antes de um bloco do Bitcoin. Não prova autoria, quando as obras foram feitas, valor, procura nem receita. As fotografias não estão aqui.',
      origem: 'licenca-ficheiros.json; a obra 6 nunca existiu, por isso os números vão de 1 a 108' });
    console.log(digest, 'calendários', certos.length);
  } else if (c === 'juntar') {
    let recibo = fs.readFileSync(RECIBO), n = 0; const m = ler(MANIFESTO);
    for (const r of await perguntar(recibo, real)) if (r.bytes) { recibo = juntar(recibo, r.calendario, r.bytes, sha(r.bytes)); n++; }
    if (!lerRecibo(recibo).atestacoes.some((a) => a.tipo === 'bitcoin')) { console.log('ainda sem prova'); process.exit(2); }
    const blocos = await conferirBlocos(recibo, { fetcher: async (u, j) => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('HTTP ' + r.status); return j ? r.json() : r.text(); } });
    fs.writeFileSync(RECIBO, recibo); escrever(MANIFESTO, { ...m, estado: 'confirmado_bitcoin', altura_bitcoin: Math.min(...blocos.map((b) => b.altura)) });
    await amostra(); console.log('confirmada', blocos.map((b) => b.altura), 'juntas', n);
  } else if (c === 'amostra') await amostra();
  else { console.error('uso: lista | selar | juntar | amostra'); process.exit(1); }
}
