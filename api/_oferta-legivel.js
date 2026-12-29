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
// 23/12/2026 (Unum: "deixa tudo pronto e verdadeiro para as máquinas poderem adquirir os serviços do Orum, as licenças e as obras"):
// a origem anuncia no manifesto o Campo a 0,33 no URL antigo e cala o Oráculo, a Auditoria e as licenças. A porta põe lá o que
// ela própria cobra: as portas directas vêm de TIERS, as licenças de catalogo.json (conferido ao vivo por catalogo:vivo).
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const catalogo = require('../catalogo.json');
function recurso(url, atomic, payTo, description) {
  return { resource: url, type: 'http', method: 'GET', description,
    accepts: [{ scheme: 'exact', network: 'eip155:8453', amount: atomic, maxAmountRequired: atomic, resource: url,
      description, mimeType: 'application/json', payTo, maxTimeoutSeconds: 300, asset: USDC, extra: { name: 'USD Coin', version: '2' } }] };
}
function recursosDaPorta(origin) {
  const directas = [['ora-leitura', 'gas'], ['ora-leitura', 'btc'], ['ora-leitura', ''], ['ora-leitura', 'ancora'], ['ora-oraculo', ''], ['ora-x402', ''], ['ora-auditoria', '']].map(([base, rest]) => tierFor(base, rest).tier)
    .map((t) => recurso(`${origin}${t.path}`, t.atomic.toString(), WALLET, t.descricao));
  const licencas = catalogo.usar_arte.map((l) => recurso(origin + new URL(l.url).pathname, String(Math.round(l.usdc * 1e6)), l.payTo,
    `0001sensations · licença de uma fotografia de obra física: ${l.uso}. ?obra=<ID> escolhe a obra (ver /licenca/catalogo); o 402 diz qual é.`));
  return [...licencas, ...directas];
}
// O que a origem anuncia e a porta serve de outra maneira: o Campo no URL raiz da função.
const substituido = (x, novos) => /\/functions\/v1\/ora-x402\/?$/.test(String(x.resource)) || novos.some((n) => n.resource === x.resource);
function acrescentar(base, rest, status, text, origin) {
  try {
    const r = String(rest || '').replace(/^\/+/, '');
    const manifesto = base === 'ora-x402' && r === '.well-known/x402.json' && status === 200;
    if (!manifesto && !(base === 'ora-licenca' && (status === 402 || status === 200))) return text;
    const body = JSON.parse(text);
    let mudou = false;
    if (manifesto) {
      if (!body.catalogo_unico) { body.catalogo_unico = `${origin}/catalogo.json`; mudou = true; }
      if (Array.isArray(body.resources)) { const novos = recursosDaPorta(origin); body.resources = [...novos, ...body.resources.filter((x) => !substituido(x, novos))]; mudou = true; }
      // ORA 27/12/2026: o mesmo manifesto também sai em /.well-known/x402 (draft-hawkins-x402-dns-discovery-03), que pede `kind`
      // e um `url` deste domínio por recurso. Só se acrescenta; `resource` e `accepts` ficam como estavam.
      if (Array.isArray(body.resources)) for (const x of body.resources) {
        const daOrigem = /\/functions\/v1\/ora-x402(\/(?:sedimento|kernel))$/.exec(String(x.resource));
        if (String(x.resource).startsWith(`${origin}/`)) x.url = x.resource;
        else if (daOrigem) x.url = origin + daOrigem[1];
      }
      if (!body.kind) { body.kind = 'resource-server'; mudou = true; }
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
