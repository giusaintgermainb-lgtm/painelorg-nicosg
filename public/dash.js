// Motor do painel: fontes de dados, cálculos derivados, desenho dos elementos [data-draw] e filtros.
(() => {
  const fontes = {}, calculos = {}, desenhos = {}, ouvintes = [];
  // Dois conjuntos com as mesmas telas: 'reel' e 'feed' (estáticos). Uma fonte "nome@feed" substitui "nome" no segundo.
  let uni = 'reel';
  const em = (u, f) => { const antes = uni; uni = u; try { return f(); } finally { uni = antes; } };
  let memo = {}, filtros = Object.fromEntries(new URLSearchParams(location.search));
  const visivel = (el) => !el.closest('[data-pagina][hidden], [data-frente-so][hidden]');

  const dash = window.dash = {
    colors: ['var(--dash-c1)'],
    calc: (id, c) => { calculos[id] = c; },
    data(id) {
      if (uni === 'feed' && fontes[id + '@feed']) return fontes[id + '@feed'];
      if (fontes[id]) return fontes[id];
      const c = calculos[id];
      if (!c) return { status: 'loading', data: null };
      const k = id + '@' + uni;
      if (memo[k]) return memo[k];
      const es = c.inputs.map((i) => dash.data(i)), ruim = es.find((e) => e.status !== 'ok');
      if (ruim) return { status: ruim.status, data: null };
      try { memo[k] = { status: 'ok', data: c.fn(...es.map((e) => e.data)) }; } catch (e) { console.error(id, e); memo[k] = { status: 'error', data: null }; }
      return memo[k];
    },
    universo: () => uni,
    universoDe: (el) => el.closest('[data-universo]')?.dataset.universo || uni,
    mudarUniverso: (u) => { uni = u; },
    draw(nome, fn) {
      if (fn) { desenhos[nome] = fn; return; }
      if (desenhos[nome]) document.querySelectorAll(`[data-draw="${nome}"]`).forEach((el) => pintar(el));
    },
    onData: (f) => { ouvintes.push(f); },
    params: () => ({ ...filtros }),
    setParams(p) {
      for (const [k, v] of Object.entries(p)) { if (v == null || v === '') delete filtros[k]; else filtros[k] = String(v); }
      const q = new URLSearchParams(filtros).toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : '') + location.hash);
      memo = {}; tudo();
    },
    setLink: (id) => { history.replaceState(null, '', location.pathname + location.search + '#' + id); },
    refresh: () => (dash.recarregar ? dash.recarregar() : null),
    // Troca todas as fontes de uma vez e redesenha
    receber(novas) { for (const [id, data] of Object.entries(novas)) fontes[id] = { status: 'ok', data }; memo = {}; tudo(); },
    redesenhar: () => tudo(),
  };
  function pintar(el) { try { em(dash.universoDe(el), () => { desenhos[el.dataset.draw](el); if (uni === 'feed') SG.trocaEm(el); }); el.dataset.largura = el.clientWidth; } catch (e) { console.error(el.dataset.draw, e); } }
  function tudo() {
    SG.ajustaTipo?.();
    ouvintes.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    document.querySelectorAll('.sg [data-draw]').forEach((el) => { if (desenhos[el.dataset.draw] && visivel(el)) pintar(el); });
  }
  // Gráficos se redesenham quando a largura muda (girar o celular, abrir uma seção recolhida)
  let espera;
  addEventListener('DOMContentLoaded', () => {
    const o = new ResizeObserver((es) => {
      if (!es.some((e) => e.target.clientWidth && String(e.target.clientWidth) !== e.target.dataset.largura)) return;
      clearTimeout(espera);
      espera = setTimeout(() => document.querySelectorAll('.sg .chart[data-draw], .sg [data-draw="g-reels"]').forEach((el) => { if (el.clientWidth && String(el.clientWidth) !== el.dataset.largura && desenhos[el.dataset.draw]) pintar(el); }), 120);
    });
    document.querySelectorAll('.sg .chart[data-draw]').forEach((el) => o.observe(el));
  });
})();
