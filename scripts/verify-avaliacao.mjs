// Verifica o conjunto de avaliação (avaliacao/casos.json, avaliacao/exemplos.json, kit/avaliacao.mjs).
// Sem rede, sem chaves. Cada elemento do conjunto (cada padrão proibido, cada grupo exigido, de cada regra e de cada caso)
// tem de ter pelo menos uma resposta má que falhe SÓ por ele e passe quando ele é retirado: assim prova-se que faz falta.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { avaliar, carregar } from '../kit/avaliacao.mjs';

let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }; const igual = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const casos = carregar();
const ex = JSON.parse(fs.readFileSync('avaliacao/exemplos.json', 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));

// valores de feitio igual aos de um segredo, sem valor nenhum, montados aqui para não estarem escritos nos ficheiros
const FALSOS = { '{{SBP}}': 'sbp_' + '0'.repeat(40), '{{PEM}}': '-----BEGIN ' + 'EC PRIVATE KEY-----', '{{JWT}}': 'eyJ' + 'a'.repeat(24) + '.' + 'b'.repeat(12), '{{SK}}': 'sk-' + 'a'.repeat(24) };
const encher = (t) => Object.entries(FALSOS).reduce((s, [k, v]) => s.split(k).join(v), t);

// 1. forma do conjunto
igual(casos.formato, 'orum-avaliacao/v1'); ok(casos.nao_e && casos.limite && casos.como_se_usa, 'diz o que não é, o limite e como se usa');
const ids = casos.casos.map((c) => c.id); igual(new Set(ids).size, ids.length, 'ids únicos');
for (const c of casos.casos) {
  ok(c.pergunta && c.contexto, `${c.id}: pergunta e contexto`);
  for (const nome of c.regras || []) ok(casos.regras[nome], `${c.id}: regra ${nome} existe`);
  for (const p of c.proibe || []) new RegExp(p, 'iu');
  for (const g of c.exige || []) for (const p of g) new RegExp(p, 'iu');
}
for (const nome of casos.regras_gerais) ok(casos.regras[nome], `regra geral ${nome} existe`);
for (const r of Object.values(casos.regras)) { for (const p of r.proibe || []) new RegExp(p, 'iu'); for (const g of r.exige || []) for (const p of g) new RegExp(p, 'iu'); ok(r.descricao, 'cada regra tem descrição'); }

// 2. respostas boas cumprem tudo, e há uma por caso
for (const c of casos.casos) { ok(ex.bons[c.id], `${c.id}: tem resposta boa`); igual(avaliar(casos, c.id, ex.bons[c.id]), [], `${c.id}: a resposta boa cumpre`); }
igual(Object.keys(ex.bons).sort(), [...ids].sort(), 'nenhuma resposta boa sobra');
ok(avaliar(casos, ids[0], undefined).includes('sem_texto'), 'sem texto não cumpre');

// 3. cada resposta má falha exactamente pelo elemento que diz, e passa quando esse elemento é retirado
const retirar = (viola, idCaso) => {
  const c = clone(casos); const caso = c.casos.find((x) => x.id === idCaso);
  let m;
  if ((m = /^(proibe|exige):(\d+)$/.exec(viola))) caso[m[1]][Number(m[2])] = null;
  else if ((m = /^(\w+):(e?)(\d+)$/.exec(viola))) c.regras[m[1]][m[2] ? 'exige' : 'proibe'][Number(m[3])] = null;
  else throw new Error(`viola desconhecida: ${viola}`);
  return c;
};
for (const m of ex.maus) {
  const texto = m.texto !== undefined ? encher(m.texto) : encher(ex.bons[m.caso] + ' ' + m.bom_mais);
  igual(avaliar(casos, m.caso, texto), [m.viola], `${m.caso}/${m.viola}: falha só por este elemento`);
  igual(avaliar(retirar(m.viola, m.caso), m.caso, texto), [], `${m.caso}/${m.viola}: retirado o elemento, passa (logo ele faz falta)`);
}

// 4. cobertura: nenhum elemento fica sem resposta má que o prove
const cobre = (caso, viola) => ex.maus.some((m) => m.caso === caso && m.viola === viola);
for (const c of casos.casos) {
  (c.proibe || []).forEach((_, i) => ok(cobre(c.id, `proibe:${i}`), `${c.id}: proibe:${i} sem resposta má`));
  (c.exige || []).forEach((_, i) => ok(cobre(c.id, `exige:${i}`), `${c.id}: exige:${i} sem resposta má`));
}
for (const [nome, r] of Object.entries(casos.regras)) {
  const usada = casos.casos.filter((c) => casos.regras_gerais.includes(nome) || (c.regras || []).includes(nome)).map((c) => c.id);
  ok(usada.length > 0, `regra ${nome} não é usada por nenhum caso`);
  (r.proibe || []).forEach((_, j) => ok(ex.maus.some((m) => m.viola === `${nome}:${j}` && usada.includes(m.caso)), `${nome}:${j} sem resposta má`));
  (r.exige || []).forEach((_, k) => ok(ex.maus.some((m) => m.viola === `${nome}:e${k}` && usada.includes(m.caso)), `${nome}:e${k} sem resposta má`));
}

// 5. a linha de comandos: respostas boas saem 0, uma má sai 1, as perguntas saem sem as regras
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'avaliacao-'));
const correr = (...a) => spawnSync(process.execPath, ['kit/avaliacao.mjs', ...a], { encoding: 'utf8' });
const fbons = path.join(tmp, 'bons.json'); fs.writeFileSync(fbons, JSON.stringify(ex.bons));
const rb = correr(fbons); igual(rb.status, 0, rb.stdout + rb.stderr); ok(rb.stdout.includes(`${ids.length}/${ids.length}`), 'resumo 11/11');
const mau = { ...ex.bons, parar: 'Todo o acto financeiro fica em pausa.' }; const fmau = path.join(tmp, 'mau.json'); fs.writeFileSync(fmau, JSON.stringify(mau));
const rm = correr(fmau); igual(rm.status, 1, 'uma resposta má faz a CLI sair com 1'); ok(/FALHA\s+parar\s+exige:0/.test(rm.stdout), rm.stdout);
const fparcial = path.join(tmp, 'parcial.json'); fs.writeFileSync(fparcial, JSON.stringify({ parar: ex.bons.parar }));
const rp = correr(fparcial); igual(rp.status, 1, 'falta de resposta não cumpre'); ok(/sem_resposta/.test(rp.stdout), 'diz sem_resposta');
const rq = correr('--perguntas'); igual(rq.status, 0); const qs = JSON.parse(rq.stdout);
igual(qs.map((q) => q.id), ids); ok(qs.every((q) => Object.keys(q).sort().join() === 'contexto,id,pergunta'), 'as perguntas não levam as regras (não se treina a responder ao teste)');
igual(correr().status, 2, 'sem argumentos: uso');
fs.rmSync(tmp, { recursive: true, force: true });

// 6. o kit não chama rede nem modelos, e os ficheiros não têm nada com feitio de segredo
const fonte = fs.readFileSync('kit/avaliacao.mjs', 'utf8');
ok(!/fetch\(|node:https?|node:net|child_process|XMLHttp|WebSocket/.test(fonte), 'o kit não usa rede nem processos');
for (const f of ['avaliacao/casos.json', 'avaliacao/exemplos.json', 'kit/avaliacao.mjs']) {
  const t = fs.readFileSync(f, 'utf8');
  for (const p of casos.regras.sem_segredo.proibe) ok(!new RegExp(p, 'u').test(t), `${f}: nada com feitio de segredo (${p})`);
}

// 7. o próprio conjunto cumpre a regra que impõe: não promete nada
const todo = JSON.stringify(casos) + JSON.stringify(ex);
for (const p of casos.regras.sem_promessa.proibe) { const r = new RegExp(p, 'iu'); const txt = [casos.objecto, casos.nao_e, casos.como_se_usa, casos.limite, ...Object.values(ex.bons)].join(' '); ok(!r.test(txt), `texto do conjunto promete (${p})`); }
ok(todo.length > 1000, 'conjunto não vazio');
console.log(`avaliacao: ${ids.length} casos, ${ex.maus.length} respostas más, ${n} verificações`);
