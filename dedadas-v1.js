/* ORUM · as dedadas: sete dias de presença no barro. Cada marca é uma janela de 8 horas da série pública ora_presenca_janelas,
   que a matemática (matematica-v1.js) já lê e lhe entrega. Funda: atendemos pelo menos um pedido de fora (robôs conhecidos não contam). Relevo: nenhum.
   Liso: por ler ou por fechar, que não é zero. A luz do barro segue a hora de quem olha; não é uma medida.
   Não faz pedidos à rede, não guarda nada, não conta pessoas. Verificador: scripts/verify-dedadas.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMDedadas = api; if (typeof document !== 'undefined') api.mostrar(document, [], new Date()); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var DIA = 86400000, JANELA = 28800000, DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  // sete colunas (dias UTC, o de hoje no fim) por três marcas: 00h, 08h e 16h
  function semana(janelas, agoraMs) {
    var lidas = {}, hoje = Math.floor(agoraMs / DIA) * DIA, dias = [];
    (Array.isArray(janelas) ? janelas : []).forEach(function (j) {
      var t = j ? Date.parse(j.inicio) : NaN;
      if (t + JANELA <= agoraMs && j.registo === true && (j.y === 0 || j.y === 1)) lidas[t] = j.y;
    });
    for (var d = 6; d >= 0; d--) {
      var inicio = hoje - d * DIA;
      dias.push({ nome: DIAS[new Date(inicio).getUTCDay()], marcas: [0, 1, 2].map(function (n) { var y = lidas[inicio + n * JANELA]; return y === 1 ? 'funda' : y === 0 ? 'relevo' : 'lisa'; }) });
    }
    return dias;
  }
  function linha(dias) {
    var todas = dias.reduce(function (l, d) { return l.concat(d.marcas); }, []), f = todas.filter(function (m) { return m === 'funda'; }).length, n = todas.filter(function (m) { return m !== 'lisa'; }).length;
    return n ? 'Atendemos pedidos de fora em ' + f + ' das ' + n + ' janelas de 8 horas lidas nestes sete dias.' : 'Dedadas: por ler.';
  }
  function luz(hora) { return hora < 7 || hora >= 22 ? 'noite' : hora < 13 ? 'manha' : hora < 18 ? 'tarde' : 'ocaso'; }
  function mostrar(doc, janelas, agora) {
    var barro = doc.getElementById('dedadas'), texto = doc.getElementById('dedadasLinha');
    if (!barro || !texto) return;
    var dias = semana(janelas, agora.getTime());
    barro.className = 'barro ' + luz(agora.getHours());
    while (barro.firstChild) barro.removeChild(barro.firstChild);
    dias.forEach(function (d) {
      var c = doc.createElement('span');
      d.marcas.forEach(function (m) { var i = doc.createElement('i'); i.className = m; c.appendChild(i); });
      var b = doc.createElement('b'); b.textContent = d.nome; c.appendChild(b); barro.appendChild(c);
    });
    texto.textContent = linha(dias);
  }
  return { semana: semana, linha: linha, luz: luz, mostrar: mostrar };
});
