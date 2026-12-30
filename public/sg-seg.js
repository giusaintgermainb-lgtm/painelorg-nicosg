// ---------- Seguidores: ganho ou perda ----------
dash.calc('seg_leituras', {
  title: 'Seguidores a cada coleta',
  description: 'Total de seguidores lido no perfil público em cada coleta que conseguiu ler esse número, da mais antiga à mais recente.',
  inputs: ['coletas'],
  fn: (coletas) => coletas
    .filter((c) => c.seguidores !== '' && c.seguidores != null && !isNaN(Number(c.seguidores)))
    .map((c) => ({ coleta_em: String(c.coleta_em), data: String(c.data), hora: String(c.hora), seguidores: Number(c.seguidores) }))
    .sort((a, b) => a.coleta_em.localeCompare(b.coleta_em)),
});

dash.calc('seg_dias', {
  title: 'Ganho ou perda de seguidores por dia',
  description: 'Para cada dia com coleta: seguidores na última leitura do dia e a diferença para a última leitura do dia com coleta anterior. Quando há dias sem coleta no meio, a diferença soma esses dias. É o saldo (quem entrou menos quem saiu), porque o perfil público mostra só o total.',
  inputs: ['seg_leituras'],
  fn: (leituras) => {
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const g = {};
    for (const l of leituras) (g[l.data] = g[l.data] || []).push(l);
    const dias = Object.keys(g).sort();
    return dias.map((d, i) => {
      const a = g[d], ini = a[0].seguidores, fim = a[a.length - 1].seguidores;
      const ant = i ? g[dias[i - 1]] : null;
      const gap = ant ? Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(dias[i - 1] + 'T12:00:00Z')) / 86400000) : null;
      return {
        data: d, seguidores: fim, leituras: a.length, ultima_hora: a[a.length - 1].hora,
        variacao: ant ? fim - ant[ant.length - 1].seguidores : null,
        no_dia: fim - ini, dias_somados: gap, hoje: d === hoje,
      };
    });
  },
});

dash.calc('seg_kpis', {
  title: 'Resumo dos seguidores',
  description: 'Seguidores na coleta mais recente; saldo de hoje (contra a última leitura de ontem ou, se ontem não teve coleta, contra a primeira de hoje); saldo dos últimos 7 dias (contra a leitura mais recente de 7 ou mais dias atrás, ou a primeira, se não houver); saldo desde a primeira leitura e a média por dia; o dia de maior ganho e quantos dias fecharam em queda.',
  inputs: ['seg_leituras', 'seg_dias'],
  fn: (leituras, dias) => {
    if (!leituras.length) return [];
    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const ult = leituras[leituras.length - 1], pri = leituras[0];
    const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
    const antes = leituras.filter((l) => l.data < ult.data);
    const ontem = new Date(Date.parse(ult.data + 'T12:00:00Z') - 86400000).toISOString().slice(0, 10);
    const ultAntes = antes.length ? antes[antes.length - 1] : null;
    const refHoje = ultAntes && ultAntes.data === ontem ? ultAntes : leituras.find((l) => l.data === ult.data);
    const lim = new Date(Date.parse(ult.data + 'T12:00:00Z') - 7 * 86400000).toISOString().slice(0, 10);
    const velhas = leituras.filter((l) => l.data <= lim);
    const ref7 = velhas.length ? velhas[velhas.length - 1] : pri;
    const nd = Math.max(1, Math.round((Date.parse(ult.data + 'T12:00:00Z') - Date.parse(pri.data + 'T12:00:00Z')) / 86400000));
    const comVar = dias.filter((d) => d.variacao != null && !d.hoje);
    const melhor = comVar.slice().sort((a, b) => b.variacao - a.variacao)[0] || null;
    return [{
      atual: ult.seguidores, atual_quando: (ult.data === hoje ? 'hoje' : br(ult.data)) + ', ' + ult.hora,
      hoje: ult.data === hoje && refHoje ? ult.seguidores - refHoje.seguidores : null,
      hoje_ref: refHoje ? (refHoje.data === ult.data ? 'a primeira leitura de hoje, ' : 'o fim de ontem, ') + refHoje.hora : '—',
      sete: ult === ref7 ? null : ult.seguidores - ref7.seguidores, sete_desde: br(ref7.data),
      total: ult === pri ? null : ult.seguidores - pri.seguidores, desde: br(pri.data),
      media_dia: ult === pri ? null : Math.round((ult.seguidores - pri.seguidores) / nd),
      melhor_dia: melhor ? br(melhor.data) : null, melhor_var: melhor ? melhor.variacao : null,
      dias_queda: comVar.filter((d) => d.variacao < 0).length, dias_medidos: comVar.length,
    }];
  },
});

(() => {
  const um = (id) => { const d = dash.data(id); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const lin = (id) => { const d = dash.data(id); return d.status === 'ok' && Array.isArray(d.data) ? d.data : null; };
  const n0 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR'));
  const sn = (v) => (v == null ? null : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR'));
  const curto = (v) => (v >= 1e6 ? (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 3 }) + ' mi' : n0(v));
  const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
  const txt = (name, f) => dash.draw(name, (el) => { const r = um('seg_kpis'); const v = r ? f(r) : null; el.textContent = v == null || v === '' ? '—' : v; });
  const delta = (name, campo) => dash.draw(name, (el) => {
    const r = um('seg_kpis'), v = r ? r[campo] : null;
    el.textContent = v == null ? '—' : sn(v);
    el.classList.toggle('up', v != null && v > 0); el.classList.toggle('down', v != null && v < 0);
  });

  txt('s-atual', (r) => n0(r.atual));
  txt('s-quando', (r) => r.atual_quando);
  txt('s-hoje-ref', (r) => r.hoje_ref);
  txt('s-sete-desde', (r) => r.sete_desde);
  txt('s-desde', (r) => r.desde);
  txt('s-media', (r) => sn(r.media_dia));
  txt('s-melhor', (r) => r.melhor_dia);
  txt('s-melhor-var', (r) => sn(r.melhor_var));
  txt('s-queda', (r) => n0(r.dias_queda));
  txt('s-medidos', (r) => n0(r.dias_medidos));
  delta('s-hoje', 'hoje'); delta('s-sete', 'sete'); delta('s-total', 'total');

  dash.draw('c-seg-linha', (el) => {
    const rows = lin('seg_leituras');
    if (!rows) { el.textContent = dash.data('seg_leituras').status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    el.replaceChildren();
    if (rows.length < 2) { el.textContent = 'Ainda não há leituras suficientes.'; return; }
    const pts = rows.map((r) => ({ ...r, t: new Date(r.coleta_em) }));
    const W = el.clientWidth || 340, Hh = 220, m = { t: 16, r: 12, b: 24, l: 70 };
    const x = d3.scaleTime().domain(d3.extent(pts, (d) => d.t)).range([m.l, W - m.r]);
    const [lo, hi] = d3.extent(pts, (d) => d.seguidores), folga = Math.max(50, (hi - lo) * 0.12);
    const y = d3.scaleLinear().domain([lo - folga, hi + folga]).nice().range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img')
      .attr('aria-label', `Seguidores a cada coleta, de ${n0(pts[0].seguidores)} em ${br(pts[0].data)} a ${n0(pts[pts.length - 1].seguidores)} em ${br(pts[pts.length - 1].data)}`);
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => n0(d));
    const diasX = [...new Set(pts.map((p) => p.data))];
    const passo = Math.max(1, Math.ceil(diasX.length / Math.max(1, Math.floor((W - m.l) / 46))));
    svg.append('g').selectAll('text').data(diasX.filter((d, i) => i % passo === 0)).join('text')
      .attr('x', (d) => x(new Date(d + 'T12:00:00-03:00'))).attr('y', Hh - 6).attr('text-anchor', 'middle').text((d) => br(d));
    svg.append('path').datum(pts).attr('d', d3.line().x((d) => x(d.t)).y((d) => y(d.seguidores)))
      .style('fill', 'none').style('stroke', 'var(--sg-c1)').style('stroke-width', 2);
    svg.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (d) => x(d.t)).attr('cy', (d) => y(d.seguidores)).attr('r', 2.5).style('fill', 'var(--sg-c1)');
    const foco = svg.append('circle').attr('r', 5).style('fill', 'none').style('stroke', 'var(--color-fg)').style('display', 'none');
    const tip = SG.tip(el), bis = d3.bisector((d) => d.t).center;
    svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', Hh - m.t - m.b).style('fill', 'transparent')
      .on('pointermove', (ev) => {
        const d = pts[bis(pts, x.invert(d3.pointer(ev)[0]))], i = pts.indexOf(d), ant = i ? pts[i - 1] : null;
        foco.style('display', null).attr('cx', x(d.t)).attr('cy', y(d.seguidores));
        SG.mostra(tip, el, ev, [['b', `${SG.semana(d.data)} ${br(d.data)} · ${d.hora}`], ['span', ` · ${n0(d.seguidores)} seguidores${ant ? ' (' + sn(d.seguidores - ant.seguidores) + ' desde a coleta anterior)' : ''}`]]);
      })
      .on('pointerleave', () => { tip.style('display', 'none'); foco.style('display', 'none'); });
  });

  dash.draw('c-seg-dias', (el) => {
    const rows0 = lin('seg_dias');
    if (!rows0) { el.textContent = dash.data('seg_dias').status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    el.replaceChildren();
    const rows = rows0.filter((d) => d.variacao != null);
    if (!rows.length) { el.textContent = 'O saldo por dia aparece a partir do segundo dia com coleta.'; return; }
    const W = el.clientWidth || 340, Hh = 220, m = { t: 20, r: 8, b: 24, l: 52 };
    const x = d3.scaleBand().domain(rows.map((d) => d.data)).range([m.l, W - m.r]).padding(0.3);
    const ext = d3.extent(rows, (d) => d.variacao);
    const y = d3.scaleLinear().domain([Math.min(0, ext[0]) * 1.15, Math.max(0, ext[1]) * 1.15 || 1]).nice().range([Hh - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${Hh}`).attr('height', Hh).attr('role', 'img').attr('aria-label', 'Saldo de seguidores em cada dia com coleta');
    svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', m.l).attr('x2', W - m.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).style('stroke', (d) => (d === 0 ? 'var(--cds-chart-axis, var(--color-border-line))' : 'var(--cds-chart-grid)'));
    svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', m.l - 6).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').text((d) => sn(d) || '0');
    svg.append('g').selectAll('text').data(rows).join('text').attr('x', (d) => x(d.data) + x.bandwidth() / 2).attr('y', Hh - 6).attr('text-anchor', 'middle').text((d) => br(d.data));
    const bars = svg.append('g').selectAll('rect').data(rows).join('rect').attr('x', (d) => x(d.data)).attr('width', x.bandwidth()).attr('rx', 2)
      .attr('y', (d) => y(Math.max(0, d.variacao))).attr('height', (d) => Math.abs(y(d.variacao) - y(0)))
      .style('fill', (d) => (d.variacao >= 0 ? 'var(--sg-ok)' : 'var(--color-bad)')).style('opacity', (d) => (d.hoje ? 0.4 : 1));
    if (x.bandwidth() >= 22) svg.append('g').selectAll('text').data(rows).join('text').attr('class', 'lbl-forte').attr('text-anchor', 'middle')
      .attr('x', (d) => x(d.data) + x.bandwidth() / 2).attr('y', (d) => (d.variacao >= 0 ? y(d.variacao) - 4 : y(d.variacao) + 12)).text((d) => sn(d.variacao));
    const tip = SG.tip(el);
    bars.on('pointermove', (ev, d) => SG.mostra(tip, el, ev, [['b', `${SG.semana(d.data)} ${br(d.data)}${d.hoje ? ' (até ' + d.ultima_hora + ')' : ''}`], ['span', ` · ${sn(d.variacao)} seguidores${d.dias_somados > 1 ? ' (soma ' + d.dias_somados + ' dias; faltou coleta)' : ''} · fechou em ${n0(d.seguidores)}`]]))
      .on('pointerleave', () => tip.style('display', 'none'));
  });

  dash.draw('t-seg', (tb) => {
    const rows = lin('seg_dias');
    const linha = (txt) => { const tr = document.createElement('tr'); const td = document.createElement('td'); td.colSpan = 4; td.className = 'muted'; td.textContent = txt; tr.append(td); return tr; };
    if (!rows) { tb.replaceChildren(linha(dash.data('seg_dias').status === 'error' ? 'Não foi possível carregar.' : 'Carregando…')); return; }
    if (!rows.length) { tb.replaceChildren(linha('Ainda não há leituras de seguidores.')); return; }
    tb.replaceChildren(...rows.slice().reverse().map((d) => {
      const tr = document.createElement('tr'); tr.dataset.key = encodeURIComponent(d.data);
      const td = (t, cls) => { const c = document.createElement('td'); c.textContent = t; if (cls) c.className = cls; return c; };
      const v = d.variacao == null ? '—' : sn(d.variacao) + (d.dias_somados > 1 ? ` (${d.dias_somados} dias)` : '');
      tr.append(td(`${SG.semana(d.data)} ${br(d.data)}${d.hoje ? ' · até ' + d.ultima_hora : ''}`), td(n0(d.seguidores)),
        td(v, 'delta' + (d.variacao > 0 ? ' up' : d.variacao < 0 ? ' down' : '')), td(n0(d.leituras)));
      return tr;
    }));
  });
})();
