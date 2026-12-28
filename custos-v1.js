/* ORUM · os custos: diz em palavras o que economia/custos-mensais.json tem lido e o que falta ler.
   A soma é só do que se leu; nunca é o custo total enquanto houver despesas por ler. Verificador: scripts/verify-custos-pagina.mjs. */
(function (root) {
  'use strict';
  var NOMES = { cdp: 'a conta da Coinbase para programadores', ferramentas_de_unum: 'o que Unum paga por fora' };
  var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  var POR_LER = { lido: false, valor: '—', linha: 'A conta dos custos: por ler.', falta: '', planos: '' };
  function euros(n) { return n.toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function resumo(c) {
    try {
      var t = c.total, m = c.meses[c.meses.length - 1], n = c.itens.length, f = t.itens_por_ler, v = t.medido_verificado_eur_mes;
      if (typeof v !== 'number' || !isFinite(v) || v < 0 || !Array.isArray(f) || m.total_verificado_eur !== v) return POR_LER;
      var p = c.planos_pagos && c.planos_pagos.se_os_dois_fossem_pagos;
      return {
        lido: true, completo: f.length === 0, valor: euros(v),
        linha: 'Em ' + MESES[Number(m.mes.slice(5)) - 1] + ', ' + (n - f.length) + ' de ' + n + ' despesas lidas, somam ' + euros(v) + ' €.',
        falta: f.length ? 'Falta ler ' + f.map(function (i) { return NOMES[i] || i; }).join(' e ') + '. O total não está fechado.' : 'Todas as despesas estão lidas.',
        planos: p ? 'A casa e a memória vivem em planos gratuitos. Se fossem pagos, seriam ' + euros(p.eur_mes) + ' € por mês.' : ''
      };
    } catch (e) { return POR_LER; }
  }
  root.ORUMCustos = { resumo: resumo, FONTE: '/economia/custos-mensais.json' };
})(typeof globalThis !== 'undefined' ? globalThis : this);
