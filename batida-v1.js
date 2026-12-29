/* ORUM · a última batida. Recebe da casca (verdelaranja.js) os rastos que o /pulso já publica e diz há quanto tempo bateu
   a última máquina de fora, a contar em cada segundo. Os pedidos da ORA e de Unum já saem na origem.
   Não faz pedidos à rede, não guarda nada, não conta pessoas. Sem uma batida lida diz "por ler", que não é zero.
   Verificador: scripts/verify-batida.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMBatida = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // a batida mais nova: só acessos, com hora legível, nunca do futuro
  function ultima(eventos, agoraMs) {
    var t = (Array.isArray(eventos) ? eventos : [])
      .filter(function (e) { return e && e.tipo === 'acesso'; })
      .map(function (e) { return Date.parse(e.quando); })
      .filter(function (q) { return q <= agoraMs; });
    return t.length ? Math.max.apply(null, t) : null;
  }
  function ha(ms) {
    var s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60);
    return h ? h + ' h ' + (m % 60) + ' min' : m ? m + ' min ' + (s % 60) + ' s' : s + ' s';
  }
  function linha(batida, agoraMs) { return batida === null ? 'Última batida: por ler.' : 'Última batida lida há ' + ha(agoraMs - batida) + '.'; }
  var lida = null;
  // uma leitura que falha não apaga a última batida lida; a cópia de recurso não traz batidas vivas
  function receber(dado, agoraMs) {
    if (!dado || dado.estado === 'snapshot_desactualizado') return lida;
    var t = ultima(dado.eventos, agoraMs);
    if (t !== null && (lida === null || t > lida)) lida = t;
    return lida;
  }
  function ligar(janela) {
    var doc = janela.document;
    function escrever() { var e = doc.getElementById('batida'); if (e && !doc.hidden) e.textContent = linha(lida, janela.Date.now()); }
    escrever(); janela.setInterval(escrever, 1000);
  }
  return { ultima: ultima, ha: ha, linha: linha, receber: receber, ligar: ligar };
});
