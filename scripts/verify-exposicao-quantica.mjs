// Confere o mapa de exposição quântica sem rede: cada "exposta: sim" tem de se provar a partir dos próprios dados,
// e o mapa falha se disser que alguma coisa protege os fundos ou se chamar "não exposto" ao que não leu.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { keccak256, recuperarDeHash, recuperarEndereco } from './lib/eip191.mjs';

const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const ALFABETO = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
export function enderecoP2wpkh(chaveHex) {
  assert.match(chaveHex, /^0[23][0-9a-f]{64}$/, 'chave pública comprimida inválida');
  const h = crypto.createHash('ripemd160').update(crypto.createHash('sha256').update(Buffer.from(chaveHex, 'hex')).digest()).digest();
  let acc = 0, bits = 0; const dados = [0];
  for (const b of h) { acc = ((acc << 8) | b) & 0xfff; bits += 8; while (bits >= 5) { bits -= 5; dados.push((acc >> bits) & 31); } }
  if (bits) dados.push((acc << (5 - bits)) & 31);
  const polymod = (v) => { let c = 1; for (const x of v) { const t = c >> 25; c = ((c & 0x1ffffff) << 5) ^ x; [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => { if ((t >> i) & 1) c ^= g; }); } return c; };
  const resto = polymod([3, 3, 0, 2, 3, ...dados, 0, 0, 0, 0, 0, 0]) ^ 1;
  return 'bc1' + [...dados, ...[0, 1, 2, 3, 4, 5].map((i) => (resto >> (5 * (5 - i))) & 31)].map((x) => ALFABETO[x]).join('');
}

const bytes = (h) => Buffer.from(h.replace(/^0x/, ''), 'hex');
const k = (...p) => Buffer.from(keccak256(Buffer.concat(p)));
const palavra = (v) => bytes(BigInt(v).toString(16).padStart(64, '0'));
const alinhado = (h) => Buffer.concat([Buffer.alloc(32 - bytes(h).length), bytes(h)]);
export function hashEip3009(p, token) {
  const dominio = k(k(Buffer.from('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)')), k(Buffer.from(p.dominio.name)), k(Buffer.from(p.dominio.version)), palavra(p.dominio.chainId), alinhado(token));
  const mensagem = k(k(Buffer.from('TransferWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)')), alinhado(p.de), alinhado(p.para), palavra(p.valor), palavra(p.valido_depois), palavra(p.valido_antes), bytes(p.nonce));
  return k(Buffer.from([0x19, 0x01]), dominio, mensagem);
}

const IDS = ['btc-operacional', 'btc-sagrada-antiga', 'metamask-sagrada-adicional', 'base-operacional', 'base-sagrada-antiga', 'pos-quantica-atestacao'];
const PROMESSA = /(fundos|dinheiro|carteiras?)[^."]{0,40}(est[ãa]o?|ficam?|fica)\s+(protegid|segur)|[àa] prova de qu[âa]ntic|quantum[- ]?(proof|safe)|imune|resistente ao qu[âa]ntico/i;

export function verificar(mapa) {
  assert.equal(mapa.format, 'orum-exposicao-quantica/v1');
  assert.deepEqual(mapa.chaves.map((c) => c.id), IDS, 'faltam ou sobram chaves no mapa');
  assert.ok(!PROMESSA.test(JSON.stringify(mapa)), 'o mapa promete protecção');
  assert.match(mapa.nao_faz, /não protege dinheiro/);
  assert.ok(mapa.nao_cobre.length >= 5, 'falta dizer o que não cobre');
  let provadas = 0;
  for (const c of mapa.chaves) {
    assert.equal(c.protege_fundos, false, `${c.id}: nada neste mapa protege fundos`);
    assert.ok(['sim', 'nao_lido'].includes(c.exposta), `${c.id}: sem prova não se afirma que não está exposta`);
    if (c.fundos_lidos) { assert.ok(Number.isInteger(c.fundos_lidos.sats) && c.fundos_lidos.fontes.length >= 2 && c.fundos_lidos.lido_em, `${c.id}: saldo sem duas fontes e data`); }
    if (c.exposta === 'nao_lido') { assert.ok(!c.prova && c.nota, `${c.id}: o que não se leu não leva prova e diz porquê`); continue; }
    const p = c.prova;
    assert.ok(p?.visivel_em?.length, `${c.id}: falta dizer onde está à vista`);
    if (p.tipo === 'chave_publica_com_hash_do_endereco') assert.equal(enderecoP2wpkh(p.chave_publica), c.endereco, `${c.id}: a chave não é a do endereço`);
    else if (p.tipo === 'recuperavel_de_assinatura_eip191') assert.equal(recuperarEndereco(fs.readFileSync(p.mensagem, 'utf8').replace(/\n+$/, ''), p.assinatura), c.endereco.toLowerCase(), `${c.id}: a assinatura não recupera o endereço`);
    else if (p.tipo === 'recuperavel_de_assinatura_eip3009') {
      assert.equal(p.de.toLowerCase(), c.endereco.toLowerCase(), `${c.id}: a autorização é de outro endereço`);
      assert.equal(recuperarDeHash(hashEip3009(p, p.token), p.assinatura), c.endereco.toLowerCase(), `${c.id}: a assinatura não recupera o endereço`);
    } else if (p.tipo === 'chave_publica_publicada_de_proposito') {
      assert.equal(p.chave_publica, J('ancora/chave-pq.json').chaves.find((x) => x.estado === 'activa').chave_publica, `${c.id}: não é a chave publicada`);
      assert.match(c.nota, /não guarda fundos/);
    } else assert.fail(`${c.id}: tipo de prova desconhecido`);
    provadas++;
  }
  return { chaves: mapa.chaves.length, provadas_sem_rede: provadas, nao_lidas: mapa.chaves.length - provadas };
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], 'file://').href) {
  const real = J('economia/exposicao-quantica.json');
  const r = verificar(real);
  let estragos = 0;
  const mente = (nome, f) => { const m = structuredClone(real); f(m, (id) => m.chaves.find((c) => c.id === id)); assert.throws(() => verificar(m), undefined, `mentira não apanhada: ${nome}`); estragos++; };
  mente('fundos protegidos', (_, c) => { c('btc-operacional').protege_fundos = true; });
  mente('a chave pós-quântica protege o dinheiro', (_, c) => { c('pos-quantica-atestacao').protege_fundos = true; });
  mente('promessa em texto', (m) => { m.o_que_e += ' Os fundos estão protegidos.'; });
  mente('à prova de quântico', (m) => { m.ancoragem += ' O organismo é à prova de quântico.'; });
  mente('chave dita não exposta', (_, c) => { c('base-sagrada-antiga').exposta = 'nao'; });
  mente('chave exposta escondida', (m) => { m.chaves = m.chaves.filter((c) => c.id !== 'btc-operacional'); });
  mente('chave Bitcoin de outro endereço', (_, c) => { c('btc-operacional').prova.chave_publica = c('btc-sagrada-antiga').prova.chave_publica; });
  mente('assinatura do mandato alterada', (_, c) => { const p = c('metamask-sagrada-adicional').prova; p.assinatura = p.assinatura.slice(0, 20) + (p.assinatura[20] === 'a' ? 'b' : 'a') + p.assinatura.slice(21); });
  mente('valor da autorização alterado', (_, c) => { c('base-operacional').prova.valor = '10001'; });
  mente('autorização de outro endereço', (_, c) => { c('base-operacional').endereco = c('base-sagrada-antiga').endereco; });
  mente('outra chave pós-quântica', (_, c) => { c('pos-quantica-atestacao').prova.chave_publica = '0'.repeat(64); });
  mente('saldo com uma só fonte', (_, c) => { c('btc-operacional').fundos_lidos.fontes = ['mempool.space']; });
  mente('exposta sem prova', (_, c) => { delete c('btc-operacional').prova; });
  mente('limites retirados', (m) => { m.nao_cobre = []; });
  mente('fronteira retirada', (m) => { m.nao_faz = 'Cuida de tudo.'; });
  console.log(`Mapa de exposição quântica: ${JSON.stringify(r)}. Mentiras apanhadas: ${estragos}.`);
}
