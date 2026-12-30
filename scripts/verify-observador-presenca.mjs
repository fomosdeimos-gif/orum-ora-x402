// O observador diário da presença mede as 24 h pela hora escrita nos blocos (Unum, 29/12/2026: "Sim ORA, corrige o observador diário da presença").
// Corre o observador verdadeiro, inteiro, contra uma cadeia simulada; depois estraga-o de propósito e exige que algum cenário o apanhe.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import { execFile } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url)), pasta = path.join(raiz, 'openclaw/orum-weave-observe');
const FONTE = fs.readFileSync(path.join(pasta, 'scripts/observe-presence.mjs'), 'utf8'), MUNDO = pathToFileURL(path.join(pasta, 'test/mundo-simulado.mjs')).href;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orum-observador-'));
const ONTEM_VELHA = { live: { receipts_usdc: { keyless_span: { state: 'window_complete', covers_requested_24h: true, head_block: 60_000_000, carteira: '0x89460d9e0590559e63860197dfe2ac648a753584', transfers_conflict: [], seam: { state: 'no_prior_head' } } } } };
// Uma observação anterior em que a casa já nomeava uma entrada: o observador confirma-a em duas fontes.
const NOMEADA = { observed_at: '2026-12-01T00:00:00Z', live: { receipts_usdc: { gateway: { window_complete: true, window: { bloco_de: 1, bloco_a: 2 }, transfers: [{ tx: '0x' + 'ab'.repeat(32), bloco: 0, hora_utc: 'x', de: '0x' + '11'.repeat(20), para: '0x89460d9e0590559e63860197dfe2ac648a753584', valor_atomic: '2000' }] } } } };
let serie = 0;
async function corre(fonte, cenario, anterior) {
  const d = path.join(tmp, String(serie++)); fs.mkdirSync(path.join(d, 'presenca'), { recursive: true });
  fs.writeFileSync(path.join(d, 'o.mjs'), fonte);
  if (anterior) fs.writeFileSync(path.join(d, 'presenca/observacao-2026-11-03.json'), JSON.stringify(anterior));
  return new Promise((sim, nao) => execFile(process.execPath, ['--no-warnings', '--import', MUNDO, 'o.mjs'], { cwd: d, timeout: 20000, maxBuffer: 1 << 25, env: { PATH: process.env.PATH, ORUM_CENARIO: JSON.stringify(cenario) } }, (e, out, err) => {
    if (e) return nao(e);
    try { const o = JSON.parse(out), r = o.live.receipts_usdc; sim({ n: r.named_hash_confirmation, g: r.gateway, p: r.keyless_span, s: r.keyless_address_spans, dia: o.blocks.find((b) => b.action === 'read_full_24h_usdc_receipts').state, logs: Number(/LOGS=(\d+)/.exec(err)[1]) }); } catch (x) { nao(x); }
  }));
}
const DIA = 86400, TENDERLY = 'base.gateway.tenderly.co', BASE = 'mainnet.base.org', BLOCKPI = 'base.public.blockpi.network';
const leuODia = (r) => { // a janela falsa foi recusada e o dia lido por conta própria
  assert.equal(r.g.state, 'window_partial'); assert.equal(r.g.gateway_said_complete, true); assert.equal(r.g.clock_check.state, 'contradicted');
  assert.equal(r.s.length, 2); assert.equal(r.dia, 'verificado');
  for (const s of r.s) { assert.equal(s.state, 'window_complete'); assert.equal(s.covers_requested_24h, true); assert.ok(s.span_seconds >= DIA && s.span_seconds <= DIA + 121, `janela de ${s.span_seconds} s`); }
  assert.deepEqual(r.s.map((s) => s.agreed_count), [1, 0]); assert.equal(r.s[0].transfers_agreed[0].amount_base_units, '2000');
};
const naoLeu = (r) => { assert.notEqual(r.g.state, 'window_complete'); assert.equal(r.dia, 'bloqueado'); };
const CENARIOS = {
  'a casa diz 24 h e leu 2 h 24': [{ blocos: 43200 }, (r) => { leuODia(r); assert.equal(r.g.hours_covered, 2.4); assert.ok(r.logs <= 20, `${r.logs} pedidos`); }],
  'o ritmo muda a meio do dia': [{ blocos: 43200, troca_segundos: 12 * 3600 }, leuODia],
  'a casa diz a verdade': [{ de_segundos: DIA + 30 }, (r) => { assert.equal(r.g.state, 'window_complete'); assert.equal(r.g.clock_check.state, 'agreed'); assert.equal(r.dia, 'verificado'); }],
  'a janela é de ontem': [{ blocos: 440000, fim: 80_000_000 - 432000 }, leuODia],
  'uma fonte de conferência em baixo': [{ blocos: 43200, mortos: [TENDERLY, BASE] }, leuODia],
  'sem relógio nenhum': [{ de_segundos: DIA + 30, mortos: [TENDERLY, BASE, BLOCKPI] }, naoLeu],
  'a fonte que varre está dois dias atrás': [{ blocos: 43200, atraso_varredura: 864000 }, naoLeu],
  'a fonte que varre está segundos atrás': [{ blocos: 43200, atraso_varredura: 100 }, (r) => { leuODia(r); assert.equal(r.s[0].head_block, 80_000_000 - 100); }],
  'uma fatia falha': [{ blocos: 43200, fatia_falha: true }, naoLeu],
  'as duas fontes discordam': [{ blocos: 43200, discorda: true }, naoLeu],
  'uma entrada nomeada, com a segunda fonte habitual a recusar': [{ de_segundos: DIA + 30, mortos: [TENDERLY] }, (r) => { const h = r.n.hashes[0]; assert.equal(h.two_source_agreement, true); assert.equal(h.second_source_url, 'https://mainnet.base.org'); assert.equal(h.agreed_usdc_logs[0].amount_base_units, '2000'); assert.equal(h.classification, 'not_classified'); }, NOMEADA],
  'uma entrada nomeada que as fontes contam de forma diferente': [{ de_segundos: DIA + 30, recibo_difere: true }, (r) => { assert.equal(r.n.state, 'bloqueado'); assert.equal(r.n.hashes[0].two_source_agreement, false); }, NOMEADA],
  'uma entrada nomeada e só uma fonte viva': [{ de_segundos: DIA + 30, mortos: [TENDERLY, BASE, 'base-rpc.publicnode.com'] }, (r) => { assert.equal(r.n.state, 'bloqueado'); assert.equal(r.n.hashes[0].two_source_agreement, false); }, NOMEADA],
  'a última cabeça é antiga': [{ blocos: 43200 }, (r) => { leuODia(r); assert.equal(r.s[0].seam.state, 'older_hole_left_unscanned'); assert.equal(r.s[0].seam.before_window, 'unscanned_not_zero'); assert.equal(r.s[0].seam.unscanned_from_block, 60_000_001); assert.ok(r.logs <= 20, `${r.logs} pedidos`); }, ONTEM_VELHA],
};
async function primeiroErro(fonte) {
  const f = await Promise.all(Object.entries(CENARIOS).map(async ([nome, [c, confere, antes]]) => { try { confere(await corre(fonte, c, antes)); return null; } catch (e) { return `${nome}: ${String(e.message).split('\n')[0]}`; } }));
  return f.find(Boolean) ?? null;
}
const ESTRAGOS = [
  ['a conta antiga de 43 200 blocos', 'edgeFrom = (await blockAtOrBefore(targetTs, headN, headTs)).n;', 'edgeFrom = headN - 43200;'],
  ['o ritmo novo escrito à mão', 'edgeFrom = (await blockAtOrBefore(targetTs, headN, headTs)).n;', 'edgeFrom = headN - 432000;'],
  ['a palavra da casa aceita sem relógio', 'await checkGatewayClock(classifyUsdcWindow(raw.recebimentos))', 'classifyUsdcWindow(raw.recebimentos)'],
  ['a duração não se confere', 'if (toTs - fromTs < DAY_SECONDS - CLAIM_SLACK_SECONDS)', 'if (false)'],
  ['uma janela velha passa por hoje', 'if (Math.abs(Date.now() / 1000 - toTs) > HEAD_MAX_AGE_SECONDS)', 'if (false)'],
  ['sem relógio dá-se por completa', 'return refuse({ state: "unreadable", reason: String(err?.message || err) });', 'return usdcWindow;'],
  ['a janela recusada continua completa', 'state: "window_partial",\n    window_complete: false,', 'state: "window_complete",\n    window_complete: false,'],
  ['só uma fonte de conferência', 'const CHECK_PUBLIC = [TENDERLY_PUBLIC, "https://mainnet.base.org", BLOCKPI_PUBLIC];', 'const CHECK_PUBLIC = [TENDERLY_PUBLIC];'],
  ['a cabeça de quem varre não se lê', 'Math.min(hexToNum(headRes.result), hexToNum(scanHead.result))', 'hexToNum(headRes.result)'],
  ['uma cabeça velha serve', 'if (Math.abs(Date.now() / 1000 - headTs) > HEAD_MAX_AGE_SECONDS)', 'if (false)'],
  ['o buraco antigo varre-se inteiro', '> MAX_SEAM_CHUNKS * SCAN_CHUNK', '> Infinity'],
  ['a fatia falhada conta como vazia', 'if (!got.ok) return { ok: false, chunks, logs: [], error: got.error };', 'if (!got.ok) continue;'],
  ['a discordância não conta', 'if (!agreed) {', 'if (false) {'],
  ['a segunda fonte volta a ser uma só', 'for (const url of [...CHECK_PUBLIC, SCAN_PUBLIC].filter((u) => u !== BLOCKPI_PUBLIC))', 'for (const url of [TENDERLY_PUBLIC])'],
  ['a mesma fonte conta duas vezes', '.filter((u) => u !== BLOCKPI_PUBLIC)', ''],
  ['recibos diferentes passam por iguais', 'blockpi.ok && other.ok && JSON.stringify(blockpi) === JSON.stringify(other)', 'blockpi.ok && other.ok'],
  ['fatias maiores do que a fonte aceita', 'const SCAN_CHUNK = 50000;', 'const SCAN_CHUNK = 60000;'],
];
try {
  assert.equal(await primeiroErro(FONTE), null);
  for (const [nome, de, para] of ESTRAGOS) {
    assert.equal(FONTE.split(de).length, 2, `estrago sem alvo único: ${nome}`);
    assert.ok(await primeiroErro(FONTE.replace(de, () => para)), `estrago não apanhado: ${nome}`);
  }
  console.log(JSON.stringify({ verified: true, cenarios: Object.keys(CENARIOS).length, estragos_apanhados: ESTRAGOS.length, prova: 'as 24 h medem-se pela hora dos blocos; uma janela dita completa pela casa e que o não é fica recusada e o dia lê-se por conta própria; sem hora não há leitura completa', nao_prova: 'que as fontes públicas respondam no dia; que alguém pague' }));
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
