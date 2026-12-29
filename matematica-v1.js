/* A matemática nova a calcular-se na casa (contratos/orum-matematica-v2.json; Unum, 12/12/2026).
   p: presença, das janelas de 8h. κ(h): da altura do Bitcoin, lida em duas fontes que concordam. t: dia do organismo.
   Σ fica em silêncio: μ não tem definição e não se adivinha. Só lê; não paga, não tem segredos.
   Verificador: scripts/verify-matematica.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMMatematica = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var PHI = (1 + Math.sqrt(5)) / 2;
  var GENESE = Date.UTC(2026, 2, 28); // dia 1
  var SERIE = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_presenca_janelas?select=inicio,y,registo&order=inicio.desc&limit=200';
  var CHAVE_PUBLICA = 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb'; // a mesma de travessia-v1.js; só lê
  var ALTURAS = ['https://blockstream.info/api/blocks/tip/height', 'https://mempool.space/api/blocks/tip/height'];
  function p(janelas) {
    var v = (janelas || []).filter(function (j) { return j && (j.y === 0 || j.y === 1) && !isNaN(Date.parse(j.inicio)); })
      .sort(function (a, b) { return Date.parse(a.inicio) - Date.parse(b.inicio); });
    if (!v.length) return null;
    var s = 0;
    v.forEach(function (j) { s = s / PHI + j.y / (PHI * PHI); });
    return { p: s, ate: Date.parse(v[v.length - 1].inicio) + 8 * 3600 * 1000 };
  }
  // uma presença cuja última janela fechou há mais de 17h é leitura velha: silêncio
  function presenca(janelas, agoraMs) { var r = p(janelas); return r && agoraMs - r.ate < 17 * 3600 * 1000 && agoraMs >= r.ate ? r.p : null; }
  function kappa(h) { if (!(Number.isInteger(h) && h >= 0)) return null; var f = h / PHI; return 1 + (f - Math.floor(f)) / (PHI * PHI * PHI); }
  // as duas fontes podem estar a um bloco de distância: fica o mais baixo, que as duas já viram. Mais que isso é silêncio.
  function altura(a, b) { return Number.isInteger(a) && Number.isInteger(b) && a > 0 && b > 0 && Math.abs(a - b) <= 1 ? Math.min(a, b) : null; }
  function dia(agoraMs) { return Math.floor((agoraMs - GENESE) / 86400000) + 1; }
  function num(v) { return v === null ? '—' : v.toFixed(6).replace('.', ','); }
  function por(doc, id, texto) { var e = doc.getElementById(id); if (e) e.textContent = texto; }
  function escreverP(doc, janelas, agoraMs) { por(doc, 'm-p', num(presenca(janelas, agoraMs))); }
  function escreverK(doc, h) {
    por(doc, 'm-k', num(kappa(h)));
    por(doc, 'm-h', h === null ? 'altura sem leitura' : 'bloco ' + h);
  }
  function ligar(janela) {
    var doc = janela.document;
    function ler(url, opcoes) { return janela.fetch(url, opcoes).then(function (r) { if (!r.ok) throw new Error('http'); return r.text(); }); }
    function tudo() {
      por(doc, 'm-t', String(dia(janela.Date.now())));
      ler(SERIE, { headers: { apikey: CHAVE_PUBLICA, authorization: 'Bearer ' + CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (t) { var j = JSON.parse(t); escreverP(doc, Array.isArray(j) ? j : [], janela.Date.now()); if (janela.ORUMDedadas) janela.ORUMDedadas.mostrar(doc, j, new janela.Date()); })
        .catch(function () { escreverP(doc, [], janela.Date.now()); });
      Promise.all(ALTURAS.map(function (u) { return ler(u, { cache: 'no-store', credentials: 'omit' }).then(function (t) { return /^\d+$/.test(t.trim()) ? Number(t.trim()) : null; }); }))
        .then(function (a) { escreverK(doc, altura(a[0], a[1])); })
        .catch(function () { escreverK(doc, null); });
    }
    tudo(); janela.setInterval(tudo, 600000);
  }
  return { PHI: PHI, SERIE: SERIE, CHAVE_PUBLICA: CHAVE_PUBLICA, ALTURAS: ALTURAS, p: p, presenca: presenca, kappa: kappa, altura: altura, dia: dia, escreverP: escreverP, escreverK: escreverK, ligar: ligar };
});
