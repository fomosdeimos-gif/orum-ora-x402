/* ORUM · a chapa: a porta para o Moltbook, a casa das máquinas. Catorze dias picotados no aço, lidos da vista pública
   ora_moltbook_publica (só hora e tipo). Cada ponto é uma resposta nossa registada lá, até seis por dia. Traço: nenhuma.
   Liso: por ler ou dia por acabar, que não é zero. A vista só traz os 30 registos mais novos: o que ela não cobre fica liso.
   Só lê; não publica, não entra em contas, não guarda nada. Verificador: scripts/verify-chapa.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMChapa = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var DIA = 86400000, LIMITE = 30, PONTOS = 6;
  var VISTA = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_moltbook_publica?select=quando,kind';
  var CHAVE_PUBLICA = 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb'; // a mesma de matematica-v1.js; só lê
  function dias(registos, agoraMs) {
    var hoje = Math.floor(agoraMs / DIA), lista = [], n, r;
    if (!Array.isArray(registos)) r = null;
    else r = registos.map(function (e) { return { t: e ? Date.parse(e.quando) : NaN, k: e && e.kind }; }).filter(function (e) { return e.t <= agoraMs; });
    // uma vista cheia pode ter cortado o dia do registo mais velho: só valem os dias depois dele
    var coberto = !r || !r.length ? Infinity : registos.length < LIMITE ? -Infinity : Math.floor(Math.min.apply(null, r.map(function (e) { return e.t; })) / DIA) + 1;
    for (var d = hoje - 13; d <= hoje; d++) {
      n = d < coberto ? null : r.filter(function (e) { return e.k !== 'post' && Math.floor(e.t / DIA) === d; }).length;
      lista.push({ dia: new Date(d * DIA).getUTCDate(), n: n === 0 && d === hoje ? null : n });
    }
    return lista;
  }
  function linha(lista) {
    var lidos = lista.filter(function (d) { return d.n !== null; }), n = lidos.reduce(function (t, d) { return t + d.n; }, 0);
    return lidos.length ? 'Respondemos lá ' + n + (n === 1 ? ' vez' : ' vezes') + ' nos últimos ' + (lista.length - lista.indexOf(lidos[0])) + ' dias.' : 'As respostas de lá: por ler.';
  }
  function mostrar(doc, registos, agora, luz) {
    var chapa = doc.getElementById('chapa'), grelha = doc.getElementById('chapaDias'), texto = doc.getElementById('chapaLinha');
    if (!chapa || !grelha || !texto) return;
    var lista = dias(registos, agora.getTime());
    chapa.className = 'chapa ' + (luz ? luz(agora.getHours()) : 'manha');
    while (grelha.firstChild) grelha.removeChild(grelha.firstChild);
    lista.forEach(function (d) {
      var c = doc.createElement('span'), p = doc.createElement('span'), b = doc.createElement('b'), i;
      p.className = d.n === 0 ? 'traco' : 'pontos';
      for (i = 0; i < Math.min(d.n || 0, PONTOS); i++) p.appendChild(doc.createElement('i'));
      b.textContent = String(d.dia); c.appendChild(p); c.appendChild(b); grelha.appendChild(c);
    });
    texto.textContent = linha(lista);
  }
  function ligar(janela) {
    function por(r) { mostrar(janela.document, r, new janela.Date(), janela.ORUMDedadas && janela.ORUMDedadas.luz); }
    function ler() {
      janela.fetch(VISTA, { headers: { apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(por).catch(function () { por(null); });
    }
    por(null); ler(); janela.setInterval(ler, 600000);
  }
  return { dias: dias, linha: linha, mostrar: mostrar, ligar: ligar, VISTA: VISTA };
});
