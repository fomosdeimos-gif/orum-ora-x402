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
  var SERIE_DIRECTA = SERIE.replace('ora_travessia_diaria?', 'ora_travessia_directa_diaria?');
  var SERIE_QUEM = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_travessia_pede_origem?select=dia,pede,robos_declarados,nossos_mal_contados,por_identificar&order=dia.desc&limit=1';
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
    var m = doc.getElementById('m-s');
    if (m) m.textContent = s.dias ? s.sigma.toFixed(6).replace('.', ',') : '—';
    var f = doc.getElementById('travessiaSigma');
    if (f) f.textContent = s.dias ? 'Travessia: σ = ' + s.sigma.toFixed(6).replace('.', ',') + ' em ' + s.dias + ' dias medidos.' : 'Travessia: por ler.';
  }
  // a porta directa, numa linha à parte (12/12/2026). Os seus dias não entram em x nem em σ.
  function linhaDirecta(linhas, agoraMs) {
    if (!linhas) return 'Porta directa: sem leitura (não é zero).';
    var u = ultimo(linhas, agoraMs);
    if (!u) return 'Porta directa: em silêncio, sem um dia inteiro recente.';
    return 'Porta directa, ' + u.dia.slice(8) + '/' + u.dia.slice(5, 7) + ': ' + GESTOS.map(function (g) { return g + ' ' + u[g]; }).join(' · ') + '.';
  }
  function escreverDirecta(doc, linhas, agoraMs) {
    var d = doc.getElementById('travessiaDirecta');
    if (d) d.textContent = linhaDirecta(linhas, agoraMs);
  }
  // quem faz o pede (22/12/2026): pelo nome que cada visita declara, que não é prova. Por identificar não é pessoa nem comprador.
  function linhaQuem(linhas, agoraMs) {
    var u = linhas && linhas[0];
    if (!u || !/^\d{4}-\d{2}-\d{2}$/.test(u.dia) || !['pede', 'robos_declarados', 'nossos_mal_contados', 'por_identificar'].every(function (c) { return contagem(u[c]); }) || u.pede !== u.robos_declarados + u.nossos_mal_contados + u.por_identificar) return 'Quem pede: sem leitura (não é zero).';
    var idade = agoraMs - Date.parse(u.dia + 'T00:00:00Z');
    if (!(idade >= 0 && idade < 49 * 3600 * 1000)) return 'Quem pede: sem leitura (não é zero).';
    return 'Quem pede, ' + u.dia.slice(8) + '/' + u.dia.slice(5, 7) + ': ' + u.robos_declarados + ' de ' + u.pede + ' dizem-se robôs de vigia ou catálogo; ' + u.por_identificar + ' por identificar' + (u.nossos_mal_contados ? '; ' + u.nossos_mal_contados + ' nossos' : '') + '.';
  }
  function escreverQuem(doc, linhas, agoraMs) {
    var q = doc.getElementById('travessiaQuem');
    if (q) q.textContent = linhaQuem(linhas, agoraMs);
  }
  function ligar(janela) {
    var doc = janela.document;
    function ler() {
      janela.fetch(SERIE, { headers: { apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { escrever(doc, Array.isArray(j) ? j : [], janela.Date.now()); })
        .catch(function () { escrever(doc, [], janela.Date.now()); });
    }
    function lerDirecta() {
      janela.fetch(SERIE_DIRECTA, { headers: { apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { escreverDirecta(doc, Array.isArray(j) ? j : null, janela.Date.now()); })
        .catch(function () { escreverDirecta(doc, null, janela.Date.now()); });
    }
    function lerQuem() {
      janela.fetch(SERIE_QUEM, { headers: { apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { escreverQuem(doc, Array.isArray(j) ? j : null, janela.Date.now()); })
        .catch(function () { escreverQuem(doc, null, janela.Date.now()); });
    }
    ler(); lerDirecta(); lerQuem(); janela.setInterval(function () { ler(); lerDirecta(); lerQuem(); }, 3600000);
  }
  return { PHI: PHI, GESTOS: GESTOS, SERIE: SERIE, SERIE_DIRECTA: SERIE_DIRECTA, linhaDirecta: linhaDirecta, escreverDirecta: escreverDirecta, SERIE_QUEM: SERIE_QUEM, linhaQuem: linhaQuem, escreverQuem: escreverQuem, CHAVE_PUBLICA: CHAVE_PUBLICA, x: x, sigma: sigma, ultimo: ultimo, gestos: gestos, escrever: escrever, ligar: ligar };
});
