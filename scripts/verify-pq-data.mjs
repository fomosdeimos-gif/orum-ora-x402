// Verifica kit/pq-data.mjs: o real tem de passar e cada mentira propositada tem de falhar pela razão certa.
// Sem rede: os cabeçalhos são os guardados no repositório. Não lê segredos nem assina nada.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { conferirPqComData, classificarAssinados, fetcherGuardado } from '../kit/pq-data.mjs';
import { lerDoGit } from '../kit/raiz.mjs';

let mentiras = 0;
const ler = lerDoGit(process.cwd());
const f = (p) => fs.readFileSync(p);
const guardados = JSON.parse(f('scripts/fixtures/blocos.json'));
const real = {
  atestacaoBytes: f('ancora/atestacao-pq.json'), chaveBytes: f('ancora/chave-pq.json'),
  manifestoBytes: f('ancora/raiz-registos-49.json'), reciboBytes: f('ancora/raiz-registos-49.ots'),
  ler, fetcher: fetcherGuardado(guardados), fontes: { guardado: 'guardado:' },
};
const json = (b, mut) => { const o = JSON.parse(b); mut(o); return Buffer.from(JSON.stringify(o, null, 2) + '\n'); };
const falha = async (nome, mudanca, razao) => {
  await assert.rejects(() => conferirPqComData({ ...real, ...mudanca }), razao, `estrago não apanhado pela razão certa: ${nome}`);
  mentiras++;
};

const r = await conferirPqComData(real);
assert.equal(r.camada, 49);
assert.equal(r.bloco.altura, 978206);
assert.deepEqual(r.assinados.map((a) => [a.caminho, a.na_camada]), [
  ['ancora/raiz-registos-48.json', 'so_mudou_a_confirmacao'], ['oruming/oruming.json', 'igual'], ['identity/espelho.json', 'igual'],
]);

// 1. assinatura
await falha('1 bit da assinatura', { atestacaoBytes: json(real.atestacaoBytes, (a) => { const b = Buffer.from(a.assinatura, 'hex'); b[40] ^= 1; a.assinatura = b.toString('hex'); }) }, /assinatura inválida/);
await falha('atestação de teste', { atestacaoBytes: f('kit/pq/exemplo-teste.json') }, /não é de produção/);
await falha('chave revogada', { chaveBytes: json(real.chaveBytes, (k) => { k.chaves[0].estado = 'revogada'; }) }, /não está activa/);
await falha('ficheiro assinado trocado no commit', { ler: (c, p) => (p === 'identity/espelho.json' ? Buffer.from('{}') : ler(c, p)) }, /não tem o sha256 dito/);

// 2. camada: a assinatura continua válida, mas os bytes já não são os que levam a data
await falha('atestação reescrita com o mesmo conteúdo', { atestacaoBytes: Buffer.from(JSON.stringify(JSON.parse(real.atestacaoBytes))) }, /atestacao-pq\.json não é o que a camada 49 selou/);
await falha('chave reescrita com o mesmo conteúdo', { chaveBytes: Buffer.concat([real.chaveBytes, Buffer.from('\n')]) }, /chave-pq\.json não é o que a camada 49 selou/);
await falha('manifesto de outra camada', { manifestoBytes: f('ancora/raiz-registos-50.json') }, /não é o da camada 49/);
await falha('manifesto com um hash trocado', { manifestoBytes: json(real.manifestoBytes, (m) => { m.ficheiros.find((x) => x.caminho === 'ancora/atestacao-pq.json').sha256 = '0'.repeat(64); }) }, /não tem o hash que o manifesto diz/);
await falha('recibo de outra camada', { reciboBytes: f('ancora/raiz-registos-50.ots') }, /recibo/);
await falha('manifesto com outra altura', { manifestoBytes: json(real.manifestoBytes, (m) => { m.altura_bitcoin = 978207; }) }, /o recibo tem atestação Bitcoin que o manifesto não diz/);
await falha('manifesto dito pendente', { manifestoBytes: json(real.manifestoBytes, (m) => { m.estado = 'pendente'; m.altura_bitcoin = null; }) }, /o recibo tem atestação Bitcoin que o manifesto não diz/);

// 3. bloco
const outro = (mut) => { const g = JSON.parse(JSON.stringify(guardados)); mut(g); return fetcherGuardado(g); };
await falha('raiz de Merkle trocada', { fetcher: outro((g) => { g['978206'].merkle_root = g['978197'].merkle_root; }) }, /não bate com a raiz de Merkle/);
await falha('bloco não guardado', { fetcher: outro((g) => { delete g['978206']; }) }, /não guardado/);
const base = fetcherGuardado(guardados);
await falha('as duas fontes discordam', {
  fontes: { a: 'guardado:', b: 'outra:' },
  fetcher: async (u, j) => { if (!u.startsWith('outra:')) return base(u, j); const x = await base(u.replace('outra:', 'guardado:'), j); return j ? { ...x, merkle_root: '0'.repeat(64) } : x; },
}, /as fontes discordam/);
await falha('fonte com outra altura', { fetcher: async (u, j) => { const x = await base(u, j); return j ? { ...x, height: x.height + 1 } : x; } }, /não tem a altura/);

// 4. a excepção do manifesto é estreita
const caminho = 'ancora/raiz-registos-48.json';
const pendente = ler(JSON.parse(real.atestacaoBytes).commit_base, caminho);
const confirmado = ler(JSON.parse(real.manifestoBytes).commit_base, caminho);
const classe = (mut, { nome = caminho, mapa = new Map([[caminho, 'x'.repeat(64)]]) } = {}) => classificarAssinados({
  ficheiros: [{ caminho: nome, sha256: '1'.repeat(64) }], naCamada: mapa, lerAssinado: () => pendente, lerSelado: () => json(confirmado, mut),
});
assert.equal(classe(() => {})[0].na_camada, 'so_mudou_a_confirmacao');
const recusa = (nome, fn, razao) => { assert.throws(fn, razao, `estrago não apanhado: ${nome}`); mentiras++; };
recusa('raiz mudada junto com a confirmação', () => classe((m) => { m.raiz_sha256 = '0'.repeat(64); }), /mudou mais do que a confirmação/);
recusa('lista de ficheiros mudada', () => classe((m) => { m.ficheiros.pop(); }), /mudou mais do que a confirmação/);
recusa('fronteira "não prova" mudada', () => classe((m) => { m.prova = 'Prova valor.'; }), /mudou mais do que a confirmação/);
recusa('campo novo', () => classe((m) => { m.extra = 1; }), /mudou mais do que a confirmação/);
recusa('ficheiro que não é manifesto, com outro hash', () => classe(() => {}, { nome: 'identity/espelho.json', mapa: new Map([['identity/espelho.json', '2'.repeat(64)]]) }), /não está na camada/);
recusa('manifesto que a camada não tem', () => classe(() => {}, { mapa: new Map() }), /não está na camada/);

// 5. a linha de comando diz quando o cabeçalho não foi relido, e diz a fronteira
const saida = execFileSync('node', ['kit/pq-data.mjs', '--sem-rede'], { encoding: 'utf8' });
assert.match(saida, /cabeçalho GUARDADO no repositório, não relido agora/);
assert.doesNotMatch(saida, /lido agora em/);
assert.match(saida, /só mudou a confirmação/);
assert.match(saida, /Não prova autoria, valor, procura nem receita/);
assert.match(saida, /não é em si pós-quântica/);

console.log(JSON.stringify({ ok: true, camada: r.camada, bloco: r.bloco.altura, estragos_apanhados: mentiras }));
