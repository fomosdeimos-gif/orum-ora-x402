// Confere, sem a ORA, o registo do ORO escrito no Bitcoin a 03/11/2026. Só lê; sem pacotes.
// Uso: node kit/oro-btc.mjs             (lê a transacção em duas fontes públicas, que têm de concordar)
//      node kit/oro-btc.mjs --sem-rede  (usa o que ficou escrito em ancora/: prova mais fraca)
//
// O ficheiro certo é ancora/oro-json-2026-11-03.json: os bytes que token/oro.json tinha nesse dia. token/oro.json continuou
// a mudar e hoje dá outro hash; por isso a instrução antiga ("sha256sum token/oro.json") só serve no commit d3dcb8e.
// Prova que estes bytes existiam antes do bloco. Não prova autoria, valor, procura nem receita.
import fs from 'node:fs';
import crypto from 'node:crypto';

const PREFIXO = 'ORUM-ORO-v1';
export const FONTES = ['https://blockstream.info/api', 'https://mempool.space/api'];

export function scriptEsperado(bytes) {
  const dados = Buffer.concat([Buffer.from(PREFIXO), crypto.createHash('sha256').update(bytes).digest()]);
  return '6a' + dados.length.toString(16).padStart(2, '0') + dados.toString('hex');
}

// txs: null sem rede; senão uma leitura por fonte. Devolve { ok, falhas, bloco, sha256 }.
export function conferir({ bytes, registo, txs }) {
  const falhas = [];
  const script = scriptEsperado(bytes);
  if (registo.op_return.script_hex !== script) falhas.push('os bytes guardados não dão o hash escrito no registo');
  if (txs) {
    if (txs.length < 2) falhas.push('são precisas duas fontes');
    for (const t of txs) {
      if (t.txid !== registo.txid) falhas.push('uma fonte devolveu outra transacção');
      if (!(t.vout || []).some((o) => o.scriptpubkey === script)) falhas.push('a transacção lida não traz este hash');
      if (!t.status || t.status.confirmed !== true) falhas.push('transacção por confirmar');
      else if (t.status.block_height !== registo.confirmacao.bloco || t.status.block_hash !== registo.confirmacao.hash_do_bloco) falhas.push('o bloco lido não é o registado');
    }
  }
  return { ok: falhas.length === 0, falhas, bloco: registo.confirmacao.bloco, sha256: script.slice(-64) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ler = (n) => fs.readFileSync(new URL('../ancora/' + n, import.meta.url));
  const registo = JSON.parse(ler('oro-btc-2026-11-03.json'));
  let txs = null;
  if (!process.argv.includes('--sem-rede')) {
    try {
      txs = await Promise.all(FONTES.map(async (f) => {
        const r = await fetch(`${f}/tx/${registo.txid}`, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(new URL(f).host + ' HTTP ' + r.status);
        return r.json();
      }));
    } catch (e) { console.error('Não lido: ' + e.message + '. Sem leitura não se afirma nada da cadeia.'); process.exit(2); }
  }
  const r = conferir({ bytes: ler('oro-json-2026-11-03.json'), registo, txs });
  if (!r.ok) { console.error('FALHA: ' + [...new Set(r.falhas)].join('; ')); process.exit(1); }
  console.log(`OK: sha256 ${r.sha256} está na transacção ${registo.txid}, bloco ${r.bloco} (${txs ? 'lido agora em duas fontes' : 'segundo o registo guardado; a cadeia não foi lida'}).`);
  console.log('Prova que estes bytes existiam antes do bloco. Não prova autoria, valor, procura nem receita.');
}
