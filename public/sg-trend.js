// ---------- Trend e Em alta SG ----------
(() => {
  const SG_ = window.SG || {};
  const n0 = (v) => (v == null || v === '' ? null : Number(v).toLocaleString('pt-BR'));
  const curto = (v) => { v = Number(v); return v >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi' : v >= 1e4 ? (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : v.toLocaleString('pt-BR'); };
  const br = (iso) => String(iso).slice(8, 10) + '/' + String(iso).slice(5, 7);
  const seguro = (u) => /^https:\/\//.test(String(u || ''));
  const capaOk = (u) => /^\/api\/capa\?c=[\w-]+$/.test(String(u || ''));
  const linhas = (secao) => {
    const d = dash.data('tendencias');
    if (d.status !== 'ok' || !Array.isArray(d.data)) return null;
    return d.data.filter((r) => r.secao === secao).map((r) => ({
      ...r, curtidas: r.curtidas === '' || r.curtidas == null ? null : Number(r.curtidas), comentarios: r.comentarios === '' || r.comentarios == null ? null : Number(r.comentarios),
      engajamento: Number(r.engajamento) || 0, sprite_i: Number(r.sprite_i), sprite_cols: Number(r.sprite_cols), sprite_rows: Number(r.sprite_rows),
    }));
  };
  const estado = { trend: { fonte: '', ordem: 'eng' }, em_alta_sg: { fonte: '', ordem: 'eng' } };

  const card = (r) => {
    const a = document.createElement(seguro(r.link) ? 'a' : 'div');
    a.className = 'tr-card';
    if (seguro(r.link)) { a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; }
    const capa = document.createElement('div'); capa.className = 'tr-capa';
    if (capaOk(r.sprite) && r.sprite_cols > 0 && r.sprite_rows > 0) {
      const c = r.sprite_i % r.sprite_cols, l = Math.floor(r.sprite_i / r.sprite_cols);
      capa.style.backgroundImage = `url("${r.sprite}")`;
      capa.style.backgroundSize = `${r.sprite_cols * 100}% ${r.sprite_rows * 100}%`;
      capa.style.backgroundPosition = `${r.sprite_cols > 1 ? (100 * c) / (r.sprite_cols - 1) : 0}% ${r.sprite_rows > 1 ? (100 * l) / (r.sprite_rows - 1) : 0}%`;
    }
    if (r.formato === 'video') { const v = document.createElement('span'); v.className = 'tr-vid'; v.textContent = 'vídeo'; capa.append(v); }
    const corpo = document.createElement('div'); corpo.className = 'tr-corpo';
    const au = document.createElement('div'); au.className = 'tr-autor'; au.textContent = '@' + r.autor;
    const meta = document.createElement('div'); meta.className = 'tr-meta'; meta.textContent = `${r.fonte} · ${br(r.publicado_em)}`;
    const nums = document.createElement('div'); nums.className = 'tr-nums';
    const w = 'codigo=' + encodeURIComponent(r.codigo);
    const lk = document.createElement('span'); lk.dataset.source = 'tendencias'; lk.dataset.field = 'curtidas'; lk.dataset.where = w;
    lk.textContent = r.curtidas == null ? 'curtidas ocultas' : curto(r.curtidas) + ' curtidas';
    const cm = document.createElement('span'); cm.dataset.source = 'tendencias'; cm.dataset.field = 'comentarios'; cm.dataset.where = w;
    cm.textContent = r.comentarios == null ? '' : curto(r.comentarios) + ' coment.';
    nums.append(lk, cm);
    const leg = document.createElement('p'); leg.className = 'tr-leg'; leg.textContent = r.legenda || '';
    corpo.append(au, meta, nums, leg);
    a.append(capa, corpo);
    return a;
  };

  const montar = (secao, pref) => {
    dash.draw(pref + '-fontes', (el) => {
      const rows = linhas(secao);
      el.replaceChildren();
      if (!rows) return;
      const fontes = [...new Set(rows.map((r) => r.fonte))].sort();
      const st = estado[secao];
      const mk = (v, t) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', String(st.fonte === v)); b.onclick = () => { st.fonte = v; dash.draw(pref + '-fontes'); dash.draw(pref + '-grade'); }; return b; };
      el.append(mk('', 'Todas'), ...(fontes.length > 1 ? fontes.map((f) => mk(f, f)) : []));
      const o = document.createElement('button'); o.type = 'button'; o.className = 'tr-ordem';
      o.textContent = st.ordem === 'eng' ? 'Ordem: mais engajamento' : 'Ordem: mais recentes';
      o.onclick = () => { st.ordem = st.ordem === 'eng' ? 'data' : 'eng'; dash.draw(pref + '-fontes'); dash.draw(pref + '-grade'); };
      el.append(o);
    });
    dash.draw(pref + '-grade', (el) => {
      const rows = linhas(secao);
      if (!rows) { el.textContent = dash.data('tendencias').status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
      const st = estado[secao];
      let r2 = rows.filter((r) => !st.fonte || r.fonte === st.fonte);
      r2 = r2.sort((a, b) => (st.ordem === 'eng' ? b.engajamento - a.engajamento : String(b.publicado_em).localeCompare(String(a.publicado_em))));
      if (!r2.length) { el.textContent = 'Nenhum post nesta leitura.'; return; }
      el.replaceChildren(...r2.map(card));
    });
    dash.draw(pref + '-resumo', (el) => {
      const rows = linhas(secao);
      if (!rows) { el.textContent = '—'; return; }
      const fontes = new Set(rows.map((r) => r.fonte)).size, lido = rows[0] ? rows[0].lido_em : '';
      el.textContent = `${rows.length} posts de ${fontes} ${fontes === 1 ? 'fonte' : 'fontes'}, lidos em ${br(lido)} às ${String(lido).slice(11, 16)}.`;
    });
  };
  montar('trend', 'tr');
  montar('em_alta_sg', 'ea');
})();
