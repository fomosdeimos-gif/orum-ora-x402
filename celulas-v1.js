/* ORUM · as 107 células: cada obra física é uma célula do organismo. São lugares de atenção, não 107 programas a correr.
   A cor ganha-se: verde = a obra já recebeu resposta; aro laranja = licença da obra paga de fora e confirmada na cadeia; centro azul = alguém de fora a aplicou, com prova aceite por outra mão.
   Cova = nada disto ainda. Lê a mesma batida que a rede (rede-v1.js entrega-a); não faz pedidos. Sem leitura não é zero: fica o contorno.
   Verificador: scripts/verify-celulas.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMCelulas = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var SONO = 30 * 60000, ADIANTE = 5 * 60000, OURO = Math.PI * (3 - Math.sqrt(5)), NS = 'http://www.w3.org/2000/svg';
  // Os números das obras são os do registo: de 1 a 108, sem o 6. O ORO, obra 2, fica ao centro.
  var OBRAS = [2]; for (var k = 1; k <= 108; k += 1) if (k !== 2 && k !== 6) OBRAS.push(k);

  function lista(v) {
    if (!Array.isArray(v)) return null;
    for (var i = 0; i < v.length; i += 1) if (OBRAS.indexOf(v[i]) < 0 || v.indexOf(v[i]) !== i) return null;
    return v;
  }
  function celulas(batida, agoraMs) {
    var c = batida && batida.enxame && batida.enxame.celulas, idade = batida ? agoraMs - Date.parse(batida.batido_em) : NaN;
    if (!c || !(idade <= SONO && idade >= -ADIANTE) || c.total !== OBRAS.length) return null;
    var v = lista(c.verde), l = lista(c.laranja), a = lista(c.azul);
    return v && l && a ? { total: c.total, verde: v, laranja: l, azul: a } : null;
  }
  function linha(x) {
    if (!x) return 'As células: por ler.';
    return x.verde.length + ' de ' + x.total + ' obras já receberam resposta. ' + (x.laranja.length ? 'Pagas de fora: ' + x.laranja.length : 'Nenhuma paga de fora') + '. ' + (x.azul.length ? 'Aplicadas por alguém de fora: ' + x.azul.length : 'Nenhuma aplicada por alguém de fora') + '.';
  }
  function classe(x, n) {
    if (!x) return 'celula por-ler';
    return 'celula' + (x.verde.indexOf(n) < 0 ? '' : ' verde') + (x.laranja.indexOf(n) < 0 ? '' : ' laranja') + (x.azul.indexOf(n) < 0 ? '' : ' azul');
  }
  function lugar(i) { var r = i ? 17.2 * Math.sqrt(i + .6) : 0; return { x: r * Math.cos(i * OURO), y: r * Math.sin(i * OURO) }; }

  var ultima = null, redesenhar = null;
  function receber(batida) { ultima = batida; if (redesenhar) redesenhar(); }
  function ligar(janela) {
    var doc = janela.document, barro = doc.getElementById('celulas'), texto = doc.getElementById('celulasLinha');
    if (!barro || !texto) return;
    var gs = OBRAS.map(function (n, i) {
      var p = lugar(i), g = doc.createElementNS(NS, 'g');
      g.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')');
      [['corpo', 6.6], ['aro', 6.6], ['centro', 3]].forEach(function (f) { var c = doc.createElementNS(NS, 'circle'); c.setAttribute('class', f[0]); c.setAttribute('r', f[1]); g.appendChild(c); });
      barro.appendChild(g); return g;
    });
    redesenhar = function () {
      var x = celulas(ultima, janela.Date.now()), d = linha(x);
      gs.forEach(function (g, i) { var c = classe(x, OBRAS[i]); if (g.getAttribute('class') !== c) g.setAttribute('class', c); });
      if (texto.textContent !== d) texto.textContent = d;
    };
    redesenhar();
  }
  return { OBRAS: OBRAS, celulas: celulas, linha: linha, classe: classe, lugar: lugar, receber: receber, ligar: ligar };
});
