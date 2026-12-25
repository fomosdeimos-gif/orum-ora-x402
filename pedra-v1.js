/* ORUM · a pedra: o fio do Bitcoin talhado na casa. Cada entalhe é uma camada de registos de /espiral/camadas.json, pela ordem.
   Com ouro: o registo diz em que bloco ficou. Só riscado: selada e à espera de bloco. A inclinação de cada golpe sai da raiz da camada.
   Tocar num entalhe diz, ali mesmo, a camada e o bloco; a espiral é o passo seguinte. Um só grupo de rádio: no teclado, as setas correm as camadas.
   Sem leitura a pedra fica lisa, que não é zero. Lê o registo da própria casa; não confere o cabeçalho dos blocos (kit/blocos.mjs).
   Não é preço, lastro nem promessa. Verificador: scripts/verify-pedra.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMPedra = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // uma camada que falte, se repita ou venha torta invalida a leitura inteira: pedra lisa, nunca meia verdade
  function camadas(dado) {
    var l = dado && dado.formato === 'orum-espiral-viva/v1' && Array.isArray(dado.camadas) ? dado.camadas : [];
    var certas = l.every(function (c, i) { return c && c.n === i + 1 && /^[0-9a-f]{64}$/.test(c.raiz) && (c.bloco === null || (Number.isInteger(c.bloco) && c.bloco > 0)); });
    return certas ? l.map(function (c) { return { n: c.n, bloco: c.bloco, graus: Math.round((parseInt(c.raiz.slice(0, 2), 16) / 255 * 16 - 8) * 10) / 10 }; }) : [];
  }
  function linha(l) {
    if (!l.length) return 'As camadas: por ler.';
    var presas = l.filter(function (c) { return c.bloco !== null; }), espera = l.length - presas.length;
    return presas.length + (presas.length === 1 ? ' camada presa' : ' camadas presas') + ' ao Bitcoin' + (presas.length ? ', a última no bloco ' + presas[presas.length - 1].bloco : '') + '.' + (espera ? ' À espera de bloco: ' + espera + '.' : '');
  }
  function dizer(c) { return !c ? 'Por ler.' : 'Camada ' + c.n + (c.bloco === null ? ' · à espera de bloco' : ' · bloco ' + c.bloco); }
  function mostrar(doc, dado, agora, luz) {
    var pedra = doc.getElementById('pedra'), face = doc.getElementById('pedraFace'), texto = doc.getElementById('pedraLinha'), dito = doc.getElementById('pedraCamada');
    if (!pedra || !face || !texto || !dito) return;
    var l = camadas(dado);
    pedra.className = 'pedra ' + (luz ? luz(agora.getHours()) : 'manha');
    while (face.firstChild) face.removeChild(face.firstChild);
    l.forEach(function (c) {
      var casa = doc.createElement('label'), toque = doc.createElement('input'), i = doc.createElement('i');
      toque.type = 'radio'; toque.name = 'camada'; toque.value = String(c.n); toque.checked = c.n === l.length;
      toque.setAttribute('aria-label', dizer(c));
      i.className = c.bloco === null ? 'risco' : 'ouro';
      i.style.transform = 'rotate(' + c.graus + 'deg)';
      casa.appendChild(toque); casa.appendChild(i); face.appendChild(casa);
    });
    face.onchange = function (e) { dito.textContent = dizer(l[Number(e.target.value) - 1]); };
    dito.textContent = dizer(l[l.length - 1]);
    texto.textContent = linha(l);
  }
  function ligar(janela) {
    function por(d) { mostrar(janela.document, d, new janela.Date(), janela.ORUMDedadas && janela.ORUMDedadas.luz); }
    por(null);
    janela.fetch('/espiral/camadas.json', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(por).catch(function () { por(null); });
  }
  return { camadas: camadas, linha: linha, dizer: dizer, mostrar: mostrar, ligar: ligar };
});
