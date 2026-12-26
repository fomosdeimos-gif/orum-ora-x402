/* ORUM · o enxame: cada átomo é uma origem externa que tocou na porta de origem nas últimas 24 horas (uma origem não é uma pessoa).
   Verde = passou. Verde com aro laranja = chegou à porta paga e não pagou. Laranja aceso no centro = pagamento externo confirmado.
   Lê a mesma batida que a rede (rede-v1.js entrega-a); não faz pedidos. O número e a cor são lidos; o movimento é desenho.
   Sem leitura não é zero: não desenha átomos. Verificador: scripts/verify-enxame.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMEnxame = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var SONO = 30 * 60000, ADIANTE = 5 * 60000, MAX = 220, VAO = 7, OURO = Math.PI * (3 - Math.sqrt(5));
  function n(v) { return typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v; }

  function enxame(batida, agoraMs) {
    var e = batida && batida.enxame, idade = batida ? agoraMs - Date.parse(batida.batido_em) : NaN;
    if (!e || !(idade <= SONO && idade >= -ADIANTE) || !n(e.origens) || !n(e.pediram) || !n(e.robos) || !n(e.fundidos) || e.pediram > e.origens || e.robos > e.origens) return null;
    var usdc = batida.usdc_externo, vale = Math.max(1, Math.ceil(e.origens / MAX));
    var batedores = (Array.isArray(e.batedores) ? e.batedores : []).filter(function (b) { return b && (b.porta === 'cdp' || b.porta === 'payai') && /^(encontrada|ausente|sem_resposta)$/.test(b.estado) && agoraMs - Date.parse(b.voltou_em) <= 13 * 3600000; });
    return { origens: e.origens, passaram: e.origens - e.pediram, pediram: e.pediram, robos: e.robos, vale: vale, batedores: batedores,
      // o centro só acende com pagamentos confirmados e o valor deles na mesma batida
      fundidos: typeof usdc === 'number' && usdc > 0 ? e.fundidos : 0 };
  }
  function linhas(x) {
    if (!x) return ['O enxame: por ler.', 'Os batedores: por ler.'];
    var a = x.origens + ' origens em 24 h: ' + x.passaram + ' passaram, ' + x.pediram + ' chegaram à porta paga, ' + (x.fundidos ? x.fundidos + (x.fundidos === 1 ? ' pagamento de fora confirmado.' : ' pagamentos de fora confirmados.') : 'nenhuma se fundiu.') + ' ' + x.robos + ' dizem-se robôs.' + (x.vale > 1 ? ' Cada átomo vale ' + x.vale + ' origens.' : '');
    var DIZ = { encontrada: 'a ORUM está lá', ausente: 'a ORUM não está lá', sem_resposta: 'sem resposta' }, NOME = { cdp: 'Coinbase', payai: 'PayAI' };
    return [a, x.batedores.length ? 'Os batedores voltaram: ' + x.batedores.map(function (b) { return NOME[b.porta] + ', ' + DIZ[b.estado]; }).join('; ') + '.' : 'Os batedores: por ler.'];
  }
  // Posições na espiral do ângulo de ouro: os que pediram ficam junto ao centro e, à vez, mergulham nele. Pura: o mesmo instante dá o mesmo desenho.
  function atomos(x, t, raio) {
    if (!x) return [];
    var m = Math.ceil(x.pediram / x.vale), total = m + Math.ceil(x.passaram / x.vale), passo = raio / Math.sqrt(Math.max(total, 30) + VAO), fora = [];
    for (var i = 0; i < total; i += 1) {
      var r = passo * Math.sqrt(i + VAO), a = i * OURO + t * .035, misto = i < m;
      if (misto) r *= 1 - .45 * Math.pow(Math.max(0, Math.sin(t * .5 + i * 1.7)), 12);
      fora.push({ x: r * Math.cos(a) + passo * .3 * Math.sin(t * .7 + i * 2.4), y: r * Math.sin(a) + passo * .3 * Math.cos(t * .6 + i * 1.3), r: Math.min(9, passo * .72), tipo: misto ? 'misto' : 'verde' });
    }
    return fora;
  }

  function bola(c, x, y, r, tipo) {
    if (tipo === 'misto') { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = '#c4560e'; c.fill(); r *= .72; }
    var g = c.createRadialGradient(x - r * .35, y - r * .4, r * .05, x, y, r);
    (tipo === 'fundido' ? [[0, '#fff1d0'], [.2, '#ffb21f'], [.65, '#ff6a1a'], [1, '#8f3404']] : [[0, '#f4ffd9'], [.2, '#a5dc45'], [.65, '#4f9226'], [1, '#1f4a10']]).forEach(function (p) { g.addColorStop(p[0], p[1]); });
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = g; c.fill();
  }
  function pintar(c, larg, alt, x, t) {
    var raio = Math.min(larg, alt) / 2 - 26, cx = larg / 2, cy = alt / 2;
    c.clearRect(0, 0, larg, alt);
    if (!x) { c.setLineDash([5, 6]); c.strokeStyle = 'rgba(53,25,13,.45)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, raio * .5, 0, 7); c.stroke(); c.setLineDash([]); return; }
    // o centro: cova enquanto nada se fundiu
    if (x.fundidos) { c.shadowColor = '#ff6a1a'; c.shadowBlur = 24; bola(c, cx, cy, 20, 'fundido'); c.shadowBlur = 0; }
    else { c.beginPath(); c.arc(cx, cy, 14, 0, 7); c.fillStyle = '#7d4d28'; c.fill(); c.strokeStyle = '#c4560e'; c.lineWidth = 2; c.stroke(); }
    atomos(x, t, raio).forEach(function (p) { c.fillStyle = 'rgba(60,28,8,.28)'; c.beginPath(); c.arc(cx + p.x + 1, cy + p.y + 2.5, p.r, 0, 7); c.fill(); bola(c, cx + p.x, cy + p.y, p.r, p.tipo); });
    // os batedores: dois anéis lá fora; cheio só se um catálogo nos devolveu
    x.batedores.forEach(function (b, i) {
      var a = t * .22 + i * Math.PI, bx = cx + (larg / 2 - 14) * Math.cos(a), by = cy + (alt / 2 - 14) * Math.sin(a);
      if (b.estado === 'encontrada') bola(c, bx, by, 7, 'verde');
      else { c.setLineDash(b.estado === 'ausente' ? [] : [3, 3]); c.beginPath(); c.arc(bx, by, 6, 0, 7); c.strokeStyle = '#2f6313'; c.lineWidth = 2.5; c.stroke(); c.setLineDash([]); }
    });
  }

  var ultima = null, redesenhar = null;
  function receber(batida) { ultima = batida; if (redesenhar) redesenhar(); }
  function ligar(janela) {
    var doc = janela.document, tela = doc.getElementById('enxame'), linha = doc.getElementById('enxameLinha'), fora = doc.getElementById('batedoresLinha');
    if (!tela || !linha || !fora || !tela.getContext) return;
    var c = tela.getContext('2d'), calmo = janela.matchMedia && janela.matchMedia('(prefers-reduced-motion:reduce)'), visivel = !janela.IntersectionObserver, t = 0, antes = 0, pedido = 0, x = null;
    function parado() { return !x || !visivel || doc.hidden || (calmo && calmo.matches) || doc.body.classList.contains('motion-paused'); }
    function quadro() {
      var l = tela.clientWidth, a = tela.clientHeight, d = Math.min(2, janela.devicePixelRatio || 1);
      if (!l) return;
      if (tela.width !== Math.round(l * d) || tela.height !== Math.round(a * d)) { tela.width = Math.round(l * d); tela.height = Math.round(a * d); }
      c.setTransform(d, 0, 0, d, 0, 0); pintar(c, l, a, x, t);
    }
    function correr(ms) {
      pedido = 0;
      if (parado()) { antes = 0; return; }
      if (ms - antes >= 32) { t += antes ? Math.min(.1, (ms - antes) / 1000) : 0; antes = ms; quadro(); }
      pedido = janela.requestAnimationFrame(correr);
    }
    redesenhar = function () {
      x = enxame(ultima, janela.Date.now()); var d = linhas(x);
      if (linha.textContent !== d[0]) linha.textContent = d[0];
      if (fora.textContent !== d[1]) fora.textContent = d[1];
      quadro(); if (!pedido && !parado()) pedido = janela.requestAnimationFrame(correr);
    };
    if (janela.IntersectionObserver) new janela.IntersectionObserver(function (e) { visivel = e[e.length - 1].isIntersecting; if (visivel) redesenhar(); }).observe(tela);
    var botao = doc.getElementById('motionToggle'); if (botao) botao.addEventListener('click', function () { janela.setTimeout(redesenhar, 0); });
    doc.addEventListener('visibilitychange', redesenhar); janela.addEventListener('resize', redesenhar);
    redesenhar();
  }
  return { enxame: enxame, linhas: linhas, atomos: atomos, pintar: pintar, receber: receber, ligar: ligar };
});
