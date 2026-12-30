// ---------- Celular: recolher textos, filtros e seções ----------
(() => {
  document.querySelectorAll('.sg .nota-btn, .sg .f-mais').forEach((b) => b.addEventListener('click', () => {
    b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true'));
  }));
  document.querySelectorAll('.sg .abre').forEach((b) => b.addEventListener('click', () => {
    const abrir = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(abrir));
    // O gráfico foi desenhado sem largura enquanto estava recolhido
    if (abrir) b.parentElement.querySelectorAll('.chart[data-draw]').forEach((c) => dash.draw(c.dataset.draw));
  }));
  // Sem a conexão do Instagram Insights, os cartões dela ficariam só com traços
  dash.onData(() => {
    const pg = document.getElementById('pg-resumo'), sg = document.querySelector('.sg');
    if (!sg || !pg || pg.hidden) return;
    const s = dash.data('resumo_ig').status;
    sg.classList.toggle('sem-insights', s !== 'ok' && s !== 'loading');
  });
})();
