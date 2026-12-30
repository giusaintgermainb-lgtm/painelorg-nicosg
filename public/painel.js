window.SG = {
  // A meta de 15 por dia é só dos reels: nos estáticos ela não existe (NaN nunca é atingido nem desenhado)
  get META_REELS() { return SG.estatico() ? NaN : 15; },
  estatico: () => dash.universo() === 'feed',
  // O Arquivo mostra os últimos 31 dias; nos estáticos, que saem poucas vezes por mês, os últimos 90
  get JANELA() { return SG.estatico() ? 89 : 30; },
  get SEMANA() { return SG.estatico() ? 90 : 7; },
  get INICIO() { return SG.menosDias(SG.hojeBR(), SG.JANELA); },
  teto: (meta, v) => (meta > 0 ? Math.max(meta, v) : v || 1),
  periodo: '15',
  diaSel: null,
  animou: {},
  hojeBR: () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()),
  agoraMin: () => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const g = (t) => Number((p.find((x) => x.type === t) || {}).value || 0);
    return g('hour') * 60 + g('minute');
  },
  fmtDia: (s) => { const p = String(s || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] : '—'; },
  semana: (iso) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(iso + 'T12:00:00Z').getUTCDay()],
  menosDias: (iso, n) => new Date(new Date(iso + 'T12:00:00Z').getTime() - n * 86400000).toISOString().slice(0, 10),
  seguro: (u) => /^https:\/\//.test(String(u || '')),
  min: (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); },
  fmtDur: (m) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? h + 'h' + (r ? String(r).padStart(2, '0') : '') : r + 'min'; },
  num: (n) => n == null || n === '' ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }),
  movimento: () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: no-preference)').matches),
  tip: (el) => d3.select(el).append('div').attr('class', 'tip').style('display', 'none'),
  mostra: (tip, el, ev, nodes) => {
    const [px, py] = d3.pointer(ev, el);
    tip.style('display', null).selectAll('*').remove();
    const est = dash.universoDe(el) === 'feed';
    nodes.forEach(([tag, t]) => tip.append(tag).text(est ? SG.troca(t) : t));
    const tw = tip.node().offsetWidth, W = el.clientWidth;
    tip.style('left', Math.max(0, Math.min(W - tw, px - tw / 2)) + 'px').style('top', Math.max(0, py - 40) + 'px');
  },
};

dash.calc('por_dia', {
  title: 'Publicações ativas por dia',
  description: 'Conta, para cada dia dos últimos 31 dias (horário de Brasília), os reels e os posts de feed ainda no ar e os que foram excluídos.',
  inputs: ['publicacoes'],
  fn: (publicacoes) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const fim = new Date(hoje + 'T12:00:00Z').getTime();
    const inicio = fim - SG.JANELA * 86400000;
    const dias = [];
    for (let t = inicio; t <= fim; t += 86400000) {
      dias.push({ data: new Date(t).toISOString().slice(0, 10), reels: 0, feed: 0, excluidas: 0 });
    }
    const idx = Object.fromEntries(dias.map((d) => [d.data, d]));
    for (const p of publicacoes) {
      const d = idx[p.data];
      if (!d) continue;
      if (p.status !== 'ativa') d.excluidas += 1;
      else if (p.tipo === 'reel') d.reels += 1;
      else if (p.tipo === 'feed') d.feed += 1;
    }
    return dias;
  },
});

dash.calc('hoje', {
  title: 'Resumo e ritmo de hoje',
  description: 'Reels e posts de feed de hoje ainda no ar, excluídos de hoje, hora do último reel e da última coleta; e, pelas 24 horas do dia (00h às 24h), quantos reels faltam para 15, quantos por hora isso exige até a meia-noite e a projeção do dia no ritmo atual.',
  inputs: ['publicacoes', 'coletas'],
  fn: (publicacoes, coletas) => {
    const META = 15;
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    const parte = (t) => Number((partes.find((x) => x.type === t) || {}).value || 0);
    const agora = parte('hour') * 60 + parte('minute');
    const doDia = publicacoes.filter((p) => p.data === hoje);
    const reels = doDia.filter((p) => p.status === 'ativa' && p.tipo === 'reel').sort((a, b) => String(a.hora).localeCompare(String(b.hora)));
    const n = reels.length;
    const janela = 24 * 60;
    const decorrido = Math.max(0, Math.min(janela, agora));
    const restante = janela - decorrido;
    const falta = Math.max(0, META - n);
    let projecao = null;
    if (restante === 0) projecao = n;
    else if (decorrido >= 60) projecao = Math.round(n + (n / decorrido) * restante);
    const ult = coletas.length ? coletas[coletas.length - 1] : null;
    return [{
      data: hoje,
      reels: n,
      feed: doDia.filter((p) => p.status === 'ativa' && p.tipo === 'feed').length,
      excluidas: doDia.filter((p) => p.status !== 'ativa').length,
      ultimo_reel: n ? reels[n - 1].hora : '—',
      falta,
      por_hora: falta && restante > 0 ? Math.round((falta / (restante / 60)) * 10) / 10 : null,
      projecao,
      ultima_coleta: ult ? (ult.data === hoje ? ult.hora : ult.data.split('-').reverse().slice(0, 2).join('/') + ' ' + ult.hora) : '—',
      posts_no_perfil: ult ? Number(ult.posts_no_perfil) || null : null,
    }];
  },
});

dash.calc('resumo', {
  title: 'Resumo dos últimos 31 dias',
  description: 'A partir dos dias completos (sem hoje): média de reels dos últimos 7 dias e dos 7 anteriores, a diferença entre elas, dias com 15 reels ou mais, a sequência atual de dias com meta e o melhor dia; e os totais dos 31 dias, hoje incluído.',
  inputs: ['por_dia'],
  fn: (porDia) => {
    const META = 15;
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const dias = Array.isArray(porDia) ? porDia : [];
    const completos = dias.filter((d) => d.data < hoje);
    const media = (a) => (a.length ? a.reduce((s, d) => s + d.reels, 0) / a.length : null);
    const um = (x) => (x == null ? null : Math.round(x * 10) / 10);
    const ult7 = completos.slice(-7);
    const ant7 = completos.length >= 14 ? completos.slice(-14, -7) : [];
    const m7 = media(ult7), m7a = ant7.length ? media(ant7) : null;
    let sequencia = 0;
    for (let i = completos.length - 1; i >= 0 && completos[i].reels >= META; i--) sequencia++;
    const melhor = completos.reduce((b, d) => (!b || d.reels > b.reels ? d : b), null);
    return [{
      media_7d: um(m7),
      media_7d_ant: um(m7a),
      variacao_7d: m7 != null && m7a != null ? um(m7 - m7a) : null,
      dias_meta: completos.filter((d) => d.reels >= META).length,
      dias_total: completos.length,
      sequencia,
      melhor_dia: melhor ? melhor.data.split('-').reverse().slice(0, 2).join('/') : '—',
      melhor_qtd: melhor ? melhor.reels : null,
      total_reels: dias.reduce((s, d) => s + d.reels, 0),
      total_feed: dias.reduce((s, d) => s + d.feed, 0),
      total_excluidas: dias.reduce((s, d) => s + d.excluidas, 0),
    }];
  },
});

dash.calc('por_hora', {
  title: 'Reels por dia e hora',
  description: 'Para cada dos últimos 31 dias e cada hora cheia (horário de Brasília), quantos reels ainda no ar foram publicados naquela hora.',
  inputs: ['publicacoes'],
  fn: (publicacoes) => {
    const cont = {};
    for (const p of publicacoes) {
      if (p.tipo !== 'reel' || p.status !== 'ativa' || !(p.data >= SG.INICIO)) continue;
      const hora = Number(String(p.hora).split(':')[0]);
      const k = p.data + '|' + hora;
      cont[k] = (cont[k] || 0) + 1;
    }
    return Object.keys(cont).sort().map((k) => ({ data: k.split('|')[0], hora: Number(k.split('|')[1]), reels: cont[k] }));
  },
});
(() => {
  const H = () => { const h = dash.data('hoje'); return h.status === 'ok' && h.data && h.data[0] ? h.data[0] : null; };
  const R = () => { const h = dash.data('resumo'); return h.status === 'ok' && h.data && h.data[0] ? h.data[0] : null; };
  const txt = (fonte, name, f) => dash.draw(name, (el) => { const r = fonte(); el.textContent = r ? f(r) : '—'; });
  txt(H, 't-dia', (r) => SG.fmtDia(r.data));
  txt(H, 't-hora', (r) => r.ultima_coleta);
  txt(H, 't-reels', (r) => r.reels);
  txt(H, 't-feed', (r) => r.feed);
  txt(H, 'k-reels', (r) => r.reels);
  txt(H, 'k-feed', (r) => r.feed);
  txt(H, 'k-exc', (r) => r.excluidas);
  txt(H, 'k-ult', (r) => r.ultimo_reel);
  txt(H, 'k-coleta', (r) => r.ultima_coleta);
  txt(H, 'atu-hora', (r) => r.ultima_coleta);
  txt(H, 'k-posts', (r) => r.posts_no_perfil == null ? '—' : r.posts_no_perfil.toLocaleString('pt-BR'));
  txt(H, 'k-proj', (r) => SG.num(r.projecao));
  txt(H, 'k-falta', (r) => r.falta);
  txt(H, 'k-porhora', (r) => SG.num(r.por_hora));

  txt(R, 't-media', (r) => SG.num(r.media_7d));
  txt(R, 'r-media', (r) => SG.num(r.media_7d));
  txt(R, 'r-media-ant', (r) => SG.num(r.media_7d_ant));
  txt(R, 'r-dias', (r) => r.dias_meta);
  txt(R, 'r-total-dias', (r) => r.dias_total);
  txt(R, 'r-seq', (r) => r.sequencia);
  txt(R, 'r-melhor', (r) => SG.num(r.melhor_qtd));
  txt(R, 'r-melhor-dia', (r) => r.melhor_dia);
  txt(R, 'r-total', (r) => r.total_reels.toLocaleString('pt-BR'));
  txt(R, 'r-feed', (r) => r.total_feed);
  txt(R, 'r-exc', (r) => r.total_excluidas);

  dash.draw('r-delta', (el) => {
    const r = R();
    el.classList.remove('up', 'down');
    if (!r || r.variacao_7d == null) { el.textContent = '—'; return; }
    const v = r.variacao_7d;
    el.textContent = (v > 0 ? '+' : v < 0 ? '−' : '±') + SG.num(Math.abs(v));
    if (v > 0) el.classList.add('up'); else if (v < 0) el.classList.add('down');
  });

  dash.draw('meta', (el) => { el.textContent = SG.META_REELS; });
  dash.draw('lg-reel', (el) => { el.style.background = 'var(--sg-c1)'; });
  dash.draw('lg-feed', (el) => { el.style.background = 'var(--sg-lilas)'; });

  dash.onData(() => {
    const r = H();
    const ver = (q) => {
      if (!r) return q === 'proj' || q === 'falta';
      if (q === 'batida') return r.falta === 0;
      if (q === 'fechou') return r.falta > 0 && r.por_hora == null;
      if (q === 'proj') return r.falta > 0 && r.projecao != null && r.por_hora != null;
      if (q === 'cedo') return r.falta > 0 && r.projecao == null && r.por_hora != null;
      if (q === 'falta') return r.falta > 0 && r.por_hora != null;
      return true;
    };
    document.querySelectorAll('.sg [data-quando]').forEach((p) => { p.hidden = !ver(p.dataset.quando); });
  });

  // Botão "Atualizar dados": relê os arquivos de coleta mais recentes
  const fontes = ['publicacoes', 'coletas'];
  const ocupado = () => fontes.some((f) => { const d = dash.data(f); return d.refreshing || d.status === 'loading'; });
  let pedido = false;
  const estadoBotao = () => {
    const carregando = pedido && ocupado();
    if (pedido && !ocupado()) pedido = false;
    document.querySelectorAll('.sg #btn-atualizar').forEach((b) => { b.disabled = carregando; b.classList.toggle('girando', carregando); });
    document.querySelectorAll('.sg [data-quando-atu]').forEach((p) => { p.hidden = (p.dataset.quandoAtu === 'carregando') !== carregando; });
  };
  document.querySelectorAll('.sg #btn-atualizar').forEach((b) => b.addEventListener('click', () => {
    pedido = true;
    SG.animou = {};
    fontes.forEach((f) => dash.refresh(f));
    estadoBotao();
    setTimeout(estadoBotao, 400);
  }));
  dash.onData(estadoBotao);

  dash.draw('s-reels', (el) => {
    const r = H();
    el.classList.remove('ok', 'bad', 'warn');
    if (!r) { el.textContent = '—'; return; }
    const v = r.reels, M = SG.META_REELS;
    if (v >= M) { el.textContent = v > M ? `Meta batida · +${v - M}` : 'Meta batida'; el.classList.add('ok'); }
    else if (r.projecao != null && r.projecao >= M) { el.textContent = 'No caminho da meta'; el.classList.add('ok'); }
    else { el.textContent = `Faltam ${M - v} reels`; el.classList.add(v >= M * 0.7 ? 'warn' : 'bad'); }
  });

  dash.draw('g-reels', (el) => {
    const r = H(), M = SG.META_REELS, n = r ? r.reels : 0;
    el.replaceChildren();
    const S = el.clientWidth || 172;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${S} ${S}`).attr('width', S).attr('height', S)
      .attr('role', 'img').attr('aria-label', r ? `${n} de ${M} reels publicados hoje` : 'Reels de hoje carregando');
    const g = svg.append('g').attr('transform', `translate(${S / 2},${S / 2})`);
    const raio = S / 2 - 4, esp = 11, folga = 0.04;
    const arc = d3.arc().innerRadius(raio - esp).outerRadius(raio).cornerRadius(1.5);
    const segs = d3.range(M).map((i) => ({ i, a0: (i / M) * 2 * Math.PI + folga, a1: ((i + 1) / M) * 2 * Math.PI - folga, on: i < n }));
    const cor = n >= M ? 'var(--sg-ok)' : 'var(--sg-c1)';
    const p = g.selectAll('path').data(segs).join('path')
      .attr('d', (d) => arc({ startAngle: d.a0, endAngle: d.a1 }))
      .style('fill', (d) => (d.on ? cor : 'var(--cds-chart-grid)'));
    g.append('circle').attr('r', raio - esp - 8).style('fill', 'none').style('stroke', 'var(--color-border-line)');
    if (r && n && !SG.animou.anel && SG.movimento()) {
      SG.animou.anel = true;
      p.filter((d) => d.on).style('opacity', 0).transition().delay((d) => 150 + d.i * 70).duration(350).style('opacity', 1);
    }
  });

  dash.draw('c-hoje', (el) => {
    const ds = dash.data('publicacoes');
    if (ds.status !== 'ok') { el.textContent = ds.status === 'error' ? 'Não foi possível carregar as publicações.' : '—'; return; }
    const hoje = SG.hojeBR();
    SG.linha(el, ds.data.filter((p) => p.data === hoje), { H: 70, agora: SG.agoraMin(), compacto: true, chave: 'hoje' });
  });
})();
(() => {
  // Linha do tempo de um dia: reels em cima, feed embaixo, janela 08h–20h, maior intervalo e marcador de agora.
  SG.linha = (el, rows, opt) => {
    const o = Object.assign({ H: 130, agora: null, compacto: false, chave: '' }, opt || {});
    el.replaceChildren();
    const W = el.clientWidth || 320, Hh = o.H;
    const padL = o.compacto ? 6 : 46, padR = 10;
    const mins = rows.map((p) => SG.min(p.hora));
    const d0 = Math.min(6 * 60, ...(mins.length ? [Math.floor(Math.min(...mins) / 60) * 60] : [360]));
    const x = d3.scaleLinear().domain([d0, 24 * 60]).range([padL, W - padR]).clamp(true);
    const eixo = Hh - (o.compacto ? 16 : 24);
    const yReel = o.compacto ? eixo * 0.5 : eixo * 0.42, yFeed = eixo * 0.8;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh)
      .attr('role', 'img').attr('aria-label', `Horário de cada publicação do dia: ${rows.filter((p) => p.tipo === 'reel').length} reel(s) e ${rows.filter((p) => p.tipo === 'feed').length} post(s) de feed`);
    svg.append('rect').attr('x', x(480)).attr('width', x(1200) - x(480)).attr('y', 4).attr('height', eixo - 4)
      .style('fill', 'var(--cds-chart-reference)').style('opacity', 0.12).attr('rx', 2);
    const horas = d3.range(Math.ceil(d0 / 60), 25);
    svg.append('g').selectAll('line').data(horas).join('line')
      .attr('x1', (h) => x(h * 60)).attr('x2', (h) => x(h * 60)).attr('y1', 4).attr('y2', eixo)
      .style('stroke', 'var(--cds-chart-grid)');
    const passo = W < 420 ? 4 : W < 700 ? 2 : 1;
    svg.append('g').selectAll('text').data(horas.filter((h) => h % passo === 0 && h < 24 || h === 24 && passo === 1)).join('text')
      .attr('x', (h) => x(h * 60)).attr('y', Hh - 4).attr('text-anchor', 'middle').text((h) => h + 'h');
    svg.append('line').attr('x1', padL).attr('x2', W - padR).attr('y1', eixo).attr('y2', eixo).style('stroke', 'var(--cds-chart-axis)');
    if (!o.compacto) {
      svg.append('text').attr('x', 0).attr('y', yReel + 4).text(SG.estatico() ? 'Posts' : 'Reels');
      if (!SG.estatico()) svg.append('text').attr('x', 0).attr('y', yFeed + 4).text('Feed');
    }
    const reels = rows.filter((p) => p.tipo === 'reel' && p.status === 'ativa').map((p) => SG.min(p.hora)).sort((a, b) => a - b);
    if (reels.length > 1 && !o.compacto) {
      let gi = 0, gmax = 0;
      for (let i = 1; i < reels.length; i++) if (reels[i] - reels[i - 1] > gmax) { gmax = reels[i] - reels[i - 1]; gi = i; }
      const xa = x(reels[gi - 1]), xb = x(reels[gi]), yb = yReel - 18;
      const gb = svg.append('g').style('stroke', 'var(--color-fg-muted)');
      gb.append('path').attr('d', `M${xa},${yb + 5}V${yb}H${xb}V${yb + 5}`).style('fill', 'none');
      if (xb - xa > 90) svg.append('text').attr('x', (xa + xb) / 2).attr('y', yb - 5).attr('text-anchor', 'middle').text('maior intervalo · ' + SG.fmtDur(gmax));
    }
    if (o.agora != null && o.agora >= d0) {
      svg.append('line').attr('x1', x(o.agora)).attr('x2', x(o.agora)).attr('y1', 0).attr('y2', eixo)
        .style('stroke', 'var(--color-fg-muted)').style('stroke-width', 1.5).style('stroke-dasharray', '3 2');
      svg.append('text').attr('x', x(o.agora)).attr('y', o.compacto ? 9 : 10).attr('dx', 4).text('agora').style('fill', 'var(--color-fg-muted)');
    }
    const tip = SG.tip(el);
    const dots = svg.append('g').selectAll('circle').data(rows).join('circle')
      .attr('cx', (d) => x(SG.min(d.hora))).attr('cy', (d) => (d.tipo === 'reel' ? yReel : yFeed)).attr('r', o.compacto ? 4.5 : 6.5)
      .style('fill', (d) => (d.status !== 'ativa' ? 'var(--cds-chart-status-critical)' : d.tipo === 'reel' ? 'var(--sg-c1)' : 'var(--sg-lilas)'))
      .style('stroke', 'var(--color-panel)').style('stroke-width', 1.5).style('cursor', 'pointer')
      .on('pointermove', function (ev, d) {
        d3.select(this).attr('r', o.compacto ? 6 : 8.5);
        SG.mostra(tip, el, ev, [['b', d.hora], ['span', ` · ${d.tipo === 'reel' ? 'reel' : 'post de feed'}${d.status !== 'ativa' ? ' · excluída' : ''} · clique para abrir`]]);
      })
      .on('pointerleave', function () { d3.select(this).attr('r', o.compacto ? 4.5 : 6.5); tip.style('display', 'none'); })
      .on('click', (ev, d) => { if (SG.seguro(d.link)) window.open(d.link, '_blank', 'noopener'); });
    const k = 'linha-' + o.chave;
    if (rows.length && SG.animou[k] !== true && SG.movimento()) {
      SG.animou[k] = true;
      dots.attr('cy', eixo).style('opacity', 0).transition().delay((d, i) => i * 35).duration(450).ease(d3.easeBackOut)
        .attr('cy', (d) => (d.tipo === 'reel' ? yReel : yFeed)).style('opacity', 1);
    }
    if (!rows.length) svg.append('text').attr('x', (padL + W) / 2).attr('y', yReel + 4).attr('text-anchor', 'middle').text('Nenhuma publicação registrada neste dia');
  };
})();
(() => {
  const NOMES = { '7': 'últimos 7 dias', '15': 'últimos 15 dias', tudo: 'últimos 31 dias' };
  const recorte = (rows) => (SG.periodo === 'tudo' ? rows : rows.slice(-Number(SG.periodo)));
  const falha = (el, ds, msg) => { el.textContent = ds.status === 'error' ? msg : '—'; };

  dash.draw('periodo-nome', (el) => { el.textContent = NOMES[SG.periodo]; });

  document.querySelectorAll('.sg [data-periodo]').forEach((b) => b.addEventListener('click', () => {
    SG.periodo = b.dataset.periodo;
    document.querySelectorAll('.sg [data-periodo]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    ['periodo-nome', 'c-reels', 'c-heat'].forEach((n) => dash.draw(n));
  }));

  dash.draw('c-spark', (el) => {
    const ds = dash.data('por_dia');
    if (ds.status !== 'ok' || !ds.data) { falha(el, ds, 'Sem dados'); return; }
    const hoje = SG.hojeBR();
    const rows = ds.data.filter((d) => d.data < hoje).slice(-14);
    el.replaceChildren();
    if (rows.length < 2) return;
    const W = el.clientWidth || 200, Hh = 40, M = SG.META_REELS;
    const x = d3.scalePoint().domain(rows.map((d) => d.data)).range([3, W - 3]);
    const y = d3.scaleLinear().domain([0, SG.teto(M, d3.max(rows, (d) => d.reels)) * 1.1]).range([Hh - 3, 3]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh)
      .attr('role', 'img').attr('aria-label', 'Reels por dia nos últimos 14 dias completos, com a meta');
    if (M) svg.append('line').attr('x1', 0).attr('x2', W).attr('y1', y(M)).attr('y2', y(M)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '3 3');
    const area = d3.area().x((d) => x(d.data)).y0(Hh - 3).y1((d) => y(d.reels));
    const linha = d3.line().x((d) => x(d.data)).y((d) => y(d.reels));
    svg.append('path').datum(rows).attr('d', area).style('fill', 'var(--sg-lilas)').style('opacity', 0.35);
    const pth = svg.append('path').datum(rows).attr('d', linha).style('fill', 'none').style('stroke', 'var(--sg-ref)').style('stroke-width', 1.5);
    const u = rows[rows.length - 1];
    svg.append('circle').attr('cx', x(u.data)).attr('cy', y(u.reels)).attr('r', 3).style('fill', 'var(--sg-c1)');
    if (!SG.animou.spark && SG.movimento()) {
      SG.animou.spark = true;
      const L = pth.node().getTotalLength ? pth.node().getTotalLength() : 0;
      if (L) pth.attr('stroke-dasharray', `${L} ${L}`).attr('stroke-dashoffset', L).transition().duration(900).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0);
    }
  });

  dash.draw('c-dots', (el) => {
    const ds = dash.data('por_dia');
    if (ds.status !== 'ok' || !ds.data) { el.replaceChildren(); return; }
    const hoje = SG.hojeBR();
    el.replaceChildren(...ds.data.filter((d) => d.data < hoje).map((d) => {
      const i = document.createElement('i');
      if (d.reels >= SG.META_REELS) i.className = 'on';
      i.title = `${SG.fmtDia(d.data)}: ${d.reels} reels`;
      return i;
    }));
  });

  dash.draw('c-reels', (el) => {
    const ds = dash.data('por_dia');
    if (ds.status !== 'ok' || !ds.data) { falha(el, ds, 'Não foi possível carregar os dados deste gráfico.'); return; }
    const rows = recorte(ds.data);
    el.replaceChildren();
    const M = SG.META_REELS, hoje = SG.hojeBR();
    const W = el.clientWidth || 340, Hh = 260, m = { t: 22, r: 58, b: 38, l: 26 };
    const x = d3.scaleBand().domain(rows.map((d) => d.data)).range([m.l, W - m.r]).padding(0.28);
    const ymax = SG.teto(M, d3.max(rows, (d) => d.reels) || 0) * 1.15;
    const y = d3.scaleLinear().domain([0, ymax]).range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh)
      .attr('role', 'img').attr('aria-label', `Reels por dia, ${NOMES[SG.periodo]}, com a meta de ${M}`);
    svg.append('g').selectAll('line').data(y.ticks(4).filter(Number.isInteger)).join('line')
      .attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(y.ticks(4).filter(Number.isInteger)).join('text')
      .attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d);
    const larg = x.step();
    const cada = Math.max(1, Math.ceil(30 / larg));
    const xl = svg.append('g').selectAll('g').data(rows.filter((d, i) => (rows.length - 1 - i) % cada === 0)).join('g')
      .attr('transform', (d) => `translate(${x(d.data) + x.bandwidth() / 2},${Hh - m.b + 14})`);
    xl.append('text').attr('text-anchor', 'middle').text((d) => (d.data === hoje ? 'hoje' : d.data.slice(8)));
    if (larg >= 22) xl.append('text').attr('y', 13).attr('text-anchor', 'middle').text((d) => SG.semana(d.data));
    const bars = svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (d) => x(d.data)).attr('width', x.bandwidth()).attr('rx', Math.min(2, x.bandwidth() / 4))
      .attr('y', (d) => y(d.reels)).attr('height', (d) => y(0) - y(d.reels))
      .style('fill', (d) => (d.reels >= M ? 'var(--sg-ok)' : 'var(--sg-c1)'))
      .style('opacity', (d) => (d.data === hoje ? 0.45 : 1));
    const vals = x.bandwidth() >= 13 ? svg.append('g').selectAll('text').data(rows).join('text')
      .attr('x', (d) => x(d.data) + x.bandwidth() / 2).attr('y', (d) => y(d.reels) - 5).attr('text-anchor', 'middle')
      .attr('class', 'lbl-forte').text((d) => (M ? d.reels : d.reels || '')) : null;
    if (M) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(M)).attr('y2', y(M))
      .style('stroke', 'var(--sg-ref)').style('stroke-dasharray', '5 4').style('stroke-width', 1.25);
    if (M) svg.append('text').attr('x', W - m.r + 6).attr('y', y(M) + 4).text('meta ' + M).style('fill', 'var(--sg-c1)');
    const comp = rows.filter((d) => d.data < hoje);
    if (comp.length) {
      const med = d3.mean(comp, (d) => d.reels);
      const ym = Math.abs(y(med) - y(M)) < 14 ? y(med) + (med < M ? 10 : -10) : y(med);
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(med)).attr('y2', y(med))
        .style('stroke', 'var(--color-fg-muted)').style('stroke-dasharray', '1 3').style('stroke-width', 1.5);
      svg.append('text').attr('x', W - m.r + 6).attr('y', ym + 4).text('média ' + SG.num(Math.round(med * 10) / 10));
    }
    if (!SG.animou.barras && rows.length && SG.movimento()) {
      SG.animou.barras = true;
      bars.attr('y', y(0)).attr('height', 0).transition().delay((d, i) => i * 30).duration(600).ease(d3.easeCubicOut)
        .attr('y', (d) => y(d.reels)).attr('height', (d) => y(0) - y(d.reels));
      if (vals) vals.style('opacity', 0).transition().delay((d, i) => 400 + i * 30).duration(300).style('opacity', 1);
    }
    const tip = SG.tip(el);
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (d) => x(d.data) - (larg - x.bandwidth()) / 2).attr('width', larg)
      .attr('y', m.t).attr('height', Hh - m.t - m.b).style('fill', 'transparent').style('cursor', 'pointer')
      .on('pointermove', (ev, d) => {
        bars.style('opacity', (b) => (b === d ? 1 : 0.35));
        const st = !M ? '' : d.data === hoje ? ' · em andamento' : d.reels >= M ? ' · meta batida' : ` · faltaram ${M - d.reels}`;
        SG.mostra(tip, el, ev, [['b', `${SG.semana(d.data)} ${SG.fmtDia(d.data)}`], ['span', ` · ${d.reels}${M ? ' de ' + M : ''} reels${st}${d.feed ? ` · ${d.feed} feed` : ''}${d.excluidas ? ` · ${d.excluidas} excl.` : ''}`]]);
      })
      .on('pointerleave', () => { bars.style('opacity', (b) => (b.data === hoje ? 0.45 : 1)); tip.style('display', 'none'); })
      .on('click', (ev, d) => {
        SG.diaSel = d.data;
        ['sel-dia', 'd-chips', 'c-linha', 't-pubs'].forEach((n) => dash.draw(n));
        if (SG.abrirPagina) SG.abrirPagina('pg-dia', true);
      });
  });

  dash.draw('lg-heat', (el) => {
    el.replaceChildren(...[0.15, 0.4, 0.7, 1].map((a) => { const i = document.createElement('i'); i.style.background = 'var(--sg-c1)'; i.style.opacity = a; return i; }));
  });

  dash.draw('c-heat', (el) => {
    const pd = dash.data('por_dia'), ph = dash.data('por_hora');
    if (pd.status !== 'ok' || ph.status !== 'ok' || !pd.data || !ph.data) { falha(el, pd.status === 'error' ? pd : ph, 'Não foi possível carregar o mapa de horários.'); return; }
    const dias = recorte(pd.data).map((d) => d.data).reverse();
    const cont = {};
    let max = 1;
    for (const r of ph.data) { cont[r.data + '|' + r.hora] = r.reels; if (r.reels > max) max = r.reels; }
    el.replaceChildren();
    const W = el.clientWidth || 340, padL = 52, padT = 18;
    const cw = (W - padL) / 24;
    const ch = Math.max(12, Math.min(22, cw * 1.05));
    const Hh = padT + dias.length * ch + 6;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh)
      .attr('role', 'img').attr('aria-label', `Mapa de calor: quantos reels foram publicados em cada hora de cada dia, ${NOMES[SG.periodo]}`);
    svg.append('rect').attr('x', padL + 8 * cw - 1).attr('y', padT - 3).attr('width', 12 * cw + 1).attr('height', dias.length * ch + 4)
      .style('fill', 'none').style('stroke', 'var(--cds-chart-reference)').attr('rx', 3);
    const passo = cw < 14 ? 6 : cw < 22 ? 3 : 2;
    svg.append('g').selectAll('text').data(d3.range(0, 24, passo)).join('text')
      .attr('x', (h) => padL + h * cw + cw / 2).attr('y', 11).attr('text-anchor', 'middle').text((h) => h + 'h');
    const hoje = SG.hojeBR();
    svg.append('g').selectAll('text').data(dias).join('text')
      .attr('x', padL - 6).attr('y', (d, i) => padT + i * ch + ch / 2 + 4).attr('text-anchor', 'end')
      .text((d) => (d === hoje ? 'hoje' : `${SG.semana(d)} ${d.slice(8)}`));
    const celulas = [];
    dias.forEach((d, i) => { for (let h = 0; h < 24; h++) celulas.push({ d, i, h, n: cont[d + '|' + h] || 0 }); });
    const tip = SG.tip(el);
    const cells = svg.append('g').selectAll('rect').data(celulas).join('rect')
      .attr('x', (c) => padL + c.h * cw + 1).attr('y', (c) => padT + c.i * ch + 1)
      .attr('width', Math.max(1, cw - 2)).attr('height', Math.max(1, ch - 2)).attr('rx', 2)
      .style('fill', (c) => (c.n ? 'var(--sg-c1)' : 'var(--cds-chart-grid)'))
      .style('opacity', (c) => (c.n ? 0.2 + 0.8 * Math.min(1, c.n / max) : 0.6))
      .on('pointermove', function (ev, c) {
        d3.select(this).style('stroke', 'var(--sg-ref)').style('stroke-width', 1.5);
        SG.mostra(tip, el, ev, [['b', `${SG.semana(c.d)} ${SG.fmtDia(c.d)}, ${String(c.h).padStart(2, '0')}h–${String(c.h + 1).padStart(2, '0')}h`], ['span', ` · ${c.n} reel${c.n === 1 ? '' : 's'}`]]);
      })
      .on('pointerleave', function () { d3.select(this).style('stroke', null); tip.style('display', 'none'); });
    if (!SG.animou.heat && ph.data.length && SG.movimento()) {
      SG.animou.heat = true;
      cells.filter((c) => c.n).style('opacity', 0).transition().delay((c) => c.h * 25 + c.i * 10).duration(400)
        .style('opacity', (c) => 0.2 + 0.8 * Math.min(1, c.n / max));
    }
  });
})();
(() => {
  // Nos estáticos quase todo dia é vazio: abre no último dia com publicação
  const diaAtual = () => SG.diaSel || (SG.estatico() && ((dash.data('por_dia').data || []).filter((d) => d.reels || d.excluidas).pop() || {}).data) || SG.hojeBR();
  const pubsDoDia = () => {
    const ds = dash.data('publicacoes');
    if (ds.status !== 'ok') return null;
    const dia = diaAtual();
    return ds.data.filter((p) => p.data === dia).sort((a, b) => String(a.hora).localeCompare(String(b.hora)));
  };

  dash.draw('sel-dia', (sel) => {
    const ds = dash.data('por_dia');
    const rows = ds.status === 'ok' && ds.data ? ds.data.filter((d) => !SG.estatico() || d.reels || d.excluidas).reverse() : [];
    const hoje = SG.hojeBR();
    sel.replaceChildren(...rows.map((d) => new Option(
      (d.data === hoje ? 'Hoje, ' : SG.semana(d.data) + ' ') + SG.fmtDia(d.data) + ` — ${d.reels} reels` + (d.feed ? `, ${d.feed} feed` : '') + (d.excluidas ? `, ${d.excluidas} excl.` : '') + (d.reels >= SG.META_REELS ? ' ✓' : ''), d.data)));
    sel.value = diaAtual();
    sel.onchange = () => { SG.diaSel = sel.value; ['d-chips', 'c-linha', 't-pubs'].forEach((n) => dash.draw(n)); };
  });

  dash.draw('d-chips', (el) => {
    const ds = dash.data('por_dia'), rows = pubsDoDia();
    if (ds.status !== 'ok' || !ds.data || !rows) { el.replaceChildren(); return; }
    const dia = diaAtual(), d = ds.data.find((r) => r.data === dia);
    const chip = (rotulo, valor, marca, cls) => {
      const s = document.createElement('span'); s.className = 'chip' + (cls ? ' ' + cls : '');
      const b = document.createElement('b'); b.textContent = valor;
      if (marca) { b.dataset.source = 'por_dia'; b.dataset.field = marca; b.dataset.where = 'data=' + encodeURIComponent(dia); }
      s.append(b, document.createTextNode(' ' + rotulo)); return s;
    };
    const out = [];
    if (d) {
      out.push(chip(SG.estatico() ? 'no dia' : `de ${SG.META_REELS} reels`, d.reels, 'reels', d.reels >= SG.META_REELS ? 'ok' : ''));
      if (!SG.estatico()) out.push(chip('no feed', d.feed, 'feed'));
      if (d.excluidas) out.push(chip('excluída(s)', d.excluidas, 'excluidas'));
    }
    const reels = rows.filter((p) => p.tipo === 'reel' && p.status === 'ativa');
    if (reels.length) {
      out.push(chip('primeiro reel', reels[0].hora));
      out.push(chip('último reel', reels[reels.length - 1].hora));
    }
    el.replaceChildren(...out);
  });

  dash.draw('c-linha', (el) => {
    const rows = pubsDoDia();
    if (!rows) { el.textContent = dash.data('publicacoes').status === 'error' ? 'Não foi possível carregar as publicações.' : '—'; return; }
    const dia = diaAtual();
    SG.linha(el, rows, { H: 140, agora: dia === SG.hojeBR() ? SG.agoraMin() : null, chave: dia });
  });

  const linha = (p, cols) => {
    const tr = document.createElement('tr');
    tr.dataset.key = encodeURIComponent(p.codigo);
    for (const c of cols) {
      const td = document.createElement('td');
      if (c === 'link') {
        if (SG.seguro(p.link)) { const a = document.createElement('a'); a.href = p.link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = p.link.replace('https://www.', ''); td.append(a); }
        else td.textContent = p.link;
      } else if (c === 'status') {
        const s = document.createElement('span'); s.className = 'pill' + (p.status !== 'ativa' ? ' exc' : '');
        s.textContent = p.status === 'ativa' ? 'no ar' : 'excluída'; td.append(s);
      } else if (c === 'tipo') {
        const s = document.createElement('span'); s.className = 'pill' + (p.tipo === 'reel' ? ' reel' : '');
        s.textContent = p.tipo === 'reel' ? 'Reel' : 'Feed'; td.append(s);
      } else if (c === 'data') td.textContent = SG.fmtDia(p.data);
      else if (c === 'excluida_em') td.textContent = p.excluida_em ? new Date(p.excluida_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
      else td.textContent = p[c];
      tr.append(td);
    }
    return tr;
  };
  const vazio = (n, msg) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = n; td.className = 'muted'; td.textContent = msg; tr.append(td); return tr; };

  dash.draw('t-pubs', (tb) => {
    const rows = pubsDoDia();
    if (!rows) { tb.replaceChildren(vazio(4, dash.data('publicacoes').status === 'error' ? 'Não foi possível carregar as publicações.' : 'Carregando…')); return; }
    tb.replaceChildren(...(rows.length ? rows.map((p) => linha(p, ['hora', 'tipo', 'link', 'status'])) : [vazio(4, 'Nenhuma publicação registrada neste dia.')]));
  });

  dash.draw('t-feedlist', (tb) => {
    const ds = dash.data('publicacoes');
    if (ds.status !== 'ok') { tb.replaceChildren(vazio(4, ds.status === 'error' ? 'Não foi possível carregar as publicações.' : 'Carregando…')); return; }
    const rows = ds.data.filter((p) => p.tipo === 'feed' && p.data >= SG.INICIO).sort((a, b) => String(b.publicado_em).localeCompare(String(a.publicado_em)));
    tb.replaceChildren(...(rows.length ? rows.map((p) => linha(p, ['data', 'hora', 'link', 'status'])) : [vazio(4, 'Nenhum post de feed nos últimos 31 dias.')]));
  });

  dash.draw('t-exc', (tb) => {
    const ds = dash.data('publicacoes');
    if (ds.status !== 'ok') { tb.replaceChildren(vazio(5, ds.status === 'error' ? 'Não foi possível carregar as publicações.' : 'Carregando…')); return; }
    const rows = ds.data.filter((p) => p.status !== 'ativa').sort((a, b) => String(b.publicado_em).localeCompare(String(a.publicado_em)));
    tb.replaceChildren(...(rows.length ? rows.map((p) => linha(p, ['data', 'hora', 'tipo', 'link', 'excluida_em'])) : [vazio(5, 'Nenhuma publicação excluída registrada até agora.')]));
  });

  dash.draw('t-col', (tb) => {
    const ds = dash.data('coletas');
    if (ds.status !== 'ok') { tb.replaceChildren(vazio(7, ds.status === 'error' ? 'Não foi possível carregar as leituras.' : 'Carregando…')); return; }
    const rows = ds.data.slice().reverse().slice(0, 30);
    tb.replaceChildren(...rows.map((c) => {
      const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(c.coleta_em);
      for (const k of ['data', 'hora', 'reels_hoje', 'feed_hoje', 'novas', 'excluidas_hoje', 'posts_no_perfil']) {
        const td = document.createElement('td'); td.textContent = k === 'data' ? SG.fmtDia(c.data) : (c[k] ?? '—'); tr.append(td);
      }
      return tr;
    }));
  });

  // Gráfico visível: "Por dia" ou "Horários"
  document.querySelectorAll('.sg [data-vista]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.vista;
    document.querySelectorAll('.sg [data-vista]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    document.querySelectorAll('.sg [data-vista-painel]').forEach((p) => { p.hidden = p.dataset.vistaPainel !== v; });
    dash.draw(v === 'mapa' ? 'c-heat' : 'c-reels');
  }));
  const abertos = new Set();
  window.addEventListener('beforeprint', () => {
    document.querySelectorAll('.sg [data-vista-painel]').forEach((p) => { p.hidden = false; });
    document.querySelectorAll('.sg details').forEach((d) => { if (d.open) abertos.add(d); d.open = true; });
  });
  window.addEventListener('afterprint', () => {
    const v = (document.querySelector('.sg [data-vista][aria-pressed="true"]') || {}).dataset;
    document.querySelectorAll('.sg [data-vista-painel]').forEach((p) => { p.hidden = !!v && p.dataset.vistaPainel !== v.vista; });
    document.querySelectorAll('.sg details').forEach((d) => { d.open = abertos.has(d); });
    abertos.clear();
  });

  // Páginas do painel (menu no topo)
  const botoesPg = Array.from(document.querySelectorAll('.sg [data-ir]'));
  document.querySelectorAll('.sg .frente [data-frente]').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.frente, ult = SG.ultimaPagina && SG.ultimaPagina[f];
    if (b.dataset.tipo) SG.escolheTipo(b.dataset.tipo);
    abrirPagina(ult || ({ resumo: 'pg-resumo', seg: 'pg-seg', trend: 'pg-trend', feed: 'pg-feed', dados: 'pg-dados' })[f] || 'pg-ano', true);
  }));
  const paginas = () => Array.from(document.querySelectorAll('.sg [data-pagina]'));
  // Uma entrada do menu pode reunir várias páginas (data-grupo): Conteúdo e Arquivo
  const abrirPagina = (id, rolar) => {
    const alvo = document.getElementById(id);
    const grupo = alvo && alvo.dataset.grupo ? alvo.dataset.grupo : id;
    const membros = paginas().filter((p) => (p.dataset.grupo || p.id) === grupo);
    if (!membros.length) return;
    paginas().forEach((p) => { p.hidden = !membros.includes(p); });
    const frente = membros[0].dataset.frente || 'org';
    SG.frente = frente; SG.ajustaTipo?.();
    if (SG.ajustaPeriodo) SG.ajustaPeriodo();
    SG.ultimaPagina = Object.assign(SG.ultimaPagina || {}, { [frente]: grupo });
    botoesPg.forEach((b) => { b.hidden = (b.dataset.frente || 'org') !== frente; });
    document.querySelectorAll('.sg [data-frente-so]').forEach((e) => { e.hidden = e.dataset.frenteSo !== frente; });
    document.querySelectorAll('.sg .frente [data-frente]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.frente === frente && (!b.dataset.tipo || b.dataset.tipo === dash.universo()))));
    document.querySelectorAll('.sg [data-filtros-ano]').forEach((f) => { f.hidden = !membros.some((p) => p.id === 'pg-ano' || p.id === 'pg-padroes' || p.id === 'pg-org-achados'); });
    const sel = membros.map((p) => `.sg #${p.id} [data-draw]`).concat([`.sg [data-frente-so="${frente}"][data-draw]`, `.sg [data-frente-so="${frente}"] [data-draw]`]).join(', ');
    new Set(Array.from(document.querySelectorAll(sel), (e) => e.dataset.draw)).forEach((n) => dash.draw(n));
    botoesPg.forEach((b) => { const on = b.dataset.ir === grupo; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    dash.setLink(alvo && membros.includes(alvo) ? alvo.id : membros[0].id);
    const menu = document.querySelector('.sg .menu');
    if (rolar && alvo && membros.length > 1 && alvo !== membros[0]) alvo.scrollIntoView({ block: 'start' });
    else if (rolar && menu && menu.getBoundingClientRect().top < 0) menu.scrollIntoView({ block: 'start' });
  };
  SG.abrirPagina = abrirPagina;
  botoesPg.forEach((b, i) => {
    b.addEventListener('click', () => { abrirPagina(b.dataset.ir, true); if (b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
    b.addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      const n = botoesPg[(i + (ev.key === 'ArrowRight' ? 1 : botoesPg.length - 1)) % botoesPg.length];
      abrirPagina(n.dataset.ir, false); n.focus();
    });
  });
  const alvoHash = decodeURIComponent((location.hash || '').slice(1));
  const pgHash = alvoHash && document.getElementById(alvoHash) ? document.getElementById(alvoHash).closest('[data-pagina]') : null;
  abrirPagina(pgHash ? pgHash.id : 'pg-resumo', false);
  window.addEventListener('beforeprint', () => paginas().forEach((p) => { p.hidden = false; }));
  window.addEventListener('afterprint', () => { const a = botoesPg.find((b) => b.getAttribute('aria-selected') === 'true'); if (a) abrirPagina(a.dataset.ir, false); });

  // Abas
  document.querySelectorAll('.sg [role="tablist"]').forEach((lista) => {
    const abas = Array.from(lista.querySelectorAll('[role="tab"]'));
    const abrir = (b) => abas.forEach((o) => {
      const on = o === b;
      o.setAttribute('aria-selected', String(on));
      o.tabIndex = on ? 0 : -1;
      const p = document.getElementById(o.getAttribute('aria-controls'));
      if (p) p.hidden = !on;
    });
    abas.forEach((b, i) => {
      b.addEventListener('click', () => abrir(b));
      b.addEventListener('keydown', (ev) => {
        if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
        const n = abas[(i + (ev.key === 'ArrowRight' ? 1 : abas.length - 1)) % abas.length];
        abrir(n); n.focus();
      });
    });
  });
  window.addEventListener('beforeprint', () => document.querySelectorAll('.sg [data-painel]').forEach((p) => { p.hidden = false; }));
  window.addEventListener('afterprint', () => document.querySelectorAll('.sg [role="tab"]').forEach((t) => {
    const p = document.getElementById(t.getAttribute('aria-controls'));
    if (p) p.hidden = t.getAttribute('aria-selected') !== 'true';
  }));
})();
// ---------- Insights: mês, desempenho e resumo executivo ----------
dash.calc('desempenho', {
  title: 'Desempenho por reel',
  description: 'Para cada reel com leitura de métricas: visualizações, curtidas e comentários da leitura mais recente, e a idade do reel em horas naquela leitura.',
  inputs: ['metricas', 'publicacoes'],
  fn: (metricas, publicacoes) => {
    const pub = Object.fromEntries(publicacoes.map((p) => [p.codigo, p]));
    const ult = {};
    for (const m of metricas) if (!ult[m.codigo] || String(m.coleta_em) > String(ult[m.codigo].coleta_em)) ult[m.codigo] = m;
    const num = (v) => (v === '' || v == null ? null : Number(v));
    return Object.values(ult).filter((m) => pub[m.codigo] && pub[m.codigo].status === 'ativa').map((m) => {
      const p = pub[m.codigo];
      return { codigo: m.codigo, data: p.data, hora: p.hora, link: p.link, views: num(m.views), likes: num(m.likes), comentarios: num(m.comentarios), idade_h: Math.round((new Date(m.coleta_em) - new Date(p.publicado_em)) / 3600000) };
    }).sort((a, b) => String(b.data + b.hora).localeCompare(String(a.data + a.hora)));
  },
});

dash.calc('por_horario', {
  title: 'Visualizações por horário de publicação',
  description: 'Agrupa os reels com 24 horas ou mais pela hora cheia em que saíram e dá, para cada hora, quantos são e a mediana das visualizações.',
  inputs: ['desempenho'],
  fn: (desempenho) => {
    const g = {};
    for (const r of desempenho) {
      if (r.views == null || r.idade_h < 24) continue;
      const h = Number(String(r.hora).split(':')[0]);
      (g[h] = g[h] || []).push(r.views);
    }
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    return Object.keys(g).map(Number).sort((a, b) => a - b).map((h) => ({ hora: h, reels: g[h].length, mediana: med(g[h]) }));
  },
});

dash.calc('volume_views', {
  title: 'Volume do dia x visualizações',
  description: 'Para cada dia completo com reels medidos (24 horas ou mais): quantos reels saíram no dia e a mediana das visualizações por reel.',
  inputs: ['desempenho', 'por_dia'],
  fn: (desempenho, porDia) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const g = {};
    for (const r of desempenho) if (r.views != null && r.idade_h >= 24) (g[r.data] = g[r.data] || []).push(r.views);
    const med = (a) => { const s = a.slice().sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    return (Array.isArray(porDia) ? porDia : []).filter((d) => d.data < hoje && g[d.data] && g[d.data].length >= 3)
      .map((d) => ({ data: d.data, reels: d.reels, medidos: g[d.data].length, mediana: med(g[d.data]) }));
  },
});

dash.calc('perf', {
  title: 'Resumo de desempenho',
  description: 'Mediana das visualizações por reel com 24 horas ou mais, publicados nos últimos 7 dias e nos 7 anteriores, e a variação em %; curtidas e comentários médios; seguidores da última coleta e a variação desde a primeira leitura; e a hora de publicação com a maior mediana de visualizações (mínimo de 3 reels).',
  inputs: ['desempenho', 'coletas', 'por_horario'],
  fn: (desempenho, coletas, porHorario) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const menos = (n) => new Date(new Date(hoje + 'T12:00:00Z').getTime() - n * 86400000).toISOString().slice(0, 10);
    const med = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const maduros = desempenho.filter((r) => r.views != null && r.idade_h >= 24);
    const J = SG.SEMANA;
    const a7 = maduros.filter((r) => r.data >= menos(J) && r.data < hoje).map((r) => r.views);
    const b7 = maduros.filter((r) => r.data >= menos(2 * J) && r.data < menos(J)).map((r) => r.views);
    const m7 = med(a7), m7a = b7.length >= 3 ? med(b7) : null;
    const comLikes = desempenho.filter((r) => r.likes != null);
    const media = (a) => (a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 10) / 10 : null);
    const seg = coletas.filter((c) => c.seguidores !== '' && c.seguidores != null && !isNaN(Number(c.seguidores)));
    const primeiro = seg[0], ultimo = seg[seg.length - 1];
    const bons = (Array.isArray(porHorario) ? porHorario : []).filter((h) => h.reels >= 3).sort((x, y) => y.mediana - x.mediana);
    return [{
      mediana_7d: m7,
      mediana_ant: m7a,
      variacao_pct: m7 != null && m7a ? Math.round(((m7 - m7a) / m7a) * 1000) / 10 : null,
      reels_medidos: a7.length,
      curtidas_med: media(comLikes.map((r) => r.likes)),
      coment_med: media(comLikes.map((r) => r.comentarios || 0)),
      seguidores: ultimo ? Number(ultimo.seguidores) : null,
      seguidores_delta: ultimo && primeiro && ultimo !== primeiro ? Number(ultimo.seguidores) - Number(primeiro.seguidores) : null,
      seguidores_desde: primeiro ? String(primeiro.data).split('-').reverse().slice(0, 2).join('/') : '—',
      melhor_hora: bons.length ? bons[0].hora : null,
      melhor_hora_mediana: bons.length ? bons[0].mediana : null,
    }];
  },
});

dash.calc('mes', {
  title: 'Meta do mês',
  description: 'No mês corrente: meta de 15 reels vezes os dias do mês, reels publicados até agora, quanto falta, quantos por dia isso exige até o fim do mês, e a projeção de fechamento pela média dos dias completos do mês.',
  inputs: ['por_dia'],
  fn: (porDia) => {
    const META = 15;
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const [a, m, d] = hoje.split('-').map(Number);
    const diasMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const doMes = (Array.isArray(porDia) ? porDia : []).filter((x) => x.data.slice(0, 7) === hoje.slice(0, 7));
    const publicados = doMes.reduce((s, x) => s + x.reels, 0);
    const completos = doMes.filter((x) => x.data < hoje);
    const ateOntem = completos.reduce((s, x) => s + x.reels, 0);
    const media = completos.length ? ateOntem / completos.length : null;
    const restantes = diasMes - d + 1;
    const metaMes = META * diasMes;
    const falta = Math.max(0, metaMes - publicados);
    return [{
      mes: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][m - 1],
      meta_mes: metaMes,
      publicados,
      falta,
      por_dia_necessario: restantes > 0 ? Math.round((falta / restantes) * 10) / 10 : null,
      projecao: media == null ? null : Math.round(ateOntem + media * restantes),
      dias_restantes: restantes,
    }];
  },
});

dash.calc('semana', {
  title: 'Reels por dia da semana',
  description: 'Média de reels publicados (ainda no ar) em cada dia da semana, considerando os dias completos dos últimos 31 dias.',
  inputs: ['por_dia'],
  fn: (porDia) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const nomes = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const g = {};
    for (const x of (Array.isArray(porDia) ? porDia : [])) {
      if (x.data >= hoje) continue;
      const w = new Date(x.data + 'T12:00:00Z').getUTCDay();
      (g[w] = g[w] || []).push(x.reels);
    }
    return [1, 2, 3, 4, 5, 6, 0].filter((w) => g[w]).map((w) => ({ dia: nomes[w], dias: g[w].length, media: Math.round((g[w].reduce((s, v) => s + v, 0) / g[w].length) * 10) / 10 }));
  },
});

dash.calc('regularidade', {
  title: 'Regularidade dos últimos 7 dias',
  description: 'Nos últimos 7 dias completos: intervalo médio em minutos entre reels seguidos do mesmo dia, % de reels fora da janela das 08h às 20h; e, nos últimos 31 dias, % das publicações que foram excluídas ou arquivadas.',
  inputs: ['publicacoes'],
  fn: (publicacoes) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const ini = new Date(new Date(hoje + 'T12:00:00Z').getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const min = (h) => { const [x, y] = String(h).split(':').map(Number); return x * 60 + y; };
    const reels = publicacoes.filter((p) => p.tipo === 'reel' && p.status === 'ativa' && p.data >= ini && p.data < hoje);
    const porDia = {};
    for (const r of reels) (porDia[r.data] = porDia[r.data] || []).push(min(r.hora));
    const gaps = [];
    for (const k in porDia) { const s = porDia[k].sort((a, b) => a - b); for (let i = 1; i < s.length; i++) gaps.push(s[i] - s[i - 1]); }
    const fora = reels.filter((r) => r.hora < '08:00' || r.hora > '20:00').length;
    const desde = publicacoes.filter((p) => p.data >= SG.INICIO);
    const exc = desde.filter((p) => p.status !== 'ativa').length;
    return [{
      intervalo_min: gaps.length ? Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length) : null,
      fora_janela_pct: reels.length ? Math.round((fora / reels.length) * 100) : null,
      excluidas_pct: desde.length ? Math.round((exc / desde.length) * 1000) / 10 : null,
    }];
  },
});
(() => {
  const um = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const txt = (id, name, f) => dash.draw(name, (el) => { const r = um(id); const v = r ? f(r) : null; el.textContent = v == null || v === '' ? '—' : v; });
  const n0 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR'));
  const n1 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));

  txt('mes', 'm-nome', (r) => r.mes);
  txt('mes', 'm-meta', (r) => n0(r.meta_mes));
  txt('mes', 'm-pub', (r) => n0(r.publicados));
  txt('mes', 'm-falta', (r) => n0(r.falta));
  txt('mes', 'm-pordia', (r) => n1(r.por_dia_necessario));
  txt('mes', 'm-proj', (r) => n0(r.projecao));
  txt('mes', 'm-rest', (r) => r.dias_restantes);
  txt('regularidade', 'g-int', (r) => (r.intervalo_min == null ? null : SG.fmtDur(r.intervalo_min)));
  txt('regularidade', 'g-fora', (r) => (r.fora_janela_pct == null ? null : r.fora_janela_pct + '%'));
  txt('regularidade', 'g-exc', (r) => (r.excluidas_pct == null ? null : n1(r.excluidas_pct) + '%'));
  txt('perf', 'p-med', (r) => n0(r.mediana_7d));
  txt('perf', 'p-med-ant', (r) => n0(r.mediana_ant));
  txt('perf', 'p-likes', (r) => n1(r.curtidas_med));
  txt('perf', 'p-coment', (r) => n1(r.coment_med));
  txt('perf', 'p-seg', (r) => n0(r.seguidores));
  txt('perf', 'p-seg-desde', (r) => r.seguidores_desde);
  txt('perf', 'p-medidos', (r) => r.reels_medidos);
  txt('perf', 'p-hora', (r) => (r.melhor_hora == null ? null : String(r.melhor_hora).padStart(2, '0') + 'h'));
  txt('perf', 'p-hora-med', (r) => n0(r.melhor_hora_mediana));
  txt('mes', 'e-proj', (r) => n0(r.projecao));
  txt('mes', 'e-meta', (r) => n0(r.meta_mes));
  txt('mes', 'e-pub', (r) => n0(r.publicados));
  txt('perf', 'e-med', (r) => n0(r.mediana_7d));
  txt('perf', 'e-hora', (r) => (r.melhor_hora == null ? null : String(r.melhor_hora).padStart(2, '0') + 'h'));
  txt('perf', 'e-seg', (r) => n0(r.seguidores));

  const sinal = (el, v, suf) => {
    el.classList.remove('up', 'down');
    if (v == null) { el.textContent = '—'; return; }
    el.textContent = (v > 0 ? '+' : v < 0 ? '−' : '±') + Number(Math.abs(v)).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + (suf || '');
    if (v > 0) el.classList.add('up'); else if (v < 0) el.classList.add('down');
  };
  dash.draw('p-var', (el) => { const r = um('perf'); sinal(el, r ? r.variacao_pct : null, '%'); });
  dash.draw('p-seg-delta', (el) => { const r = um('perf'); sinal(el, r ? r.seguidores_delta : null); });
  dash.draw('e-var', (el) => { const r = um('perf'); sinal(el, r ? r.variacao_pct : null, '%'); });

  dash.draw('m-barra', (el) => {
    const r = um('mes');
    let f = el.firstElementChild; if (!f) { f = document.createElement('div'); el.append(f); }
    const p = r ? Math.min(100, (r.publicados / r.meta_mes) * 100) : 0;
    f.style.width = p + '%';
    f.style.background = r && r.projecao != null && r.projecao >= r.meta_mes ? 'var(--sg-ok)' : 'var(--sg-c1)';
  });

  // frases que dependem dos números
  dash.onData(() => {
    const m = um('mes'), p = um('perf');
    const ver = (q) => {
      if (q === 'proj-ok') return !!m && m.projecao != null && m.projecao >= m.meta_mes;
      if (q === 'proj-baixo') return !m || m.projecao == null || m.projecao < m.meta_mes;
      if (q === 'med') return !!p && p.mediana_7d != null;
      if (q === 'med-sem') return !p || p.mediana_7d == null;
      if (q === 'var') return !!p && p.variacao_pct != null;
      if (q === 'hora') return !!p && p.melhor_hora != null;
      if (q === 'seg') return !!p && p.seguidores != null;
      return true;
    };
    document.querySelectorAll('.sg [data-se]').forEach((e) => { e.hidden = !ver(e.dataset.se); });
  });

  // Barras: média por dia da semana
  dash.draw('c-semana', (el) => {
    const ds = dash.data('semana');
    if (ds.status !== 'ok' || !ds.data) { el.textContent = ds.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    const rows = ds.data; el.replaceChildren();
    const W = el.clientWidth || 300, Hh = 120, m = { t: 16, r: 4, b: 18, l: 4 }, M = SG.META_REELS;
    const x = d3.scaleBand().domain(rows.map((d) => d.dia)).range([m.l, W - m.r]).padding(0.35);
    const y = d3.scaleLinear().domain([0, SG.teto(M, d3.max(rows, (d) => d.media) || 0)]).range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img').attr('aria-label', 'Média de reels por dia da semana, com a meta de ' + M);
    if (M) svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(M)).attr('y2', y(M)).style('stroke', 'var(--sg-ref)').style('stroke-dasharray', '4 3');
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.dia)).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(d.media)).attr('height', (d) => y(0) - y(d.media)).style('fill', (d) => (d.media >= M ? 'var(--sg-ok)' : 'var(--sg-lilas)'));
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.dia) + x.bandwidth() / 2).attr('y', (d) => y(d.media) - 4).attr('text-anchor', 'middle').attr('class', 'lbl-forte').text((d) => SG.num(d.media));
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.dia) + x.bandwidth() / 2).attr('y', Hh - 4).attr('text-anchor', 'middle').text((d) => d.dia);
  });

  // Mediana de views por hora de publicação
  dash.draw('c-horario', (el) => {
    const ds = dash.data('por_horario'), pf = um('perf');
    if (ds.status !== 'ok' || !ds.data) { el.textContent = ds.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    el.replaceChildren();
    const rows = ds.data;
    if (!rows.length) { el.textContent = 'Ainda sem reels com 24 horas ou mais medidos. Os dados aparecem com as próximas leituras.'; return; }
    const W = el.clientWidth || 340, Hh = 230, m = { t: 22, r: 8, b: 26, l: 44 };
    const horas = d3.range(0, 24);
    const x = d3.scaleBand().domain(horas).range([m.l, W - m.r]).padding(0.25);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.mediana) * 1.15]).nice().range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img').attr('aria-label', 'Mediana de visualizações por reel conforme a hora de publicação');
    svg.append('rect').attr('x', x(8)).attr('width', x(20) + x.bandwidth() - x(8)).attr('y', m.t).attr('height', Hh - m.t - m.b).style('fill', 'var(--cds-chart-reference)').style('opacity', 0.1);
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d3.format('~s')(d).replace('k', ' mil'));
    const passo = x.bandwidth() < 12 ? 3 : 2;
    svg.append('g').selectAll('text').data(horas.filter((h) => h % passo === 0)).join('text').attr('x', (h) => x(h) + x.bandwidth() / 2).attr('y', Hh - 8).attr('text-anchor', 'middle').text((h) => h + 'h');
    const melhor = pf ? pf.melhor_hora : null;
    const bars = svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.hora)).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(d.mediana)).attr('height', (d) => y(0) - y(d.mediana))
      .style('fill', (d) => (d.hora === melhor ? 'var(--sg-ok)' : 'var(--sg-c1)')).style('opacity', (d) => (d.reels >= 3 ? 1 : 0.35));
    if (melhor != null) { const b = rows.find((d) => d.hora === melhor); if (b) svg.append('text').attr('x', x(b.hora) + x.bandwidth() / 2).attr('y', y(b.mediana) - 6).attr('text-anchor', 'middle').attr('class', 'lbl-forte').text('melhor'); }
    if (!SG.animou.horario && SG.movimento()) { SG.animou.horario = true; bars.attr('y', y(0)).attr('height', 0).transition().duration(600).ease(d3.easeCubicOut).attr('y', (d) => y(d.mediana)).attr('height', (d) => y(0) - y(d.mediana)); }
    const tip = SG.tip(el);
    bars.on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', `${String(d.hora).padStart(2, '0')}h–${String(d.hora + 1).padStart(2, '0')}h`], ['span', ` · mediana ${d.mediana.toLocaleString('pt-BR')} views · ${d.reels} reel(s)${d.reels < 3 ? ' (poucos dados)' : ''}`]]))
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  // Volume do dia x views por reel
  dash.draw('c-volume', (el) => {
    const ds = dash.data('volume_views');
    if (ds.status !== 'ok' || !ds.data) { el.textContent = ds.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    el.replaceChildren();
    const rows = ds.data, M = SG.META_REELS;
    if (rows.length < 2) { el.textContent = 'Precisa de pelo menos 2 dias completos com reels medidos. Os pontos aparecem com as próximas leituras.'; return; }
    const W = el.clientWidth || 340, Hh = 230, m = { t: 16, r: 14, b: 34, l: 44 };
    const x = d3.scaleLinear().domain([0, SG.teto(M + 2, d3.max(rows, (d) => d.reels) + 1)]).range([m.l, W - m.r]);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.mediana) * 1.15]).nice().range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img').attr('aria-label', 'Cada ponto é um dia: reels publicados no dia e mediana de visualizações por reel');
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => d3.format('~s')(d).replace('k', ' mil'));
    svg.append('g').selectAll('text').data(x.ticks(6)).join('text').attr('x', (d) => x(d)).attr('y', Hh - 18).attr('text-anchor', 'middle').text((d) => d);
    svg.append('text').attr('x', (m.l + W - m.r) / 2).attr('y', Hh - 2).attr('text-anchor', 'middle').text('reels publicados no dia');
    if (M) svg.append('line').attr('x1', x(M)).attr('x2', x(M)).attr('y1', m.t).attr('y2', Hh - m.b).style('stroke', 'var(--sg-ref)').style('stroke-dasharray', '4 3');
    if (M) svg.append('text').attr('x', x(M) + 4).attr('y', m.t + 10).text('meta');
    const tip = SG.tip(el);
    svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (d) => x(d.reels)).attr('cy', (d) => y(d.mediana)).attr('r', 6)
      .style('fill', (d) => (d.reels >= M ? 'var(--sg-ok)' : 'var(--sg-c1)')).style('stroke', 'var(--color-panel)').style('stroke-width', 1.5)
      .on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', `${SG.semana(d.data)} ${SG.fmtDia(d.data)}`], ['span', ` · ${d.reels} reels · mediana ${d.mediana.toLocaleString('pt-BR')} views`]]))
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  // Top e menos vistos (últimos 7 dias, reels com 24h+)
  const lista = (tb, ordem) => {
    const ds = dash.data('desempenho');
    const vazio = (msg) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 4; td.className = 'muted'; td.textContent = msg; tr.append(td); return tr; };
    if (ds.status !== 'ok') { tb.replaceChildren(vazio(ds.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…')); return; }
    const hoje = SG.hojeBR(), ini = SG.menosDias(hoje, SG.SEMANA);
    const rows = ds.data.filter((r) => r.views != null && r.idade_h >= 24 && r.data >= ini).sort((a, b) => (ordem > 0 ? b.views - a.views : a.views - b.views)).slice(0, 5);
    if (!rows.length) { tb.replaceChildren(vazio('Ainda sem reels com 24 horas ou mais medidos.')); return; }
    tb.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(r.codigo);
      const td = (t) => { const c = document.createElement('td'); c.textContent = t; return c; };
      const l = document.createElement('td');
      if (SG.seguro(r.link)) { const a = document.createElement('a'); a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'abrir'; l.append(a); }
      tr.append(td(`${SG.semana(r.data)} ${SG.fmtDia(r.data)} ${r.hora}`), td(r.views.toLocaleString('pt-BR')), td(r.likes == null ? '—' : r.likes.toLocaleString('pt-BR')), l);
      return tr;
    }));
  };
  dash.draw('t-top', (tb) => lista(tb, 1));
  dash.draw('t-baixo', (tb) => lista(tb, -1));

  // Alternar gráfico de desempenho
  document.querySelectorAll('.sg [data-vista-p]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.vistaP;
    document.querySelectorAll('.sg [data-vista-p]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    document.querySelectorAll('.sg [data-vista-p-painel]').forEach((p) => { p.hidden = p.dataset.vistaPPainel !== v; });
    dash.draw(v === 'volume' ? 'c-volume' : 'c-horario');
  }));
})();
// ---------- Orgânico: período escolhido ----------
SG.PERIODOS_ORG = { hoje: 'Hoje', ontem: 'Ontem', '7d': 'Últimos 7 dias', '14d': 'Últimos 14 dias', '30d': 'Últimos 30 dias', '60d': 'Últimos 60 dias', '90d': 'Últimos 90 dias', ano: 'Este ano' };
SG.perOrg = (p) => (SG.PERIODOS_ORG[p.o_per] ? p.o_per : SG.estatico() ? 'ano' : '7d');
SG.faixaOrg = (p) => {
  p = p || {};
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
  let ini, fim, rotulo, gran;
  const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  if (ehData(p.de) || ehData(p.ate)) {
    let a = ehData(p.de) ? String(p.de) : String(p.ate), b = ehData(p.ate) ? String(p.ate) : a;
    if (b < a) [a, b] = [b, a];
    if (a > hoje) a = hoje;
    if (b > hoje) b = hoje;
    ini = a; fim = b;
    const nd = Math.round((Date.parse(fim + 'T12:00:00Z') - Date.parse(ini + 'T12:00:00Z')) / 86400000) + 1;
    gran = nd === 1 ? 'hora' : nd > 120 ? 'mes' : 'dia';
    const brA = (d) => d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);
    rotulo = ini === fim ? 'Dia ' + brA(ini) : 'De ' + brA(ini) + ' a ' + brA(fim);
    return { ini, fim, hoje, dias: nd, gran, rotulo };
  }
  if (p.mes) {
    const mm = String(p.mes).padStart(2, '0');
    const ano = mm > hoje.slice(5, 7) ? String(Number(hoje.slice(0, 4)) - 1) : hoje.slice(0, 4);
    ini = `${ano}-${mm}-01`;
    const ult = new Date(Date.UTC(Number(ano), Number(mm), 0)).toISOString().slice(0, 10);
    fim = ult < hoje ? ult : hoje;
    rotulo = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'][Number(mm) - 1] + ' de ' + ano;
    gran = 'dia';
  } else {
    const per = SG.perOrg(p);
    if (per === 'hoje') { ini = fim = hoje; gran = 'hora'; }
    else if (per === 'ontem') { ini = fim = mais(hoje, -1); gran = 'hora'; }
    else if (per === 'ano') { ini = hoje.slice(0, 4) + '-01-01'; fim = hoje; gran = 'mes'; }
    else { ini = mais(hoje, -(parseInt(per, 10) - 1)); fim = hoje; gran = 'dia'; }
    rotulo = SG.PERIODOS_ORG[per];
  }
  const dias = Math.round((Date.parse(fim + 'T12:00:00Z') - Date.parse(ini + 'T12:00:00Z')) / 86400000) + 1;
  return { ini, fim, hoje, dias, gran, rotulo: rotulo + (ini === fim ? ` · ${br(ini)}` : ` · ${br(ini)} a ${br(fim)}`) };
};

dash.calc('org_comp', {
  title: 'Período escolhido x período anterior',
  description: 'Compara os dias completos do período escolhido (sem o dia de hoje, que ainda não acabou) com o mesmo número de dias logo antes: reels publicados e média por dia. Também conta os posts no feed do período.',
  inputs: ['historico_ano', 'publicacoes'],
  fn: (historico, publicacoes) => {
    const p = dash.params() || {}, f = SG.faixaOrg(p);
    const mais = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
    const reg = {};
    for (const h of historico) reg[h.codigo] = { data: h.data, hora: h.hora, status: 'ativa' };
    for (const x of publicacoes) if (x.tipo === 'reel') reg[x.codigo] = Object.assign(reg[x.codigo] || {}, { data: x.data, hora: x.hora, status: x.status });
    const faixa = { madrugada: [0, 6], manha: [6, 12], tarde: [12, 18], noite: [18, 24] }[p.periodo];
    const temDow = p.dia_semana !== undefined && p.dia_semana !== null && p.dia_semana !== '';
    const ok = (d, hora) => (!temDow || new Date(d + 'T12:00:00Z').getUTCDay() === Number(p.dia_semana)) && (!faixa || (Number(String(hora).slice(0, 2)) >= faixa[0] && Number(String(hora).slice(0, 2)) < faixa[1]));
    const reels = Object.values(reg).filter((r) => r.status === 'ativa' && r.data && ok(r.data, r.hora));
    const fimC = f.fim >= f.hoje ? mais(f.hoje, -1) : f.fim;
    const n = Math.round((Date.parse(fimC + 'T12:00:00Z') - Date.parse(f.ini + 'T12:00:00Z')) / 86400000) + 1;
    const conta = (a, b) => reels.filter((r) => r.data >= a && r.data <= b).length;
    const diasOk = (a, k) => { let c = 0; for (let i = 0; i < k; i++) { const d = mais(a, i); if (!temDow || new Date(d + 'T12:00:00Z').getUTCDay() === Number(p.dia_semana)) c++; } return c; };
    const feed = publicacoes.filter((x) => x.tipo === 'feed' && x.status === 'ativa' && x.data >= f.ini && x.data <= f.fim).length;
    if (n < 1) return [{ reels: conta(f.ini, f.fim), feed, prev_reels: null, media: null, prev_media: null, var_media_pct: null }];
    const pIni = mais(f.ini, -n), pFim = mais(f.ini, -1);
    const prim = historico.map((h) => h.data).filter(Boolean).sort()[0] || pIni;
    if (pIni < prim) { const dc0 = diasOk(f.ini, n); return [{ reels: conta(f.ini, f.fim), feed, prev_reels: null, media: dc0 ? Math.round((conta(f.ini, fimC) / dc0) * 10) / 10 : null, prev_media: null, var_media_pct: null }]; }
    const dc = diasOk(f.ini, n), dp = diasOk(pIni, n);
    const media = dc ? conta(f.ini, fimC) / dc : null, prev = dp ? conta(pIni, pFim) / dp : null;
    return [{
      reels: conta(f.ini, f.fim), feed, prev_reels: conta(pIni, pFim),
      media: media == null ? null : Math.round(media * 10) / 10, prev_media: prev == null ? null : Math.round(prev * 10) / 10,
      var_media_pct: media != null && prev ? Math.round((media / prev - 1) * 100) : null,
    }];
  },
});

dash.calc('org_serie', {
  title: 'Ritmo de publicação',
  description: 'Reels do período escolhido em barras: por hora quando o período é um dia só (hoje ou ontem), por dia até 90 dias, e por mês (média de reels por dia) no ano. Junto, a mediana de visualizações por reel de cada barra.',
  inputs: ['ano_base', 'ano_dias'],
  fn: (base, dias) => {
    const f = SG.faixaOrg(dash.params() || {});
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    if (f.gran === 'hora') {
      return Array.from({ length: 24 }, (_, h) => { const a = base.filter((r) => r.hh === h); return { chave: String(h), rotulo: h + 'h', reels: a.length, mediana: med(a.map((r) => r.views)), gran: 'hora', hoje: false }; });
    }
    if (f.gran === 'mes') {
      const g = {};
      for (const d of dias) { const k = d.data.slice(0, 7); const o = g[k] || (g[k] = { dias: 0, reels: 0, hoje: false }); if (d.hoje) { o.hoje = true; if (!SG.estatico()) continue; } o.dias++; o.reels += d.reels; }
      return Object.entries(g).sort().map(([k, o]) => ({ chave: k, rotulo: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(k.slice(5)) - 1], reels: SG.estatico() ? o.reels : o.dias ? Math.round((o.reels / o.dias) * 10) / 10 : 0, total: o.reels, dias: o.dias, mediana: med(base.filter((r) => r.data.slice(0, 7) === k).map((r) => r.views)), gran: 'mes', hoje: false }));
    }
    return dias.map((d) => ({ chave: d.data, rotulo: d.data.slice(8) + '/' + d.data.slice(5, 7), reels: d.reels, mediana: d.mediana, gran: 'dia', hoje: d.hoje }));
  },
});

dash.calc('org_grupos', {
  title: 'O que rende mais views',
  description: 'No período escolhido, a mediana de visualizações por reel em três recortes: período do dia em que saiu, dia da semana e quantos reels saíram naquele dia (até 7, de 8 a 14, 15 ou mais). Grupos com menos de 3 reels ficam de fora.',
  inputs: ['ano_base', 'ano_dias'],
  fn: (base, dias) => {
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const porDia = {};
    for (const d of dias) porDia[d.data] = d.reels;
    const dims = {
      'Período do dia': (r) => (r.hh < 6 ? 'Madrugada' : r.hh < 12 ? 'Manhã' : r.hh < 18 ? 'Tarde' : 'Noite'),
      'Dia da semana': (r) => ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][r.dow],
      'Volume do dia': (r) => { const n = porDia[r.data] || 0; return n >= 15 ? '15 ou mais no dia' : n >= 8 ? '8 a 14 no dia' : 'Até 7 no dia'; },
    };
    const out = [];
    for (const [dim, f] of Object.entries(dims)) {
      const g = {};
      for (const r of base) if (r.views != null) (g[f(r)] = g[f(r)] || []).push(r.views);
      for (const [grupo, v] of Object.entries(g)) if (v.length >= 3) out.push({ dim, grupo, reels: v.length, mediana: med(v) });
    }
    return out.sort((a, b) => b.mediana - a.mediana);
  },
});

(() => {
  const um = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const lin = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data ? d.data : null; };
  const n0 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR'));
  const n1 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
  const curto = (v) => (v == null ? null : v >= 1e6 ? n1(Math.round(v / 1e5) / 10) + ' mi' : v >= 1e4 ? n1(Math.round(v / 100) / 10) + ' mil' : n0(v));
  const txt = (id, name, f) => dash.draw(name, (el) => { const r = um(id); const v = r ? f(r) : null; el.textContent = v == null || v === '' ? '—' : v; });
  const params = () => dash.params() || {};
  const sinal = (v) => (v == null ? null : (v > 0 ? '+' : '') + v + '%');

  // período: botões e o dia de hoje
  document.querySelectorAll('.sg [data-per]').forEach((b) => b.addEventListener('click', () => dash.setParams({ o_per: b.dataset.per, mes: null, de: null, ate: null })));
  SG.ajustaPeriodo = () => {
    const p = params(), livre = !p.mes && !p.de && !p.ate, per = SG.perOrg(p), hoje = livre && per === 'hoje' && !SG.estatico();
    document.querySelectorAll('.sg [data-per]').forEach((b) => b.setAttribute('aria-pressed', String(livre && per === b.dataset.per)));
    const pa = document.getElementById('pg-ano'), ph = document.getElementById('pg-hoje');
    if (!pa || !ph) return;
    const mostrar = !pa.hidden && hoje;
    if (ph.hidden !== !mostrar) {
      ph.hidden = !mostrar;
      if (mostrar) new Set(Array.from(ph.querySelectorAll('[data-draw]'), (e) => e.dataset.draw)).forEach((n) => dash.draw(n));
    }
    const k = um('ano_kpis');
    document.querySelectorAll('.sg [data-se-org="meta"]').forEach((e) => { e.hidden = !k || !k.dias; });
    const ins = document.getElementById('ano-insights'); if (ins) ins.hidden = hoje;
    document.querySelectorAll('.sg [data-atalho]').forEach((b) => { const pg = document.getElementById(b.dataset.atalho); b.setAttribute('aria-pressed', String(!!pg && !pg.hidden)); });
  };
  dash.onData(SG.ajustaPeriodo);
  document.querySelectorAll('.sg [data-atalho]').forEach((b) => b.addEventListener('click', () => { if (SG.abrirPagina) SG.abrirPagina(b.dataset.atalho, true); SG.ajustaPeriodo(); }));

  // números
  txt('org_comp', 'o-prev-reels', (r) => (r.prev_reels == null ? 'sem comparação' : `${n0(r.prev_reels)} no período anterior`));
  txt('org_comp', 'o-var-media', (r) => (r.var_media_pct == null ? 'sem comparação' : `${sinal(r.var_media_pct)} vs período anterior`));
  txt('org_comp', 'o-var-media2', (r) => sinal(r.var_media_pct));
  txt('org_comp', 'o-feed', (r) => `${n0(r.feed)} post${r.feed === 1 ? '' : 's'} no feed`);
  txt('ano_kpis', 'o-meta-dias', (r) => n0(r.dias_meta));
  txt('ano_kpis', 'o-meta-de', (r) => `de ${n0(r.dias)} dia${r.dias === 1 ? '' : 's'} bateram a meta`);
  txt('ano_kpis', 'o-faltaram', (r) => n0(r.faltaram));

  // ritmo
  SG.ritmoMetrica = SG.ritmoMetrica || 'reels';
  document.querySelectorAll('.sg [data-ritmo]').forEach((b) => b.addEventListener('click', () => {
    SG.ritmoMetrica = b.dataset.ritmo;
    document.querySelectorAll('.sg [data-ritmo]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    dash.draw('c-ritmo');
  }));
  dash.draw('c-ritmo', (el) => {
    const rows = lin('org_serie');
    if (!rows) { el.textContent = dash.data('org_serie').status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    el.replaceChildren();
    if (!rows.length) { el.textContent = 'Sem dias neste período.'; return; }
    const gran = rows[0].gran, campo = SG.ritmoMetrica === 'views' ? 'mediana' : 'reels', M = SG.META_REELS, comMeta = M > 0 && campo === 'reels' && gran !== 'hora';
    const W = el.clientWidth || 340, Hh = 220, m = { t: 20, r: 8, b: 24, l: 38 };
    const x = d3.scaleBand().domain(rows.map((d) => d.chave)).range([m.l, W - m.r]).padding(rows.length > 40 ? 0.15 : 0.25);
    const vmax = d3.max(rows, (d) => d[campo] || 0) || 1;
    const y = d3.scaleLinear().domain([0, (comMeta ? Math.max(M, vmax) : vmax) * 1.12]).nice().range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img')
      .attr('aria-label', campo === 'reels' ? (gran === 'mes' ? (M ? 'Média de reels por dia em cada mês' : 'Reels por mês') : gran === 'hora' ? 'Reels por hora' : 'Reels por dia') : 'Mediana de visualizações por reel');
    svg.append('g').selectAll('line').data(y.ticks(4).filter((v) => M || Number.isInteger(v))).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(y.ticks(4).filter((v) => M || Number.isInteger(v))).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => (campo === 'reels' ? d : curto(d)));
    const passo = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l) / 38))));
    svg.append('g').selectAll('text').data(rows.filter((d, i) => i % passo === 0)).join('text').attr('x', (d) => x(d.chave) + x.bandwidth() / 2).attr('y', Hh - 6).attr('text-anchor', 'middle').text((d) => d.rotulo);
    const bars = svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.chave)).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(d[campo] || 0)).attr('height', (d) => y(0) - y(d[campo] || 0))
      .style('fill', (d) => (comMeta && d.reels >= M ? 'var(--sg-ok)' : 'var(--sg-c1)')).style('opacity', (d) => (d.hoje ? 0.35 : 1));
    if (x.bandwidth() >= 20) svg.append('g').selectAll('text').data(rows.filter((d) => d[campo])).join('text').attr('x', (d) => x(d.chave) + x.bandwidth() / 2).attr('y', (d) => y(d[campo]) - 4).attr('text-anchor', 'middle').attr('class', 'lbl-forte').text((d) => (campo === 'reels' ? n1(d.reels) : curto(d.mediana)));
    if (comMeta) {
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(M)).attr('y2', y(M)).style('stroke', 'var(--sg-ref)').style('stroke-dasharray', '5 4');
      svg.append('text').attr('x', W - m.r).attr('y', y(M) - 4).attr('text-anchor', 'end').text('meta ' + M);
    }
    const tip = SG.tip(el);
    bars.on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', d.rotulo + (d.hoje ? ' (até agora)' : '')], ['span', ` · ${gran === 'mes' ? (M ? n1(d.reels) + ' reels por dia (' + n0(d.total) + ' no mês)' : n0(d.total) + ' reels') : n0(d.reels) + ' reel(s)'}${d.mediana ? ' · mediana ' + n0(d.mediana) + ' views' : ''}`]]))
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  // o que funciona (orgânico)
  const OACH = { periodo: 'Período do dia', dia: 'Dia da semana', volume: 'Volume do dia' };
  const FILTRO = { 'Período do dia': (g) => ({ periodo: { Madrugada: 'madrugada', Manhã: 'manha', Tarde: 'tarde', Noite: 'noite' }[g] }), 'Dia da semana': (g) => ({ dia_semana: String(['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].indexOf(g)) }) };
  const grupos = (dim) => (lin('org_grupos') || []).filter((g) => g.dim === dim);
  for (const [k, dim] of Object.entries(OACH)) {
    dash.draw('oach-t-' + k, (el) => {
      const g = grupos(dim);
      if (!lin('org_grupos')) { el.textContent = '—'; return; }
      if (g.length < 2) { el.textContent = 'Não há reels suficientes neste período para comparar.'; return; }
      const a = g[0], z = g[g.length - 1], dif = Math.round((1 - z.mediana / a.mediana) * 100);
      el.textContent = `${a.grupo} lidera com mediana de ${n0(a.mediana)} views por reel. ${z.grupo} fica em ${n0(z.mediana)}, ${dif}% abaixo.`;
    });
    dash.draw('oach-c-' + k, (el) => {
      const rows = grupos(dim); el.replaceChildren();
      if (!rows.length) { el.textContent = 'Nenhum reel com visualizações neste período.'; return; }
      const W = el.clientWidth || 340, linha = 40, m = { l: Math.min(170, W * 0.38), r: 10 };
      const Hh = rows.length * linha;
      const x = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.mediana) * 1.05]).range([m.l, W - m.r]);
      const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh + 6}`).attr('height', Hh + 6).attr('role', 'img').attr('aria-label', 'Mediana de views por reel: ' + dim);
      const g = svg.append('g').selectAll('g').data(rows).join('g').attr('transform', (d, i) => `translate(0,${i * linha})`).style('cursor', FILTRO[dim] ? 'pointer' : 'default');
      g.append('text').attr('x', m.l - 8).attr('y', 15).attr('text-anchor', 'end').attr('class', 'lbl-forte').text((d) => d.grupo);
      g.append('text').attr('x', m.l - 8).attr('y', 30).attr('text-anchor', 'end').text((d) => `${n0(d.reels)} reels`);
      g.append('rect').attr('x', m.l).attr('y', 6).attr('height', 22).attr('rx', 3).attr('width', (d) => Math.max(2, x(d.mediana) - m.l))
        .style('fill', (d, i) => (i === 0 ? 'var(--sg-ok)' : i === rows.length - 1 ? 'var(--sg-lilas)' : 'var(--sg-c1)'));
      g.append('text').attr('x', (d) => x(d.mediana) - 6).attr('y', 21).attr('text-anchor', 'end').style('fill', (d, i) => (i && i === rows.length - 1 ? 'var(--color-fg)' : '#fff')).style('font-weight', 500)
        .text((d) => (x(d.mediana) - m.l > 50 ? curto(d.mediana) : ''));
      if (FILTRO[dim]) g.on('click', (ev, d) => { dash.setParams(FILTRO[dim](d.grupo)); if (SG.abrirPagina) SG.abrirPagina('pg-ano', true); });
    });
  }
})();
// ---------- Feed: as 4 primeiras linhas da grade do perfil ----------
dash.calc('feed_view', {
  title: 'Grade do feed',
  description: 'As 12 primeiras publicações da grade do perfil, na ordem em que aparecem, com a capa guardada na última leitura e as visualizações mais recentes de cada uma.',
  inputs: ['feed_grade', 'todas'],
  fn: (grade, todas) => {
    const views = Object.fromEntries(todas.map((p) => [p.codigo, p.visualizacoes]));
    return [...grade].sort((a, b) => Number(a.posicao) - Number(b.posicao)).slice(0, 12).map((g) => ({
      posicao: Number(g.posicao), codigo: g.codigo, tipo: g.tipo, autor: g.autor, link: g.link, capa: g.capa,
      perfil_nome: g.perfil_nome, perfil_foto: g.perfil_foto, lido_em: g.lido_em, real: g.real === true, views: views[g.codigo] == null ? null : views[g.codigo],
    }));
  },
});
(() => {
  const capaOk = (u) => /^\/(avatar\.webp|api\/capa\?c=[\w-]+)$/.test(String(u || ''));
  const n1 = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const curto = (v) => (v >= 1e6 ? n1(Math.round(v / 1e5) / 10) + ' mi' : v >= 1e4 ? n1(Math.round(v / 100) / 10) + ' mil' : Number(v).toLocaleString('pt-BR'));
  const NS = 'http://www.w3.org/2000/svg';
  const icone = (tipo) => {
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'f-ico'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('fill', '#fff');
    p.setAttribute('d', tipo === 'carrossel' ? 'M7 3h13a1 1 0 0 1 1 1v13h-2V5H7V3zm-3 4h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z' : 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm5 5.5v7l6-3.5-6-3.5z');
    svg.append(p); return svg;
  };
  const linhas = () => { const d = dash.data('feed_view'); return d.status === 'ok' && d.data ? d.data : null; };
  dash.draw('feed-topo', (el) => {
    const r = linhas(); el.replaceChildren();
    if (!r || !r.length) return;
    if (capaOk(r[0].perfil_foto)) { const i = document.createElement('img'); i.src = r[0].perfil_foto; i.alt = 'Foto do perfil'; el.append(i); }
    const box = document.createElement('div');
    const n = document.createElement('div'); n.className = 'f-nome'; n.textContent = r[0].perfil_nome || 'saintgermain';
    const s = document.createElement('div'); s.className = 'f-sub'; s.textContent = 'Saint Germain';
    box.append(n, s); el.append(box);
  });
  dash.draw('feed-grade', (el) => {
    const r = linhas();
    if (!r) { el.textContent = dash.data('feed_view').status === 'error' ? 'Não foi possível carregar a grade.' : '—'; return; }
    el.replaceChildren(...r.map((g) => {
      const a = document.createElement(SG.seguro(g.link) ? 'a' : 'div'); a.className = 'feed-item'; a.dataset.key = encodeURIComponent(g.codigo);
      if (a.tagName === 'A') { a.href = g.link; a.target = '_blank'; a.rel = 'noopener'; a.title = 'Abrir no Instagram'; }
      if (capaOk(g.capa)) { const i = document.createElement('img'); i.src = g.capa; i.alt = ''; i.loading = 'lazy'; a.append(i); }
      if (g.tipo === 'carrossel' || g.tipo === 'reel' || g.tipo === 'video') a.append(icone(g.tipo));
      if (g.autor && g.autor !== g.perfil_nome) { const c = document.createElement('span'); c.className = 'f-collab'; c.textContent = 'Collab'; a.append(c); }
      if (g.views != null) { const m = document.createElement('span'); m.className = 'f-met'; m.textContent = '▶ ' + curto(g.views); a.append(m); }
      return a;
    }));
  });
  dash.draw('feed-nota', (el) => {
    const r = linhas();
    if (!r || !r.length) { el.textContent = '—'; return; }
    const t = String(r[0].lido_em);
    el.textContent = r[0].real ? `Grade do perfil lida em ${t.slice(8, 10)}/${t.slice(5, 7)} às ${t.slice(11, 16)}, com os posts fixados. Toque numa publicação para abrir no Instagram.` : `As 12 publicações mais recentes, lidas em ${t.slice(8, 10)}/${t.slice(5, 7)} às ${t.slice(11, 16)}. O Instagram não informa quais posts estão fixados nem quais reels ficam fora da grade. Toque numa publicação para abrir.`;
  });
})();
// ---------- Visão do ano: dados e filtros ----------
SG.MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
SG.MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
SG.PERIODOS = { madrugada: [0, 6], manha: [6, 12], tarde: [12, 18], noite: [18, 24] };

dash.calc('ano_base', {
  title: 'Reels do período filtrado',
  description: 'Junta o histórico do ano lido do perfil público com as coletas recentes (um reel por linha, sem os excluídos), usa as visualizações da leitura mais recente de cada reel e aplica o período escolhido (hoje, ontem, 7 a 90 dias, este ano ou um mês) e os filtros de dia da semana e período do dia.',
  inputs: ['historico_ano', 'publicacoes', 'metricas'],
  fn: (historico, publicacoes, metricas) => {
    const p = dash.params();
    const reg = {};
    for (const h of historico) reg[h.codigo] = { codigo: h.codigo, data: h.data, hora: h.hora, link: h.link, views: h.views === '' ? null : Number(h.views), lido: h.lido_em, status: 'ativa' };
    for (const x of publicacoes) {
      if (x.tipo !== 'reel') continue;
      const r = reg[x.codigo] || (reg[x.codigo] = { codigo: x.codigo, views: null, lido: '' });
      Object.assign(r, { data: x.data, hora: x.hora, link: x.link, status: x.status });
    }
    for (const m of metricas) {
      const r = reg[m.codigo];
      if (r && m.views !== '' && String(m.coleta_em) > String(r.lido || '')) { r.views = Number(m.views); r.lido = m.coleta_em; }
    }
    const todos = Object.values(reg).filter((r) => r.status === 'ativa' && r.data);
    const f = SG.faixaOrg(p), ano = f.ini.slice(0, 4);
    const faixa = { madrugada: [0, 6], manha: [6, 12], tarde: [12, 18], noite: [18, 24] }[p.periodo];
    return todos.filter((r) => {
      if (r.data < f.ini || r.data > f.fim) return false;
      if (p.dia_semana !== undefined && p.dia_semana !== null && p.dia_semana !== '' && new Date(r.data + 'T12:00:00Z').getUTCDay() !== Number(p.dia_semana)) return false;
      if (faixa) { const h = Number(String(r.hora).slice(0, 2)); if (h < faixa[0] || h >= faixa[1]) return false; }
      return true;
    }).map((r) => ({ codigo: r.codigo, data: r.data, hora: r.hora, link: r.link, views: r.views, ano, hh: Number(String(r.hora).slice(0, 2)), dow: new Date(r.data + 'T12:00:00Z').getUTCDay() }))
      .sort((a, b) => String(a.data + a.hora).localeCompare(String(b.data + b.hora)));
  },
});

dash.calc('ano_dias', {
  title: 'Dias do período filtrado',
  description: 'Cada dia do período escolhido (a partir do primeiro reel registrado e no máximo até hoje), dentro do filtro de dia da semana: quantos reels saíram e a mediana de visualizações deles.',
  inputs: ['ano_base', 'historico_ano'],
  fn: (base, historico) => {
    const p = dash.params();
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const f = SG.faixaOrg(p);
    const prim = historico.map((h) => h.data).filter(Boolean).sort()[0] || f.ini;
    const ini = f.ini > prim ? f.ini : prim;
    const fim = f.fim < hoje ? f.fim : hoje;
    const g = {};
    for (const r of base) (g[r.data] = g[r.data] || []).push(r.views);
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const out = [];
    for (let t = Date.parse(ini + 'T12:00:00Z'); t <= Date.parse(fim + 'T12:00:00Z'); t += 86400000) {
      const d = new Date(t).toISOString().slice(0, 10);
      const dow = new Date(t).getUTCDay();
      if (p.mes && d.slice(5, 7) !== String(p.mes)) continue;
      if (p.dia_semana !== undefined && p.dia_semana !== null && p.dia_semana !== '' && dow !== Number(p.dia_semana)) continue;
      out.push({ data: d, dow, mes: Number(d.slice(5, 7)), reels: (g[d] || []).length, mediana: med(g[d] || []), hoje: d === hoje, inicio_ano: prim });
    }
    return out;
  },
});

dash.calc('ano_kpis', {
  title: 'Resumo do período filtrado',
  description: 'Sobre os dias e reels do período filtrado (hoje fica fora das médias): total de reels, média por dia, dias com 15 ou mais, mediana e soma das visualizações, melhor e pior mês pela média diária, melhor dia da semana e melhor hora pela mediana de visualizações (mínimo de 10 reels), e a primeira data com dados.',
  inputs: ['ano_base', 'ano_dias'],
  fn: (base, dias) => {
    const META = 15;
    const comp = dias.filter((d) => !d.hoje);
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const um = (x) => (x == null ? null : Math.round(x * 10) / 10);
    const porMes = {};
    for (const d of comp) { const m = porMes[d.mes] || (porMes[d.mes] = { dias: 0, reels: 0 }); m.dias++; m.reels += d.reels; }
    const meses = Object.entries(porMes).filter(([, v]) => v.dias >= 7).map(([m, v]) => ({ m: Number(m), media: v.reels / v.dias }));
    meses.sort((a, b) => b.media - a.media);
    const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    const sem = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const grupo = (k) => { const g = {}; for (const r of base) if (r.views != null) (g[r[k]] = g[r[k]] || []).push(r.views); return Object.entries(g).filter(([, v]) => v.length >= 5).map(([x, v]) => ({ x: Number(x), med: med(v), n: v.length })).sort((a, b) => b.med - a.med); };
    const dow = grupo('dow'), hh = grupo('hh');
    const reelsComp = comp.reduce((s, d) => s + d.reels, 0);
    const vistos = base.filter((r) => r.views != null);
    return [{
      reels: base.length,
      dias: comp.length,
      media_dia: comp.length ? um(reelsComp / comp.length) : null,
      dias_meta: comp.filter((d) => d.reels >= META).length,
      pct_meta: comp.length ? Math.round((comp.filter((d) => d.reels >= META).length / comp.length) * 100) : null,
      dias_sem_reel: comp.filter((d) => d.reels === 0).length,
      faltaram: comp.reduce((s, d) => s + Math.max(0, META - d.reels), 0),
      mediana_views: med(vistos.map((r) => r.views)),
      views_total: vistos.reduce((s, r) => s + r.views, 0),
      melhor_mes_total: meses.length ? porMes[meses[0].m].reels : null,
      pior_mes_total: meses.length > 1 ? porMes[meses[meses.length - 1].m].reels : null,
      media_semana: comp.length ? um((reelsComp * 7) / comp.length) : null,
      melhor_mes: meses.length ? nomes[meses[0].m - 1] : '—',
      melhor_mes_media: meses.length ? um(meses[0].media) : null,
      pior_mes: meses.length > 1 ? nomes[meses[meses.length - 1].m - 1] : '—',
      pior_mes_media: meses.length > 1 ? um(meses[meses.length - 1].media) : null,
      melhor_dia_semana: dow.length ? sem[dow[0].x] : '—',
      melhor_dia_semana_med: dow.length ? dow[0].med : null,
      melhor_hora: hh.length ? hh[0].x : null,
      melhor_hora_med: hh.length ? hh[0].med : null,
      inicio: dias.length ? dias[0].inicio_ano.split('-').reverse().join('/') : '—',
    }];
  },
});

dash.calc('ano_meses', {
  title: 'Mês a mês',
  description: 'Para cada mês do ano escolhido (com os filtros de dia da semana e período do dia, sem o de mês, e sem contar hoje): dias com dados, reels, média de reels por dia, dias com 15 ou mais e mediana de visualizações.',
  inputs: ['historico_ano', 'publicacoes', 'metricas'],
  fn: (historico, publicacoes, metricas) => {
    const p = Object.assign({}, dash.params());
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const reg = {};
    for (const h of historico) reg[h.codigo] = { data: h.data, hora: h.hora, views: h.views === '' ? null : Number(h.views), lido: h.lido_em, status: 'ativa' };
    for (const x of publicacoes) if (x.tipo === 'reel') { const r = reg[x.codigo] || (reg[x.codigo] = { views: null, lido: '' }); Object.assign(r, { data: x.data, hora: x.hora, status: x.status }); }
    for (const m of metricas) { const r = reg[m.codigo]; if (r && m.views !== '' && String(m.coleta_em) > String(r.lido || '')) { r.views = Number(m.views); r.lido = m.coleta_em; } }
    const todos = Object.values(reg).filter((r) => r.status === 'ativa' && r.data);
    const anos = [...new Set(todos.map((r) => r.data.slice(0, 4)))].sort();
    const ano = p.ano && anos.includes(String(p.ano)) ? String(p.ano) : anos[anos.length - 1];
    const faixa = { madrugada: [0, 6], manha: [6, 12], tarde: [12, 18], noite: [18, 24] }[p.periodo];
    const temDow = p.dia_semana !== undefined && p.dia_semana !== null && p.dia_semana !== '';
    const rs = todos.filter((r) => r.data.slice(0, 4) === ano && r.data < hoje && (!temDow || new Date(r.data + 'T12:00:00Z').getUTCDay() === Number(p.dia_semana)) && (!faixa || (Number(String(r.hora).slice(0, 2)) >= faixa[0] && Number(String(r.hora).slice(0, 2)) < faixa[1])));
    const datasAno = historico.map((h) => h.data).filter((d) => d && d.slice(0, 4) === ano).sort();
    const ini = datasAno.length ? datasAno[0] : ano + '-01-01';
    const fim = hoje.slice(0, 4) === ano ? hoje : ano + '-12-32';
    const porDia = {};
    for (const r of rs) porDia[r.data] = (porDia[r.data] || 0) + 1;
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const out = [];
    for (let m = 1; m <= 12; m++) {
      const mm = String(m).padStart(2, '0');
      let dias = 0, reels = 0, meta = 0;
      for (let d = 1; d <= 31; d++) {
        const dt = `${ano}-${mm}-${String(d).padStart(2, '0')}`;
        const t = Date.parse(dt + 'T12:00:00Z');
        if (isNaN(t) || new Date(t).toISOString().slice(0, 10) !== dt || dt < ini || dt >= fim) continue;
        if (temDow && new Date(t).getUTCDay() !== Number(p.dia_semana)) continue;
        dias++; reels += porDia[dt] || 0; if ((porDia[dt] || 0) >= 15) meta++;
      }
      if (!dias) continue;
      out.push({ mes: mm, nome: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][m - 1], dias, reels, media_dia: Math.round((reels / dias) * 10) / 10, dias_meta: meta, mediana_views: med(rs.filter((r) => r.data.slice(5, 7) === mm).map((r) => r.views)) });
    }
    return out;
  },
});

dash.calc('ano_volume', {
  title: 'Volume x alcance',
  description: 'Compara os meses de pouco volume (menos de 1 reel por dia) com os de muito volume (3 ou mais por dia): a mediana das medianas mensais de visualizações por reel em cada grupo e a variação entre eles.',
  inputs: ['ano_meses'],
  fn: (meses) => {
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    const baixo = meses.filter((m) => m.media_dia < 1 && m.mediana_views != null), alto = meses.filter((m) => m.media_dia >= 3 && m.mediana_views != null);
    if (!baixo.length || !alto.length) return [];
    const b = med(baixo.map((m) => m.mediana_views)), a = med(alto.map((m) => m.mediana_views));
    return [{ meses_baixo: baixo.length, views_baixo: b, meses_alto: alto.length, views_alto: a, variacao_pct: Math.round(((a - b) / b) * 100) }];
  },
});

dash.calc('ano_horas', {
  title: 'Por hora de publicação',
  description: 'No período filtrado: para cada hora cheia, quantos reels saíram e a mediana das visualizações deles.',
  inputs: ['ano_base'],
  fn: (base) => {
    const g = {};
    for (const r of base) (g[r.hh] = g[r.hh] || []).push(r.views);
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    return Object.keys(g).map(Number).sort((a, b) => a - b).map((h) => ({ hora: h, reels: g[h].length, mediana: med(g[h]) }));
  },
});

dash.calc('ano_semana', {
  title: 'Por dia da semana',
  description: 'No período filtrado: para cada dia da semana, a média de reels por dia (sem contar hoje) e a mediana das visualizações.',
  inputs: ['ano_base', 'ano_dias'],
  fn: (base, dias) => {
    const nomes = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
    const med = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y); if (!s.length) return null; const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
    return [1, 2, 3, 4, 5, 6, 0].map((w) => {
      const ds = dias.filter((d) => d.dow === w && !d.hoje);
      if (!ds.length) return null;
      return { dia: nomes[w], dias: ds.length, media_dia: Math.round((ds.reduce((s, d) => s + d.reels, 0) / ds.length) * 10) / 10, mediana_views: med(base.filter((r) => r.dow === w).map((r) => r.views)) };
    }).filter(Boolean);
  },
});
(() => {
  const um = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const txt = (id, name, f) => dash.draw(name, (el) => { const r = um(id); const v = r ? f(r) : null; el.textContent = v == null || v === '' ? '—' : v; });
  const n0 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR'));
  const n1 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
  const curto = (v) => (v == null ? null : v >= 1e6 ? n1(Math.round(v / 1e5) / 10) + ' mi' : v >= 1e4 ? n1(Math.round(v / 100) / 10) + ' mil' : n0(v));
  const falha = (el, id, msg) => { const s = dash.data(id).status; el.textContent = s === 'error' ? msg : '—'; };

  // filtros
  const params = () => dash.params() || {};
  dash.draw('f-ano', (sel) => {
    const ds = dash.data('historico_ano');
    const anos = ds.status === 'ok' ? [...new Set(ds.data.map((h) => String(h.data).slice(0, 4)).filter(Boolean))].sort().reverse() : [];
    const atual = SG.hojeBR().slice(0, 4);
    if (!anos.includes(atual)) anos.unshift(atual);
    sel.replaceChildren(...anos.map((a) => new Option(a, a)));
    sel.value = params().ano ? String(params().ano) : anos[0];
    sel.onchange = () => dash.setParams({ ano: sel.value });
  });
  const liga = (id, nome) => document.querySelectorAll('.sg #' + id).forEach((sel) => {
    sel.addEventListener('change', () => dash.setParams({ [nome]: sel.value === '' ? null : sel.value }));
  });
  liga('f-mes', 'mes'); liga('f-dia', 'dia_semana'); liga('f-periodo', 'periodo');
  dash.onData(() => {
    const p = params();
    const set = (id, v) => document.querySelectorAll('.sg #' + id).forEach((s) => { if (document.activeElement !== s) s.value = v == null ? '' : String(v); });
    set('f-mes', p.mes); set('f-dia', p.dia_semana); set('f-periodo', p.periodo);
    const ativo = !!(p.mes || p.de || p.ate || (p.dia_semana !== undefined && p.dia_semana !== null && p.dia_semana !== '') || p.periodo);
    document.querySelectorAll('.sg #f-limpar').forEach((b) => { b.hidden = !ativo; });
  });
  document.querySelectorAll('.sg #f-limpar').forEach((b) => b.addEventListener('click', () => dash.setParams({ mes: null, de: null, ate: null, dia_semana: null, periodo: null })));
  dash.draw('f-resumo', (el) => {
    const p = params(), r = um('ano_kpis');
    const partes = [];
    partes.push(SG.faixaOrg(p).rotulo);
    if (p.dia_semana !== undefined && p.dia_semana !== null && p.dia_semana !== '') partes.push(['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'][Number(p.dia_semana)]);
    if (p.periodo) partes.push({ madrugada: 'madrugada (0h–6h)', manha: 'manhã (6h–12h)', tarde: 'tarde (12h–18h)', noite: 'noite (18h–24h)' }[p.periodo]);
    el.textContent = partes.join(' · ') + (r && r.inicio !== '—' ? ` · dados desde ${r.inicio}` : '');
  });

  // números do ano
  txt('ano_kpis', 'a-reels', (r) => n0(r.reels));
  txt('ano_kpis', 'a-media', (r) => n1(r.media_dia));
  txt('ano_kpis', 'a-dias', (r) => n0(r.dias));
  txt('ano_kpis', 'a-meta', (r) => n0(r.dias_meta));
  txt('ano_kpis', 'a-meta-dias', (r) => (r.dias_meta === 1 ? '1 dia' : n0(r.dias_meta) + ' dias'));
  txt('ano_volume', 'v-baixo', (r) => n0(r.views_baixo));
  txt('ano_volume', 'v-alto', (r) => n0(r.views_alto));
  txt('ano_volume', 'v-var', (r) => (r.variacao_pct > 0 ? '+' : '') + r.variacao_pct + '%');
  dash.onData(() => {
    const d = dash.data('ano_volume'); const r = d.status === 'ok' && d.data && d.data[0];
    document.querySelectorAll('.sg [data-se-vol]').forEach((e) => { e.hidden = !r || r.variacao_pct >= 0; });
  });
  txt('ano_kpis', 'a-meta-pct', (r) => (r.pct_meta == null ? null : r.pct_meta + '%'));
  txt('ano_kpis', 'a-sem', (r) => n0(r.dias_sem_reel));
  txt('ano_kpis', 'a-med', (r) => n0(r.mediana_views));
  txt('ano_kpis', 'a-total', (r) => curto(r.views_total));
  txt('ano_kpis', 'a-mm', (r) => r.melhor_mes);
  txt('ano_kpis', 'a-mm-media', (r) => n1(r.melhor_mes_media));
  txt('ano_kpis', 'a-semana', (r) => n1(r.media_semana));
  txt('ano_kpis', 'a-mm-total', (r) => n0(r.melhor_mes_total));
  txt('ano_kpis', 'a-pm-total', (r) => n0(r.pior_mes_total));
  txt('ano_kpis', 'a-pm', (r) => r.pior_mes);
  txt('ano_kpis', 'a-pm-media', (r) => n1(r.pior_mes_media));
  txt('ano_kpis', 'a-dow', (r) => r.melhor_dia_semana);
  txt('ano_kpis', 'a-dow-med', (r) => n0(r.melhor_dia_semana_med));
  txt('ano_kpis', 'a-hora', (r) => (r.melhor_hora == null ? null : String(r.melhor_hora).padStart(2, '0') + 'h'));
  txt('ano_kpis', 'a-hora-med', (r) => n0(r.melhor_hora_med));
  txt('ano_kpis', 'a-inicio', (r) => r.inicio);
  dash.onData(() => {
    const r = um('ano_kpis');
    document.querySelectorAll('.sg [data-se-ano]').forEach((e) => {
      const q = e.dataset.seAno;
      e.hidden = !r || (q === 'meses' && r.pior_mes === '—') || (q === 'dow' && r.melhor_dia_semana === '—') || (q === 'hora' && r.melhor_hora == null) || (q === 'views' && r.mediana_views == null);
    });
  });

  // mês a mês: média de reels por dia ou mediana de views
  SG.anoMetrica = SG.anoMetrica || 'media_dia';
  document.querySelectorAll('.sg [data-ano-metrica]').forEach((b) => b.addEventListener('click', () => {
    SG.anoMetrica = b.dataset.anoMetrica;
    document.querySelectorAll('.sg [data-ano-metrica]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    dash.draw('c-ano-meses');
  }));
  dash.draw('c-ano-meses', (el) => {
    const ds = dash.data('ano_meses');
    if (ds.status !== 'ok' || !ds.data) { falha(el, 'ano_meses', 'Não foi possível carregar.'); return; }
    const rows = ds.data, campo = SG.anoMetrica, M = SG.META_REELS, p = params();
    el.replaceChildren();
    if (!rows.length) { el.textContent = 'Sem dados para este ano.'; return; }
    const W = el.clientWidth || 340, Hh = 220, m = { t: 20, r: 8, b: 24, l: 40 };
    const x = d3.scaleBand().domain(rows.map((d) => d.mes)).range([m.l, W - m.r]).padding(0.28);
    const vmax = d3.max(rows, (d) => d[campo]) || 1;
    const y = d3.scaleLinear().domain([0, campo === 'media_dia' ? SG.teto(M, vmax) * 1.12 : vmax * 1.15]).nice().range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img')
      .attr('aria-label', campo === 'media_dia' ? 'Média de reels por dia em cada mês, com a meta de ' + M : 'Mediana de visualizações por reel em cada mês');
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => (campo === 'media_dia' ? d : d3.format('~s')(d).replace('k', ' mil').replace('M', ' mi')));
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.mes) + x.bandwidth() / 2).attr('y', Hh - 6).attr('text-anchor', 'middle').text((d) => d.nome);
    const bars = svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.mes)).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(d[campo] || 0)).attr('height', (d) => y(0) - y(d[campo] || 0))
      .style('fill', (d) => (campo === 'media_dia' && d.media_dia >= M ? 'var(--sg-ok)' : 'var(--sg-c1)'))
      .style('opacity', (d) => (p.mes && p.mes !== d.mes ? 0.25 : 1));
    if (x.bandwidth() >= 16) svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.mes) + x.bandwidth() / 2).attr('y', (d) => y(d[campo] || 0) - 4).attr('text-anchor', 'middle').attr('class', 'lbl-forte')
      .text((d) => (d[campo] == null ? '' : campo === 'media_dia' ? n1(d[campo]) : curto(d[campo])));
    if (campo === 'media_dia' && M) {
      svg.append('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', y(M)).attr('y2', y(M)).style('stroke', 'var(--sg-ref)').style('stroke-dasharray', '5 4');
      svg.append('text').attr('x', W - m.r).attr('y', y(M) - 4).attr('text-anchor', 'end').text('meta ' + M);
    }
    if (!SG.animou.anoMeses && SG.movimento()) { SG.animou.anoMeses = true; bars.attr('y', y(0)).attr('height', 0).transition().duration(600).ease(d3.easeCubicOut).attr('y', (d) => y(d[campo] || 0)).attr('height', (d) => y(0) - y(d[campo] || 0)); }
    const tip = SG.tip(el);
    bars.style('cursor', 'pointer')
      .on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', SG.MESES_LONGOS[Number(d.mes) - 1]], ['span', ` · ${n1(d.media_dia)} reels/dia · ${n0(d.reels)} reels · ${d.dias_meta} dia(s) com meta · mediana ${n0(d.mediana_views) || '—'} views`]]))
      .on('pointerleave', () => tip.style('display', 'none'))
      .on('click', (ev, d) => dash.setParams({ mes: params().mes === d.mes ? null : d.mes }));
  });

  // calendário do ano
  dash.draw('c-calendario', (el) => {
    const ds = dash.data('ano_dias');
    if (ds.status !== 'ok' || !ds.data) { falha(el, 'ano_dias', 'Não foi possível carregar.'); return; }
    const rows = ds.data; el.replaceChildren();
    if (!rows.length) { el.textContent = 'Sem dias neste filtro.'; return; }
    if (rows.length < 14) { el.textContent = 'O calendário aparece em períodos de 14 dias ou mais.'; return; }
    const M = SG.META_REELS;
    const t0 = Date.parse(rows[0].data + 'T12:00:00Z');
    const semanaDe = (d) => Math.floor((Date.parse(d.data + 'T12:00:00Z') - t0 + new Date(t0).getUTCDay() * 86400000) / (7 * 86400000));
    const nSem = semanaDe(rows[rows.length - 1]) + 1;
    const W = el.clientWidth || 340, padL = 26, padT = 16;
    const c = Math.max(5, Math.min(16, Math.floor((W - padL) / nSem)));
    const Hh = padT + 7 * c + 4;
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img').attr('aria-label', 'Calendário: um quadrado por dia, mais escuro quanto mais reels saíram; verde quando bateu a meta');
    svg.append('g').selectAll('text').data([1, 3, 5]).join('text').attr('x', padL - 4).attr('y', (w) => padT + w * c + c - 1).attr('text-anchor', 'end').text((w) => ['', 'seg', '', 'qua', '', 'sex', ''][w]);
    const meses = rows.filter((d, i) => i === 0 || d.data.slice(8) === '01');
    svg.append('g').selectAll('text').data(meses).join('text').attr('x', (d) => padL + semanaDe(d) * c).attr('y', 11).text((d) => SG.MESES[Number(d.data.slice(5, 7)) - 1]);
    const max = SG.teto(M, d3.max(rows, (d) => d.reels) || 1);
    const tip = SG.tip(el);
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (d) => padL + semanaDe(d) * c).attr('y', (d) => padT + d.dow * c).attr('width', c - 1).attr('height', c - 1).attr('rx', 1.5)
      .style('fill', (d) => (d.reels >= M ? 'var(--sg-ok)' : d.reels ? 'var(--sg-c1)' : 'var(--cds-chart-grid)'))
      .style('opacity', (d) => (d.reels >= M || !d.reels ? 1 : 0.15 + 0.75 * (d.reels / max)))
      .on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', `${SG.semana(d.data)} ${d.data.split('-').reverse().join('/')}`], ['span', ` · ${d.reels} reel(s)${d.reels >= M ? ' · meta batida' : ''}${d.mediana ? ' · mediana ' + n0(d.mediana) + ' views' : ''}`]]))
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  // barras por hora e por dia da semana
  const barrasSimples = (el, id, chave, rotulo, valor, fmt, destaque) => {
    const ds = dash.data(id);
    if (ds.status !== 'ok' || !ds.data) { falha(el, id, 'Não foi possível carregar.'); return; }
    const rows = ds.data.filter((d) => d[valor] != null); el.replaceChildren();
    if (!rows.length) { el.textContent = 'Sem dados neste filtro.'; return; }
    const W = el.clientWidth || 340, Hh = 170, m = { t: 18, r: 6, b: 22, l: 6 };
    const x = d3.scaleBand().domain(rows.map((d) => d[chave])).range([m.l, W - m.r]).padding(0.22);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => d[valor]) * 1.18]).range([Hh - m.b, m.t]);
    const top = rows.filter(destaque).sort((a, b) => b[valor] - a[valor])[0];
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img').attr('aria-label', el.getAttribute('aria-label') || '');
    svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d[chave])).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(d[valor])).attr('height', (d) => y(0) - y(d[valor]))
      .style('fill', (d) => (d === top ? 'var(--sg-ok)' : 'var(--sg-c1)')).style('opacity', (d) => (destaque(d) ? 1 : 0.3));
    const passo = x.bandwidth() < 12 ? 3 : x.bandwidth() < 24 ? 2 : 1;
    svg.append('g').selectAll('text').data(rows.filter((d, i) => i % passo === 0)).join('text').attr('x', (d) => x(d[chave]) + x.bandwidth() / 2).attr('y', Hh - 6).attr('text-anchor', 'middle').text(rotulo);
    if (x.bandwidth() >= 22) svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d[chave]) + x.bandwidth() / 2).attr('y', (d) => y(d[valor]) - 4).attr('text-anchor', 'middle').attr('class', 'lbl-forte').text((d) => fmt(d[valor]));
    const tip = SG.tip(el);
    svg.selectAll('rect').on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', rotulo(d)], ['span', ` · ${fmt(d[valor])}${d.reels != null ? ' · ' + n0(d.reels) + ' reels' : ''}${d.dias != null ? ' · ' + d.dias + ' dias' : ''}`]]))
      .on('pointerleave', () => tip.style('display', 'none'));
  };
  dash.draw('c-ano-horas', (el) => barrasSimples(el, 'ano_horas', 'hora', (d) => d.hora + 'h', 'mediana', (v) => curto(v), (d) => d.reels >= (SG.estatico() ? 3 : 10)));
  dash.draw('c-ano-semana', (el) => {
    const v = SG.anoSemana || 'mediana_views';
    barrasSimples(el, 'ano_semana', 'dia', (d) => d.dia, v, (x) => (v === 'media_dia' ? n1(x) : curto(x)), () => true);
  });
  document.querySelectorAll('.sg [data-ano-semana]').forEach((b) => b.addEventListener('click', () => {
    SG.anoSemana = b.dataset.anoSemana;
    document.querySelectorAll('.sg [data-ano-semana]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    dash.draw('c-ano-semana');
  }));

  // top 10 do período
  dash.draw('t-ano-top', (tb) => {
    const ds = dash.data('ano_base');
    const vazio = (msg) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 3; td.className = 'muted'; td.textContent = msg; tr.append(td); return tr; };
    if (ds.status !== 'ok') { tb.replaceChildren(vazio(ds.status === 'error' ? 'Não foi possível carregar.' : 'Carregando…')); return; }
    const rows = ds.data.filter((r) => r.views != null).sort((a, b) => b.views - a.views).slice(0, 10);
    if (!rows.length) { tb.replaceChildren(vazio('Sem reels com visualizações neste filtro.')); return; }
    tb.replaceChildren(...rows.map((r) => {
      const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(r.codigo);
      const td = (t) => { const c = document.createElement('td'); c.textContent = t; return c; };
      const l = document.createElement('td');
      if (SG.seguro(r.link)) { const a = document.createElement('a'); a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'abrir'; l.append(a); }
      tr.append(td(`${SG.semana(r.data)} ${r.data.split('-').reverse().join('/')} ${r.hora}`), td(r.views.toLocaleString('pt-BR')), l);
      return tr;
    }));
  });
})();
(() => {
  // ---------- Exportar relatório ----------
  const M = SG.META_REELS;
  const periodoSel = () => { const s = document.querySelector('#exp-periodo'); return s ? s.value : 'ontem'; };
  const NOMES = { hoje: 'Hoje', ontem: 'Ontem', '7d': 'Últimos 7 dias', '15d': 'Últimos 15 dias', tudo: 'Últimos 31 dias' };

  function intervalo(v) {
    const hoje = SG.hojeBR();
    if (v === 'hoje') return [hoje, hoje];
    if (v === 'ontem') { const d = SG.menosDias(hoje, 1); return [d, d]; }
    if (v === '7d') return [SG.menosDias(hoje, 6), hoje];
    if (v === '15d') return [SG.menosDias(hoje, 14), hoje];
    return [SG.INICIO, hoje];
  }
  function dias(ini, fim) { const out = []; for (let d = ini; d <= fim; d = SG.menosDias(d, -1)) out.push(d); return out; }

  function montar(v) {
    const ds = dash.data('publicacoes');
    if (ds.status !== 'ok') return null;
    const [ini, fim] = intervalo(v);
    const pubs = ds.data.filter((p) => p.data >= ini && p.data <= fim).sort((a, b) => String(a.publicado_em).localeCompare(String(b.publicado_em)));
    const porDia = dias(ini, fim).map((d) => {
      const doDia = pubs.filter((p) => p.data === d);
      const ativas = doDia.filter((p) => p.status === 'ativa');
      const reels = ativas.filter((p) => p.tipo === 'reel');
      return {
        data: d,
        reels: reels.length,
        feed: ativas.filter((p) => p.tipo === 'feed').length,
        excluidas: doDia.filter((p) => p.status !== 'ativa').length,
        primeiro: reels.length ? reels[0].hora : '',
        ultimo: reels.length ? reels[reels.length - 1].hora : '',
        foraJanela: reels.filter((p) => p.hora < '08:00' || p.hora > '20:00').length,
      };
    });
    const totReels = porDia.reduce((s, d) => s + d.reels, 0);
    const melhor = porDia.reduce((b, d) => (!b || d.reels > b.reels ? d : b), null);
    return {
      v, ini, fim, pubs, porDia, totReels, melhor,
      totFeed: porDia.reduce((s, d) => s + d.feed, 0),
      totExc: porDia.reduce((s, d) => s + d.excluidas, 0),
      diasMeta: porDia.filter((d) => d.reels >= M).length,
      media: porDia.length ? totReels / porDia.length : 0,
      geradoEm: new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
    };
  }

  const nomePeriodo = (r) => r.ini === r.fim ? SG.fmtDia(r.ini) : `${SG.fmtDia(r.ini)} a ${SG.fmtDia(r.fim)}`;
  const arq = (r, ext) => `instagram-saint-germain_${SG.estatico() ? 'estaticos_' : ''}${r.ini === r.fim ? r.ini : r.ini + '_a_' + r.fim}.${ext}`;
  const num = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const linkSeguro = (u, curto) => SG.seguro(u) ? `<a href="${esc(u)}">${esc(curto != null ? curto : String(u).replace('https://www.', ''))}</a>` : esc(curto != null ? curto : u);

  function gerarCSV(r) {
    const cel = (s) => { const t = String(s ?? ''); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const linhas = [['dia', 'horario', 'tipo', 'status', 'link', 'excluida_em']];
    for (const p of r.pubs) linhas.push([SG.fmtDia(p.data) + '/' + p.data.slice(0, 4), p.hora, p.tipo === 'reel' ? (SG.estatico() ? 'Estático' : 'Reel') : 'Feed', p.status === 'ativa' ? 'no ar' : 'excluída', p.link, p.excluida_em || '']);
    return '﻿' + linhas.map((l) => l.map(cel).join(';')).join('\r\n') + '\r\n';
  }

  function gerarTXT(r) {
    const L = [], est = SG.estatico();
    const barra = (n) => '▰'.repeat(Math.min(n, M)) + '▱'.repeat(Math.max(0, M - n));
    L.push('✦ SAINT GERMAIN · Instagram @saintgermain');
    L.push(`Relatório de publicações — ${NOMES[r.v]} (${nomePeriodo(r)})`);
    L.push('');
    L.push(`🎬 Reels: ${r.totReels} · média ${num(r.media)}/dia`);
    if (!est) L.push(`🎯 Meta de ${M} batida em ${r.diasMeta} de ${r.porDia.length} dia(s)`);
    if (!est) L.push(`🖼️ Posts no feed: ${r.totFeed}`);
    L.push(`🗑️ Excluídas ou arquivadas: ${r.totExc}`);
    L.push('');
    L.push('Dia a dia:');
    for (const d of r.porDia) {
      if (est) { if (d.reels || d.excluidas) L.push(`${SG.semana(d.data)} ${SG.fmtDia(d.data)}  ${d.reels}` + (d.excluidas ? ` · ${d.excluidas} excl.` : '')); continue; }
      L.push(`${SG.semana(d.data)} ${SG.fmtDia(d.data)}  ${barra(d.reels)}  ${d.reels}/${M} ${d.reels >= M ? '✅' : '❌'}` + (d.feed ? ` · feed ${d.feed}` : '') + (d.excluidas ? ` · ${d.excluidas} excl.` : '') + (d.reels ? ` · ${d.primeiro}–${d.ultimo}` : ''));
    }
    const feed = r.pubs.filter((p) => p.tipo === 'feed');
    if (feed.length) { L.push(''); L.push('Posts no feed:'); for (const p of feed) L.push(`${SG.fmtDia(p.data)} ${p.hora} — ${p.link}${p.status !== 'ativa' ? ' (excluído)' : ''}`); }
    const exc = r.pubs.filter((p) => p.status !== 'ativa');
    if (exc.length) { L.push(''); L.push('Excluídas ou arquivadas:'); for (const p of exc) L.push(`${SG.fmtDia(p.data)} ${p.hora} — ${p.tipo === 'reel' ? 'reel' : 'feed'} — ${p.link}`); }
    L.push('');
    L.push(`Gerado em ${r.geradoEm}.`);
    return L.join('\n') + '\n';
  }

  // Cores fixas do relatório impresso (sempre claro)
  // Paleta do manual de marca: preto, branco, grafite #414142, cinza #5b5b60, lilás acinzentado #aea9b4
  const C = { ink: '#000000', grafite: '#414142', mute: '#5b5b60', lilas: '#aea9b4', line: '#dddbe0', tile: '#f4f3f5', ok: '#176b3a', bad: '#a3122f', grid: '#ecebef' };
  const A = window.SG_ASSETS || {};
  const FONTE = "'Questrial', 'Century Gothic', 'Helvetica Neue', Arial, sans-serif";

  function svgBarras(r) {
    const W = 796, Hh = 250, m = { t: 26, r: 64, b: 42, l: 30 };
    const n = r.porDia.length, passo = (W - m.l - m.r) / n, bw = passo * 0.62;
    const ymax = Math.max(M, ...r.porDia.map((d) => d.reels)) * 1.15;
    const y = (v) => Hh - m.b - (v / ymax) * (Hh - m.t - m.b);
    const cada = Math.max(1, Math.ceil(34 / passo));
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Reels por dia no período, com a meta de ${M}" font-family="Questrial, 'Century Gothic', Helvetica, Arial, sans-serif" font-size="11">`;
    for (let t = 0; t <= ymax; t += 5) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}" stroke="${C.grid}"/><text x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end" fill="${C.mute}">${t}</text>`;
    r.porDia.forEach((d, i) => {
      const x = m.l + i * passo + (passo - bw) / 2, met = d.reels >= M;
      s += `<rect x="${x}" y="${y(d.reels)}" width="${bw}" height="${y(0) - y(d.reels)}" rx="2" fill="${met ? C.ok : C.ink}"/>`;
      if (bw >= 12) s += `<text x="${x + bw / 2}" y="${y(d.reels) - 5}" text-anchor="middle" fill="${C.ink}" font-weight="500">${d.reels}</text>`;
      if ((n - 1 - i) % cada === 0) {
        s += `<text x="${x + bw / 2}" y="${Hh - m.b + 16}" text-anchor="middle" fill="${C.mute}">${d.data.slice(8)}/${d.data.slice(5, 7)}</text>`;
        if (passo >= 28) s += `<text x="${x + bw / 2}" y="${Hh - m.b + 29}" text-anchor="middle" fill="${C.mute}" font-size="10">${SG.semana(d.data)}</text>`;
      }
    });
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(M)}" y2="${y(M)}" stroke="${C.ink}" stroke-width="1.25" stroke-dasharray="5 4"/><text x="${W - m.r + 6}" y="${y(M) + 4}" fill="${C.ink}">meta ${M}</text>`;
    const ym = Math.abs(y(r.media) - y(M)) < 14 ? y(r.media) + (r.media < M ? 12 : -10) : y(r.media);
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(r.media)}" y2="${y(r.media)}" stroke="${C.lilas}" stroke-width="2" stroke-dasharray="1 3"/><text x="${W - m.r + 6}" y="${ym + 4}" fill="${C.mute}">média ${esc(num(r.media))}</text>`;
    return s + '</svg>';
  }

  function svgMapa(r) {
    const cont = {}; let max = 1;
    for (const p of r.pubs) {
      if (p.tipo !== 'reel' || p.status !== 'ativa') continue;
      const k = p.data + '|' + Number(String(p.hora).split(':')[0]);
      cont[k] = (cont[k] || 0) + 1; if (cont[k] > max) max = cont[k];
    }
    const W = 796, padL = 70, padT = 20, cw = (W - padL) / 24, ch = 22;
    const linhas = r.porDia.slice().reverse();
    const Hh = padT + linhas.length * ch + 8;
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Mapa de horários dos reels" font-family="Questrial, 'Century Gothic', Helvetica, Arial, sans-serif" font-size="11">`;
    s += `<rect x="${padL + 8 * cw - 1}" y="${padT - 3}" width="${12 * cw + 1}" height="${linhas.length * ch + 4}" rx="3" fill="none" stroke="${C.grafite}" stroke-width="1"/>`;
    for (let h = 0; h < 24; h += 2) s += `<text x="${padL + h * cw + cw / 2}" y="12" text-anchor="middle" fill="${C.mute}">${h}h</text>`;
    linhas.forEach((d, i) => {
      s += `<text x="${padL - 8}" y="${padT + i * ch + ch / 2 + 4}" text-anchor="end" fill="${C.mute}">${SG.semana(d.data)} ${d.data.slice(8)}/${d.data.slice(5, 7)}</text>`;
      for (let h = 0; h < 24; h++) {
        const n = cont[d.data + '|' + h] || 0;
        s += `<rect x="${padL + h * cw + 1}" y="${padT + i * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="2" fill="${n ? C.ink : C.grid}" fill-opacity="${n ? (0.2 + 0.8 * Math.min(1, n / max)).toFixed(2) : 1}"/>`;
        if (n > 1) s += `<text x="${padL + h * cw + cw / 2}" y="${padT + i * ch + ch / 2 + 4}" text-anchor="middle" fill="#fff" font-size="10">${n}</text>`;
      }
    });
    return s + '</svg>';
  }

  function svgLinha(r) {
    const W = 796, Hh = 120, padL = 50, padR = 12, eixo = 92, yR = 40, yF = 72;
    const x = (m) => padL + (Math.max(0, Math.min(1440, m)) / 1440) * (W - padL - padR);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Horário de cada publicação do dia" font-family="Questrial, 'Century Gothic', Helvetica, Arial, sans-serif" font-size="11">`;
    s += `<rect x="${x(480)}" y="6" width="${x(1200) - x(480)}" height="${eixo - 6}" fill="${C.lilas}" fill-opacity="0.22" rx="2"/>`;
    for (let h = 0; h <= 24; h++) s += `<line x1="${x(h * 60)}" x2="${x(h * 60)}" y1="6" y2="${eixo}" stroke="${C.grid}"/>` + (h % 2 === 0 ? `<text x="${x(h * 60)}" y="${Hh - 8}" text-anchor="middle" fill="${C.mute}">${h}h</text>` : '');
    s += `<line x1="${padL}" x2="${W - padR}" y1="${eixo}" y2="${eixo}" stroke="${C.mute}"/><text x="0" y="${yR + 4}" fill="${C.mute}">Reels</text><text x="0" y="${yF + 4}" fill="${C.mute}">Feed</text>`;
    for (const p of r.pubs) {
      const cor = p.status !== 'ativa' ? C.bad : p.tipo === 'reel' ? C.ink : C.lilas;
      s += `<circle cx="${x(SG.min(p.hora))}" cy="${p.tipo === 'reel' ? yR : yF}" r="6.5" fill="${cor}" stroke="#fff" stroke-width="1.5"/>`;
    }
    return s + '</svg>';
  }

  function anel(p, cor) {
    const R = 30, Cc = 2 * Math.PI * R, v = Math.max(0, Math.min(1, p));
    return `<svg viewBox="0 0 76 76" width="76" height="76" aria-hidden="true"><circle cx="38" cy="38" r="${R}" fill="none" stroke="${C.grid}" stroke-width="7"/><circle cx="38" cy="38" r="${R}" fill="none" stroke="${cor}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${(Cc * v).toFixed(1)} ${Cc.toFixed(1)}" transform="rotate(-90 38 38)"/><text x="38" y="43" text-anchor="middle" font-family="Questrial, Arial, sans-serif" font-size="15" fill="${C.ink}">${Math.round(v * 100)}%</text></svg>`;
  }

  function gerarHTML(r) {
    const umDia = r.porDia.length === 1;
    const d1 = r.porDia[0];
    const linhasDia = r.porDia.map((d) => {
      const pct = Math.min(100, (d.reels / M) * 100), met = d.reels >= M;
      return `<tr><td class="dia"><b>${esc(SG.fmtDia(d.data))}</b> <span>${SG.semana(d.data)}</span></td><td><div class="pb"><div style="width:${pct}%;background:${met ? C.ok : C.ink}"></div></div></td><td class="n ${met ? 'ok' : ''}">${d.reels}<small>/${M}</small></td><td class="n">${d.feed || '—'}</td><td class="n ${d.excluidas ? 'bad' : ''}">${d.excluidas || '—'}</td><td>${d.reels ? esc(d.primeiro + ' – ' + d.ultimo) : '—'}</td><td class="n">${d.foraJanela || '—'}</td></tr>`;
    }).join('');
    const feed = r.pubs.filter((p) => p.tipo === 'feed');
    const exc = r.pubs.filter((p) => p.status !== 'ativa');
    const tabelaPubs = (lista, comTipo) => lista.length
      ? `<table><thead><tr><th>Dia</th><th>Horário</th>${comTipo ? '<th>Tipo</th>' : ''}<th>Link</th><th>Status</th></tr></thead><tbody>${lista.map((p) => `<tr><td>${esc(SG.fmtDia(p.data))}</td><td>${esc(p.hora)}</td>${comTipo ? `<td><span class="tag">${p.tipo === 'reel' ? 'Reel' : 'Feed'}</span></td>` : ''}<td>${linkSeguro(p.link)}</td><td>${p.status === 'ativa' ? '<span class="tag">no ar</span>' : '<span class="tag bad">excluída</span>'}</td></tr>`).join('')}</tbody></table>`
      : '<p class="vazio">Nenhuma no período.</p>';
    const reelsPorDia = r.porDia.slice().reverse().filter((d) => d.reels || d.excluidas).map((d) => {
      const lista = r.pubs.filter((p) => p.data === d.data && p.tipo === 'reel');
      const met = d.reels >= M;
      return `<div class="dcard"><div class="dhead"><span><b>${esc(SG.fmtDia(d.data))}</b> ${SG.semana(d.data)}</span><span class="${met ? 'ok' : ''}">${d.reels}/${M}${met ? ' ✓' : ''}</span></div><div class="horas">${lista.map((p) => `<span class="h${p.status !== 'ativa' ? ' x' : ''}">${linkSeguro(p.link, p.hora)}</span>`).join('')}</div></div>`;
    }).join('');
    const kMedia = umDia ? `${d1.reels}` : esc(num(r.media));
    const kpis = `
      <div class="kpi destaque">${anel(umDia ? d1.reels / M : r.media / M, (umDia ? d1.reels : r.media) >= M ? C.ok : C.ink)}<div><div class="l">${umDia ? 'Reels no dia' : 'Média diária'}</div><div class="v">${kMedia}<small> / ${M}</small></div><div class="s">${umDia ? (d1.reels >= M ? 'meta batida' : `faltaram ${M - d1.reels}`) : 'da meta diária'}</div></div></div>
      <div class="kpi"><div class="l">Dias com meta</div><div class="v">${r.diasMeta}<small> de ${r.porDia.length}</small></div><div class="dots">${r.porDia.map((d) => `<i class="${d.reels >= M ? 'on' : ''}"></i>`).join('')}</div></div>
      <div class="kpi"><div class="l">Reels no período</div><div class="v">${r.totReels}</div><div class="s">${r.melhor && !umDia ? `melhor dia: ${esc(SG.fmtDia(r.melhor.data))} (${r.melhor.reels})` : 'publicados e no ar'}</div></div>
      <div class="kpi escuro"><div class="l">Feed · Excluídas</div><div class="v">${r.totFeed}<small> · </small>${r.totExc}</div><div class="s">posts no feed · excluídas ou arquivadas</div></div>`;
    const destaque = umDia
      ? (d1.reels >= M ? `Meta batida: <b>${d1.reels} reels</b> publicados em ${esc(SG.fmtDia(d1.data))}.` : `<b>${d1.reels} de ${M} reels</b> em ${esc(SG.fmtDia(d1.data))} — faltaram ${M - d1.reels} para a meta.`)
      : `Média de <b>${esc(num(r.media))} reels por dia</b>; a meta de ${M} foi batida em <b>${r.diasMeta} de ${r.porDia.length}</b> dia(s).`;
    return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Saint Germain · Relatório Instagram · ${esc(nomePeriodo(r))}</title>
<style>
  ${A.fonte ? `@font-face { font-family: 'Questrial'; src: url(${A.fonte}) format('woff2'); font-weight: 400; }` : ''}
  :root { --ink:${C.ink}; --mute:${C.mute}; --line:${C.line}; --tile:${C.tile}; --grafite:${C.grafite}; --lilas:${C.lilas}; --ok:${C.ok}; --bad:${C.bad}; --grid:${C.grid}; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; background: #e9e7ec; color: var(--ink); font-family: ${FONTE}; font-size: 13.5px; line-height: 1.5; }
  .folha { max-width: 900px; margin: 32px auto; background: #fff; box-shadow: 0 10px 40px rgba(17,17,18,.12); }
  .capa { background: var(--ink); color: #f4f3f5; padding: 56px 52px 44px; position: relative; overflow: hidden; }
  .capa .mono { position: absolute; right: -14px; bottom: -70px; font-size: 280px; line-height: 1; letter-spacing: -0.04em; color: #fff; opacity: .06; }
  .capa > * { position: relative; }
  .paleta { display: flex; height: 8px; } .paleta i { flex: 1; }
  .marca { font-size: 20px; letter-spacing: 0.6em; text-transform: uppercase; }
  .marca img { display: block; width: 300px; max-width: 70%; height: auto; }
  .capa .eyebrow { margin-top: 36px; font-size: 10.5px; letter-spacing: 0.22em; text-transform: uppercase; color: #aea9b4; }
  .capa h1 { font-family: ${FONTE}; font-weight: 400; font-size: 38px; line-height: 1.15; margin: 12px 0 0; letter-spacing: 0.26em; text-transform: uppercase; }
  .capa .per { font-family: ${FONTE}; font-size: 18px; letter-spacing: 0.2em; color: var(--lilas); margin-top: 8px; }
  .capa .rule { width: 72px; height: 1px; background: #fff; margin: 28px 0 18px; }
  .capa .destaque { font-size: 15px; max-width: 56ch; color: #d8d5dc; margin: 0; }
  .capa .destaque b { color: #fff; font-weight: 500; }
  .pg { padding: 40px 52px 52px; }
  .sec { margin-top: 44px; }
  .sec:first-child { margin-top: 0; }
  .sec-t { display: flex; align-items: baseline; gap: 14px; border-bottom: 1px solid var(--ink); padding-bottom: 8px; margin-bottom: 16px; }
  .sec-t .nn { font-size: 10.5px; letter-spacing: 0.2em; color: var(--lilas); }
  h2 { font-family: ${FONTE}; font-weight: 400; font-size: 17px; margin: 0; letter-spacing: 0.24em; text-transform: uppercase; }
  .sec-t .sub { margin-left: auto; font-size: 10.5px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--mute); }
  .kpis { display: grid; grid-template-columns: 1.35fr 1fr 1fr 1fr; gap: 12px; }
  .kpi { background: var(--tile); border: 1px solid var(--line); padding: 16px 18px; border-radius: 2px; }
  .kpi.destaque { display: flex; align-items: center; gap: 14px; background: #fff; border-color: var(--ink); }
  .kpi.escuro { background: var(--grafite); border-color: var(--grafite); color: #fff; } .kpi.escuro .l, .kpi.escuro .s, .kpi.escuro .v small { color: #d6d3da; }
  .kpi .l { font-size: 10px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--mute); }
  .kpi .v { font-family: ${FONTE}; font-size: 32px; letter-spacing: 0.02em; margin-top: 4px; line-height: 1.1; font-variant-numeric: tabular-nums; }
  .kpi .v small { font-family: ${FONTE}; font-size: 13px; color: var(--mute); }
  .kpi .s { font-size: 11px; color: var(--mute); margin-top: 2px; }
  .dots { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
  .dots i { width: 9px; height: 9px; border-radius: 50%; border: 1px solid #bdbac2; }
  .dots i.on { background: var(--ok); border-color: var(--ok); }
  .legenda { display: flex; flex-wrap: wrap; gap: 18px; margin-top: 8px; font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--mute); }
  .legenda i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-size: 10px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--mute); font-weight: 500; border-bottom: 1px solid var(--line); padding: 6px 8px; }
  td { border-bottom: 1px solid var(--line); padding: 8px; vertical-align: middle; }
  tbody tr:nth-child(even) td { background: #faf9fb; }
  td.n { text-align: right; } td.n small { color: var(--mute); }
  td.dia span { color: var(--mute); font-size: 11px; }
  .pb { height: 6px; background: var(--grid); border-radius: 3px; overflow: hidden; min-width: 120px; }
  .pb > div { height: 100%; border-radius: 3px; }
  .ok { color: var(--ok); } .bad { color: var(--bad); }
  .tag { display: inline-block; font-size: 10.5px; padding: 1px 9px; border: 1px solid var(--line); border-radius: 999px; }
  .tag.bad { border-color: var(--bad); color: var(--bad); }
  a { color: inherit; text-underline-offset: 3px; word-break: break-all; }
  .dgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; }
  .dcard { border: 1px solid var(--line); padding: 12px 14px; border-radius: 2px; break-inside: avoid; }
  .dhead { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 8px; color: var(--mute); }
  .dhead b { color: var(--ink); font-weight: 500; }
  .horas { display: flex; flex-wrap: wrap; gap: 5px; }
  .horas .h { font-size: 11px; padding: 2px 7px; background: var(--tile); border-radius: 2px; font-variant-numeric: tabular-nums; }
  .horas .h a { text-decoration: none; word-break: normal; }
  .horas .h.x { background: #fbe9ec; color: var(--bad); text-decoration: line-through; }
  .vazio { color: var(--mute); }
  .nota { margin-top: 48px; padding-top: 16px; border-top: 1px solid var(--line); font-size: 11px; color: var(--mute); display: flex; justify-content: space-between; gap: 18px; flex-wrap: wrap; }
  .nota .m { letter-spacing: 0.4em; text-transform: uppercase; color: var(--ink); }
  @media (max-width: 720px) { .kpis { grid-template-columns: 1fr 1fr; } .kpi.destaque { grid-column: 1 / -1; } .pg, .capa { padding-left: 22px; padding-right: 22px; } .capa h1 { font-size: 34px; } .marca { font-size: 15px; letter-spacing: 0.4em; } .folha { margin: 0; } }
  @media print { body { background: #fff; } .folha { margin: 0; box-shadow: none; max-width: none; } .sec { break-inside: avoid-page; } tr, .dcard { break-inside: avoid; } }
</style></head>
<body><div class="folha">
  <header class="capa">
    <span class="mono" aria-hidden="true">SG</span>
    <div class="marca">${A.logoBranca ? `<img src="${A.logoBranca}" alt="Saint Germain">` : 'Saint Germain'}</div>
    <div class="eyebrow">Instagram @saintgermain · Relatório de publicações</div>
    <h1>${esc(NOMES[r.v])}</h1>
    <div class="per">${esc(nomePeriodo(r))}</div>
    <div class="rule"></div>
    <p class="destaque">${destaque}</p>
  </header>
  <div class="paleta" aria-hidden="true"><i style="background:${C.ink}"></i><i style="background:${C.grafite}"></i><i style="background:${C.mute}"></i><i style="background:${C.lilas}"></i></div>
  <main class="pg">
    <section class="sec"><div class="kpis">${kpis}</div></section>
    ${umDia
      ? `<section class="sec"><div class="sec-t"><span class="nn">01</span><h2>O dia hora a hora</h2><span class="sub">janela 08h–20h destacada</span></div>${svgLinha(r)}<div class="legenda"><span><i style="background:${C.ink};border-radius:50%"></i>reel</span><span><i style="background:${C.lilas};border-radius:50%"></i>post de feed</span><span><i style="background:${C.bad};border-radius:50%"></i>excluída</span></div></section>`
      : `<section class="sec"><div class="sec-t"><span class="nn">01</span><h2>Reels por dia</h2><span class="sub">meta de ${M} por dia</span></div>${svgBarras(r)}<div class="legenda"><span><i style="background:${C.ok}"></i>meta batida</span><span><i style="background:${C.ink}"></i>abaixo da meta</span><span><i style="border-top:2px dashed ${C.ink};height:0;width:18px;border-radius:0"></i>meta</span><span><i style="border-top:2px dotted ${C.lilas};height:0;width:18px;border-radius:0"></i>média</span></div></section>
         <section class="sec"><div class="sec-t"><span class="nn">02</span><h2>Mapa de horários</h2><span class="sub">reels por hora · janela 08h–20h destacada</span></div>${svgMapa(r)}</section>`}
    <section class="sec"><div class="sec-t"><span class="nn">${umDia ? '02' : '03'}</span><h2>Dia a dia</h2></div>
      <table><thead><tr><th>Dia</th><th>Progresso da meta</th><th style="text-align:right">Reels</th><th style="text-align:right">Feed</th><th style="text-align:right">Excl.</th><th>Reels entre</th><th style="text-align:right">Fora de 08h–20h</th></tr></thead><tbody>${linhasDia}</tbody></table>
    </section>
    <section class="sec"><div class="sec-t"><span class="nn">${umDia ? '03' : '04'}</span><h2>Posts no feed</h2><span class="sub">${feed.length} no período</span></div>${tabelaPubs(feed, false)}</section>
    <section class="sec"><div class="sec-t"><span class="nn">${umDia ? '04' : '05'}</span><h2>Excluídas ou arquivadas</h2><span class="sub">${exc.length} no período</span></div>${tabelaPubs(exc, true)}</section>
    <section class="sec"><div class="sec-t"><span class="nn">${umDia ? '05' : '06'}</span><h2>Reels publicados</h2><span class="sub">clique no horário para abrir</span></div>${reelsPorDia ? `<div class="dgrid">${reelsPorDia}</div>` : '<p class="vazio">Nenhum reel no período.</p>'}</section>
    <footer class="nota"><span class="m">${A.logoPreta ? `<img src="${A.logoPreta}" alt="Saint Germain" style="width:160px;height:auto;display:block">` : 'Saint Germain'}</span><span>Gerado em ${esc(r.geradoEm)} a partir das leituras automáticas do perfil. Horários de Brasília. Para salvar em PDF: Imprimir → Salvar como PDF.</span></footer>
  </main>
</div></body></html>`;
  }

  dash.draw('exp-resumo', (el) => {
    const r = montar(periodoSel());
    el.textContent = r ? `${nomePeriodo(r)} · ${r.totReels} reels, ${SG.estatico() ? '' : r.totFeed + ' posts no feed, '}${r.totExc} excluída(s)` : '—';
  });

  const mostrar = (qual) => document.querySelectorAll('#exportar [data-msg]').forEach((p) => { p.hidden = p.dataset.msg !== qual; });

  document.querySelectorAll('#exp-periodo').forEach((s) => s.addEventListener('change', () => { mostrar(null); dash.draw('exp-resumo'); }));

  let downloads;
  Promise.resolve({ save: ({ filename, data }) => SG.baixar(filename, data, filename.endsWith('html') ? 'text/html' : 'text/plain;charset=utf-8') }).then((d) => {
    downloads = d;
    if (!d) { document.querySelectorAll('#exportar .btn').forEach((b) => { b.disabled = true; }); mostrar('off'); }
  });

  document.querySelectorAll('#exportar [data-exp]').forEach((btn) => btn.addEventListener('click', async () => {
    if (!downloads) { mostrar('off'); return; }
    const r = montar(periodoSel());
    if (!r) { mostrar('vazio'); return; }
    const tipo = btn.dataset.exp;
    const data = tipo === 'html' ? gerarHTML(r) : tipo === 'csv' ? gerarCSV(r) : SG.estatico() ? SG.troca(gerarTXT(r)) : gerarTXT(r);
    btn.disabled = true;
    try {
      await downloads.save({ filename: arq(r, tipo), data });
      mostrar('ok');
    } catch (e) {
      const c = e && e.code;
      if (c === 'declined') mostrar('declined');
      else if (c === 'unavailable' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed') mostrar('off');
      else mostrar('erro');
    } finally { btn.disabled = false; }
  }));
})();
