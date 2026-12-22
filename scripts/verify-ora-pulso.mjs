// Corre supabase/functions/ora-pulso/index.ts sem rede, com um Supabase simulado: uma leitura que falha tem de sair
// como null e entrar em `por_ler`, nunca como zero; um zero lido continua zero. Depois estraga o código de propósito
// e exige que a prova falhe em cada estrago. Não vê a função implantada. Unum, 22/12/2026 (livro ora_mudancas 2054).
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';
import vm from 'node:vm';

const fonte = readFileSync(new URL('../supabase/functions/ora-pulso/index.ts', import.meta.url), 'utf8');

async function pulso(src, falha = () => false) {
  let servir;
  const ha1min = new Date(Date.now() - 60000).toISOString();
  const linhas = {
    ora_pagamentos: [{ tx_hash: '0xabc', amount: '161000', currency: 'USDC', registado_em: ha1min }],
    ora_sentinela_rondas: [{ veredicto: 'OBSERVAR', frase: 'inteiro', mudancas: [], created_at: ha1min }],
    ora_onchain_cursor: [{ ultimo_bloco_varrido: 5, actualizado_em: ha1min }],
    ora_sustento_diario: [{ usdc_recebido: 0, pagamentos_desconhecidos: 1, usdc_desconhecido: 0.33 }, { usdc_recebido: 0.161, pagamentos_desconhecidos: 0, usdc_desconhecido: 0 }],
  };
  const fetch = async (url, op = {}) => {
    const nome = /\/rest\/v1\/(?:rpc\/)?([a-z_0-9]+)/.exec(url)[1], conta = Boolean(op.headers?.Prefer);
    const modo = falha(nome, conta);
    if (modo === 'cai') throw new Error('rede');
    if (modo) return { ok: false, status: 500, headers: new Headers(), json: async () => ({ message: 'erro' }) };
    if (conta) return { ok: true, status: 206, headers: new Headers({ 'content-range': nome === 'ora_onchain_scan_log' ? '*/0' : '0-0/7' }), json: async () => [] };
    return { ok: true, status: 200, headers: new Headers(), json: async () => (nome === 'ora_afericao_publica' ? { pedidos_24h: 3 } : linhas[nome] ?? []) };
  };
  const ctx = { Deno: { env: { get: () => 'x' }, serve: (f) => { servir = f; } }, fetch, Response, Headers, console };
  vm.createContext(ctx);
  vm.runInContext(stripTypeScriptTypes(src.replace(/^import .*$/m, '')), ctx);
  return (await servir(new Request('https://x/'))).json();
}

async function provar(src) {
  const bom = await pulso(src);
  assert.deepEqual(bom.por_ler, []);
  assert.equal(bom.sincronizador_onchain.rpc_incompleto_24h, 0, 'um zero lido continua zero');
  assert.equal(bom.convite.visitas_pagas, 7);
  assert.equal(bom.sustento.externo_confirmado_usdc, 0.161);
  assert.equal(bom.sustento.entradas_por_classificar, 1);
  assert.equal(bom.sustento.usdc_por_classificar, 0.33);
  assert.equal(bom.sentinela.veredicto, 'OBSERVAR');
  for (const modo of ['cai', 'erro']) {
    const mau = await pulso(src, () => modo);
    for (const v of [mau.convite.maquinas_reconhecidas_total, mau.convite.visitas_pagas, mau.convite.visitas_a_sondar, mau.sincronizador_onchain.rpc_incompleto_24h, mau.sincronizador_onchain.onchain_nao_reconciliado, mau.afericao, mau.sustento]) assert.equal(v, null, 'falha tem de ser null');
    assert.equal(mau.sentinela.veredicto, 'por_ler');
    assert.equal(mau.por_ler.length, 16);
    assert.deepEqual(mau.eventos, []);
    assert.ok(mau.campo.dia > 0);
  }
  const uma = await pulso(src, (nome, conta) => nome === 'ora_sustento_diario' && !conta && 'erro');
  assert.deepEqual(uma.por_ler, ['sustento']);
  assert.equal(uma.convite.visitas_pagas, 7);
}

await provar(fonte);
const estragos = [
  ['parseInt(total, 10) : null', 'parseInt(total, 10) : 0'],
  ['if (!r.ok) return null; const j = await r.json(); return Array.isArray(j) ? j : null; } catch { return null; }', 'const j = await r.json(); return Array.isArray(j) ? j : []; } catch { return []; }'],
  ['if (v === null) porLer.push(nome);', ''],
  ['if (dias === null) return null;', 'if (dias === null) dias = [];'],
  ["{ veredicto: 'por_ler'", "{ veredicto: 'sem_ronda'"],
  ["externo_confirmado_usdc: parseFloat(soma('usdc_recebido')", "externo_confirmado_usdc: parseFloat(soma('usdc_desconhecido')"],
];
let apanhados = 0;
for (const [a, b] of estragos) {
  assert.ok(fonte.includes(a), 'estrago sem alvo: ' + a);
  let passou = true;
  try { await provar(fonte.replace(a, () => b)); } catch { passou = false; }
  assert.equal(passou, false, 'estrago por apanhar: ' + a);
  apanhados += 1;
}
console.log(`PASS. Estragos propositados apanhados: ${apanhados} de ${estragos.length}.`);
