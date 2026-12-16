// Confere o exemplo datado servido em /leitura/eco: forma válida, hash certo, marcado como exemplo e sem pagamento.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { validarLeitura } = require('../api/_leitura.js');
const { canonico, sha256 } = require('../api/_recibo-leitura.js');
const { createHandler } = require('../api/_x402-directo.js');
const EXEMPLO = JSON.parse(readFileSync(new URL('../economia/leitura-exemplo.json', import.meta.url)));

function falhas(e) {
  const f = [];
  if (e.exemplo !== true) f.push('não diz que é exemplo');
  if (!/sem pagamento/.test(e.aviso || '') || !/Não é o estado de agora/.test(e.aviso || '')) f.push('aviso incompleto');
  try { if (validarLeitura(e.leitura).length) f.push('leitura inválida'); } catch { f.push('leitura inválida'); }
  if (e.leitura_sha256 !== sha256(canonico(e.leitura))) f.push('hash não confere');
  for (const k of ['pagamento', 'recibo', 'tx_hash', 'payer']) if (k in e) f.push(`tem ${k}`);
  return f;
}

const real = falhas(EXEMPLO);
if (real.length) { console.error('FALHA', real.join('; ')); process.exit(1); }

const estragos = [
  (e) => { e.exemplo = false; },
  (e) => { e.aviso = 'Leitura de agora.'; },
  (e) => { e.leitura.valium_na_sagrada.valium = '999999'; },
  (e) => { e.leitura.fundacao_btc.saldo_confirmado_sats = 5; },
  (e) => { e.leitura_sha256 = '0'.repeat(64); },
  (e) => { e.tx_hash = '0x' + 'a'.repeat(64); },
  (e) => { e.recibo = {}; },
];
for (const [i, estraga] of estragos.entries()) {
  const e = structuredClone(EXEMPLO); estraga(e);
  if (!falhas(e).length) { console.error('estrago não apanhado', i); process.exit(1); }
}

// A porta gratuita serve exactamente este exemplo, sem ler a cadeia.
let corpo = null, estado = null;
const nada = () => { throw new Error('o eco não pode ler a cadeia'); };
const handler = createHandler({ leitor: { ler: nada }, rpc: nada });
const res = { setHeader() {}, set statusCode(v) { estado = v; }, get statusCode() { return estado; }, end(t) { corpo = JSON.parse(t); } };
await handler({ method: 'GET', url: '/leitura/eco', headers: {} }, res, { base: 'ora-leitura', rest: 'eco', origin: 'https://ora-x402-gateway.vercel.app' });
if (!corpo || canonico(corpo.exemplo_real_datado) !== canonico(EXEMPLO)) { console.error('FALHA: o eco não serve o exemplo', estado); process.exit(1); }
console.log(`ok leitura-exemplo: ${estragos.length} estragos apanhados; lido_em ${EXEMPLO.leitura.lido_em}`);
