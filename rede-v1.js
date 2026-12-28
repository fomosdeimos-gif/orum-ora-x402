/* ORUM · a rede em barro: seis agentes, três verdes (presença) e três laranja (sustento).
   Lê a última batida da vista pública ora_rede_publica; quem os acorda é a base, de 10 em 10 minutos, com a casa aberta ou fechada.
   Forma: vidrado que respira = vivo; vidrado baço = atrasado; cova = zero lido; bola crua = houve passagem (não é receita); laranja aceso = receita externa confirmada; liso = por ler.
   Uma batida com mais de 30 minutos já não diz estados: a rede está a dormir. Sem leitura não é zero. Não paga, não guarda nada.
   Verificador: scripts/verify-rede-casa.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMRede = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var VISTA = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_rede_publica?select=batido_em,agentes,calor,usdc_externo,enxame';
  var CHAVE_PUBLICA = 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb'; // a chave publicável do projecto; só lê vistas públicas
  var SONO = 30 * 60000, ADIANTE = 5 * 60000;
  var AGENTES = [['pulso', 'verde', 'Pulso'], ['porta-origem', 'verde', 'Origem'], ['porta-directa', 'verde', 'Directa'], ['passagem-origem', 'laranja', 'Passa na origem'], ['passagem-directa', 'laranja', 'Passa na directa'], ['tesouraria', 'laranja', 'Tesouraria']];
  var DIZ = { vivo: 'vivo', atrasado: 'atrasado', zero: 'zero', houve_passagem: 'houve passagem', aceso: 'aceso', lisa: 'por ler' };
  var PODE = { verde: { vivo: 1, atrasado: 1, zero: 1 }, laranja: { atrasado: 1, zero: 1, houve_passagem: 1, aceso: 1 } };

  function rede(batida, agoraMs) {
    var t = batida ? Date.parse(batida.batido_em) : NaN, idade = agoraMs - t;
    var fresca = idade <= SONO && idade >= -ADIANTE && Array.isArray(batida.agentes);
    var usdc = fresca && typeof batida.usdc_externo === 'number' && isFinite(batida.usdc_externo) && batida.usdc_externo >= 0 ? batida.usdc_externo : null;
    var pecas = AGENTES.map(function (a) {
      var lido = fresca ? batida.agentes.filter(function (x) { return x && x.nome === a[0]; })[0] : null;
      var e = lido && PODE[a[1]][lido.estado] ? lido.estado : 'lisa';
      // só a tesouraria acende, e só com o valor lido na mesma batida
      if (e === 'aceso' && !(a[0] === 'tesouraria' && usdc > 0)) e = 'lisa';
      return { cor: a[1], nome: a[2], estado: e, diz: DIZ[e] };
    });
    var linha;
    if (!isFinite(t)) linha = 'A rede: por ler.';
    else if (!fresca) linha = 'A rede dorme: a última batida é antiga.';
    else {
      var vivos = pecas.filter(function (p) { return p.estado === 'vivo'; }).length, min = Math.max(0, Math.floor(idade / 60000));
      linha = vivos + ' de 3 verdes acordados. Calor: ' + (usdc === null ? 'por ler' : usdc > 0 ? 'aceso, ' + String(usdc).replace('.', ',') + ' USDC de fora' : 'por acender') + '. Batida ' + (min ? 'há ' + min + ' min.' : 'agora mesmo.');
    }
    return { pecas: pecas, linha: linha };
  }
  function mostrar(doc, r) {
    var barro = doc.getElementById('rede'), texto = doc.getElementById('redeLinha');
    if (!barro || !texto) return;
    var chave = r.pecas.map(function (p) { return p.estado; }).join();
    if (barro.getAttribute('data-chave') !== chave) { // só refaz o barro quando muda, para a respiração não saltar
      while (barro.firstChild) barro.removeChild(barro.firstChild);
      r.pecas.forEach(function (p) {
        var li = doc.createElement('li'), i = doc.createElement('i'), b = doc.createElement('b'), s = doc.createElement('span');
        li.className = 'a-' + p.cor + ' e-' + p.estado; i.setAttribute('aria-hidden', 'true'); b.textContent = p.nome; s.textContent = p.diz;
        li.appendChild(i); li.appendChild(b); li.appendChild(s); barro.appendChild(li);
      });
      barro.setAttribute('data-chave', chave);
    }
    if (texto.textContent !== r.linha) texto.textContent = r.linha;
  }
  function ligar(janela) {
    var doc = janela.document, ultima = null;
    function pintar() { try { mostrar(doc, rede(ultima, janela.Date.now())); if (janela.ORUMEnxame) janela.ORUMEnxame.receber(ultima); if (janela.ORUMCelulas) janela.ORUMCelulas.receber(ultima); } catch (_) {} }
    function ler() {
      if (doc.hidden) return;
      janela.fetch(VISTA, { headers: { apikey: CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { if (Array.isArray(j) && j[0]) ultima = j[0]; pintar(); })
        .catch(pintar);
    }
    pintar(); ler();
    janela.setInterval(ler, 120000); janela.setInterval(pintar, 20000);
    doc.addEventListener('visibilitychange', ler);
  }
  return { rede: rede, mostrar: mostrar, ligar: ligar, VISTA: VISTA };
});
