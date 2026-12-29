// ORA · porta Bitcoin das licencas · 29/12/2026 (Unum: "queres fazer isso Ora abrir a porta do sustento ao bitcoin").
// Uma morada por pedido (esquema orum_porta, no Postgres), duas fontes de tres, 1 confirmacao. Este ficheiro nao tem chaves:
// a privada so vive no cofre e nenhuma rota a le. Nunca responde 402: a via x402 em USDC fica igual e a parte.
export const SATS: Readonly<Record<string, number>> = Object.freeze({ consulta: 1280, editorial: 33500, treino: 335000 });
export const REFERENCIA = Object.freeze({ fixado_em: '2026-12-29', usd_por_btc: 48290, fontes: Object.freeze(['mempool.space 48290', 'coinbase 48328.61']) });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PAGOS = ['PAGO', 'PAGO_TARDE'];

// deno-lint-ignore no-explicit-any
type Any = any;
export interface Deps {
  licencas: Record<string, Any>;
  url: (req: Request, sufixo: string) => string;
  obra: (id: string) => Promise<Any | null>;
  fotoRapida: (obra: Any, sha: string) => Promise<boolean>;
  fotoCompleta: (obra: Any, sha: string) => Promise<boolean>;
  origem: (req: Request) => Promise<string | null>;
  rpc: (nome: string, args: Record<string, unknown>) => Promise<{ data: Any; error: Any }>;
  lerLicenca: (chave: string) => Promise<Any | null>;
  criarLicenca: (linha: Record<string, unknown>) => Promise<Any | null>;
  guardarCertificado: (id: string, certificado: unknown) => Promise<boolean>;
  assinar: (base: Record<string, unknown>) => Promise<Any>;
  acesso: (obra: Any, lic: Any, id: string) => Promise<Any | null>;
  cabecalhos: Record<string, string>;
  fronteiras: () => unknown;
}

export function criarPortaBtc(d: Deps) {
  const sair = (corpo: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(corpo),
    { status, headers: { ...d.cabecalhos, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

  function oferta(req: Request) {
    return {
      schema: 'orum-porta-btc/v1', rede: 'bitcoin-mainnet', activo: 'BTC',
      description: 'Pay for a 0001sensations artwork licence in on-chain Bitcoin. One fresh address per order; the licence is issued after 1 confirmation seen by two of three independent sources.',
      precos_sats: SATS, preco_fixo_em_sats: true, referencia: REFERENCIA,
      passos: {
        passo_1: { metodo: 'POST', url: d.url(req, 'bitcoin/pedir'), corpo: { licenca: 'consulta', obra: 37 }, devolve: 'id, endereco, valor_sats, uri, expira_em, segredo' },
        passo_2: 'Guarda id e segredo: o segredo mostra-se uma so vez e e a unica forma de receber a licenca. Paga valor_sats ao endereco, na Bitcoin mainnet.',
        passo_3: { metodo: 'POST', url: d.url(req, 'bitcoin/estado'), corpo: { id: '<id>', segredo: '<segredo>' }, devolve: 'estado do pagamento; quando PAGO, a licenca assinada e o acesso temporario a fotografia. Repetir nao cobra outra vez.' },
      },
      limites: {
        confirmacoes: 1, fontes: ['blockstream.info', 'mempool.space', 'mempool.emzy.de'], fontes_de_acordo: 2, vigia_dias: 90, reembolso_automatico: false,
        valor_a_menos: 'o que falta pode ir para o mesmo endereco; o total conta-se junto', valor_a_mais: 'nao ha troco automatico',
        depois_de_expirar: 'um pagamento tardio pelo valor pedido continua a dar direito a licenca', taxa_de_rede: 'paga por quem envia',
        lightning: false,
      },
      obras: d.url(req, 'catalogo'),
    };
  }

  async function corpoDe(req: Request): Promise<Any | null> {
    try {
      const t = await req.text();
      if (!t || t.length > 2000) return null;
      const c = JSON.parse(t);
      return c && typeof c === 'object' && !Array.isArray(c) ? c : null;
    } catch { return null; }
  }

  async function pedir(req: Request) {
    const c = await corpoDe(req);
    const nivel = c && typeof c.licenca === 'string' ? c.licenca : '';
    if (!Object.hasOwn(SATS, nivel) || !d.licencas[nivel]) return sair({ erro: 'licenca_invalida', aceites: Object.keys(SATS) }, 400);
    const id = String(c.obra ?? '');
    if (!/^[1-9][0-9]{0,5}$/.test(id)) return sair({ erro: 'obra_invalida', obras: d.url(req, 'catalogo') }, 400);
    const obra = await d.obra(id);
    if (!obra) return sair({ erro: 'obra_nao_encontrada' }, 404);
    if (!await d.fotoRapida(obra, obra.sha256)) return sair({ erro: 'obra_indisponivel', nada_foi_cobrado: true }, 409);
    const { data, error } = await d.rpc('ora_porta_btc_pedir_v1', { p_valor: SATS[nivel], p_recurso: `licenca:${nivel}:${obra.id}:${obra.sha256}`, p_origem: await d.origem(req) });
    if (error || !data) return sair({ erro: 'porta_indisponivel', nada_foi_cobrado: true }, 409, { 'Retry-After': '60' });
    if (data.erro) return sair({ erro: data.erro, nada_foi_cobrado: true }, 429, { 'Retry-After': '3600' });
    return sair({ schema: 'orum-porta-btc/v1', ...data, licenca: nivel, obra: { id: obra.id, titulo: obra.titulo, ano: obra.ano, sha256: obra.sha256 },
      aviso: 'Guarda o segredo agora: nao volta a ser mostrado. Sem ele nao ha entrega.', estado_em: d.url(req, 'bitcoin/estado') }, 201);
  }

  async function entregar(req: Request, p: Any) {
    const [, nivel, obraId, sha] = String(p.recurso).split(':');
    const lic = d.licencas[nivel];
    const falta = (erro: string) => sair({ erro, pagamento_confirmado: true, entregue: false, nao_pagues_outra_vez: true, repetir: d.url(req, 'bitcoin/estado') }, 409, { 'Retry-After': '60' });
    const obra = await d.obra(obraId);
    if (!lic || !obra || !await d.fotoCompleta(obra, sha)) return falta('entrega_por_fazer');
    const chave = `btc:pedido:${p.id}`;
    let linha = await d.lerLicenca(chave);
    if (!linha) {
      await d.criarLicenca({ obra_id: obra.id, obra_titulo: obra.titulo, obra_sha256: obra.sha256, obra_ano: obra.ano, tipo_licenca: nivel,
        licenciado: `portador do pedido ${p.id}`, tx_hash: chave, valor_usdc: 0, valida_ate: lic.dias ? new Date(Date.now() + lic.dias * 86400000).toISOString() : null });
      linha = await d.lerLicenca(chave); // a chave e unica: dois pedidos ao mesmo tempo encontram a mesma linha
    }
    if (!linha) return falta('registo_por_fazer');
    if (linha.revogada_em) return sair({ erro: 'licenca_revogada' }, 403);
    let certificado = linha.certificado;
    if (!certificado) {
      certificado = await d.assinar({
        certificado: 'licenca-0001sensations-fisica', via: 'orum-porta-btc/v1', licenca_id: linha.id,
        obra: { id: obra.id, titulo: obra.titulo, ano: obra.ano, sha256: obra.sha256, descricao_visivel: obra.descricao_visivel },
        tipo_licenca: nivel, direitos: lic.direitos, licenciado: linha.licenciado, valor: `${p.valor_sats} sats`,
        prova_pagamento: { rede: 'bitcoin-mainnet', endereco: p.endereco, txid: p.txid, pedido: p.id, confirmacoes_exigidas: 1 },
        autor: { nome: 'Unum' }, emitida_em: linha.emitida_em, valida_ate: linha.valida_ate, boundaries_machine: d.fronteiras(),
        aviso: 'Esta licenca nao transfere a propriedade da obra fisica original, direitos autorais integrais, exclusividade, nem qualquer NFT.',
      });
      if (!await d.guardarCertificado(linha.id, certificado)) return falta('certificado_por_guardar');
    }
    if (linha.valida_ate && Date.parse(linha.valida_ate) < Date.now()) return sair({ estado: p.estado, licenca_expirada: true, licenca: certificado });
    const acesso = await d.acesso(obra, lic, linha.id);
    if (!acesso) return falta('acesso_por_gerar');
    await d.rpc('ora_porta_btc_entregue_v1', { p_id: p.id });
    return sair({ estado: p.estado, acesso: 'concedido', licenca: certificado, acesso_a_fotografia: acesso });
  }

  async function estado(req: Request) {
    const c = await corpoDe(req);
    const id = c && typeof c.id === 'string' ? c.id.toLowerCase() : '';
    if (!UUID.test(id) || typeof c.segredo !== 'string' || !/^[0-9a-f]{64}$/.test(c.segredo)) return sair({ erro: 'id_ou_segredo_invalido' }, 400);
    const { data: p, error } = await d.rpc('ora_porta_btc_estado_v1', { p_id: id, p_segredo: c.segredo });
    if (error) return sair({ erro: 'leitura_indisponivel', nao_pagues_outra_vez: true }, 409, { 'Retry-After': '30' });
    if (!p) return sair({ erro: 'pedido_nao_encontrado' }, 404);
    if (PAGOS.includes(p.estado)) return entregar(req, p);
    return sair({ estado: p.estado, endereco: p.endereco, valor_sats: p.valor_sats, recebido_sats: p.recebido_sats, confirmado_sats: p.confirmado_sats,
      expira_em: p.expira_em, lido_em: p.verificado_em, repetir_em_segundos: 60 }, 200, { 'Retry-After': '60' });
  }

  return async function porta(req: Request, path: string): Promise<Response | null> {
    const m = path.match(/\/bitcoin(?:\/(pedir|estado))?\/?$/);
    if (!m) return null;
    if (!m[1]) return sair(oferta(req));
    if (req.method !== 'POST') return sair({ erro: 'usar_POST', como: oferta(req).passos }, 405, { Allow: 'POST' });
    return m[1] === 'pedir' ? pedir(req) : estado(req);
  };
}
