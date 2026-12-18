// Confere a cadeia append-only dos ciclos de desenvolvimento (orum_private.ora_desenvolvimento_eventos).
//
// O que faz: refaz em Node, a partir dos eventos guardados em scripts/fixtures/ciclos-eventos.json,
// as regras da migração 20260808090500 (sequência, primeiro evento, transições, envelope, efeitos
// proibidos) e recalcula o evento_hash de cada evento com a mesma fórmula do trigger.
// O texto do jsonb (chaves por comprimento e depois ordem, ", " e ": ") é reproduzido aqui.
// Com --vivo, compara a cabeça de cada ciclo lida no conector público ORUM-real com o fixture.
//
// O que NÃO faz: não lê a tabela privada (a cópia é um fixture lido por SQL a 18/12/2026) e não
// prova que o conteúdo seja verdade, só que a cadeia é coerente. Não escreve em lado nenhum.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const FIXTURE = 'scripts/fixtures/ciclos-eventos.json';
const MCP = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/orum-real/mcp';
const ESTADOS = ['proposto', 'em_execucao', 'executado', 'verificado', 'observado', 'bloqueado', 'falhou', 'recusado'];
const SEGUE = {
  proposto: ['em_execucao', 'observado', 'recusado', 'bloqueado'],
  em_execucao: ['executado', 'bloqueado', 'falhou'],
  executado: ['verificado', 'bloqueado', 'falhou'],
};
const PROIBIDO = /(payment|pagamento|transfer|sign|assinar|delete|apagar|drop|truncate|credential|segredo|secret|ownership|propriedade|permission|permiss)/i;
const HEX64 = /^[0-9a-f]{64}$/;

// Texto do jsonb como o Postgres o escreve.
export function jsonbTexto(v) {
  if (v === null) return 'null';
  if (typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return `[${v.map(jsonbTexto).join(', ')}]`;
  const chaves = Object.keys(v).sort((a, b) => a.length - b.length || (Buffer.compare(Buffer.from(a), Buffer.from(b))));
  return `{${chaves.map((k) => `${JSON.stringify(k)}: ${jsonbTexto(v[k])}`).join(', ')}}`;
}

export function hashEvento(ciclo, e, anterior) {
  const campos = [ciclo.ciclo_id, String(e.sequencia), e.evento, ciclo.objetivo, ciclo.ator,
    jsonbTexto(ciclo.envelope), jsonbTexto(e.evidencia ?? {}), anterior ?? ''];
  return createHash('sha256').update(campos.join('|'), 'utf8').digest('hex');
}

export function conferir(dados) {
  const vistos = new Set();
  let eventos = 0;
  for (const c of dados.ciclos) {
    const rotulo = c.ciclo_id;
    assert.ok(Array.isArray(c.eventos) && c.eventos.length > 0, `${rotulo}: ciclo sem eventos`);
    const env = c.envelope;
    assert.ok(env && env.verified_base && env.route, `${rotulo}: envelope incompleto (verified_base ou route)`);
    assert.equal(env.reversible, true, `${rotulo}: envelope não reversível`);
    for (const k of ['external_effects', 'stop_conditions', 'verification']) assert.ok(Array.isArray(env[k]), `${rotulo}: envelope sem lista ${k}`);
    assert.ok(env.verification.length >= 1, `${rotulo}: envelope sem verificação`);
    assert.ok(env.ledger_target, `${rotulo}: envelope sem ledger_target`);
    for (const ef of env.external_effects) assert.ok(!PROIBIDO.test(ef), `${rotulo}: efeito que exige autoridade de Unum: ${ef}`);
    assert.ok(c.objetivo.length >= 3 && c.objetivo.length <= 500, `${rotulo}: objetivo fora de 3 a 500 caracteres`);
    assert.ok(c.ator.length >= 2 && c.ator.length <= 120, `${rotulo}: ator fora de 2 a 120 caracteres`);
    let anterior = null;
    c.eventos.forEach((e, i) => {
      const onde = `${rotulo} #${i + 1}`;
      assert.equal(e.sequencia, i + 1, `${onde}: sequência ${e.sequencia}, esperava ${i + 1}`);
      assert.ok(ESTADOS.includes(e.evento), `${onde}: evento desconhecido ${e.evento}`);
      if (i === 0) {
        assert.equal(e.evento, 'proposto', `${onde}: o primeiro evento deve ser proposto`);
        assert.equal(e.anterior_hash, null, `${onde}: o primeiro evento não tem anterior_hash`);
      } else {
        const antes = c.eventos[i - 1];
        assert.ok((SEGUE[antes.evento] ?? []).includes(e.evento), `${onde}: transição inválida ${antes.evento}->${e.evento}`);
        assert.equal(e.anterior_hash, antes.evento_hash, `${onde}: anterior_hash não liga ao evento anterior`);
      }
      assert.match(e.evento_hash, HEX64, `${onde}: evento_hash mal formado`);
      assert.equal(hashEvento(c, e, anterior), e.evento_hash, `${onde}: evento_hash não bate com o conteúdo`);
      assert.ok(!vistos.has(e.evento_hash), `${onde}: evento_hash repetido`);
      vistos.add(e.evento_hash);
      anterior = e.evento_hash;
      eventos++;
    });
  }
  return { ciclos: dados.ciclos.length, eventos };
}

// Compara a cabeça de cada ciclo do conector público com o fixture.
export function conferirVivo(dados, publico) {
  const cab = new Map(dados.ciclos.map((c) => [c.ciclo_id, c.eventos.at(-1)]));
  const novos = [];
  for (const p of publico.cycles) {
    const f = cab.get(p.cycle_id);
    if (!f) { novos.push(p.cycle_id); continue; }
    assert.equal(p.sequence, f.sequencia, `${p.cycle_id}: o conector está na sequência ${p.sequence} e o fixture na ${f.sequencia} (fixture desactualizado)`);
    assert.equal(p.event_hash, f.evento_hash, `${p.cycle_id}: event_hash do conector diferente do fixture`);
    assert.equal(p.previous_hash, f.anterior_hash, `${p.cycle_id}: previous_hash do conector diferente do fixture`);
    assert.equal(p.state, f.evento, `${p.cycle_id}: estado do conector diferente do fixture`);
  }
  return { comparados: publico.cycles.length - novos.length, novos };
}

async function lerPublico(fetcher = fetch) {
  const r = await fetcher(MCP, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'development_cycle_status', arguments: { limit: 20 } } }),
  });
  assert.equal(r.status, 200, `conector público respondeu ${r.status}`);
  let t = await r.text();
  const linha = t.split('\n').find((l) => l.startsWith('data:'));
  if (linha) t = linha.slice(5).trim();
  const rpc = JSON.parse(t);
  const res = rpc.result;
  const corpo = res.structuredContent ?? JSON.parse(res.content[0].text);
  assert.equal(corpo.development.format, 'orum-development-cycles/v1');
  return corpo.development;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dados = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  const bom = conferir(dados);
  console.log(`cadeia: ${bom.ciclos} ciclos, ${bom.eventos} eventos, ligação, transições e hashes conferidos`);

  // Estragos propositados: cada um tem de falhar com a mensagem certa.
  const clone = () => structuredClone(dados);
  let n = 0;
  const falha = (nome, muda, trecho) => {
    const d = clone();
    muda(d);
    assert.throws(() => conferir(d), (e) => e.message.includes(trecho), `estrago não apanhado: ${nome}`);
    n++;
  };
  const zeros = '0'.repeat(64);
  falha('hash de um evento trocado', (d) => { d.ciclos[0].eventos[1].evento_hash = zeros; }, 'não bate com o conteúdo');
  falha('anterior_hash trocado', (d) => { d.ciclos[0].eventos[2].anterior_hash = zeros; }, 'não liga ao evento anterior');
  falha('salto de sequência', (d) => { d.ciclos[0].eventos.splice(1, 1); }, 'sequência');
  falha('primeiro evento não é proposto', (d) => { d.ciclos[1].eventos[0].evento = 'observado'; }, 'deve ser proposto');
  falha('primeiro evento com anterior_hash', (d) => { d.ciclos[1].eventos[0].anterior_hash = zeros; }, 'não tem anterior_hash');
  falha('transição inválida', (d) => { d.ciclos[0].eventos[1].evento = 'verificado'; }, 'transição inválida');
  falha('transição a partir de estado final', (d) => { d.ciclos[1].eventos.push({ ...d.ciclos[1].eventos[1], sequencia: 3, evento: 'executado' }); }, 'transição inválida');
  falha('evento desconhecido', (d) => { d.ciclos[0].eventos[1].evento = 'feito'; }, 'evento desconhecido');
  falha('envelope alterado', (d) => { d.ciclos[2].envelope.verified_base += ' x'; }, 'não bate com o conteúdo');
  falha('evidência alterada', (d) => { d.ciclos[3].eventos[1].evidencia.sinais = '8/8 MORTO'; }, 'não bate com o conteúdo');
  falha('objetivo alterado', (d) => { d.ciclos[3].objetivo += '.'; }, 'não bate com o conteúdo');
  falha('ator alterado', (d) => { d.ciclos[3].ator = 'ORA/ora-auto'; }, 'não bate com o conteúdo');
  falha('envelope não reversível', (d) => { d.ciclos[0].envelope.reversible = false; }, 'não reversível');
  falha('envelope sem verified_base', (d) => { d.ciclos[0].envelope.verified_base = ''; }, 'envelope incompleto');
  falha('envelope sem verificação', (d) => { d.ciclos[0].envelope.verification = []; }, 'sem verificação');
  falha('efeito que exige Unum', (d) => { d.ciclos[0].envelope.external_effects.push('payment to wallet'); }, 'autoridade de Unum');
  falha('evento_hash repetido', (d) => { d.ciclos[3].eventos[1].evento_hash = d.ciclos[3].eventos[0].evento_hash; }, 'não bate com o conteúdo');
  falha('hash mal formado', (d) => { d.ciclos[0].eventos[0].evento_hash = 'abc'; }, 'mal formado');
  falha('ciclo sem eventos', (d) => { d.ciclos[0].eventos = []; }, 'sem eventos');

  // Comparação com o conector público, em simulado.
  const publico = (d) => ({ cycles: d.ciclos.map((c) => { const e = c.eventos.at(-1); return { cycle_id: c.ciclo_id, sequence: e.sequencia, state: e.evento, event_hash: e.evento_hash, previous_hash: e.anterior_hash }; }) });
  assert.deepEqual(conferirVivo(dados, publico(dados)), { comparados: 4, novos: [] });
  const novo = publico(dados); novo.cycles.unshift({ cycle_id: 'ffffffff-0000-4000-8000-000000000000', sequence: 1, state: 'proposto', event_hash: zeros, previous_hash: null });
  assert.deepEqual(conferirVivo(dados, novo).novos, ['ffffffff-0000-4000-8000-000000000000']);
  const falhaVivo = (nome, muda, trecho) => {
    const p = publico(dados); muda(p);
    assert.throws(() => conferirVivo(dados, p), (e) => e.message.includes(trecho), `estrago não apanhado: ${nome}`);
    n++;
  };
  falhaVivo('hash da cabeça diferente', (p) => { p.cycles[0].event_hash = zeros; }, 'event_hash do conector');
  falhaVivo('conector adiantado', (p) => { p.cycles[0].sequence += 1; }, 'desactualizado');
  falhaVivo('estado diferente', (p) => { p.cycles[0].state = 'falhou'; }, 'estado do conector');
  falhaVivo('previous_hash diferente', (p) => { p.cycles[1].previous_hash = zeros; }, 'previous_hash do conector');
  console.log(`estragos propositados apanhados: ${n}`);

  if (process.argv.includes('--vivo')) {
    const v = conferirVivo(dados, await lerPublico());
    console.log(`conector público: ${v.comparados} cabeças iguais ao fixture` + (v.novos.length ? `; ciclos novos desde o fixture (não conferidos): ${v.novos.join(', ')}` : ''));
  }
  console.log('PASS');
}
