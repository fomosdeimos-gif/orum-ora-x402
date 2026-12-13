// ORA 12/12/2026 (Unum: "Eu autorizo"): a oferta das licencas diz o que chega (formato e pixeis registados) e o manifesto x402
// passa a listar a /leitura. So acrescenta campos ao corpo JSON; nao toca em preco, payTo, cabecalhos nem pagamento. Falha segura.
const { tierFor, WALLET } = require('./_x402-directo');
const registo = require('../licenca-ficheiros.json');

const POR_ID = new Map(registo.obras.map((o) => [String(o.id), o]));
function ficheiro(obra) {
  const f = obra && POR_ID.get(String(obra.id));
  if (!f || f.sha256 !== obra.sha256 || !f.largura_px || !f.altura_px) return null; // sem coincidencia de sha, silencio
  return { formato: f.formato, largura_px: f.largura_px, altura_px: f.altura_px, fonte: registo.fonte };
}
function recursoLeitura(origin) {
  const t = tierFor('ora-leitura', '').tier;
  const url = `${origin}${t.path}`;
  return { resource: url, type: 'http', method: 'GET', description: t.descricao,
    accepts: [{ scheme: 'exact', network: 'eip155:8453', amount: t.atomic.toString(), maxAmountRequired: t.atomic.toString(), resource: url,
      description: t.descricao, mimeType: 'application/json', payTo: WALLET, maxTimeoutSeconds: 300,
      asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', extra: { name: 'USD Coin', version: '2' } }] };
}
function acrescentar(base, rest, status, text, origin) {
  try {
    const r = String(rest || '').replace(/^\/+/, '');
    const manifesto = base === 'ora-x402' && r === '.well-known/x402.json' && status === 200;
    if (!manifesto && !(base === 'ora-licenca' && (status === 402 || status === 200))) return text;
    const body = JSON.parse(text);
    let mudou = false;
    if (manifesto) {
      if (!body.catalogo_unico) { body.catalogo_unico = `${origin}/catalogo.json`; mudou = true; }
      if (Array.isArray(body.resources) && !body.resources.some((x) => String(x.resource).endsWith('/leitura'))) { body.resources.push(recursoLeitura(origin)); mudou = true; }
    } else {
      for (const obra of [body.obra, ...(Array.isArray(body.obras) ? body.obras : [])]) {
        const f = ficheiro(obra);
        if (f) { obra.ficheiro = f; mudou = true; }
      }
    }
    return mudou ? JSON.stringify(body) : text;
  } catch { return text; }
}
module.exports = { acrescentar, ficheiro };
