/* ORUM · as 107 obras em barro. Cada dedada é desenhada a partir do sha256 da fotografia da obra: outra fotografia, outra dedada.
   A forma é desenho; o número, a impressão e o estado são lidos. A conta do ORO refaz-se aqui, no aparelho de quem vê.
   Lê /ancora/obras-107.txt, /ancora/obras-107.json e /economia/ancora-exemplo.json. Verificador: scripts/verify-obras-107.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMObras = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var OURO = Math.PI * (3 - Math.sqrt(5)), LADO = 1000;
  function ler(texto) {
    var l = String(texto).split('\n'); if (l.pop() !== '') throw new Error('lista cortada');
    var o = l.map(function (x) { var m = /^(\d{1,3})\t([0-9a-f]{64})$/.exec(x); if (!m) throw new Error('linha estranha'); return { n: +m[1], sha: m[2] }; });
    if (o.length !== 107) throw new Error('não são 107'); return o;
  }
  function bytes(h) { var b = []; for (var i = 0; i < h.length; i += 2) b.push(parseInt(h.substr(i, 2), 16)); return b; }
  // Uma dedada: sulcos à volta de um centro, torcidos pelos bytes da impressão. Pura.
  function dedada(sha) {
    var b = bytes(sha), roda = b[0] / 256 * Math.PI, alto = 1.1 + b[1] / 256 * .32, cx = (b[2] / 255 - .5) * 16, cy = (b[3] / 255 - .5) * 18, sulcos = [];
    for (var s = 1; s <= 5; s += 1) {
      var d = '', r = s * 8.4;
      for (var i = 0; i <= 28; i += 1) {
        var a = i / 28 * 2 * Math.PI, k = 1 + (b[4 + s] / 255 - .5) * .2 * Math.sin(2 * a + b[10 + s] / 40) + (b[16 + s] / 255 - .5) * .13 * Math.sin(3 * a + b[22 + s] / 40), f = 1 - s / 6;
        var x = r * k * Math.cos(a), y = r * k * alto * Math.sin(a);
        d += (i ? 'L' : 'M') + (x * Math.cos(roda) - y * Math.sin(roda) + cx * f).toFixed(1) + ' ' + (x * Math.sin(roda) + y * Math.cos(roda) + cy * f).toFixed(1);
      }
      sulcos.push(d + 'Z');
    }
    return sulcos;
  }
  // Lugar no barro: a espiral do ângulo de ouro, pela ordem dos números. O ORO, o primeiro preso, fica ao centro.
  function lugar(i) { var r = i ? 42 * Math.sqrt(i + 3) : 0; return { x: LADO / 2 + r * Math.cos(i * OURO), y: LADO / 2 + r * Math.sin(i * OURO) }; }
  function ordenar(obras) { return obras.filter(function (o) { return o.n === 2; }).concat(obras.filter(function (o) { return o.n !== 2; })); }
  function dizer(o, estado) {
    var a = o.n === 2 ? 'ORO, obra 2. A fotografia está presa sozinha ao bloco 972115 do Bitcoin.' : 'Obra ' + o.n + '.';
    var b = !estado ? ' A lista das 107: por ler.' : estado.estado === 'confirmado_bitcoin' && estado.altura_bitcoin > 0 ? ' A lista das 107 está presa ao bloco ' + estado.altura_bitcoin + '.' : ' A lista das 107 está selada, à espera de um bloco.';
    return a + b;
  }
  // Refaz a conta: impressão da fotografia -> passos -> raiz dentro do cabeçalho -> hash do bloco. sha(Uint8Array) devolve uma promessa.
  function refazer(e, sha) {
    var de = function (h) { return Uint8Array.from(bytes(h)); }, hex = function (u) { return Array.from(u).map(function (x) { return (x < 16 ? '0' : '') + x.toString(16); }).join(''); };
    var junta = function (a, b) { var o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
    var p = e.passos.reduce(function (antes, g) {
      return antes.then(function (m) {
        if (g === 'sha256') return sha(m);
        if (g && typeof g.junta_depois === 'string') return junta(m, de(g.junta_depois));
        if (g && typeof g.junta_antes === 'string') return junta(de(g.junta_antes), m);
        throw new Error('passo estranho');
      });
    }, Promise.resolve(de(e.obra.sha256_da_fotografia)));
    var cab = de(e.bloco.cabecalho);
    return p.then(function (m) {
      return sha(cab).then(sha).then(function (h) {
        var hash = hex(h.reverse());
        return { bate: cab.length === 80 && hex(m) === hex(cab.slice(36, 68)) && /^0{16}/.test(hash), hash: hash, passos: e.passos.length };
      });
    });
  }

  function ligar(root) {
    var d = root.document, id = function (x) { return d.getElementById(x); }, NS = 'http://www.w3.org/2000/svg', estado = null, exemplo = null, escolhida = null;
    var pedir = function (u, como) { return root.fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r[como](); }); };
    function el(n, a, pai) { var e = d.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (pai) pai.appendChild(e); return e; }
    function marca(pai, o) {
      el('ellipse', { rx: 45, ry: 52, 'class': 'cova' }, pai);
      dedada(o.sha).forEach(function (s) { el('path', { d: s, 'class': 'luz', transform: 'translate(1.3 1.6)' }, pai); el('path', { d: s, 'class': 'sulco' }, pai); });
    }
    function escolher(o, g) {
      if (escolhida) escolhida.setAttribute('aria-pressed', 'false');
      escolhida = g; g.setAttribute('aria-pressed', 'true');
      id('obraDiz').textContent = dizer(o, estado); id('obraSha').textContent = o.sha;
      var v = id('obraPerto'); while (v.firstChild) v.removeChild(v.firstChild); v.setAttribute('class', o.n === 2 ? 'perto oro' : 'perto'); marca(v, o);
      id('conta').hidden = o.n !== 2;
    }
    var lista = pedir('/ancora/obras-107.txt', 'text').then(ler);
    pedir('/ancora/obras-107.json', 'json').catch(function () { return null; }).then(function (m) { estado = m; return lista; }).then(function (obras) {
      var placa = id('placa'), primeiro = null;
      ordenar(obras).forEach(function (o, i) {
        var p = lugar(i), g = el('g', { transform: 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ')', 'class': o.n === 2 ? 'obra oro' : 'obra', tabindex: i ? '-1' : '0', role: 'button', 'aria-pressed': 'false', 'aria-label': o.n === 2 ? 'ORO, obra 2' : 'Obra ' + o.n }, placa);
        var dentro = el('g', { 'class': 'gesto' }, g); el('g', {}, dentro); marca(dentro.firstChild, o); dentro.firstChild.setAttribute('transform', 'scale(.74)');
        g.addEventListener('click', function () { escolher(o, g); });
        g.addEventListener('keydown', function (ev) {
          var para = { ArrowRight: g.nextSibling, ArrowDown: g.nextSibling, ArrowLeft: g.previousSibling, ArrowUp: g.previousSibling }[ev.key];
          if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); escolher(o, g); } else if (para && para.focus) { ev.preventDefault(); g.setAttribute('tabindex', '-1'); para.setAttribute('tabindex', '0'); para.focus(); }
        });
        if (!i) primeiro = [o, g];
      });
      escolher(primeiro[0], primeiro[1]);
      [['antes', 'previousSibling', 'lastChild'], ['depois', 'nextSibling', 'firstChild']].forEach(function (b) {
        id(b[0]).addEventListener('click', function () { (escolhida[b[1]] || placa[b[2]]).dispatchEvent(new root.Event('click')); });
      });
    }).catch(function () { id('obraDiz').textContent = 'As obras: por ler. Isto não quer dizer que não existam.'; });
    id('contaFaz').addEventListener('click', function () {
      var diz = id('contaDiz'); diz.textContent = 'A fazer a conta…';
      (exemplo ? Promise.resolve(exemplo) : pedir('/economia/ancora-exemplo.json', 'json')).then(function (e) {
        exemplo = e;
        return refazer(e, function (u) { return root.crypto.subtle.digest('SHA-256', u).then(function (b) { return new Uint8Array(b); }); });
      }).then(function (r) {
        diz.textContent = r.bate ? 'Bate certo. Em ' + r.passos + ' passos, feitos agora no teu aparelho, a fotografia do ORO chega ao cabeçalho do bloco ' + r.hash.slice(0, 20) + '…' + r.hash.slice(-6) + '. Que esse bloco é o 972115, confere-se em qualquer cópia do Bitcoin.' : 'Não bate. Não acredites nesta página: algo mudou.';
      }).catch(function () { diz.textContent = 'Não consegui fazer a conta agora. Não quer dizer que esteja errada.'; });
    });
  }
  return { ler: ler, dedada: dedada, lugar: lugar, ordenar: ordenar, dizer: dizer, refazer: refazer, ligar: ligar, LADO: LADO };
});
