// Verifica custos-v1.js e o seu lugar em sustento.html e observatorio.html: a soma nunca passa por custo total, e sem leitura fica «por ler». Sem rede.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const ler = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const dados = ler('economia/custos-mensais.json');
function conferir(js, sus, obs) {
  const x = {}; x.globalThis = x; vm.runInNewContext(js, x); const { resumo } = x.ORUMCustos;
  const com = (f) => { const c = JSON.parse(dados); f(c); return resumo(c); };
  const c = JSON.parse(dados), r = resumo(c), falta = c.total.itens_por_ler.length;
  assert.ok(r.linha.includes(`${c.itens.length - falta} de ${c.itens.length} despesas lidas`));
  assert.equal(r.valor, c.total.medido_verificado_eur_mes.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  if (falta) assert.match(r.falta, /^Falta ler .+O total não está fechado\.$/);
  assert.match(r.planos, /planos gratuitos\. Se fossem pagos, seriam 42,18 €/);
  assert.equal(com((k) => { k.total.itens_por_ler = []; }).falta, 'Todas as despesas estão lidas.');
  for (const m of [null, {}, []]) assert.equal(resumo(m).valor, '—');
  for (const f of [(k) => { k.total.medido_verificado_eur_mes = null; }, (k) => { k.total.medido_verificado_eur_mes = k.meses.at(-1).total_verificado_eur = -1; }, (k) => { k.meses.at(-1).total_verificado_eur = 9; }]) assert.match(com(f).linha, /por ler/);
  assert.ok(sus.includes('só do que está lido') && sus.includes('src="/custos-v1.js"'));
  for (const id of ['custoValor', 'custoLinha', 'custoFalta', 'custoPlanos']) assert.equal(sus.split(`id="${id}"`).length, 2, id);
  assert.ok(obs.indexOf('src="/custos-v1.js"') > 0 && obs.includes('ORUMCustos.resumo(custos)') && obs.includes('.catch(()=>null)'), 'uma falha dos custos não pode apagar o observatório');
}
const real = [ler('custos-v1.js'), ler('sustento.html'), ler('observatorio.html')];
conferir(...real);
const estragos = [[0, ' O total não está fechado.', ''], [0, '(n - f.length)', 'n'], [0, ' || v < 0', ''], [0, ' || m.total_verificado_eur !== v', ''], [0, "valor: '—'", "valor: '0'"], [1, 'só do que está lido', 'no total'], [1, 'id="custoFalta"', 'id="x"'], [2, 'ORUMCustos.resumo(custos)', 'custos'], [2, '.catch(()=>null)', '']];
for (const [i, de, para] of estragos) { assert.ok(real[i].includes(de), 'estrago sem alvo: ' + de); const y = [...real]; y[i] = y[i].replaceAll(de, () => para); assert.throws(() => conferir(...y), undefined, 'estrago não apanhado: ' + de); }
console.log(`custos-pagina: OK, ${estragos.length} estragos propositados apanhados`);
