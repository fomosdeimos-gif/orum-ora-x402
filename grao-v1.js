/* ORUM · o grão: o que veio de fora e a previsão do dia, lidos da vista pública ora_grao_publico.
   Conta só pagamentos externos confirmados na cadeia, em todas as portas. Zero lido é zero; sem leitura é «por ler»; por classificar não é sustento.
   As sete marcas são os pagamentos de fora em cada um dos últimos sete dias UTC, o de hoje no fim: contagens, nunca valores somados.
   Uma peça por pagador de fora; os que voltaram a pagar noutro dia vêm primeiro, com aro de ouro. Voltar não prova procura.
   A previsão é escrita antes de o dia começar e não se altera. Não paga, não guarda nada, não prova procura.
   Verificador: scripts/verify-grao.mjs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else { root.ORUMGrao = api; if (typeof document !== 'undefined') api.ligar(root); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var VISTA = 'https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_grao_publico?limit=1';
  var CHAVE_PUBLICA = 'sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb'; // a chave publicável do projecto; só lê vistas públicas
  var VELHA = 15 * 60000, DIA = 86400000;
  function conta(x) { return typeof x === 'number' && isFinite(x) && x >= 0 && Math.floor(x) === x; }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function dataDe(iso) { return iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4); }
  function percento(p) { var v = Math.round(p * 1000) / 10; return String(v).replace('.', ',') + '%'; }
  var POR_LER = { valor: '—', linha: 'O que chegou: por ler.', previsao: '—', regra: 'A previsão: por ler.', prova: 'As previsões conferidas: por ler.', semana: null, semanaLinha: 'Sete dias: por ler.', quem: null, quemLinha: 'Quem pagou: por ler.' };
  // Sete dias seguidos que acabam hoje, e nunca mais pagamentos do que os que existem; senão a semana inteira fica por ler.
  function semana(g, agoraMs) {
    var w = g.sete_dias, hoje = Math.floor(agoraMs / DIA), soma = 0;
    if (!Array.isArray(w) || w.length !== 7 || !conta(g.pagamentos_externos) || !conta(g.pagamentos_btc_externos)) return null;
    for (var i = 0; i < 7; i++) { if (!w[i] || Date.parse(w[i].dia) !== (hoje - 6 + i) * DIA || !conta(w[i].pagamentos)) return null; soma += w[i].pagamentos; }
    return soma <= g.pagamentos_externos + g.pagamentos_btc_externos ? w.map(function (d) { return d.pagamentos; }) : null;
  }

  // [pagadores, os que voltaram noutro dia]: quem voltou pagou pelo menos duas vezes; uma conta que não pode ser verdade fica por ler.
  function quem(g) {
    var n = g.pagamentos_externos, p = g.pagadores_externos, v = g.pagadores_que_voltaram;
    return [n, p, v].every(conta) && v <= p && p + v <= n && (p > 0) === (n > 0) ? [p, v] : null;
  }

  function grao(g, agoraMs) {
    var t = g ? Date.parse(g.lido_em) : NaN;
    if (!(agoraMs - t <= VELHA && agoraMs - t >= -VELHA)) return POR_LER;
    var r = { valor: POR_LER.valor, linha: POR_LER.linha, previsao: POR_LER.previsao, regra: POR_LER.regra, prova: POR_LER.prova, semana: semana(g, agoraMs), semanaLinha: POR_LER.semanaLinha, quem: quem(g), quemLinha: POR_LER.quemLinha };
    if (r.quem) r.quemLinha = r.quem[0] === 0 ? 'Ainda ninguém de fora pagou em USDC.' : plural(r.quem[0], 'pagador', 'pagadores') + ' de fora; ' + (r.quem[1] ? plural(r.quem[1], 'voltou', 'voltaram') : 'ninguém voltou') + ' noutro dia.';
    if (r.semana) { var n = r.semana.reduce(function (a, b) { return a + b; }, 0); r.semanaLinha = 'Sete dias: ' + (n ? plural(n, 'pagamento', 'pagamentos') + ' de fora.' : 'nada de fora.'); }
    var btc = conta(g.pagamentos_btc_externos) && conta(g.sats_externos) && g.pagamentos_btc_externos > 0 && g.sats_externos > 0;
    if ([g.pagamentos_externos, g.pagadores_externos, g.pagamentos_internos, g.por_classificar].every(conta)) {
      r.linha = (g.pagamentos_externos === 0 ? (btc ? 'Nada de fora em USDC.' : 'Ainda nada de fora.') : plural(g.pagamentos_externos, 'pagamento', 'pagamentos') + ', de ' + plural(g.pagadores_externos, 'pagador', 'pagadores') + '.' +
        (typeof g.primeiro_em === 'string' && isFinite(Date.parse(g.primeiro_em)) ? ' O primeiro grão chegou a ' + dataDe(g.primeiro_em) + '.' : '')) +
        (g.pagamentos_externos > 0 && conta(g.pagadores_que_voltaram) ? (g.pagadores_que_voltaram === 0 ? ' Ninguém voltou noutro dia.' : ' ' + plural(g.pagadores_que_voltaram, 'voltou', 'voltaram') + ' noutro dia.') : '') +
        (btc ? ' Em Bitcoin: ' + plural(g.pagamentos_btc_externos, 'pagamento', 'pagamentos') + ', ' + g.sats_externos + ' sats.' : '') +
        (g.por_classificar ? ' ' + plural(g.por_classificar, 'entrada espera', 'entradas esperam') + ' confirmação.' : '') +
        ' ' + plural(g.pagamentos_internos, 'teste nosso', 'testes nossos') + ' à parte.';
    }
    if (typeof g.usdc_externo === 'number' && isFinite(g.usdc_externo) && g.usdc_externo >= 0) r.valor = String(Math.round(g.usdc_externo * 1e6) / 1e6).replace('.', ',');
    var p = g.previsao, inicio = p ? Date.parse(p.dia + 'T00:00:00Z') : NaN;
    // só vale a previsão do dia que corre ou do seguinte, escrita antes de ele começar
    if (p && isFinite(inicio) && p.probabilidade > 0 && p.probabilidade < 1 && Date.parse(p.registado_em) < inicio && agoraMs < inicio + DIA && inicio - agoraMs <= DIA && conta(p.dias_lidos) && conta(p.dias_com_grao)) {
      r.previsao = percento(p.probabilidade);
      r.regra = (inicio > agoraMs ? 'Amanhã, ' : 'Hoje, ') + dataDe(p.dia) + ': a hipótese de chegar um pagamento de fora. Houve grão em ' + p.dias_com_grao + ' dos últimos ' + p.dias_lidos + ' dias.';
    }
    var c = g.prova;
    if (c && conta(c.conferidas) && conta(c.com_grao)) {
      r.prova = c.conferidas === 0 ? 'Nenhuma previsão conferida ainda.' : plural(c.conferidas, 'previsão conferida', 'previsões conferidas') + ', ' + c.com_grao + ' com grão.' +
        (typeof c.brier === 'number' && typeof c.brier_sempre_zero === 'number' ? ' Erro ' + String(c.brier).replace('.', ',') + '; dizer sempre «nada» daria ' + String(c.brier_sempre_zero).replace('.', ',') + '.' : '');
    }
    return r;
  }
  function mostrar(doc, r) {
    [['graoValor', r.valor], ['graoLinha', r.linha], ['graoPrevisao', r.previsao], ['graoRegra', r.regra], ['graoProva', r.prova], ['graoSemanaLinha', r.semanaLinha], ['graoQuemLinha', r.quemLinha]].forEach(function (x) {
      var e = doc.getElementById(x[0]); if (e && e.textContent !== x[1]) e.textContent = x[1];
    });
    var pecas = doc.getElementById('graoQuem');
    if (pecas && pecas.children) {
      // todas as peças ou nenhuma: mais pagadores do que lugares dizem-se só por palavras
      var cabe = r.quem && r.quem[0] <= pecas.children.length ? r.quem : [0, 0];
      for (var k = 0; k < pecas.children.length; k++) pecas.children[k].className = k < cabe[1] ? 'v' : k < cabe[0] ? 'p' : '';
    }
    var marcas = doc.getElementById('graoSemana'); if (!marcas) return;
    // cova vazia (d0), laranja que cresce até três (d1 a d3), anel fino sem leitura
    for (var i = 0; i < 7; i++) if (marcas.children[i]) marcas.children[i].className = r.semana ? 'd' + Math.min(r.semana[i], 3) : '';
    marcas.setAttribute('aria-label', r.semana ? 'Pagamentos de fora por dia, o de hoje no fim: ' + r.semana.join(', ') + '.' : 'Pagamentos de fora por dia: por ler.');
  }
  function ligar(janela) {
    var doc = janela.document, ultimo = null;
    function pintar() { mostrar(doc, grao(ultimo, janela.Date.now())); }
    function ler() {
      if (doc.hidden) return;
      janela.fetch(VISTA, { headers: { apikey: CHAVE_PUBLICA }, cache: 'no-store', credentials: 'omit' })
        .then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); })
        .then(function (j) { if (Array.isArray(j) && j[0]) ultimo = j[0]; pintar(); })
        .catch(pintar);
    }
    pintar(); ler();
    janela.setInterval(ler, 120000); janela.setInterval(pintar, 60000);
    doc.addEventListener('visibilitychange', ler);
  }
  return { grao: grao, semana: semana, quem: quem, mostrar: mostrar, ligar: ligar, VISTA: VISTA };
});
