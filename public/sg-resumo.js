// ---------- Resumo do mês: seguidores, tráfego e engajamento ----------
(() => {
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const MIN = '2026-01';      // primeiro mês com reels no histórico do ano
  const MIN_SEG = '2026-12';  // seguidores, feed, engajamento e Insights só existem daqui em diante
  // Período escolhido no seletor: 'AAAA-MM' (um mês) ou 'AAAA' (o ano todo). Sem escolha, o mês corrente.
  const periodo = () => { const p = String((dash.params() || {}).rm_mes || ''); const h = hojeBR(); return (/^\d{4}-\d{2}$/.test(p) && p >= MIN && p <= h.slice(0, 7)) || (/^\d{4}$/.test(p) && p >= MIN.slice(0, 4) && p <= h.slice(0, 4)) ? p : h.slice(0, 7); };
  const noPer = (per, d) => String(d || '').slice(0, per.length) === per;
  // Só meses de dezembro de 2026 em diante têm seguidores, feed, engajamento e Insights.
  const completo = (per) => per.length === 7 && per >= MIN_SEG;
  // Reels do período: publicacoes (com status) e, para os que ela não tem, o histórico do ano lido em 16/12.
  const reelsDe = (publicacoes, historico) => {
    const vistos = new Set(publicacoes.map((p) => String(p.codigo)));
    return publicacoes.filter((p) => p.tipo === 'reel' && p.status === 'ativa')
      .concat((historico || []).filter((h) => !vistos.has(String(h.codigo))).map((h) => ({ codigo: h.codigo, data: h.data, tipo: 'reel', status: 'ativa' })));
  };
  const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? null : Number(v));

  // Última leitura de cada reel em metricas: views da coleta mais recente; curtidas e comentários da leitura mais recente que os tem.
  const ultimas = (metricas, historico) => {
    const m = {};
    const todas = (historico || []).map((h) => ({ coleta_em: h.lido_em, codigo: h.codigo, views: h.views, likes: '', comentarios: '' })).concat(metricas);
    for (const r of todas) {
      const c = String(r.codigo), t = String(r.coleta_em);
      const o = (m[c] = m[c] || { views: null, tv: '', likes: null, coment: null, tl: '' });
      const v = num(r.views), l = num(r.likes), k = num(r.comentarios);
      if (v != null && t >= o.tv) { o.views = v; o.tv = t; }
      if (l != null && t >= o.tl) { o.likes = l; o.coment = k == null ? 0 : k; o.tl = t; }
    }
    return m;
  };

  dash.calc('resumo_mes', {
    title: 'Resumo do período',
    description: 'Mês ou ano escolhido no seletor (de janeiro de 2026 em diante; sem escolha, o mês corrente, no fuso de Brasília). Seguidores, posts de feed e engajamento só são calculados para meses de dezembro de 2026 em diante, porque não foram lidos antes. Seguidores: última leitura do período e saldo contra a primeira leitura do período (a leitura de seguidores começou em 17/12). Tráfego orgânico: reels publicados no período (publicações registradas nas coletas e, antes delas, o histórico do ano lido em 16/12) e a soma das visualizações de cada um na coleta mais recente (ou, para reels que as coletas de hora em hora não leram, na leitura do histórico de 16/12). Engajamento: curtidas e comentários de cada reel do mês na leitura mais recente que os trouxe (as coletas leem isso nas primeiras 48 h do reel), e a taxa = curtidas + comentários ÷ visualizações desses mesmos reels.',
    inputs: ['publicacoes', 'metricas', 'historico_ano', 'seg_leituras'],
    fn: (publicacoes, metricas, historico, leituras) => {
      const hoje = hojeBR(), mes = periodo();
      const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
      const reels = reelsDe(publicacoes, historico).filter((p) => noPer(mes, p.data));
      const feed = publicacoes.filter((p) => p.tipo === 'feed' && p.status === 'ativa' && noPer(mes, p.data));
      const u = ultimas(metricas, historico);
      let views = 0, comViews = 0, likes = 0, coment = 0, comEng = 0, viewsEng = 0, melhor = null;
      for (const p of reels) {
        const o = u[p.codigo];
        if (!o) continue;
        if (o.views != null) {
          views += o.views; comViews++;
          if (!melhor || o.views > melhor.views) melhor = { codigo: p.codigo, views: o.views, data: p.data };
        }
        if (o.likes != null) { likes += o.likes; coment += o.coment; comEng++; if (o.views != null) viewsEng += o.views; }
      }
      const lm = completo(mes) ? leituras.filter((l) => noPer(mes, l.data)) : [];
      const pri = lm[0] || null, ult = lm[lm.length - 1] || null;
      const eng = likes + coment;
      return [{
        mes, mes_nome: mes.length === 4 ? mes + ', o ano todo' : MESES[Number(mes.slice(5)) - 1] + ' de ' + mes.slice(0, 4),
        seg_atual: ult ? ult.seguidores : null,
        seg_saldo: pri && ult && pri !== ult ? ult.seguidores - pri.seguidores : null,
        seg_desde: pri ? br(pri.data) : null,
        seg_quando: ult ? (ult.data === hoje ? 'hoje' : br(ult.data)) + ', ' + ult.hora : null,
        reels_mes: reels.length,
        feed_mes: feed.length,
        views_mes: comViews ? views : null,
        views_media: comViews ? Math.round(views / comViews) : null,
        reels_com_views: comViews,
        melhor_codigo: melhor ? melhor.codigo : null,
        melhor_views: melhor ? melhor.views : null,
        melhor_data: melhor ? br(melhor.data) : null,
        curtidas_mes: comEng ? likes : null,
        comentarios_mes: comEng ? coment : null,
        engajamento_mes: comEng ? eng : null,
        engajamento_media: comEng ? Math.round(eng / comEng) : null,
        engajamento_taxa: viewsEng ? Math.round((eng / viewsEng) * 10000) / 100 : null,
        reels_com_engajamento: comEng,
      }];
    },
  });

  dash.calc('resumo_mes_dias', {
    title: 'Reels do período por data',
    description: 'Para cada dia do mês escolhido até hoje (ou cada mês, no ano todo): reels publicados e a soma das visualizações deles na coleta mais recente (ou na leitura do histórico de 16/12, para reels que as coletas não leram).',
    inputs: ['publicacoes', 'metricas', 'historico_ano'],
    fn: (publicacoes, metricas, historico) => {
      const hoje = hojeBR(), per = periodo();
      const u = ultimas(metricas, historico);
      const g = {};
      if (per.length === 4) {
        const ate = hoje.slice(0, 4) === per ? Number(hoje.slice(5, 7)) : 12;
        for (let m = 1; m <= ate; m++) { const k = per + '-' + String(m).padStart(2, '0'); g[k] = { data: k, rotulo: MESES[m - 1].slice(0, 3), nome: MESES[m - 1], reels: 0, views: 0, atual: k === hoje.slice(0, 7) }; }
      } else {
        const fim = per === hoje.slice(0, 7) ? Number(hoje.slice(8)) : new Date(Date.UTC(Number(per.slice(0, 4)), Number(per.slice(5)), 0)).getUTCDate();
        for (let d = 1; d <= fim; d++) { const k = per + '-' + String(d).padStart(2, '0'); g[k] = { data: k, rotulo: String(d), nome: String(d).padStart(2, '0') + '/' + per.slice(5), reels: 0, views: 0, atual: k === hoje }; }
      }
      for (const p of reelsDe(publicacoes, historico)) {
        const k = per.length === 4 ? String(p.data).slice(0, 7) : String(p.data);
        if (!g[k]) continue;
        g[k].reels++;
        const o = u[p.codigo];
        if (o && o.views != null) g[k].views += o.views;
      }
      return Object.values(g);
    },
  });

  dash.calc('resumo_ano_meses', {
    title: 'Mês a mês',
    description: 'Para cada mês do ano do período escolhido, até hoje, e na última linha o ano todo: reels no ar publicados no mês; média de reels por dia nos dias completos (sem hoje; no primeiro ano, a partir do primeiro reel do histórico); soma e média de visualizações desses reels, na leitura mais recente de cada um (coletas ou histórico lido em 16/12). As visualizações são as acumuladas pelos reels publicados no mês, não as que aconteceram no mês.',
    inputs: ['publicacoes', 'metricas', 'historico_ano'],
    fn: (publicacoes, metricas, historico) => {
      const hoje = hojeBR(), ano = periodo().slice(0, 4);
      const u = ultimas(metricas, historico);
      const todos = reelsDe(publicacoes, historico);
      const inicio = todos.reduce((a, p) => (String(p.data) < a ? String(p.data) : a), hoje);
      const ate = hoje.slice(0, 4) === ano ? Number(hoje.slice(5, 7)) : 12;
      const out = [], tot = { reels: 0, antes: 0, dias: 0, views: 0, com: 0 };
      for (let m = ate; m >= 1; m--) {
        const mes = ano + '-' + String(m).padStart(2, '0');
        const rs = todos.filter((p) => noPer(mes, p.data));
        let views = 0, com = 0;
        for (const p of rs) {
          const v = u[p.codigo] ? u[p.codigo].views : null;
          if (v == null) continue;
          views += v; com++;
        }
        let dias = 0;
        const fim = new Date(Date.UTC(Number(ano), m, 0)).getUTCDate();
        for (let d = 1; d <= fim; d++) { const k = mes + '-' + String(d).padStart(2, '0'); if (k >= inicio && k < hoje) dias++; }
        const antes = rs.filter((p) => String(p.data) < hoje).length;
        tot.reels += rs.length; tot.antes += antes; tot.dias += dias; tot.views += views; tot.com += com;
        out.push({
          mes, nome: MESES[m - 1], reels: rs.length,
          reels_dia: dias ? Math.round((antes / dias) * 10) / 10 : null,
          views: com ? views : null, views_media: com ? Math.round(views / com) : null,
        });
      }
      out.push({
        mes: ano, nome: 'total de ' + ano, reels: tot.reels,
        reels_dia: tot.dias ? Math.round((tot.antes / tot.dias) * 10) / 10 : null,
        views: tot.com ? tot.views : null, views_media: tot.com ? Math.round(tot.views / tot.com) : null,
      });
      return out;
    },
  });

  // Instagram Insights (Windsor.ai): números diários da conta; só os últimos 30 dias, sem o dia de hoje.
  dash.calc('resumo_ig', {
    title: 'Instagram Insights no período',
    description: 'Dias do mês escolhido que o Instagram Insights (via Windsor.ai) devolve, que são só os últimos 30 dias completos; vazio para o ano todo e para meses antes de dezembro de 2026, que ele não cobre inteiros. Novos seguidores = soma de "novos seguidores" por dia; deixaram de seguir = "seguiram e deixaram de seguir" menos os novos; saldo = novos menos os que deixaram, só em dias com os dois números. Visualizações, curtidas, comentários, compartilhamentos, salvamentos e interações somados por dia; alcance é a média diária (não se soma); taxa = interações ÷ visualizações.',
    inputs: ['ig_insights'],
    fn: (rows) => {
      const per = periodo();
      if (!completo(per)) return [];
      const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
      const r = rows.map((x) => ({ ...x, date: String(x.date) })).filter((x) => noPer(per, x.date)).sort((a, b) => a.date.localeCompare(b.date));
      if (!r.length) return [];
      const soma = (k) => r.reduce((s, x) => s + (num(x[k]) || 0), 0);
      const seg = r.filter((x) => (num(x.follower_count_1d) || 0) > 0 && num(x.follows_and_unfollows) != null);
      const novos = seg.reduce((s, x) => s + num(x.follower_count_1d), 0);
      const saidas = seg.reduce((s, x) => s + (num(x.follows_and_unfollows) - num(x.follower_count_1d)), 0);
      const views = soma('views'), inter = soma('total_interactions');
      const alc = r.map((x) => num(x.reach)).filter((v) => v != null);
      return [{
        de: br(r[0].date), ate: br(r[r.length - 1].date), dias: r.length,
        seg_de: seg.length ? br(seg[0].date) : null, seg_ate: seg.length ? br(seg[seg.length - 1].date) : null,
        novos: seg.length ? novos : null, saidas: seg.length ? saidas : null, saldo: seg.length ? novos - saidas : null,
        views, curtidas: soma('likes'), comentarios: soma('comments'), compartilhamentos: soma('shares'), salvamentos: soma('saves'),
        interacoes: inter, taxa: views ? Math.round((inter / views) * 10000) / 100 : null,
        alcance_medio: alc.length ? Math.round(alc.reduce((s, v) => s + v, 0) / alc.length) : null,
      }];
    },
  });

  const ig = () => { const d = dash.data('resumo_ig'); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const tig = (name, f) => dash.draw(name, (el) => { const r = ig(); const v = r ? f(r) : null; el.textContent = v == null || v === '' ? '—' : v; });
  const pct = (v) => (v == null ? null : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%');
  tig('ig-de', (r) => r.de); tig('ig-ate', (r) => r.ate);
  tig('ig-seg-de', (r) => r.seg_de); tig('ig-seg-ate', (r) => r.seg_ate);
  tig('ig-novos', (r) => (r.novos == null ? null : Number(r.novos).toLocaleString('pt-BR')));
  tig('ig-saidas', (r) => (r.saidas == null ? null : Number(r.saidas).toLocaleString('pt-BR')));
  tig('ig-views', (r) => Number(r.views).toLocaleString('pt-BR'));
  tig('ig-alcance', (r) => (r.alcance_medio == null ? null : Number(r.alcance_medio).toLocaleString('pt-BR')));
  tig('ig-inter', (r) => Number(r.interacoes).toLocaleString('pt-BR'));
  tig('ig-curtidas', (r) => Number(r.curtidas).toLocaleString('pt-BR'));
  tig('ig-coment', (r) => Number(r.comentarios).toLocaleString('pt-BR'));
  tig('ig-shares', (r) => Number(r.compartilhamentos).toLocaleString('pt-BR'));
  tig('ig-saves', (r) => Number(r.salvamentos).toLocaleString('pt-BR'));
  tig('ig-taxa', (r) => pct(r.taxa));
  dash.draw('ig-saldo', (el) => {
    const r = ig(), v = r ? r.saldo : null;
    el.textContent = v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR');
    el.classList.toggle('up', v != null && v > 0); el.classList.toggle('down', v != null && v < 0);
  });

  const um = () => { const d = dash.data('resumo_mes'); return d.status === 'ok' && d.data && d.data[0] ? d.data[0] : null; };
  const n0 = (v) => (v == null ? null : Number(v).toLocaleString('pt-BR'));
  const sn = (v) => (v == null ? null : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toLocaleString('pt-BR'));
  const txt = (name, f) => dash.draw(name, (el) => { const r = um(); const v = r ? f(r) : null; el.textContent = v == null || v === '' ? '—' : v; });

  txt('rm-mes', (r) => r.mes_nome);
  txt('rm-seg', (r) => n0(r.seg_atual));
  txt('rm-seg-quando', (r) => r.seg_quando);
  txt('rm-seg-desde', (r) => r.seg_desde);
  txt('rm-reels', (r) => n0(r.reels_mes));
  txt('rm-feed', (r) => n0(r.feed_mes));
  txt('rm-views', (r) => n0(r.views_mes));
  txt('rm-views-media', (r) => n0(r.views_media));
  txt('rm-melhor-views', (r) => n0(r.melhor_views));
  txt('rm-melhor-data', (r) => r.melhor_data);
  txt('rm-eng', (r) => n0(r.engajamento_mes));
  txt('rm-curtidas', (r) => n0(r.curtidas_mes));
  txt('rm-coment', (r) => n0(r.comentarios_mes));
  txt('rm-eng-media', (r) => n0(r.engajamento_media));
  txt('rm-eng-taxa', (r) => (r.engajamento_taxa == null ? null : r.engajamento_taxa.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'));
  txt('rm-eng-n', (r) => n0(r.reels_com_engajamento));
  dash.draw('rm-saldo', (el) => {
    const r = um(), v = r ? r.seg_saldo : null;
    el.textContent = v == null ? '—' : sn(v);
    el.classList.toggle('up', v != null && v > 0); el.classList.toggle('down', v != null && v < 0);
  });
  dash.draw('rm-melhor-link', (el) => {
    const r = um();
    el.replaceChildren();
    if (!r || !r.melhor_codigo) { el.textContent = '—'; return; }
    const a = document.createElement('a');
    a.href = 'https://www.instagram.com/' + (SG.estatico() ? 'p/' : 'saintgermain/reel/') + encodeURIComponent(r.melhor_codigo) + '/';
    a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'ver o reel';
    el.append(a);
  });

  // Conta no geral: exportação do Meta Business Suite, um total por mês.
  const somaGeral = (rs) => {
    const s = (k) => (rs.some((r) => num(r[k]) != null) ? rs.reduce((a, r) => a + (num(r[k]) || 0), 0) : null);
    const dias = s('dias'), views = s('views');
    return {
      views, alcance_dia: dias ? Math.round(s('alcance_soma') / dias) : null, interacoes: s('interacoes'),
      taxa: views ? Math.round((s('interacoes') / views) * 10000) / 100 : null,
      novos_seguidores: s('novos_seguidores'), visitas: s('visitas'), cliques: s('cliques'),
      publicacoes: s('reels') + s('feed'), stories: s('stories'),
      curtidas: s('curtidas'), comentarios: s('comentarios'), compartilhamentos: s('compartilhamentos'), salvamentos: s('salvamentos'),
    };
  };
  dash.calc('resumo_geral', {
    title: 'Conta no geral, no período',
    description: 'Totais da conta no mês ou no ano escolhido, da exportação do Meta Business Suite. Visualizações, interações, novos seguidores, visitas e cliques são somas dos dias; alcance é a média diária, porque a mesma pessoa conta em vários dias. Taxa = interações ÷ visualizações. Curtidas, comentários, compartilhamentos e salvamentos são o acumulado dos reels e posts publicados no período.',
    inputs: ['geral_meses'],
    fn: (geral_meses) => {
      const rs = geral_meses.filter((r) => noPer(periodo(), r.mes));
      if (!rs.length) return [];
      const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
      return [{ de: '01/' + String(rs[0].mes).slice(5), ate: br(String(rs[rs.length - 1].ate)), ...somaGeral(rs) }];
    },
  });
  dash.calc('geral_tabela', {
    title: 'Conta no geral, mês a mês',
    description: 'Os mesmos totais para cada mês do ano escolhido e, na última linha, para o ano. Alcance é a média diária.',
    inputs: ['geral_meses'],
    fn: (geral_meses) => {
      const ano = periodo().slice(0, 4), rs = geral_meses.filter((r) => noPer(ano, r.mes));
      if (!rs.length) return [];
      return rs.slice().reverse().map((r) => ({ mes: String(r.mes), nome: MESES[Number(String(r.mes).slice(5)) - 1], ...somaGeral([r]) }))
        .concat([{ mes: ano, nome: 'total de ' + ano, ...somaGeral(rs) }]);
    },
  });
  const ger = (name, f) => dash.draw(name, (el) => { const d = dash.data('resumo_geral'), r = d.status === 'ok' && d.data ? d.data[0] : null, v = r ? f(r) : null; el.textContent = v == null ? '—' : v; });
  ger('ge-visitas-ate', () => { const u = dash.data('geral_meses').data.map((r) => r.visitas_ate).filter(Boolean).pop(); return u ? u.split('-').reverse().join('/') : null; });
  ger('ge-de', (r) => r.de); ger('ge-ate', (r) => r.ate); ger('ge-taxa', (r) => pct(r.taxa));
  [['views', 'views'], ['alcance', 'alcance_dia'], ['inter', 'interacoes'], ['novos', 'novos_seguidores'], ['visitas', 'visitas'], ['cliques', 'cliques'], ['pub', 'publicacoes'], ['stories', 'stories'], ['curtidas', 'curtidas'], ['coment', 'comentarios'], ['shares', 'compartilhamentos'], ['saves', 'salvamentos']]
    .forEach(([k, c]) => ger('ge-' + k, (r) => n0(r[c])));

  const botaoMes = (r) => {
    const b = document.createElement('button'), atual = hojeBR().slice(0, 7);
    b.type = 'button'; b.className = 'rm-mes-btn'; b.textContent = r.nome[0].toUpperCase() + r.nome.slice(1);
    b.setAttribute('aria-pressed', String(periodo() === r.mes));
    b.addEventListener('click', () => dash.setParams({ rm_mes: r.mes === atual ? null : r.mes }));
    return b;
  };
  dash.draw('t-ge-meses', (tb) => {
    const d = dash.data('geral_tabela');
    tb.replaceChildren();
    if (d.status !== 'ok' || !d.data) { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 7; td.textContent = d.status === 'error' ? 'Não foi possível carregar.' : '—'; tr.append(td); tb.append(tr); return; }
    for (const r of d.data) {
      const tr = document.createElement('tr'); tr.dataset.key = r.mes; if (r.mes.length === 4) tr.className = 'rm-total';
      [botaoMes(r), n0(r.views), n0(r.alcance_dia), n0(r.interacoes), n0(r.novos_seguidores), n0(r.visitas), n0(r.cliques)]
        .forEach((v) => { const td = document.createElement('td'); td.append(v == null ? '—' : v); tr.append(td); });
      tb.append(tr);
    }
  });

  // Partes que dependem do período: 'com'/'sem' = leituras que começaram em dezembro de 2026; 'geral' = há exportação do Business Suite; 'vivo' = só o Insights ao vivo.
  dash.onData(() => {
    const ok = completo(periodo()), g = dash.data('geral_meses');
    const geral = g.status === 'ok' && (g.data || []).some((r) => noPer(periodo(), r.mes));
    const ver = { com: ok, sem: !ok, geral, vivo: false };
    document.querySelectorAll('.sg [data-rm-se]').forEach((e) => { e.hidden = !ver[e.dataset.rmSe]; });
  });

  dash.draw('t-rm-meses', (tb) => {
    const d = dash.data('resumo_ano_meses');
    tb.replaceChildren();
    const linha = (t) => { const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.textContent = t; tr.append(td); tb.append(tr); };
    if (d.status !== 'ok' || !d.data) { linha(d.status === 'error' ? 'Não foi possível carregar.' : '—'); return; }
    const per = periodo(), atual = hojeBR().slice(0, 7);
    for (const r of d.data) {
      const tr = document.createElement('tr'); tr.dataset.key = r.mes; if (r.mes.length === 4) tr.className = 'rm-total';
      const cel = (n) => { const td = document.createElement('td'); td.append(n == null ? '—' : n); tr.append(td); };
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'rm-mes-btn'; b.textContent = r.nome[0].toUpperCase() + r.nome.slice(1);
      b.setAttribute('aria-pressed', String(per === r.mes));
      b.addEventListener('click', () => dash.setParams({ rm_mes: r.mes === atual ? null : r.mes }));
      cel(b); cel(n0(r.reels)); cel(r.reels_dia == null ? null : r.reels_dia.toLocaleString('pt-BR')); cel(n0(r.views)); cel(n0(r.views_media));
      tb.append(tr);
    }
  });

  // De janeiro de 2026 até o mês atual, e cada ano inteiro.
  dash.draw('rm-mes-sel', (sel) => {
    const hoje = hojeBR(), atual = hoje.slice(0, 7), ops = [];
    for (let y = Number(MIN.slice(0, 4)), m = Number(MIN.slice(5)); (y + '-' + String(m).padStart(2, '0')) <= atual; m === 12 ? (y++, m = 1) : m++) {
      const k = y + '-' + String(m).padStart(2, '0');
      ops.unshift(new Option(MESES[m - 1][0].toUpperCase() + MESES[m - 1].slice(1) + ' de ' + y, k));
      if (m === 12 || k === atual) ops.unshift(new Option(y + ', o ano todo', String(y)));
    }
    sel.replaceChildren(...ops);
    sel.value = periodo();
    sel.onchange = () => dash.setParams({ rm_mes: sel.value === atual ? null : sel.value });
  });

  dash.draw('c-rm-dias', (el) => {
    const d = dash.data('resumo_mes_dias');
    if (d.status !== 'ok') { el.textContent = d.status === 'error' ? 'Não foi possível carregar.' : '—'; return; }
    const rows = d.data;
    el.replaceChildren();
    const W = el.clientWidth || 340, H = 220, m = { t: 12, r: 8, b: 24, l: 48 };
    const x = d3.scaleBand().domain(rows.map((r) => r.data)).range([m.l, W - m.r]).padding(0.25);
    const y = d3.scaleLinear().domain([0, d3.max(rows, (r) => r.views) || 1]).nice().range([H - m.b, m.t]);
    const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).attr('height', H).attr('role', 'img').attr('aria-label', 'Visualizações dos reels do período por data de publicação');
    const fmtK = (v) => (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil' : String(v));
    svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickFormat(fmtK).tickSize(0)).call((g) => g.select('.domain').remove());
    const passo = Math.max(1, Math.ceil(rows.length / Math.max(1, Math.floor((W - m.l) / 34))));
    svg.append('g').attr('transform', `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(rows.filter((_, i) => i % passo === 0).map((r) => r.data)).tickFormat((v) => { const r = rows.find((o) => o.data === v); return r ? r.rotulo : v; }).tickSize(0)).call((g) => g.select('.domain').remove());
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; el.append(tip);
    svg.append('g').selectAll('rect').data(rows).join('rect')
      .attr('x', (r) => x(r.data)).attr('width', x.bandwidth())
      .attr('y', (r) => y(r.views)).attr('height', (r) => Math.max(0, y(0) - y(r.views)))
      .attr('rx', 2).attr('fill', (r) => (r.atual ? 'var(--sg-suave, #ccc)' : (dash.colors && dash.colors[0]) || 'currentColor'))
      .on('mousemove', (ev, r) => {
        const [px, py] = d3.pointer(ev, el);
        tip.replaceChildren();
        const b = document.createElement('b'); b.textContent = r.nome;
        tip.append(b, document.createTextNode(` · ${r.reels.toLocaleString('pt-BR')} ${dash.universoDe(el) === 'feed' ? 'estáticos' : 'reels'} · ${r.views.toLocaleString('pt-BR')} visualizações`));
        tip.hidden = false;
        const w = tip.offsetWidth || 160;
        tip.style.left = Math.max(0, Math.min(px + 10, (el.clientWidth || W) - w)) + 'px';
        tip.style.top = Math.max(0, py - 34) + 'px';
      })
      .on('mouseleave', () => { tip.hidden = true; });
  });
})();
