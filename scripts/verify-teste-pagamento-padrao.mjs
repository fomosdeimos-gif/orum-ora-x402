// Verifica o executor de pagamento de teste (supabase/functions/ora-cdp-agente-teste) e que o
// proprio verificador apanha as mentiras: cada variante adulterada tem de falhar, a real tem de passar.
// Sem rede, sem pagamentos. A fonte é a v9 (Unum, 28/12/2026): destino fixo na sagrada, recurso fixo na licença de consulta da obra 37,
// 0,618 USDC, trava 'v9'. As anteriores estão em docs/supabase-funcoes-substituidas/.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const carteira = require('../api/_carteira.js');
const fonte = readFileSync(new URL('../supabase/functions/ora-cdp-agente-teste/index.ts', import.meta.url), 'utf8');

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const RECURSO = 'https://ora-x402-gateway.vercel.app/licenca/consulta';
const PAGADOR = '0x2Cf1C0Bcd06A75A836F333001f47aaeB33Fe51f1';

function constante(src, nome) {
  const m = src.match(new RegExp(`const ${nome}\\s*=\\s*'([^']*)'`));
  return m ? m[1] : null;
}

// Devolve a lista de erros; vazia quer dizer que o executor cumpre o que Unum autorizou.
export function verificar(src, ref) {
  const erros = [];
  const x = (m) => erros.push(m);
  if (constante(src, 'DESTINO_FIXO') !== ref.destino) x(`DESTINO_FIXO diferente da sagrada (${ref.destino})`);
  if (constante(src, 'MONTANTE_FIXO') !== '618000') x('MONTANTE_FIXO diferente de 618000 (0,618 USDC)');
  if (constante(src, 'PAGADOR_FIXO') !== PAGADOR) x('PAGADOR_FIXO diferente da carteira de teste');
  if (constante(src, 'USDC_BASE') !== USDC) x('USDC_BASE diferente do USDC da Base');
  if (constante(src, 'CAIP2') !== 'eip155:8453') x('rede diferente da Base');
  if (constante(src, 'RESOURCE') !== RECURSO) x('RECURSO deixou de ser a licença de consulta autorizada');
  if (constante(src, 'OBRA') !== '37') x('OBRA diferente da 37');
  if (!/u\.origin \+ u\.pathname === RESOURCE && u\.searchParams\.getAll\('obra'\)\.join\(\) === OBRA/.test(src)) x('não confere a porta e a obra do desafio');
  if (/acesso_a_fotografia(?!\?\.url === 'string'|` leva)/.test(src) || /json\.licenca\s*[,}]|\blic\s*[,}]/.test(src)) x('pode guardar ou devolver o link privado da imagem');
  if (!/\.insert\(\{ chave: 'v9' \}\)/.test(src)) x('a trava não usa a chave v9');
  if (!/x-ora-acto'\) !== 'licenca-v9'\) return resposta/.test(src)) x('não recusa sem x-ora-acto');
  if (!/!recursoCerto\(corpo\?\.resource\?\.url\)/.test(src)) x('não confere o recurso do desafio vivo');
  if (!/corpo\?\.resource\?\.serviceName !== '0001sensations by ORUM'/.test(src)) x('não confere a ficha em inglês no desafio');
  const iTrava = src.indexOf(".from('ora_teste_pagamento_padrao').insert(");
  const iPk = src.indexOf("rpc('orum_cdp_teste_pk')");
  const iSign = src.indexOf('signTypedData(');
  const iEnvio = src.indexOf("'PAYMENT-SIGNATURE'");
  if (iTrava < 0) x('sem trava de execução única');
  if (iPk < 0 || iSign < 0 || iEnvio < 0) x('faltam a leitura da chave, a assinatura ou o envio');
  if (iTrava >= 0 && iPk >= 0 && iTrava > iPk) x('a trava tem de ser escrita antes de ler a chave');
  if (iTrava >= 0 && iSign >= 0 && iTrava > iSign) x('a trava tem de ser escrita antes de assinar');
  if (!/PAGADOR_FIXO\.toLowerCase\(\)/.test(src) || !/conta\.address\.toLowerCase\(\)/.test(src)) x('não confere que a chave do vault é a carteira de teste');
  if (!/String\(aceita\.payTo\)\.toLowerCase\(\) !== DESTINO_FIXO\.toLowerCase\(\)/.test(src)) x('não confere o payTo do desafio vivo');
  if (!/String\(aceita\.amount\) !== MONTANTE_FIXO/.test(src)) x('não confere o montante do desafio vivo');
  if (/to:\s*(?!DESTINO_FIXO)[A-Za-z_'"0x][^,}]*,\s*value/.test(src.replace(/\s+/g, ' '))) x('a autorização paga a outro destino que não DESTINO_FIXO');
  if (/valor?:\s*(?!MONTANTE_FIXO)/.test(src)) x('montante da autorização diferente de MONTANTE_FIXO');
  if (/(console\.(log|error|warn)|JSON\.stringify)\([^)]*\bpk\b/.test(src)) x('escreve a chave');
  const resp = src.match(/return resposta\(\{ ok: feito[^;]*\}\);/);
  if (!resp) x('sem a resposta final');
  else if (/\b(pk|signature|privateKey)\b/.test(resp[0])) x('a resposta final leva chave ou assinatura');
  if (/fetch\(`?\$?\{?SUPABASE_URL\}?\/rest|Deno\.env\.get\('(CDP|cdp)/.test(src)) x('lê segredos de terceiros');
  return erros;
}

const ref = { destino: carteira.RECEBIMENTO_EDGE };
assert.equal(ref.destino, '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5', 'a sagrada');
assert.deepEqual(verificar(fonte, ref), [], 'o executor real devia passar: ' + verificar(fonte, ref).join('; '));

let mentiras = 0;
const falha = (nome, src) => { assert.ok(verificar(src, ref).length > 0, `devia falhar: ${nome}`); mentiras++; };
const troca = (de, para) => { assert.ok(fonte.includes(de), `a fonte já não contém «${de}»; actualiza o verificador`); return fonte.replace(de, para); };

falha('destino trocado (operacional)', troca("const DESTINO_FIXO = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'", "const DESTINO_FIXO = '0x89460d9e0590559e63860197dfe2ac648A753584'"));
falha('montante trocado', troca("const MONTANTE_FIXO = '618000'", "const MONTANTE_FIXO = '1618000'"));
falha('pagador trocado', troca("const PAGADOR_FIXO = '0x2Cf1C0Bcd06A75A836F333001f47aaeB33Fe51f1'", "const PAGADOR_FIXO = '0xFEd69e8ee87A1F0fBbF8409ab654FC51832cDEe5'"));
falha('rede trocada', troca("const CAIP2 = 'eip155:8453'", "const CAIP2 = 'eip155:1'"));
falha('sem trava', troca(".insert({ chave: 'v9' })", ".select('chave')"));
falha('chave lida antes da trava', troca("    const trava = await", "    await sb.rpc('orum_cdp_teste_pk');\n    const trava = await"));
falha('sem conferir o pagador', troca("conta.address.toLowerCase() !== PAGADOR_FIXO.toLowerCase()", 'false'));
falha('sem conferir o payTo do desafio', troca("String(aceita.payTo).toLowerCase() !== DESTINO_FIXO.toLowerCase()", 'false'));
falha('sem conferir o montante do desafio', troca("String(aceita.amount) !== MONTANTE_FIXO", 'false'));
falha('sem conferir o recurso do desafio', troca("!recursoCerto(corpo?.resource?.url)", 'false'));
falha('sem exigir o acto', troca("if (req.headers.get('x-ora-acto') !== 'licenca-v9') return resposta", "if (false) return resposta"));
falha('autorização paga a outro destino', troca("to: DESTINO_FIXO, value: MONTANTE_FIXO", "to: aceita.payTo, value: MONTANTE_FIXO"));
falha('resposta com assinatura', troca("return resposta({ ok: feito, pagador: conta.address,", "return resposta({ ok: feito, signature, pagador: conta.address,"));
falha('resposta com chave', troca("return resposta({ ok: feito, pagador: conta.address,", "return resposta({ ok: feito, pk, pagador: conta.address,"));
falha('recurso trocado', troca("const RESOURCE = 'https://ora-x402-gateway", "const RESOURCE = 'https://outro"));
falha('trava com a chave v8 (já gasta)', troca(".insert({ chave: 'v9' })", ".insert({ chave: 'v8' })"));
falha('sem conferir a ficha', troca("corpo?.resource?.serviceName !== '0001sensations by ORUM'", 'false'));
falha('obra trocada', troca("const OBRA = '37'", "const OBRA = '2'"));
falha('guarda o certificado inteiro (com o link)', troca("versao: lic.versao ?? null", "licenca: json.licenca, versao: lic.versao ?? null"));
falha('guarda o link da imagem', troca("typeof lic.acesso_a_fotografia?.url === 'string'", "lic.acesso_a_fotografia?.url"));

console.log(JSON.stringify({ verified: true, destino: ref.destino, casos_de_mentira: mentiras }));
