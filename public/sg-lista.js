// ---------- Visão geral: desempenho por dia e reels publicados, conforme os filtros ----------
dash.calc('ano_reels', {
  title: 'Reels publicados no período filtrado',
  description: 'Cada reel do período e dos filtros escolhidos, do mais recente ao mais antigo, com o link, as visualizações da leitura mais recente e as curtidas e comentários da última leitura que trouxe esses números.',
  inputs: ['ano_base', 'metricas'],
  fn: (base, metricas) => {
    const ult = {};
    for (const m of metricas) {
      if (m.likes === '' || m.likes == null) continue;
      if (!ult[m.codigo] || String(m.coleta_em) > String(ult[m.codigo].coleta_em)) ult[m.codigo] = m;
    }
    const num = (v) => (v === '' || v == null ? null : Number(v));
    return base.map((r) => {
      const m = ult[r.codigo];
      return { codigo: r.codigo, data: r.data, hora: r.hora, link: r.link, views: r.views, likes: m ? num(m.likes) : null, comentarios: m ? num(m.comentarios) : null };
    }).sort((a, b) => String(b.data + b.hora).localeCompare(String(a.data + a.hora)));
  },
});

dash.calc('ano_dias_perf', {
  title: 'Desempenho por dia no período filtrado',
  description: 'Para cada dia com reel no período e nos filtros escolhidos: quantos reels saíram, a soma e a mediana das visualizações deles e as visualizações do reel mais visto.',
  inputs: ['ano_base'],
  fn: (base) => {
    const g = {};
    for (const r of base) (g[r.data] = g[r.data] || []).push(r.views);
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    return Object.keys(g).sort().reverse().map((d) => {
      const v = g[d].filter((x) => x != null);
      return { data: d, reels: g[d].length, views_total: v.length ? v.reduce((s, x) => s + x, 0) : null, mediana_views: med(g[d]), mais_visto: v.length ? Math.max(...v) : null };
    });
  },
});

(() => {
  const PEQUENA = window.matchMedia('(max-width: 560px)').matches;
  const PASSO = PEQUENA ? 20 : 50;
  const lim = { reels: PEQUENA ? 8 : PASSO, dias: PEQUENA ? 7 : PASSO };
  const n = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR'));
  const td = (t, cls) => { const c = document.createElement('td'); c.textContent = t; if (cls) c.className = cls; return c; };
  const vazio = (cols, msg) => { const tr = document.createElement('tr'); const c = td(msg, 'muted'); c.colSpan = cols; tr.append(c); return tr; };
  const sp = (t, cls) => { const s = document.createElement('span'); s.className = cls; s.textContent = t; return s; };
  // No celular o ano some da data e o link vira "abrir"
  const tdDia = (iso, hora) => { const c = document.createElement('td'); const [a, m, d] = iso.split('-'); c.append(`${SG.semana(iso)} ${d}/${m}`, sp('/' + a, 'so-desk'), hora ? ' ' + hora : ''); return c; };
  const mais = (qual, total) => {
    document.querySelectorAll(`.sg [data-lista-mais="${qual}"]`).forEach((b) => { b.hidden = total <= lim[qual]; });
  };

  dash.draw('t-org-dias', (tb) => {
    const ds = dash.data('ano_dias_perf');
    if (ds.status !== 'ok') { mais('dias', 0); tb.replaceChildren(vazio(5, ds.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…')); return; }
    if (!ds.data.length) { mais('dias', 0); tb.replaceChildren(vazio(5, 'Nenhum reel neste filtro.')); return; }
    tb.replaceChildren(...ds.data.slice(0, lim.dias).map((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(r.data);
      tr.append(tdDia(r.data), td(n(r.reels), r.reels >= SG.META_REELS ? 'ok' : ''), td(n(r.views_total)), td(n(r.mediana_views)), td(n(r.mais_visto)));
      return tr;
    }));
    mais('dias', ds.data.length);
  });

  dash.draw('t-org-reels', (tb) => {
    const ds = dash.data('ano_reels');
    if (ds.status !== 'ok') { mais('reels', 0); tb.replaceChildren(vazio(5, ds.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…')); return; }
    if (!ds.data.length) { mais('reels', 0); tb.replaceChildren(vazio(5, 'Nenhum reel neste filtro.')); return; }
    tb.replaceChildren(...ds.data.slice(0, lim.reels).map((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(r.codigo);
      const l = document.createElement('td');
      if (SG.seguro(r.link)) { const a = document.createElement('a'); a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; a.append(sp(r.link.replace('https://www.', ''), 'so-desk'), sp('abrir', 'so-mob')); l.append(a); }
      else l.textContent = r.link || '—';
      tr.append(tdDia(r.data, r.hora), td(n(r.views)), td(n(r.likes)), td(n(r.comentarios)), l);
      return tr;
    }));
    mais('reels', ds.data.length);
  });

  document.querySelectorAll('.sg [data-lista-mais]').forEach((b) => b.addEventListener('click', () => {
    const q = b.dataset.listaMais;
    lim[q] += PASSO;
    dash.draw(q === 'dias' ? 't-org-dias' : 't-org-reels');
  }));
})();
