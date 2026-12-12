/* A travessia medida cada dia: toca, pede, traz, passa (contratos/travessia-v1.json; Unum, 12/12/2026).
   Núcleo puro (o mesmo no navegador e em kit/travessia.mjs) e a casca que acende os quatro gestos.
   Aceso = visto no último dia fechado. Oco = zero visto. Sem leitura ou leitura velha = silêncio, que não é zero.
   Só lê; não paga, não tem segredos. Verificador: scripts/verify-travessia.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMTravessia = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var PHI = (1 + Math.sqrt(5)) / 2;
  var GESTOS = ['toca', 'pede', 'traz', 'passa'];
  var SERIE = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_travessia_diaria?select=dia,medido,toca,pede,traz,passa&order=dia.asc';
  var CHAVE_PUBLICA = 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb'; // a mesma de pulso-cor-v1.js; só lê
  function contagem(v) { return typeof v === 'number' && v >= 0 && Math.floor(v) === v; }
  function medido(r) { return !!r && r.medido === true && GESTOS.every(function (g) { return contagem(r[g]); }) && /^\d{4}-\d{2}-\d{2}$/.test(r.dia); }
  function x(r) { return medido(r) ? (r.toca > 0 && r.traz > 0 && r.passa > 0 ? 1 : 0) : null; }
  function sigma(linhas) {
    var s = 0, n = 0;
    (linhas || []).slice().sort(function (a, b) { return String(a.dia) < String(b.dia) ? -1 : 1; }).forEach(function (r) {
      var v = x(r); if (v === null) return;
      s = s / PHI + v / (PHI * PHI); n++;
    });
    return { sigma: Math.round(s * 1e6) / 1e6, dias: n };
  }
  // o último dia fechado tem de ser ontem (UTC) ou anteontem, na folga da hora do fecho; mais velho é silêncio
  function ultimo(linhas, agoraMs) {
    var u = null;
    (linhas || []).forEach(function (r) { if (r && /^\d{4}-\d{2}-\d{2}$/.test(r.dia) && (!u || r.dia > u.dia)) u = r; });
    if (!u || !medido(u)) return null;
    var idade = agoraMs - Date.parse(u.dia + 'T00:00:00Z');
    return idade >= 0 && idade < 49 * 3600 * 1000 ? u : null;
  }
  function gestos(linhas, agoraMs) {
    var u = ultimo(linhas, agoraMs);
    return { dia: u ? u.dia : null, gestos: GESTOS.map(function (g) { return { nome: g, n: u ? u[g] : null, classe: !u ? 'g-silencio' : u[g] > 0 ? 'g-visto' : 'g-zero' }; }) };
  }
  function escrever(doc, linhas, agoraMs) {
    var e = gestos(linhas, agoraMs), s = sigma(linhas);
    e.gestos.forEach(function (g) {
      var li = doc.getElementById('g-' + g.nome), n = doc.getElementById('g-' + g.nome + '-n');
      if (li) li.className = g.classe;
      if (n) n.textContent = g.n === null ? '—' : String(g.n);
    });
    var l = doc.getElementById('travessiaLinha');
    if (l) l.textContent = e.dia ? 'Pedidos de fora em ' + e.dia.slice(8) + '/' + e.dia.slice(5, 7) + ' (UTC), só na porta de origem.' : 'Travessia sem leitura (não é zero).';
    var f = doc.getElementById('travessiaSigma');
    if (f) f.textContent = s.dias ? 'Travessia: σ = ' + s.sigma.toFixed(6).replace('.', ',') + ' em ' + s.dias + ' dias medidos.' : 'Travessia: por ler.';
  }
  function ligar(janela) {
    var doc = janela.document;
    function ler() {
      janela.fetch(SERIE, { headers: { apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { escrever(doc, Array.isArray(j) ? j : [], janela.Date.now()); })
        .catch(function () { escrever(doc, [], janela.Date.now()); });
    }
    ler(); janela.setInterval(ler, 3600000);
  }
  return { PHI: PHI, GESTOS: GESTOS, SERIE: SERIE, CHAVE_PUBLICA: CHAVE_PUBLICA, x: x, sigma: sigma, ultimo: ultimo, gestos: gestos, escrever: escrever, ligar: ligar };
});
