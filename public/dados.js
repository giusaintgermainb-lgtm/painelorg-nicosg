// Transforma a resposta do banco (/api/dados) nas tabelas que as telas usam.
window.SGDados = (() => {
  const fuso = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' });
  const local = (iso) => { const [d, h] = fuso.format(new Date(iso)).split(' '); return { data: d, hora: h.slice(0, 5), completo: `${d}T${h}-03:00` }; };
  const seguro = (iso) => (Number.isNaN(Date.parse(iso)) ? '' : local(iso).completo);
  const v = (x) => (x == null ? '' : x);
  const capa = (id) => '/api/capa?c=' + encodeURIComponent(id);

  // As mesmas regras usadas na classificação original das legendas
  function legenda(l) {
    const s = l.toLowerCase(), n = l.length, tags = l.match(/#[\p{L}\p{N}_]+/gu) || [];
    return {
      caracteres: n, hashtags: tags.join(' '), n_hashtags: tags.length,
      chamada: /manda|encaminha|comenta|conta aqui|qual seu favorito|\?/.test(s) ? 'Pede comentário ou envio' : /site|link na bio|corre pro/.test(s) ? 'Leva ao site' : 'Sem chamada',
      preco: /r\$|%\s*off|\boff\b|desconto|12\.12/.test(s) ? 'Com preço ou desconto' : 'Sem preço ou desconto',
      tamanho_legenda: n <= 60 ? 'Curta (até 60 caracteres)' : n <= 120 ? 'Média (61 a 120)' : 'Longa (mais de 120)',
    };
  }
  const faixa = (s) => (s == null ? '' : s <= 10 ? 'Até 10 s' : s <= 15 ? '11 a 15 s' : s <= 20 ? '16 a 20 s' : 'Mais de 20 s');

  function meses(dias, posts) {
    const g = {};
    for (const d of dias) {
      const m = g[d.data.slice(0, 7)] ??= { mes: d.data.slice(0, 7), dias: 0, alcance_soma: 0, reels: 0, feed: 0, stories: 0, visitas_ate: '' };
      if (d.visualizacoes == null) continue;
      m.dias += 1; m.ate = d.data; m.alcance_soma += d.alcance || 0;
      for (const [de, para] of [['visualizacoes', 'views'], ['interacoes', 'interacoes'], ['novos_seguidores', 'novos_seguidores'], ['visitas', 'visitas'], ['cliques', 'cliques']]) if (d[de] != null) m[para] = (m[para] || 0) + d[de];
      if (d.visitas != null) m.visitas_ate = d.data;
    }
    for (const p of posts) {
      const m = g[p.data.slice(0, 7)];
      if (!m) continue;
      m[p.tipo === 'reel' ? 'reels' : p.tipo === 'feed' ? 'feed' : 'stories'] += 1;
      if (p.tipo !== 'story') for (const k of ['curtidas', 'comentarios', 'compartilhamentos', 'salvamentos']) if (p[k] != null) m[k] = (m[k] || 0) + p[k];
    }
    return Object.values(g).filter((m) => m.dias).sort((a, b) => a.mes.localeCompare(b.mes));
  }

  // As tabelas de um conjunto de posts: "lista" é tudo o que aparece no arquivo, "principais" são os analisados
  const conjunto = (lista, principais) => ({
    publicacoes: lista.map((p) => ({ codigo: p.codigo, tipo: p.tipo, link: v(p.link), data: p.data, hora: p.hora, publicado_em: p.completo, status: p.excluida_em ? 'excluida' : 'ativa', excluida_em: v(p.excluida_em) })),
    historico_ano: principais.filter((p) => !p.excluida_em).map((p) => ({ codigo: p.codigo, data: p.data, hora: p.hora, link: v(p.link), views: v(p.visualizacoes), lido_em: p.atualizado_em })),
    metricas: principais.map((p) => ({ coleta_em: p.atualizado_em, codigo: p.codigo, views: v(p.visualizacoes), likes: v(p.curtidas), comentarios: v(p.comentarios) })),
    estrutura: principais.map((p) => ({
      codigo: p.codigo, link: v(p.link), legenda: v(p.legenda), duracao_s: p.duracao_s, duracao: faixa(p.duracao_s), ...legenda(p.legenda || ''),
      formato: { carrossel: 'Carrossel', foto: 'Foto única' }[p.formato] || '',
      abertura: v(p.abertura), texto_na_tela: v(p.texto_na_tela), cenario: v(p.cenario), tipo: v(p.tipo_video),
      sprite: p.capa ? capa(p.codigo) : '', sprite_i: 0, sprite_cols: 1, sprite_rows: 1,
    })),
  });

  return (d) => {
    const posts = d.publicacoes.map((p) => ({ ...p, ...local(p.publicado_em) }));
    const grade = posts.filter((p) => p.tipo !== 'story').sort((a, b) => b.completo.localeCompare(a.completo));
    // Na área dos estáticos as telas são as mesmas dos reels: as fotos e os carrosséis entram como o tipo principal.
    const estaticos = grade.filter((p) => p.tipo === 'feed').map((p) => ({ ...p, tipo: 'reel' }));
    const ultima = d.leituras.at(-1);
    return {
      todas: posts,
      registros: d.registros,
      ...conjunto(grade, grade.filter((p) => p.tipo === 'reel')),
      ...Object.fromEntries(Object.entries(conjunto(estaticos, estaticos)).map(([k, l]) => [k + '@feed', l])),
      coletas: d.leituras.map((l) => { const t = local(l.em); return { coleta_em: t.completo, data: t.data, hora: t.hora, seguidores: v(l.seguidores), posts_no_perfil: v(l.posts_no_perfil), reels_hoje: v(l.reels_hoje), feed_hoje: v(l.feed_hoje), novas: v(l.novas), excluidas_hoje: v(l.excluidas_hoje) }; }),
      // Grade real do perfil (com fixados), se foi lida há menos de 3 dias; senão, as mais recentes
      feed_grade: d.feed?.length && Date.now() - Date.parse(d.feed[0].lido_em) < 3 * 864e5 ? d.feed.map((p, i) => ({
        posicao: i + 1, codigo: p.codigo, tipo: p.tipo, autor: p.autor, link: p.link, capa: capa(p.codigo), perfil_nome: 'saintgermain', perfil_foto: '/avatar.webp', lido_em: local(p.lido_em).completo, real: true,
      })) : grade.filter((p) => !p.excluida_em).slice(0, 12).map((p, i) => ({
        posicao: i + 1, codigo: p.codigo, tipo: p.tipo === 'reel' ? 'reel' : p.formato || 'foto', autor: 'saintgermain', link: v(p.link), capa: p.capa ? capa(p.codigo) : '',
        perfil_nome: 'saintgermain', perfil_foto: '/avatar.webp', lido_em: ultima ? local(ultima.em).completo : p.atualizado_em,
      })),
      tendencias: d.tendencias.map((t) => ({ ...t, publicado_em: seguro(t.publicado_em), lido_em: seguro(t.lido_em), sprite: t.sprite ? capa(t.sprite) : '' })),
      geral_meses: meses(d.dias, posts),
      ig_insights: d.dias.filter((x) => x.novos_seguidores != null || x.visualizacoes != null).map((x) => ({
        date: x.data, follower_count_1d: x.novos_seguidores, follows_and_unfollows: x.novos_seguidores != null && x.deixaram_de_seguir != null ? x.novos_seguidores + x.deixaram_de_seguir : null,
        views: x.visualizacoes, reach: x.alcance, total_interactions: x.interacoes, likes: x.curtidas, comments: x.comentarios, shares: x.compartilhamentos, saves: x.salvamentos,
      })),
    };
  };
})();
