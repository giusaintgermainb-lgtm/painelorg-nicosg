// ---------- O que funciona (orgânico): estrutura dos vídeos e legendas ----------
dash.calc('org_estrutura', {
  title: 'Estrutura e legenda que rendem mais views',
  description: 'No período escolhido, a mediana de visualizações por reel em cada característica de estrutura (abertura, texto na tela, cenário, tipo, duração) e de legenda (chamada, preço, tamanho), só com reels já classificados e publicados há pelo menos 24 horas. Grupos com menos de 3 reels ficam de fora. A linha "Todos os reels" é a mediana geral, para comparar.',
  inputs: ['ano_base', 'estrutura'],
  fn: (base, estrutura) => {
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const est = {};
    for (const e of estrutura) est[e.codigo] = e;
    const limite = Date.now() - 24 * 3600 * 1000;
    const rows = base.filter((r) => r.views != null && est[r.codigo] && Date.parse(`${r.data}T${String(r.hora).slice(0, 5)}:00-03:00`) <= limite);
    const dims = {
      Formato: 'formato', Abertura: 'abertura', 'Texto na tela': 'texto_na_tela', Cenário: 'cenario', 'Tipo de vídeo': 'tipo',
      Duração: 'duracao', Chamada: 'chamada', 'Preço na legenda': 'preco', 'Tamanho da legenda': 'tamanho_legenda',
    };
    const out = [];
    if (rows.length) out.push({ dim: 'Todos', grupo: 'Todos os reels', reels: rows.length, mediana: med(rows.map((r) => r.views)) });
    for (const [dim, campo] of Object.entries(dims)) {
      const g = {};
      for (const r of rows) { const k = est[r.codigo][campo]; if (k) (g[k] = g[k] || []).push(r.views); }
      for (const [grupo, v] of Object.entries(g)) if (v.length >= 3) out.push({ dim, grupo, reels: v.length, mediana: med(v) });
    }
    return out.sort((a, b) => b.mediana - a.mediana);
  },
});

dash.calc('org_legendas', {
  title: 'Cobertura e hashtags',
  description: 'No período escolhido: quantos reels existem, quantos já têm a estrutura classificada, quantos usam hashtag na legenda e as hashtags mais usadas.',
  inputs: ['ano_base', 'estrutura'],
  fn: (base, estrutura) => {
    const est = {};
    for (const e of estrutura) est[e.codigo] = e;
    const cl = base.filter((r) => est[r.codigo]), vis = cl.filter((r) => est[r.codigo].abertura);
    const cont = {};
    for (const r of cl) for (const t of String(est[r.codigo].hashtags || '').split(/\s+/).filter(Boolean)) cont[t.toLowerCase()] = (cont[t.toLowerCase()] || 0) + 1;
    const top = Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, n]) => `${t} (${n})`).join(', ');
    return [{ no_periodo: base.length, classificados: cl.length, visuais: vis.length, com_hashtag: cl.filter((r) => Number(est[r.codigo].n_hashtags) > 0).length, mais_usadas: top }];
  },
});

dash.calc('org_extremos', {
  title: 'Os reels que mais e menos renderam',
  description: 'Entre os reels do período, publicados há pelo menos 24 horas, os 6 com mais e os 6 com menos visualizações, com a capa, a legenda e a classificação de cada um.',
  inputs: ['ano_base', 'estrutura'],
  fn: (base, estrutura) => {
    const est = {};
    for (const e of estrutura) est[e.codigo] = e;
    const limite = Date.now() - 24 * 3600 * 1000;
    const rows = base.filter((r) => r.views != null && est[r.codigo] && Date.parse(`${r.data}T${String(r.hora).slice(0, 5)}:00-03:00`) <= limite).sort((a, b) => b.views - a.views);
    const n = Math.min(6, Math.floor(rows.length / 2));
    const linha = (r, lado) => {
      const e = est[r.codigo];
      return {
        lado, codigo: r.codigo, views: r.views, data: r.data, hora: r.hora, link: e.link, legenda: e.legenda, duracao_s: Number(e.duracao_s),
        abertura: e.abertura, cenario: e.cenario, tipo: e.tipo, texto_na_tela: e.texto_na_tela, chamada: e.chamada,
        sprite: e.sprite, sprite_i: Number(e.sprite_i), sprite_cols: Number(e.sprite_cols), sprite_rows: Number(e.sprite_rows),
      };
    };
    return [...rows.slice(0, n).map((r) => linha(r, 'mais')), ...rows.slice(rows.length - n).reverse().map((r) => linha(r, 'menos'))];
  },
});

(() => {
  const lin = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data ? d.data : null; };
  const n0 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR'));
  const n1 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
  const curto = (v) => (v == null ? null : v >= 1e6 ? n1(Math.round(v / 1e5) / 10) + ' mi' : v >= 1e4 ? n1(Math.round(v / 100) / 10) + ' mil' : n0(v));
  const capaOk = (u) => /^\/api\/capa\?c=[\w-]+$/.test(String(u || ''));
  const seguro = (u) => /^https:\/\//.test(String(u || ''));
  const onde = (o) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const span = (txt, attrs) => { const s = document.createElement('span'); s.textContent = txt; for (const [k, v] of Object.entries(attrs || {})) s.setAttribute(k, v); return s; };
  const grupos = (dim) => (lin('org_estrutura') || []).filter((g) => g.dim === dim);
  const geral = () => (lin('org_estrutura') || []).find((g) => g.dim === 'Todos');
  const vazio = () => { const d = dash.data('org_estrutura'); return d.status === 'error' ? 'Não foi possível carregar.' : '—'; };

  const DIMS = {
    formato: 'Formato', abertura: 'Abertura', texto: 'Texto na tela', cenario: 'Cenário', tipo: 'Tipo de vídeo',
    duracao: 'Duração', chamada: 'Chamada', preco: 'Preço na legenda', tamanho: 'Tamanho da legenda',
  };

  // a estrutura que mais rende: o líder de cada característica
  dash.draw('oach-receita', (el) => {
    const todas = lin('org_estrutura');
    if (!todas) { el.textContent = vazio(); return; }
    const g0 = geral();
    const itens = Object.values(DIMS).map((dim) => grupos(dim)).filter((g) => g.length >= 2).map((g) => g[0]);
    if (!itens.length || !g0) { el.textContent = 'Ainda não há reels classificados suficientes neste período para comparar.'; return; }
    el.replaceChildren(...itens.map((a) => {
      const li = document.createElement('li');
      const dif = g0.mediana ? Math.round((a.mediana / g0.mediana - 1) * 100) : null;
      li.append(span(a.dim, { class: 'rc-dim' }), span(a.grupo, { class: 'rc-gr' }));
      const m = document.createElement('span'); m.className = 'rc-num';
      m.append(span(curto(a.mediana), { 'data-source': 'org_estrutura', 'data-field': 'mediana', 'data-where': onde({ dim: a.dim, grupo: a.grupo }) }), span(' views por reel'));
      if (dif != null) m.append(span(` · ${dif >= 0 ? '+' : ''}${dif}% vs geral`, { class: dif >= 0 ? 'rc-ok' : 'rc-baixo' }));
      li.append(m);
      return li;
    }));
  });
  dash.draw('oach-geral', (el) => {
    const g0 = geral();
    if (!g0) { el.textContent = '—'; return; }
    el.replaceChildren(
      span(n0(g0.reels), { 'data-source': 'org_estrutura', 'data-field': 'reels', 'data-where': onde({ dim: 'Todos', grupo: 'Todos os reels' }) }),
      span(' reels com mais de 24 horas no período, mediana geral de '),
      span(n0(g0.mediana), { 'data-source': 'org_estrutura', 'data-field': 'mediana', 'data-where': onde({ dim: 'Todos', grupo: 'Todos os reels' }) }),
      span(' views por reel.'),
    );
  });

  for (const [k, dim] of Object.entries(DIMS)) {
    dash.draw('oach-t-' + k, (el) => {
      if (!lin('org_estrutura')) { el.textContent = vazio(); return; }
      const g = grupos(dim);
      if (!g.length && SG.estatico() && ['abertura', 'texto', 'cenario', 'tipo', 'formato'].includes(k)) { el.textContent = k === 'formato' ? 'O painel ainda está lendo quais posts são foto e quais são carrossel.' : 'As capas dos posts ainda estão sendo lidas e classificadas. Aparece aqui sozinho.'; return; }
      if (g.length < 2) { el.textContent = 'Não há reels classificados suficientes neste período para comparar.'; return; }
      const a = g[0], z = g[g.length - 1], dif = Math.round((1 - z.mediana / a.mediana) * 100);
      el.textContent = `${a.grupo} lidera com mediana de ${n0(a.mediana)} views por reel. ${z.grupo} fica em ${n0(z.mediana)}, ${dif}% abaixo.`;
    });
    dash.draw('oach-c-' + k, (el) => {
      el.replaceChildren();
      if (!lin('org_estrutura')) { el.textContent = vazio(); return; }
      const rows = grupos(dim), g0 = geral();
      if (!rows.length) { el.textContent = 'Nenhum grupo com 3 reels ou mais neste período.'; return; }
      const W = el.clientWidth || 340, linha = 40, m = { l: Math.min(190, W * (W < 520 ? 0.46 : 0.42)), r: 10 };
      const Hh = rows.length * linha;
      const vmax = Math.max(d3.max(rows, (d) => d.mediana), g0 ? g0.mediana : 0) * 1.05;
      const x = d3.scaleLinear().domain([0, vmax]).range([m.l, W - m.r]);
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh + 6}`).attr('height', Hh + 6).attr('role', 'img').attr('aria-label', 'Mediana de views por reel: ' + dim);
      const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${i * linha})`);
      g.append('text').attr('x', m.l - 8).attr('y', 15).attr('text-anchor', 'end').attr('class', 'lbl-forte').text((d) => (W < 520 && d.grupo.length > (m.l - 8) / 6.4 ? d.grupo.slice(0, Math.floor((m.l - 8) / 6.4) - 1).trim() + '…' : d.grupo));
      g.append('text').attr('x', m.l - 8).attr('y', 30).attr('text-anchor', 'end').text((d) => `${n0(d.reels)} reels`);
      g.append('rect').attr('x', m.l).attr('y', 6).attr('height', 22).attr('rx', 3).attr('width', (d) => Math.max(2, x(d.mediana) - m.l))
        .style('fill', (d, i) => (i === 0 ? 'var(--sg-ok)' : i === rows.length - 1 ? 'var(--sg-lilas)' : 'var(--sg-c1)'));
      g.append('text').attr('x', (d) => x(d.mediana) - 6).attr('y', 21).attr('text-anchor', 'end').style('fill', (d, i) => (i && i === rows.length - 1 ? 'var(--color-fg)' : '#fff')).style('font-weight', 500)
        .text((d) => (x(d.mediana) - m.l > 50 ? curto(d.mediana) : ''));
      if (g0) {
        svg.append('line').attr('x1', x(g0.mediana)).attr('x2', x(g0.mediana)).attr('y1', 0).attr('y2', Hh).style('stroke', 'var(--sg-ref)').style('stroke-dasharray', '4 4').style('opacity', 0.6);
      }
      const tip = SG.tip(el);
      g.on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', d.grupo], ['span', ` · ${n0(d.reels)} reels · mediana ${n0(d.mediana)} views${g0 ? ' (geral ' + n0(g0.mediana) + ')' : ''}`]]))
        .on('pointerleave', () => tip.style('display', 'none'));
    });
  }

  // hashtags e cobertura
  dash.draw('oach-t-hashtags', (el) => {
    const d = lin('org_legendas');
    if (!d || !d[0]) { el.textContent = '—'; return; }
    const r = d[0], at = { 'data-source': 'org_legendas', 'data-row': '0' };
    if (!r.classificados) { el.textContent = 'Nenhum reel classificado neste período.'; return; }
    if (!r.com_hashtag) {
      el.replaceChildren(span('Nenhum dos '), span(n0(r.classificados), { ...at, 'data-field': 'classificados' }), span(' reels do período usa hashtag na legenda. Não há como medir o efeito delas enquanto não forem usadas: vale testar em alguns reels e comparar.'));
      return;
    }
    el.replaceChildren(span(n0(r.com_hashtag), { ...at, 'data-field': 'com_hashtag' }), span(' de '), span(n0(r.classificados), { ...at, 'data-field': 'classificados' }), span(' reels usam hashtag. As mais usadas: '), span(r.mais_usadas, { ...at, 'data-field': 'mais_usadas' }), span('.'));
  });
  dash.draw('oach-cobertura', (el) => {
    const d = lin('org_legendas');
    if (!d || !d[0]) { el.textContent = '—'; return; }
    const r = d[0], at = { 'data-source': 'org_legendas', 'data-row': '0' };
    el.replaceChildren(span(n0(r.visuais)), span(' de '), span(n0(r.no_periodo)), span(' reels do período têm a parte visual classificada (abertura, texto na tela, cenário e tipo). Duração e legenda são lidas em todos.'));
  });

  // galerias: mais e menos vistos
  const galeria = (lado) => (el) => {
    const d = dash.data('org_extremos');
    if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…'; return; }
    const rows = (d.data || []).filter((r) => r.lado === lado);
    if (!rows.length) { el.textContent = 'Ainda não há reels classificados suficientes neste período.'; return; }
    el.replaceChildren(...rows.map((r) => {
      const a = document.createElement(seguro(r.link) ? 'a' : 'div'); a.className = 'cartao';
      if (a.tagName === 'A') { a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; }
      const fig = document.createElement('div'); fig.className = 'c-img c-34';
      if (capaOk(r.sprite) && r.sprite_cols > 0 && r.sprite_rows > 0) {
        const s = document.createElement('div'); s.className = 'c-spr'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Capa do reel');
        const c = r.sprite_i % r.sprite_cols, l = Math.floor(r.sprite_i / r.sprite_cols);
        s.style.backgroundImage = `url("${r.sprite}")`;
        s.style.backgroundSize = `${r.sprite_cols * 100}% ${r.sprite_rows * 100}%`;
        s.style.backgroundPosition = `${r.sprite_cols > 1 ? (100 * c) / (r.sprite_cols - 1) : 0}% ${r.sprite_rows > 1 ? (100 * l) / (r.sprite_rows - 1) : 0}%`;
        fig.append(s);
      }
      const v = span(curto(r.views), { class: 'c-dias', 'data-source': 'org_extremos', 'data-field': 'views', 'data-where': onde({ codigo: r.codigo }) }); fig.append(v);
      const corpo = document.createElement('div'); corpo.className = 'c-corpo';
      const t = document.createElement('div'); t.className = 'c-leg'; t.textContent = r.legenda || '(sem legenda)'; t.title = r.legenda || '';
      const m1 = document.createElement('div'); m1.className = 'c-met'; m1.textContent = `${r.data.slice(8)}/${r.data.slice(5, 7)} ${r.hora}${r.duracao_s ? ` · ${r.duracao_s} s` : ''}`;
      const m2 = document.createElement('div'); m2.className = 'c-tags c-tags-q'; m2.textContent = [r.abertura, r.cenario, r.tipo, r.texto_na_tela === 'Com texto na tela' ? 'Texto na tela' : '', r.chamada !== 'Sem chamada' ? r.chamada : ''].filter(Boolean).join(' · ');
      corpo.append(t, m1, m2);
      a.append(fig, corpo);
      return a;
    }));
  };
  dash.draw('oach-mais', galeria('mais'));
  dash.draw('oach-menos', galeria('menos'));
})();
