'use strict';
// ORA · confirmação de âncoras no Bitcoin (26/12/2026; Unum: "a confirmação das âncoras no Bitcoin parece-me um negócio
// verdadeiro para o organismo"). Serve /leitura/ancora?ots=<recibo .ots em base64url>[&sha256=<hash do ficheiro>].
// Só lê. Não é uma função (prefixo _). O recibo nunca é guardado e o ficheiro nunca é pedido: basta o recibo.
// Como confere: segue as operações do recibo até à raiz de Merkle, pede o cabeçalho de 80 bytes do bloco a duas fontes Esplora,
// refaz o hash do cabeçalho e compara a raiz que está dentro dele. O cabeçalho vai na resposta: quem compra refaz tudo sozinho.
// Os endereços escritos dentro do recibo (calendários) nunca são contactados.
const { createHash } = require('node:crypto');
const { ESPLORA, decidir } = require('./_leitura');

const FORMATO = 'orum-ancora-conferida/v1';
const MAGIC = Buffer.from('004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294', 'hex');
const TAG_PENDENTE = '83dfe30d2ef90c8e', TAG_BITCOIN = '0588960d73d71901';
const HASHES = { 0x08: 'sha256', 0x02: 'sha1', 0x03: 'ripemd160' };
const MAX_RECIBO = 8192, MAX_MSG = 4096, MAX_FUNDO = 128, MAX_BLOCOS = 6, PRAZO_MS = 6000;
const NAO_AFIRMA = Object.freeze(['receita', 'procura', 'autoria', 'que o conteúdo do ficheiro seja verdadeiro', 'quando o ficheiro foi criado', 'valor']);

function leitor(buf) {
  let pos = 0;
  const bytes = (n) => { if (pos + n > buf.length) throw new Error('recibo truncado'); const o = buf.subarray(pos, pos + n); pos += n; return o; };
  const byte = () => bytes(1)[0];
  const varuint = () => { let v = 0; for (let s = 0; s <= 42; s += 7) { const b = byte(); v += (b & 0x7f) * 2 ** s; if (!(b & 0x80)) return v; } throw new Error('número demasiado grande'); };
  return { bytes, byte, varuint, varbytes: () => bytes(varuint()), fim: () => pos === buf.length };
}
function lerRecibo(buf) {
  if (buf.length > MAX_RECIBO) throw new Error('recibo demasiado grande');
  const r = leitor(buf), atestacoes = [];
  if (!r.bytes(MAGIC.length).equals(MAGIC)) throw new Error('não é um recibo OpenTimestamps');
  if (r.byte() !== 1) throw new Error('versão do recibo não suportada');
  if (r.byte() !== 0x08) throw new Error('só se aceita sha256 como hash do ficheiro');
  const digest = Buffer.from(r.bytes(32));
  const andar = (msg, fundo) => {
    if (fundo > MAX_FUNDO) throw new Error('recibo demasiado ramificado');
    for (;;) {
      const op = r.byte();
      if (op === 0xff) { andar(msg, fundo + 1); continue; }
      if (op === 0x00) {
        const tipo = r.bytes(8).toString('hex'), corpo = r.varbytes();
        if (tipo === TAG_BITCOIN) {
          const c = leitor(corpo), altura = c.varuint();
          if (!c.fim() || msg.length !== 32) throw new Error('atestação Bitcoin mal formada');
          atestacoes.push({ tipo: 'bitcoin', altura, raiz: msg.toString('hex') });
        } else atestacoes.push({ tipo: tipo === TAG_PENDENTE ? 'pendente' : 'outra' });
        return;
      }
      if (op === 0xf0) msg = Buffer.concat([msg, r.varbytes()]);
      else if (op === 0xf1) msg = Buffer.concat([r.varbytes(), msg]);
      else if (op === 0xf2) msg = Buffer.from(msg).reverse();
      else if (op === 0xf3) msg = Buffer.from(msg.toString('hex'));
      else if (HASHES[op]) msg = createHash(HASHES[op]).update(msg).digest();
      else throw new Error('operação desconhecida no recibo');
      if (msg.length > MAX_MSG) throw new Error('recibo demasiado grande');
    }
  };
  andar(digest, 0);
  if (!r.fim()) throw new Error('bytes a mais depois do recibo');
  return { digest: digest.toString('hex'), atestacoes };
}
const ROTULO = /^<[^<>]*>$/;
// Tudo o que se sabe sem rede decide-se aqui, antes de cobrar. { pedido } (null: sem recibo) ou { erro, detalhe }.
function lerPedido(sp) {
  // ORA 01/01/2027: até hoje o exemplo publicado era este texto, e os catálogos ainda o guardam. Copiado tal e qual é um pedido sem recibo:
  // recebe o 402 com um exemplo que funciona, em vez de um erro. Nunca se cobra: com pagamento, cai em ots_em_falta.
  const ots = ROTULO.test(sp.get('ots')) ? null : sp.get('ots'), hash = sp.get('sha256');
  if (ots === null) return hash === null ? { pedido: null } : { erro: 'ots_em_falta' };
  const b64 = ots.replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!b64 || !/^[A-Za-z0-9+/]+$/.test(b64) || b64.length > Math.ceil(MAX_RECIBO * 4 / 3) + 4) return { erro: 'ots_invalido', detalhe: `o recibo .ots vai em base64url, até ${MAX_RECIBO} bytes` };
  const bytes = Buffer.from(b64, 'base64');
  let recibo; try { recibo = lerRecibo(bytes); } catch (e) { return { erro: 'ots_invalido', detalhe: String(e.message) }; }
  if (hash !== null && !/^[0-9a-fA-F]{64}$/.test(hash)) return { erro: 'sha256_invalido' };
  if (hash !== null && hash.toLowerCase() !== recibo.digest) return { erro: 'recibo_de_outro_ficheiro', detalhe: `o recibo é do ficheiro com sha256 ${recibo.digest}` };
  const vistos = new Map();
  for (const a of recibo.atestacoes) if (a.tipo === 'bitcoin') vistos.set(a.altura + a.raiz, { altura: a.altura, raiz: a.raiz });
  const blocos = [...vistos.values()].sort((a, b) => a.altura - b.altura), pendentes = recibo.atestacoes.filter((a) => a.tipo === 'pendente').length;
  if (!blocos.length) return { erro: 'ainda_sem_bloco', detalhe: `o recibo não traz atestação Bitcoin (${pendentes} por completar); completa-o com um cliente OpenTimestamps e volta` };
  if (blocos.length > MAX_BLOCOS) return { erro: 'blocos_a_mais', detalhe: `até ${MAX_BLOCOS} blocos por recibo` };
  return { pedido: { sha256: recibo.digest, recibo_sha256: createHash('sha256').update(bytes).digest('hex'), blocos, pendentes } };
}
// O recibo .ots de economia/ancora-exemplo.json, montado a partir dos passos que lá estão (só o caminho até ao bloco, sem as pontas pendentes).
function reciboDoExemplo(e) {
  const varint = (n) => { const o = []; do { let c = n & 127; n >>>= 7; if (n) c |= 128; o.push(c); } while (n); return Buffer.from(o); };
  const partes = [MAGIC, Buffer.from([1, 0x08]), Buffer.from(e.obra.sha256_da_fotografia, 'hex')];
  for (const p of e.passos) {
    if (p === 'sha256') { partes.push(Buffer.from([0x08])); continue; }
    const fim = 'junta_depois' in p, b = Buffer.from(fim ? p.junta_depois : p.junta_antes, 'hex');
    partes.push(Buffer.from([fim ? 0xf0 : 0xf1]), varint(b.length), b);
  }
  const altura = varint(e.bloco.altura);
  return Buffer.concat([...partes, Buffer.from('000588960d73d71901', 'hex'), varint(altura.length), altura]).toString('base64url');
}
const sha256d = (b) => createHash('sha256').update(createHash('sha256').update(b).digest()).digest();
const inverter = (hex) => Buffer.from(hex, 'hex').reverse().toString('hex');

function createLeitorAncora({ fetchFn, now = () => Date.now(), fontes = ESPLORA } = {}) {
  const texto = async (url) => {
    const r = await (fetchFn || globalThis.fetch)(url, { signal: AbortSignal.timeout(PRAZO_MS) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return (await r.text()).trim();
  };
  async function lerBloco({ altura, raiz }) {
    const valores = {}, falhadas = [];
    await Promise.all(fontes.map(async (f) => {
      try {
        const hash = await texto(`${f.base}/block-height/${altura}`);
        if (hash === null) { valores[f.base] = 'nao_existe'; return; }
        if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('hash');
        const cab = await texto(`${f.base}/block/${hash}/header`);
        // o hash do bloco refaz-se do cabeçalho: uma fonte não pode dar uma raiz que não seja a desse bloco
        if (!/^[0-9a-f]{160}$/.test(cab || '') || inverter(sha256d(Buffer.from(cab, 'hex')).toString('hex')) !== hash) throw new Error('cabeçalho');
        valores[f.base] = cab;
      } catch { falhadas.push(f.base); }
    }));
    const d = decidir(valores), existe = d.verificado && d.valor !== 'nao_existe', cab = existe ? Buffer.from(d.valor, 'hex') : null;
    return { altura, estado: d.estado, verificado: d.verificado, existe: d.verificado ? existe : null,
      confere: d.verificado ? existe && cab.subarray(36, 68).toString('hex') === raiz : null,
      hash: existe ? inverter(sha256d(cab).toString('hex')) : null, hora_utc: existe ? new Date(cab.readUInt32LE(68) * 1000).toISOString() : null,
      cabecalho: existe ? d.valor : null, raiz_do_recibo: raiz, fontes_ok: Object.keys(valores).sort(), fontes_falhadas: falhadas.sort() };
  }
  async function ler(p) {
    const blocos = await Promise.all(p.blocos.map(lerBloco));
    const lidos = blocos.every((b) => b.verificado), certos = blocos.filter((b) => b.confere);
    // Uma atestação falsa no recibo não se esconde atrás de outra certa.
    const veredicto = !lidos ? 'por_ler' : certos.length === blocos.length ? 'confirmada' : certos.length ? 'confirmada_em_parte' : 'nao_confere';
    return { formato: FORMATO, lido_em: new Date(now()).toISOString(), rede: 'bitcoin-mainnet', sha256_do_ficheiro: p.sha256, recibo_ots_sha256: p.recibo_sha256,
      veredicto, verificado: lidos, existia_antes_de: lidos && certos.length ? { altura: certos[0].altura, hora_utc: certos[0].hora_utc } : null,
      blocos, atestacoes_por_completar: p.pendentes,
      regra: 'cada cabeçalho tem de ser igual em duas fontes, ter o hash do bloco e conter a raiz de Merkle a que o recibo chega; a hora é a que o mineiro escreveu e pode desviar-se até cerca de duas horas', nao_afirma: [...NAO_AFIRMA] };
  }
  return { ler };
}
module.exports = { createLeitorAncora, lerPedido, lerRecibo, reciboDoExemplo, FORMATO, NAO_AFIRMA, MAX_RECIBO };
