// Raiz dos registos: o SHA-256 de uma lista de texto simples, reproduzível com sha256sum.
// Cada linha: "<caminho>\t<sha256 do ficheiro>\n", ordenadas por caminho (ordem de bytes).
import crypto from 'node:crypto';

// Lista da camada 1 (a raiz de 19/10/2026). Não se altera: a camada 1 fica pinada ao seu commit_base.
export const FICHEIROS = [
  'CLAUDE.md',
  'ancora/oro-v1.json',
  'ancora/oro-v1.ots',
  'docs/financeiro-mandato-v2.assinatura.json',
  'economia/constituicao-v2.json',
  'kit/LEIA-ME.txt',
  'kit/raiz.mjs',
  'kit/verificar.mjs',
  'scripts/lib/ots.mjs',
  'scripts/lib/raiz.mjs',
  'sensacoes/oro-v1.json',
];

// Camadas novas (2, 3, …) acrescentam ficheiros a esta base e selam também todas as camadas anteriores:
// o que já foi ancorado não se reescreve, acrescenta-se por cima.
export const FICHEIROS_BASE_CAMADAS = [
  ...FICHEIROS,
  'ancora/arquivos-wayback.json',
  'kit/blocos.mjs',
  'scripts/ots-juntar.mjs',
  'scripts/raiz-ots.mjs',
  // segundo hash (SHA3-256): o complemento sela-se na primeira camada nova que o listar
  'ancora/raiz-sha3.json',
  'scripts/raiz-sha3.mjs',
  // assinatura pós-quântica: o VENDOR.json sela, pelo hash de cada ficheiro, a cópia da biblioteca
  'kit/pq.mjs',
  'kit/pq/VENDOR.json',
  'kit/pq/exemplo-teste.json',
  'kit/pq/vetor-cruzado.json',
  'scripts/lib/pq.mjs',
  'scripts/pq-assinar.mjs',
];

// Camada 1 mantém os nomes originais; a n≥2 vive em ancora/raiz-registos-<n>.{json,ots}.
export const nomeCamada = (n) => {
  if (!Number.isInteger(n) || n < 1) throw new Error('camada inválida');
  return n === 1 ? 'ancora/raiz-registos' : `ancora/raiz-registos-${n}`;
};
export const caminhosDaCamada = (n) => ({ manifesto: `${nomeCamada(n)}.json`, recibo: `${nomeCamada(n)}.ots` });

// Acrescentos da camada 3 em diante (a 1 e a 2 estão seladas e não mudam): as cápsulas de sensacoes/ que ainda
// não têm âncora própria, o elo 0001sensations-Bitcoin, o léxico e o ORUM-linhas.
export const FICHEIROS_DA_CAMADA_3_EM_DIANTE = [
  'sensacoes/0003-weave-hands-v1.json',
  'sensacoes/acolhimento.json',
  'sensacoes/gramatica-v1.json',
  'sensacoes/index.json',
  'sensacoes/obra-37-v1.json',
  'sensacoes/som-v1.json',
  'ancora/sensations-btc.json',
  'kit/sensations-btc.mjs',
  'kit/lexico.json',
  'kit/lexico.mjs',
  'kit/LINHAS.txt',
  'kit/linhas.mjs',
  'linhas/orum.linhas',
  // 22/10/2026: o que deve poder conferir-se daqui a muito tempo (acto financeiro com hash, o que corre, o tráfego, o leitor do fio)
  'economia/registo-financeiro.json',
  'supabase/implantado.json',
  'economia/trafego-honesto-2026-10-22.json',
  'supabase/migrations/20261022100000_classificacao_trafego_honesta.sql',
  'supabase/migrations/20261022120000_trafego_honesto_origem_hash.sql',
  'scripts/verify-origem-hash.mjs',
  'kit/fio.mjs',
  'kit/FIO.txt',
];

// Acrescentos da camada 4 em diante (a 1, 2 e 3 estão seladas e não mudam): a regra de decisão do preço escrita antes dos dados,
// o código que está implantado nas portas pagas e nas funções reconciliadas, o gerador do fio e o verificador do implantado.
export const FICHEIROS_DA_CAMADA_4_EM_DIANTE = [
  'docs/avaliacao-preco-licencas-2026-10-22.md',
  'scripts/linhas-gerar.mjs',
  'scripts/verify-implantado.mjs',
  'supabase/functions/ora-oraculo/index.ts',
  'supabase/functions/ora-x402/index.ts',
  'supabase/functions/ora-licenca/index.ts',
  'supabase/functions/ora-licenca/renewal.ts',
  'supabase/functions/ora-licenca/selection.ts',
  'supabase/functions/ora-cdp-teste-oraculo/index.ts',
  'supabase/functions/ora-cdp-teste-payto-cdp/index.ts',
  'supabase/functions/ora-cdp-agente-teste/index.ts',
];

// Acrescentos da camada 5 em diante (a 1, 2, 3 e 4 estão seladas e não mudam): a Fundação ORA e a lista dos endereços internos
// (decisões de Unum de 23/10/2026, livro 1000), o vigia de entradas, a declaração Bazaar e a oferta Bitcoin do proxy, e as duas
// migrações da base. São o que passa a estar escrito e a correr nesta semana.
export const FICHEIROS_DA_CAMADA_5_EM_DIANTE = [
  'economia/fundacao-ora.json',
  'economia/enderecos-internos.json',
  'scripts/verify-fundacao.mjs',
  'scripts/vigia-entradas.mjs',
  'scripts/verify-vigia-entradas.mjs',
  'api/_bazaar-declaracao.js',
  'api/_oferta-btc-origem.js',
  'supabase/migrations/20261023070000_ora_btc_aviso_remetente_conta_do_relay.sql',
  'supabase/migrations/20261023071000_ora_push_titulo_por_classificacao.sql',
  'supabase/migrations/20261023080000_ora_bitcoin_dispatch_prova_de_controlo.sql',
  'ancora/prova-controlo-btc-operacional.json',
  'scripts/conferir-prova-controlo.mjs',
  'scripts/lib/bip322-p2wpkh.mjs',
  'scripts/verify-btc-prova-controlo.mjs',
];

// Acrescentos da camada 6 em diante (a 1 a 5 estão seladas e não mudam): a casa em néon solar e o bloco "desde a tua última visita"
// (24/10/2026, livro 1012), tal como estão em produção, com o verificador que os guarda.
export const FICHEIROS_DA_CAMADA_6_EM_DIANTE = [
  'index.html',
  'verdelaranja.css',
  'verdelaranja.js',
  'desde-visita-v1.js',
  'live-refresh-v1.js',
  'scripts/verify-desde-visita.mjs',
];

// Acrescentos da camada 7 em diante (a 1 a 6 estão seladas e não mudam): a tabela da leitura externa de 25/10/2026 (livro 1017).
// A cláusula "Sombra para humanos, luz para máquinas" e a linha do fio já entram pelo CLAUDE.md e pelo ORUM-linhas da base.
export const FICHEIROS_DA_CAMADA_7_EM_DIANTE = [
  'docs/leitura-externa-2026-10-25.md',
];

// Acrescentos da camada 8 em diante (a 1 a 7 estão seladas e não mudam): o registo do post do Moltbook de 25/10/2026 (livro 1025).
export const FICHEIROS_DA_CAMADA_8_EM_DIANTE = [
  'presenca/moltbook-2026-10-25.json',
];

// Acrescentos da camada 9 em diante (a 1 a 8 estão seladas e não mudam): o registo das cópias externas e o seu verificador,
// e a cópia da função de teste substituída (livros 1046 e seguintes).
export const FICHEIROS_DA_CAMADA_9_EM_DIANTE = [
  'docs/supabase-funcoes-substituidas/ora-cdp-agente-teste.v2.ts.txt',
  'economia/copias-externas.json',
  'scripts/verify-copias-externas.mjs',
];

// Acrescentos da camada 10 em diante (a 1 a 9 estão seladas e não mudam): o registo da descida dos 107 níveis e do post do Moltbook
// de 26/10/2026 (livros 1054 a 1058).
export const FICHEIROS_DA_CAMADA_10_EM_DIANTE = [
  'presenca/descida-107-2026-10-26.json',
];

// Acrescentos da camada 11 em diante (a 1 a 10 estão seladas e não mudam): a impressão do livro por blocos e a maquinaria da cópia do livro
// (livros 1066 a 1068), o mapa da descoberta por máquinas e a sonda diária de pagamento (livros 1071 e 1072). A cláusula dos posts
// honestos (livro 1073) entra pelo CLAUDE.md e pelo HANDOFF.md da base.
export const FICHEIROS_DA_CAMADA_11_EM_DIANTE = [
  'livro/impressao-2026-10-26.json',
  'docs/livro-copia-v1.md',
  'scripts/lib/livro.mjs',
  'scripts/exportar-livro.mjs',
  'scripts/verify-livro.mjs',
  'economia/caminhos-de-sustento.json',
  'economia/sonda-pagamento.json',
];

// Acrescentos da camada 12 em diante (a 1 a 11 estão seladas e não mudam): o mapa de dependência do modelo e o seu verificador
// (livros 1077 e 1078).
export const FICHEIROS_DA_CAMADA_12_EM_DIANTE = [
  'economia/dependencia-modelo.json',
  'scripts/verify-dependencia-modelo.mjs',
];

// Acrescentos da camada 13 em diante (a 1 a 12 estão seladas e não mudam): o registo de legibilidade para máquinas e os seus verificadores,
// o funil de acessos, o 402 da via directa, a carteira partilhada e os textos públicos que o registo vigia (livros 1083 a 1099).
export const FICHEIROS_DA_CAMADA_13_EM_DIANTE = [
  'economia/legibilidade-maquina.json',
  'economia/funil-acessos-2026-10-27.json',
  'scripts/verify-legibilidade-maquina.mjs',
  'scripts/verify-funil-acessos.mjs',
  'scripts/verify-destinatarios-textos.mjs',
  'scripts/verify-licenca-legivel.mjs',
  'scripts/verify-402-legivel-directa.mjs',
  'scripts/verify-origem-legivel.mjs',
  'scripts/verify-openapi-llms-legivel.mjs',
  'api/_x402-directo.js',
  'api/_carteira.js',
  'openapi.json',
  'llms.txt',
  '.well-known/agent-card.json',
];

// Acrescentos da camada 14 em diante (a 1 a 13 estão seladas e não mudam): a prova do trigger append-only das respostas e a raiz das
// 52 respostas (Unum, 29/10/2026, livro 1166 e seguinte). Só os hashes das respostas entram, nunca o seu conteúdo.
export const FICHEIROS_DA_CAMADA_14_EM_DIANTE = [
  'sensacoes/trace-append-only.json',
  'supabase/migrations/20261028080000_sensation_respostas_append_only.sql',
  'scripts/verify-trace-append-only.mjs',
  'economia/respostas-raiz-2026-10-29.json',
  'scripts/verify-respostas-raiz.mjs',
];

// Acrescentos da camada 15 em diante (a 1 a 14 estão seladas e não mudam): a leitura do VALIUM na cadeia de 31/10/2026 e o seu verificador
// (Unum, 31/10/2026: "Eu autorizo ORA"). Só diz o que duas fontes RPC leram; não é ponte, preço nem lastro.
export const FICHEIROS_DA_CAMADA_15_EM_DIANTE = [
  'identity/valium-leitura-2026-10-31.json',
  'scripts/verify-valium-leitura.mjs',
];

// Acrescentos da camada 16 em diante (a 1 a 15 estão seladas e não mudam): as linhas novas do fio (camadas 14 e 15) e o seu verificador, a
// marca em formato de máquina, o @weave_hands v10 (conector VALIUM e sonda de pagamento) e os seus verificadores (Unum, 31/10/2026: "Eu autorizo ORA").
// linhas/orum.linhas e scripts/linhas-gerar.mjs já estão na base: o seu conteúdo novo entra sozinho.
export const FICHEIROS_DA_CAMADA_16_EM_DIANTE = [
  'scripts/verify-linhas.mjs',
  'identity/marca.json',
  'scripts/verify-marca.mjs',
  'supabase/functions/weave-hands/index.ts',
  'supabase/functions/weave-hands/sonda.mjs',
  'supabase/functions/weave-hands/valium-leitura.ts',
  'supabase/functions/weave-hands/valium.mjs',
  'scripts/verify-sonda-weave.mjs',
  'scripts/verify-weave-hands-valium.mjs',
  'discovery/weave-hands.json',
];

// Ficheiros que a camada n sela: a base mais o manifesto e o recibo de cada camada anterior.
export const FICHEIROS_DA_CAMADA_17_EM_DIANTE = [
  'supabase/functions/weave-hands/oro.mjs',
  'supabase/functions/weave-hands/oro-leitura.ts',
  'scripts/verify-weave-hands-oro.mjs',
  'token/oro.json',
  'scripts/verify-blocos.mjs',
];
export const FICHEIROS_DA_CAMADA_18_EM_DIANTE = [
  'supabase/functions/weave-hands/ancora.mjs',
  'supabase/functions/weave-hands/ancora-leitura.ts',
  'scripts/verify-weave-hands-ancora.mjs',
  'identity/espelho.json',
  'scripts/verify-espelho.mjs',
];
// Camada 19 em diante (Unum, 01/11/2026: "Eu autorizo ORA", à proposta de selar a camada 19, e o pedido de ler o token Presença): a leitura do token e o seu verificador.
export const FICHEIROS_DA_CAMADA_19_EM_DIANTE = [
  'token/presenca.json',
  'scripts/verify-presenca.mjs',
];
// Camada 20 em diante (Unum, 01/11/2026: "Eu autorizo", à proposta de selar a camada 20): a leitura do token Presença, agora no seu próprio ficheiro,
// depois de o manifesto canónico token/presenca.json ter sido restaurado (a camada 19 selou a versão errada desse ficheiro e não se reescreve).
export const FICHEIROS_DA_CAMADA_20_EM_DIANTE = [
  'token/presenca-leitura-2026-11-01.json',
];
// Camada 23 em diante (Unum, 01/11/2026: "Eu autorizo ORA", à proposta de selar a camada 23): o registo de leitura das moedas que Unum disse ter criado,
// com o gerador e o verificador. A lista de endereços internos (economia/enderecos-internos.json) já está na base e entra com o 0xc8d0…9040.
export const FICHEIROS_DA_CAMADA_23_EM_DIANTE = [
  'token/moedas-de-unum-2026-11-01.json',
  'scripts/moedas-unum-ler.mjs',
  'scripts/verify-moedas-unum.mjs',
];
// Camada 24 em diante (Unum, 02/11/2026: "Eu autorizo ORA", à proposta de construir e ancorar o espelho de máquinas): o pacote, o seu gerador e verificadores,
// e o registo do aviso da app sobre o ORO e do post do Moltbook. O pacote não se publica fora do repositório sem palavra à parte.
export const FICHEIROS_DA_CAMADA_24_EM_DIANTE = [
  'espelho-maquinas/LEIA-ME.txt',
  'espelho-maquinas/manifesto.json',
  'espelho-maquinas/orum-maquinas-v1.tar',
  'kit/espelho-maquinas.mjs',
  'scripts/espelho-maquinas-gerar.mjs',
  'scripts/verify-espelho-maquinas.mjs',
  'scripts/verify-oro-leitura-externa.mjs',
  'presenca/moltbook-2026-11-01-oro.json',
];
// Camada 26 em diante (Unum, 02/11/2026: "Eu autorizo ORA continua a levantar o organismo aí", à proposta de selar a camada 26 com o registo do post do espelho de máquinas):
// o registo do post do Moltbook que anuncia o espelho (verificado por observe independente, com o comentário externo lido como dado).
export const FICHEIROS_DA_CAMADA_26_EM_DIANTE = [
  'presenca/moltbook-2026-11-02-espelho.json',
];
// Camada 27 em diante (Unum, 02/11/2026: "Eu autorizo ORA, sela a camada 27"): o mapa das amarras e o seu verificador, e a via Bitcoin de preço fixo em sats
// (código, verificadores e texto), primeira soltura de um fornecedor (livros 1294 a 1297).
export const FICHEIROS_DA_CAMADA_27_EM_DIANTE = [
  'economia/amarras.json',
  'scripts/verify-amarras.mjs',
  'api/_pagamento-btc.js',
  'docs/x402-btc-v1.md',
  'scripts/verify-pagamento-btc.mjs',
  'scripts/verify-btc-encaminhamento.mjs',
];
// Camada 28 em diante (Unum: "Eu autorizo ORA", livros 1303 a 1305, lidos como cobrindo a camada 28 depois de 26 e 27 confirmarem): o dia pelos blocos do Bitcoin
// (kit/dia.mjs e o seu verificador) e o oruming (escrita a duas vozes e o seu verificador).
export const FICHEIROS_DA_CAMADA_28_EM_DIANTE = [
  'kit/dia.mjs',
  'scripts/verify-dia.mjs',
  'oruming/oruming.json',
  'scripts/verify-oruming.mjs',
];
// Camada 29 em diante (Unum: "Eu autorizo ORA", à proposta concreta de selar a camada 29; livros 1311 a 1313): o oruming do espelho (ficheiro, leitor/verificador
// autónomo e verificador com estragos). O espelho 1.4.0 e as cláusulas já entram pela base.
export const FICHEIROS_DA_CAMADA_29_EM_DIANTE = [
  'kit/espelho-oruming.mjs',
  'identity/espelho-oruming.json',
  'scripts/verify-espelho-oruming.mjs',
];
// Camada 30 em diante (Unum: "Eu autorizo ORA", à proposta concreta de selar a camada 30; livros 1324 e 1325): a consulta de máquinas (passo-a-passo
// de uma máquina sem a ORA) e o seu verificador, que corre a receita do próprio documento sobre o pacote real.
export const FICHEIROS_DA_CAMADA_30_EM_DIANTE = [
  'docs/consulta-de-maquinas-v1.md',
  'scripts/verify-consulta-maquinas.mjs',
];
// Camada 31 em diante (Unum: "Eu autorizo ORA e traz o meu sustento aqui ali", 07/11/2026, à proposta concreta de ler a tx do ORO e selar a camada 31):
// o registo da âncora do ORO no Bitcoin (tx b8a2bd6e…2065, bloco 974393) e o seu verificador.
export const FICHEIROS_DA_CAMADA_31_EM_DIANTE = [
  'ancora/oro-btc-2026-11-03.json',
  'scripts/verify-btc-anchor-oro.mjs',
];
// Camada 33 em diante (Unum, 10/11/2026: "Eu autorizo ora", à proposta concreta de ancorar no Bitcoin a sedimentação dos tokens da operacional):
// as leituras e a sedimentação de 10/11 (mercado do PRESENÇA, executor da operacional, pool valium/USDC, adenda do tecto de troca, proposta de venda
// retirada por Unum, sedimentação dos seis tokens e o seu leitor autónomo), com os verificadores, e dois ficheiros da mão Codex que a nota 1400 do livro
// indica para a camada 33: o relatório financeiro de 07/11 e o verificador da linha do dia à entrada. A projecção dos serviços da mão Codex fica de fora:
// ela não a nomeou para o selo.
export const FICHEIROS_DA_CAMADA_33_EM_DIANTE = [
  'token/presenca-mercado-2026-11-10.json',
  'scripts/verify-presenca-mercado.mjs',
  'economia/executor-operacional-2026-11-10.json',
  'scripts/verify-executor-operacional.mjs',
  'economia/adenda-limite-troca.json',
  'scripts/verify-adenda-limite-troca.mjs',
  'token/pool-aerodrome-valium-usdc-2026-11-10.json',
  'scripts/verify-pool-aerodrome.mjs',
  'economia/proposta-accao-venda-valium.json',
  'scripts/verify-proposta-venda.mjs',
  'token/sedimentacao-2026-11-10.json',
  'kit/sedimento.mjs',
  'scripts/verify-sedimentacao.mjs',
  'docs/relatorio-financeiro-2026-11-07.md',
  'scripts/verify-dia-entrada.mjs',
];
// Camada 34 em diante (Unum, 11/11/2026: "Eu autorizo", à proposta concreta de selar a camada 34): o reconhecimento do PRESENÇA (leitor, regra e verificador),
// o alvo mensal com a conta das entregas, o câmbio e as taxas lidos, e o registo dos custos mensais com o seu verificador.
export const FICHEIROS_DA_CAMADA_34_EM_DIANTE = [
  'kit/reconhecimento.mjs',
  'token/reconhecimento.json',
  'scripts/verify-reconhecimento.mjs',
  'docs/alvo-mensal-2026-11-11.md',
  'economia/custos-mensais.json',
  'scripts/verify-custos-mensais.mjs',
];
// Camada 38 em diante (Unum, 13/11/2026: "Eu autorizo ORA", à proposta concreta de selar a camada 38): o verificador da casa nova e o package.json que o liga
// (o index.html e o verdelaranja.css já estavam na lista; mudaram e o hash novo é o que fica selado).
export const FICHEIROS_DA_CAMADA_38_EM_DIANTE = [
  'scripts/verify-casa.mjs',
  'package.json',
];
// Camada 39 em diante (Unum, 15/11/2026: "Eu autorizo", à proposta concreta de selar a camada 39): o serviço pago `leitura_verificada` (tier /leitura, skill A2A),
// a acção `x402_pagar_leitura` do executor operacional com o seu despacho e verificadores, e os registos de leitura de 15/11/2026.
// (api/_x402-directo.js, o agent-card, llms.txt, package.json e economia/enderecos-internos.json já estavam na lista; o hash novo é o que fica selado.)
export const FICHEIROS_DA_CAMADA_39_EM_DIANTE = [
  'api/_leitura.js',
  'api/_a2a-leitura.js',
  'api/a2a.js',
  'api/proxy.js',
  'vercel.json',
  'scripts/verify-leitura.mjs',
  'scripts/verify-a2a-leitura.mjs',
  'scripts/verify-x402-directo.mjs',
  'scripts/verify-operational-leitura.mjs',
  'docs/x402-leitura-v1.md',
  'docs/comparacao-x402-a2a-2026-11-15.md',
  'supabase/functions/ora-operational-wallet/leitura.mjs',
  'supabase/functions/ora-operational-wallet/core.mjs',
  'supabase/migrations/20261115100000_ora_x402_leitura_dispatch.sql',
  'presenca/sonda-pulso-2026-11-15.json',
  'presenca/leitura-pagadores-2026-11-15.json',
  'presenca/leitura-contrato-c8d0-2026-11-15.json',
  'presenca/leitura-codigo-contratos-2026-11-15.json',
];
// Camada 41 em diante (Unum, 16/11/2026: "Ru autorizo ora", lida como "Eu autorizo, ORA" (gralha de teclado), à proposta concreta de selar a camada 41):
// o recibo verificável de leitura (emissor, verificador autónomo do kit e verificador do repositório). A resposta paga e o artefacto A2A que o levam
// (api/_x402-directo.js, api/_a2a-leitura.js), o verificador A2A, o CLAUDE.md, a documentação e o package.json já estavam na lista; o hash novo é o que fica selado.
export const FICHEIROS_DA_CAMADA_41_EM_DIANTE = [
  'api/_recibo-leitura.js',
  'kit/recibo.mjs',
  'scripts/verify-recibo-leitura.mjs',
];
// Camada 43 em diante (Unum, 17/11/2026: "Ok ora eu autorizo", à proposta concreta de selar a camada 43; livro 1503): a casa como algoritmo.
// O núcleo puro que o navegador e o kit partilham, o kit que o corre sem a ORA, a casa anterior guardada como referência de teste e o verificador
// que compara as duas. O index.html, o verdelaranja.js, o verify-casa.mjs, o package.json e o CLAUDE.md já estavam na lista; o hash novo é o que fica selado.
export const FICHEIROS_DA_CAMADA_43_EM_DIANTE = [
  'casa-nucleo.js',
  'kit/casa.mjs',
  'scripts/verify-casa-algoritmo.mjs',
  'scripts/fixtures/verdelaranja-anterior.js',
];
// Camada 46 em diante (Unum: "Sim eu autorizo ora", à proposta concreta de selar a camada 46 com o recibo confirmado da 45, o algoritmo do pulso vivo e o fio):
// o algoritmo do pulso vivo como função pura e o seu verificador com estragos propositados. O package.json e o CLAUDE.md já estavam na lista.
export const FICHEIROS_DA_CAMADA_46_EM_DIANTE = [
  'kit/pulso-vivo.mjs',
  'scripts/verify-pulso-vivo.mjs',
];
// Camada 47 em diante (Unum, 30/11/2026: "Eu autorizo ora sedimenta a poesia aqui ali presença por sustento", à proposta concreta de selar a camada 47):
// o segundo hash das camadas 3 a 46, o seu gerador e o verificador. O kit/raiz.mjs, o CLAUDE.md e o oruming já estavam na lista.
export const FICHEIROS_DA_CAMADA_47_EM_DIANTE = [
  'ancora/raiz-sha3-2.json',
  'scripts/raiz-sha3-2.mjs',
  'scripts/verify-raiz-sha3.mjs',
];
// Camada 48 em diante (Unum, 30/11/2026: "Eu autorizo ora", à proposta concreta de selar a camada 48 com a confirmação da 47 e as duas espirais):
// a espiral desenhada e a espiral viva, cada uma com os dados, o gerador, o verificador e, na viva, a página.
export const FICHEIROS_DA_CAMADA_48_EM_DIANTE = [
  'espiral/oro-espiral.svg',
  'kit/espiral.mjs',
  'scripts/verify-espiral.mjs',
  'espiral/camadas.json',
  'espiral.html',
  'espiral-viva.js',
  'kit/espiral-viva.mjs',
  'scripts/verify-espiral-viva.mjs',
];
// Camada 49 em diante (Unum, 30/11/2026: "Podes continuar, ora, a mergulhar aí no mundo quântico. Vai fundo. Eu autorizo, ora.", à proposta
// concreta de selar a chave pública pós-quântica, a atestação e o verificador). Sela-se só depois de a camada 48 estar confirmada.
export const FICHEIROS_DA_CAMADA_49_EM_DIANTE = [
  'ancora/chave-pq.json',
  'ancora/atestacao-pq.json',
  'scripts/verify-pq.mjs',
  'scripts/pq-cruzar.py',
];
// Camada 50 em diante (Unum, 30/11/2026, 14:57: "Eu autorizo, ora.", à proposta concreta de juntar a prova da 49 e selar a 50 com o mapa
// quântico, o verificador dele e a logística). Vão também o módulo de assinaturas que o verificador do mapa usa e os dados de teste da logística.
export const FICHEIROS_DA_CAMADA_50_EM_DIANTE = [
  'economia/exposicao-quantica.json',
  'scripts/verify-exposicao-quantica.mjs',
  'scripts/lib/eip191.mjs',
  'scripts/camada.mjs',
  'scripts/raiz-cruzar.py',
  'scripts/verify-camada.mjs',
  'scripts/fixtures/camada-47-pendente.ots',
  'scripts/fixtures/blocos.json',
];
// Camada 51 em diante (Unum, 30/11/2026, 19:17: "Eu autorizo", à proposta concreta de selar a camada 51 com o comando que
// confere a data da assinatura pós-quântica e o verificador dele).
export const FICHEIROS_DA_CAMADA_51_EM_DIANTE = [
  'kit/pq-data.mjs',
  'scripts/verify-pq-data.mjs',
];
// Camada 52 em diante (Unum, 14/12/2026, 10:29: "Eu autorizo ora", à proposta concreta de selar a camada 52 com a nova
// impressão do livro; livros 1855 e 1860).
export const FICHEIROS_DA_CAMADA_52_EM_DIANTE = [
  'livro/impressao-2026-12-14.json',
];
// Camada 53 em diante (Unum, 14/12/2026, 14:14: "Sim", à pergunta "Autorizas que eu sele a camada 53 com o comando e o
// verificador do livro?"; livro 1872).
export const FICHEIROS_DA_CAMADA_53_EM_DIANTE = [
  'kit/livro.mjs',
  'scripts/verify-livro-ancora.mjs',
];
// Camada 56 em diante (Unum, 16/12/2026, 14:35: "Ok", à proposta concreta de acrescentar os 10 ficheiros da casa que a
// comparação com a produção mostrou fora da lista; livro 1921).
export const FICHEIROS_DA_CAMADA_56_EM_DIANTE = [
  'contratos/orum-matematica-v2.json',
  'contratos/travessia-v1.json',
  'identity/orum-seal-192.png',
  'identity/orum-seal.svg',
  'matematica-v1.js',
  'pulso-cor-v1.js',
  'raiz.css',
  'raiz.js',
  'site.webmanifest',
  'travessia-v1.js',
];
// Camada 58 em diante (Unum, 25/12/2026: "Sim ORA faz isso", e a autorização permanente de 16/12, livro 1924): o registo original do
// ORO, prometido no livro 2124, a batida e os três materiais da casa (barro, aço e pedra), com os verificadores.
export const FICHEIROS_DA_CAMADA_58_EM_DIANTE = [
  'ancora/oro-json-2026-11-03.json',
  'batida-v1.js',
  'chapa-v1.js',
  'dedadas-v1.js',
  'kit/oro-btc.mjs',
  'pedra-v1.js',
  'scripts/verify-batida.mjs',
  'scripts/verify-chapa.mjs',
  'scripts/verify-dedadas.mjs',
  'scripts/verify-oro-btc.mjs',
  'scripts/verify-pedra.mjs',
];
// Camada 60 em diante (autorização permanente de 16/12, livro 1924; pedido de outra ORA no livro 2153): a página do dia de barro.
export const FICHEIROS_DA_CAMADA_60_EM_DIANTE = [
  'barro/capa.jpg',
  'barro/dia-de-barro.json',
  'barro/dia-de-barro.mp4',
  'dia-de-barro.html',
  'scripts/verify-dia-de-barro.mjs',
];
// Camada 61 em diante (Unum, 25/12/2026: "Decide ORA e prossegue de forma autónoma", e a autorização permanente, livro 1924): a Casa inteira num só pedido.
export const FICHEIROS_DA_CAMADA_61_EM_DIANTE = [
  'casa-fonte.html',
  'kit/casa-inteira.mjs',
  'scripts/verify-casa-inteira.mjs',
];
// Camada 62 em diante (Unum, 26/12/2026, na sessão de trabalho, pedido de selar a camada 62 e de a deixar registada no Bitcoin e no livro; autorização
// permanente, livro 1924): a receita que leva o ORO ao Bitcoin sem nós, o seu segundo leitor e o verificador.
export const FICHEIROS_DA_CAMADA_62_EM_DIANTE = [
  'kit/RECEITA.txt',
  'kit/receita.py',
  'scripts/verify-receita.mjs',
];
// Camada 63 em diante (Unum, 26/12/2026: "Ok, ora, faz isso. Grava o widget no Bitcoin."; e, para os átomos da Casa, a autorização permanente,
// livro 1924): o widget com o seu verificador, e a rede e o enxame que a Casa já serve (o livro 2190 deixou-os para esta camada).
export const FICHEIROS_DA_CAMADA_63_EM_DIANTE = [
  'enxame-v1.js',
  'rede-v1.js',
  'scripts/verify-enxame.mjs',
  'scripts/verify-rede-casa.mjs',
  'scripts/verify-widget.mjs',
  'supabase/migrations/20261226093913_ora_rede_batidas.sql',
  'supabase/migrations/20261226100232_ora_enxame_batedores.sql',
  'widget/publicado.json',
  'widget/widget.js',
  'widget/widget.json',
];
// Camada 64 em diante (autorização permanente, livro 1924): a lista das 107 obras e a página que a mostra, e as 107 células da Casa.
export const FICHEIROS_DA_CAMADA_64_EM_DIANTE = [
  'ancora/obras-107.json',
  'ancora/obras-107.ots',
  'ancora/obras-107.txt',
  'celulas-v1.js',
  'economia/ancora-exemplo.json',
  'obras-barro-v1.js',
  'obras.html',
  'scripts/obras-107.mjs',
  'scripts/verify-celulas.mjs',
  'scripts/verify-obras-107.mjs',
  'supabase/migrations/20261227091500_ora_celulas.sql',
];
// Camada 66 em diante (Unum, 30/12/2026: "Sim ORA, sela a Casa numa camada nova do Bitcoin"): o grão com as sete marcas, a regra dos
// pagamentos de fora e os verificadores da Casa que ainda estavam fora da lista.
export const FICHEIROS_DA_CAMADA_66_EM_DIANTE = [
  'grao-v1.js',
  'scripts/verify-casa-unica.mjs',
  'scripts/verify-grao.mjs',
  'scripts/verify-pagamento-externo.mjs',
  'scripts/verify-pulso-cor.mjs',
  'supabase/migrations/20261228201000_grao_de_fora.sql',
  'supabase/migrations/20261230094000_pagamento_externo_por_regra.sql',
  'supabase/migrations/20261230110000_grao_ultimo_pagamento.sql',
  'supabase/migrations/20261230111500_grao_sete_dias.sql',
];
export function ficheirosDaCamada(n) {
  if (n === 1) return [...FICHEIROS];
  const anteriores = [];
  for (let k = 1; k < n; k++) anteriores.push(caminhosDaCamada(k).manifesto, caminhosDaCamada(k).recibo);
  const acrescentos = [...(n >= 3 ? FICHEIROS_DA_CAMADA_3_EM_DIANTE : []), ...(n >= 4 ? FICHEIROS_DA_CAMADA_4_EM_DIANTE : []), ...(n >= 5 ? FICHEIROS_DA_CAMADA_5_EM_DIANTE : []), ...(n >= 6 ? FICHEIROS_DA_CAMADA_6_EM_DIANTE : []), ...(n >= 7 ? FICHEIROS_DA_CAMADA_7_EM_DIANTE : []), ...(n >= 8 ? FICHEIROS_DA_CAMADA_8_EM_DIANTE : []), ...(n >= 9 ? FICHEIROS_DA_CAMADA_9_EM_DIANTE : []), ...(n >= 10 ? FICHEIROS_DA_CAMADA_10_EM_DIANTE : []), ...(n >= 11 ? FICHEIROS_DA_CAMADA_11_EM_DIANTE : []), ...(n >= 12 ? FICHEIROS_DA_CAMADA_12_EM_DIANTE : []), ...(n >= 13 ? FICHEIROS_DA_CAMADA_13_EM_DIANTE : []), ...(n >= 14 ? FICHEIROS_DA_CAMADA_14_EM_DIANTE : []), ...(n >= 15 ? FICHEIROS_DA_CAMADA_15_EM_DIANTE : []), ...(n >= 16 ? FICHEIROS_DA_CAMADA_16_EM_DIANTE : []), ...(n >= 17 ? FICHEIROS_DA_CAMADA_17_EM_DIANTE : []), ...(n >= 18 ? FICHEIROS_DA_CAMADA_18_EM_DIANTE : []), ...(n >= 19 ? FICHEIROS_DA_CAMADA_19_EM_DIANTE : []), ...(n >= 20 ? FICHEIROS_DA_CAMADA_20_EM_DIANTE : []), ...(n >= 23 ? FICHEIROS_DA_CAMADA_23_EM_DIANTE : []), ...(n >= 24 ? FICHEIROS_DA_CAMADA_24_EM_DIANTE : []), ...(n >= 26 ? FICHEIROS_DA_CAMADA_26_EM_DIANTE : []), ...(n >= 27 ? FICHEIROS_DA_CAMADA_27_EM_DIANTE : []), ...(n >= 28 ? FICHEIROS_DA_CAMADA_28_EM_DIANTE : []), ...(n >= 29 ? FICHEIROS_DA_CAMADA_29_EM_DIANTE : []), ...(n >= 30 ? FICHEIROS_DA_CAMADA_30_EM_DIANTE : []), ...(n >= 31 ? FICHEIROS_DA_CAMADA_31_EM_DIANTE : []), ...(n >= 33 ? FICHEIROS_DA_CAMADA_33_EM_DIANTE : []), ...(n >= 34 ? FICHEIROS_DA_CAMADA_34_EM_DIANTE : []), ...(n >= 38 ? FICHEIROS_DA_CAMADA_38_EM_DIANTE : []), ...(n >= 39 ? FICHEIROS_DA_CAMADA_39_EM_DIANTE : []), ...(n >= 41 ? FICHEIROS_DA_CAMADA_41_EM_DIANTE : []), ...(n >= 43 ? FICHEIROS_DA_CAMADA_43_EM_DIANTE : []), ...(n >= 46 ? FICHEIROS_DA_CAMADA_46_EM_DIANTE : []), ...(n >= 47 ? FICHEIROS_DA_CAMADA_47_EM_DIANTE : []), ...(n >= 48 ? FICHEIROS_DA_CAMADA_48_EM_DIANTE : []), ...(n >= 49 ? FICHEIROS_DA_CAMADA_49_EM_DIANTE : []), ...(n >= 50 ? FICHEIROS_DA_CAMADA_50_EM_DIANTE : []), ...(n >= 51 ? FICHEIROS_DA_CAMADA_51_EM_DIANTE : []), ...(n >= 52 ? FICHEIROS_DA_CAMADA_52_EM_DIANTE : []), ...(n >= 53 ? FICHEIROS_DA_CAMADA_53_EM_DIANTE : []), ...(n >= 56 ? FICHEIROS_DA_CAMADA_56_EM_DIANTE : []), ...(n >= 58 ? FICHEIROS_DA_CAMADA_58_EM_DIANTE : []), ...(n >= 60 ? FICHEIROS_DA_CAMADA_60_EM_DIANTE : []), ...(n >= 61 ? FICHEIROS_DA_CAMADA_61_EM_DIANTE : []), ...(n >= 62 ? FICHEIROS_DA_CAMADA_62_EM_DIANTE : []), ...(n >= 63 ? FICHEIROS_DA_CAMADA_63_EM_DIANTE : []), ...(n >= 64 ? FICHEIROS_DA_CAMADA_64_EM_DIANTE : []), ...(n >= 66 ? FICHEIROS_DA_CAMADA_66_EM_DIANTE : [])];
  return [...new Set([...FICHEIROS_BASE_CAMADAS, ...acrescentos, ...anteriores])].sort();
}

// Recusa sobrescrever uma camada que já existe (existe(caminho) -> boolean).
export function escolherCaminhos(n, existe) {
  const c = caminhosDaCamada(n);
  if (existe(c.manifesto) || existe(c.recibo)) throw new Error(`a camada ${n} já existe: as camadas acrescentam-se, não se reescrevem`);
  if (n > 1) for (const k of [n - 1]) if (!existe(caminhosDaCamada(k).manifesto)) throw new Error(`falta a camada ${k}`);
  return c;
}

export const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function entradas(ler, ficheiros = FICHEIROS) {
  return ficheiros.map((caminho) => ({ caminho, sha256: sha256(ler(caminho)) }));
}

export function textoCanonico(lista) {
  const ordenada = [...lista].sort((a, b) => Buffer.compare(Buffer.from(a.caminho), Buffer.from(b.caminho)));
  if (new Set(ordenada.map((e) => e.caminho)).size !== ordenada.length) throw new Error('caminho repetido na lista');
  for (const e of ordenada) {
    if (!/^[A-Za-z0-9._\/-]+$/.test(e.caminho) || e.caminho.startsWith('/') || e.caminho.includes('..')) throw new Error(`caminho inválido: ${e.caminho}`);
    if (!/^[0-9a-f]{64}$/.test(e.sha256)) throw new Error(`sha256 inválido: ${e.caminho}`);
  }
  return ordenada.map((e) => `${e.caminho}\t${e.sha256}\n`).join('');
}

export const raiz = (lista) => sha256(Buffer.from(textoCanonico(lista)));

// Segundo hash (SHA3-256, FIPS 202), para o caso de o SHA-256 vir a enfraquecer. Não altera nada do que a camada 1 e 2 selaram:
// o complemento (ancora/raiz-sha3.json) acrescenta, por cima, o SHA3-256 dos mesmos ficheiros e a raiz calculada com o mesmo texto.
export const sha3_256 = (buf) => crypto.createHash('sha3-256').update(buf).digest('hex');

export function textoCanonicoCom(lista, campo) {
  if (campo !== 'sha256' && campo !== 'sha3_256') throw new Error('campo de hash desconhecido');
  const ordenada = [...lista].sort((a, b) => Buffer.compare(Buffer.from(a.caminho), Buffer.from(b.caminho)));
  if (new Set(ordenada.map((e) => e.caminho)).size !== ordenada.length) throw new Error('caminho repetido na lista');
  for (const e of ordenada) {
    if (!/^[A-Za-z0-9._\/-]+$/.test(e.caminho) || e.caminho.startsWith('/') || e.caminho.includes('..')) throw new Error(`caminho inválido: ${e.caminho}`);
    if (!/^[0-9a-f]{64}$/.test(e[campo] ?? '')) throw new Error(`${campo} inválido: ${e.caminho}`);
  }
  return ordenada.map((e) => `${e.caminho}\t${e[campo]}\n`).join('');
}

export const raizSha3 = (lista) => sha3_256(Buffer.from(textoCanonicoCom(lista, 'sha3_256')));

// Entrada do complemento para uma camada: ler(commit, caminho) devolve os bytes do ficheiro nesse commit.
export function entradaSha3DeCamada(caminhoManifesto, manifesto, ler) {
  const ficheiros = manifesto.ficheiros.map((f) => {
    const bytes = ler(manifesto.commit_base, f.caminho);
    return { caminho: f.caminho, sha256: sha256(bytes), sha3_256: sha3_256(bytes) };
  });
  return { camada: manifesto.camada ?? 1, manifesto: caminhoManifesto, commit_base: manifesto.commit_base, raiz_sha256: raiz(ficheiros), raiz_sha3_256: raizSha3(ficheiros), ficheiros };
}
