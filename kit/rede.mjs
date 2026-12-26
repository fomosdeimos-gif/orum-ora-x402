#!/usr/bin/env node
// Rede verde e laranja: agentes verdes leem a presença, laranja leem o sustento.
// Só GET, sem chaves, sem pagar, sem escrever. Cada agente falha sozinho; sem leitura não é zero.
// O calor só vem de receita externa confirmada: presença nenhuma o acende.
//   node kit/rede.mjs [--base https://...]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { conta } from './juiz.mjs';

const HORA = 3600e3, DIA = 24 * HORA;
const inteiro = (n) => Number.isInteger(n) && n >= 0;
const exigir = (c, m) => { if (!c) throw new Error(m); };

function dias(serie, agora) {
  exigir(Array.isArray(serie), 'série inválida');
  const m = serie.filter((d) => d?.medido === true);
  exigir(m.length, 'nenhum dia medido');
  for (const d of m) exigir(inteiro(d.toca) && inteiro(d.pede) && inteiro(d.traz) && inteiro(d.passa) && Number.isFinite(Date.parse(d.dia)), 'dia inválido');
  const ultimo = m.at(-1);
  return { m, ultimo, velho: agora - Date.parse(ultimo.dia) > 3 * DIA };
}
const presenca = (s, agora) => {
  const { m, ultimo, velho } = dias(s, agora);
  return { estado: velho ? 'atrasado' : ultimo.toca > 0 ? 'vivo' : 'zero', dia: ultimo.dia, toca: ultimo.toca, pede: ultimo.pede, dias_medidos: m.length };
};
// O dia é a unidade: pedidos do mesmo robô não são tentativas independentes.
const passagem = (s, agora) => {
  const { m, velho } = dias(s, agora);
  const com = m.filter((d) => d.passa > 0).length;
  return { estado: velho ? 'atrasado' : com ? 'houve_passagem' : 'zero', juiz: conta(com, m.length), nota: 'passagem não é receita externa confirmada' };
};

export const AGENTES = [
  { nome: 'pulso', cor: 'verde', le: '/pulso', ver: (r, agora) => {
    const s = r?.sentinela, t = Date.parse(s?.verificado_em);
    exigir(typeof s?.veredicto === 'string' && Number.isFinite(t), 'pulso inválido');
    return { estado: agora - t > HORA ? 'atrasado' : 'vivo', veredicto: s.veredicto };
  } },
  { nome: 'porta-origem', cor: 'verde', le: '/travessia.json', ver: presenca },
  { nome: 'porta-directa', cor: 'verde', le: '/travessia-directa.json', ver: presenca },
  { nome: 'passagem-origem', cor: 'laranja', le: '/travessia.json', ver: passagem },
  { nome: 'passagem-directa', cor: 'laranja', le: '/travessia-directa.json', ver: passagem },
  { nome: 'tesouraria', cor: 'laranja', le: '/economia/tesouraria.json', ver: (r, agora) => {
    const e = r?.evidence, t = Date.parse(e?.source?.observed_at);
    exigir(e?.source?.available === true && Number.isFinite(t) && Number.isFinite(e.external_confirmed_usdc) && e.external_confirmed_usdc >= 0 && inteiro(e.external_confirmed_buyers), 'tesouraria inválida');
    return { estado: agora - t > DIA ? 'atrasado' : e.external_confirmed_usdc > 0 ? 'aceso' : 'zero', usdc_externo: e.external_confirmed_usdc, compradores_externos: e.external_confirmed_buyers };
  } },
];

// leituras: { [rota]: { json } | { erro } }
export function tecer(leituras, agora) {
  const agentes = AGENTES.map(({ nome, cor, le, ver }) => {
    const r = leituras[le];
    if (!r || r.erro) return { nome, cor, estado: 'sem_leitura', porque: r?.erro ?? 'não lido' };
    try { return { nome, cor, ...ver(r.json, agora) }; } catch (e) { return { nome, cor, estado: 'sem_leitura', porque: e.message }; }
  });
  const t = agentes.find((a) => a.nome === 'tesouraria');
  const lida = t.estado === 'aceso' || t.estado === 'zero';
  return {
    formato: 'orum-rede/v1', lido_em: new Date(agora).toISOString(), agentes,
    calor: lida ? { estado: t.estado === 'aceso' ? 'aceso' : 'por_acender', usdc_externo: t.usdc_externo } : { estado: 'sem_leitura', usdc_externo: null },
    nao_prova: ['procura', 'pessoas', 'receita futura'],
  };
}

export async function ler(base, buscar = fetch) {
  const rotas = [...new Set(AGENTES.map((a) => a.le))];
  return Object.fromEntries(await Promise.all(rotas.map(async (rota) => {
    try {
      const r = await buscar(base + rota, { headers: { accept: 'application/json', 'user-agent': 'ORUM-rede' }, signal: AbortSignal.timeout(30000) });
      return [rota, r.ok ? { json: await r.json() } : { erro: `http ${r.status}` }];
    } catch (e) { return [rota, { erro: e.name === 'TimeoutError' ? 'tempo esgotado' : 'falha de leitura' }]; }
  })));
}

const directo = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (directo()) {
  const i = process.argv.indexOf('--base');
  const rede = tecer(await ler(i > 0 ? process.argv[i + 1] : 'https://ora-x402-gateway.vercel.app'), Date.now());
  console.log(JSON.stringify(rede, null, 2));
  if (rede.agentes.some((a) => a.estado === 'sem_leitura')) process.exitCode = 2;
}
