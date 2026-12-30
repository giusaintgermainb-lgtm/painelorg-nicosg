// ---------- Reels e Estáticos: as mesmas telas para dois conjuntos de posts ----------
// Os textos das telas foram escritos para reels; na área dos estáticos (fotos e carrosséis) eles são adaptados aqui.
(() => {
  const TROCAS = [
    [/menos de 10 reels/g, 'menos de 3 estáticos'],
    [/\breels\b/g, 'estáticos'], [/\bReels\b/g, 'Estáticos'], [/\breel\b/g, 'estático'], [/\bReel\b/g, 'Estático'],
    [/(?<![\d.,])1 estáticos/g, '1 estático'], [/31 dias/g, '90 dias'], [/mediana 7 dias/g, 'mediana 90 dias'], [/· 7 dias/g, '· 90 dias'],
    [/na semana anterior/g, 'nos 90 dias anteriores'], [/medidos na semana/g, 'medidos em 90 dias'], [/vistos da semana/g, 'vistos dos últimos 90 dias'],
    [/como o vídeo é montado/g, 'como a imagem é montada'], [/Abertura do vídeo/g, 'O que aparece na capa'], [/O que aparece no primeiro segundo/g, 'O que aparece na capa'],
    [/Onde foi gravado/g, 'Cenário da foto'], [/Tipo de vídeo/g, 'Assunto do post'], [/Texto escrito na tela/g, 'Texto escrito na imagem'], [/([Tt])exto na tela/g, '$1exto na imagem'],
    [/Abertura/g, 'Capa'], [/\(abertura,/g, '(o que aparece na capa,'], [/cenário e tipo\)/g, 'cenário e assunto)'], [/uração e legenda são lidas em todos/g, 'uração não se aplica; a legenda é lida em todos'],
    [/^(9|1[0-2]) · $/, (_, n) => `${n - 1} · `],
  ];
  SG.troca = (s) => TROCAS.reduce((t, [de, para]) => t.replace(de, para), String(s)).replace('Duração não se aplica; a', 'A').replace('duração não se aplica; a', 'a');
  const textos = (el, f) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (!w.currentNode.parentElement.closest('.c-leg') && !/instagram\.com/.test(w.currentNode.data)) f(w.currentNode);
  };
  // Depois de desenhar um elemento na área dos estáticos
  SG.trocaEm = (el) => {
    textos(el, (n) => { const t = SG.troca(n.data); if (t !== n.data) n.data = t; });
    for (const e of el.querySelectorAll('[aria-label], i[title]')) for (const a of ['aria-label', 'title']) if (e.hasAttribute(a)) e.setAttribute(a, SG.troca(e.getAttribute(a)));
  };

  // Textos fixos das páginas: guarda o original para voltar aos reels
  const fixos = [];
  document.querySelectorAll('.sg [data-pagina]:not([data-frente]):not(#pg-publicacoes)').forEach((pg) => {
    textos(pg, (n) => { if (!n.parentElement.closest('[data-draw], [data-so]')) { const t = SG.troca(n.data); if (t !== n.data) fixos.push([n, n.data, t]); } });
  });

  let atual = 'reel';
  const daUrl = () => (dash.params().tipo === 'estaticos' ? 'feed' : 'reel');
  SG.ajustaTipo = () => {
    const u = (SG.frente || 'org') === 'org' ? daUrl() : 'reel';
    dash.mudarUniverso(u);
    document.querySelectorAll('.sg .frente [data-tipo]').forEach((b) => b.setAttribute('aria-pressed', String((SG.frente || 'org') === 'org' && b.dataset.tipo === u)));
    if (u === atual) return;
    atual = u;
    document.querySelector('.sg').classList.toggle('estaticos', u === 'feed');
    for (const [n, reel, estatico] of fixos) n.data = u === 'feed' ? estatico : reel;
    const toca = (s) => document.querySelector('.sg ' + s).click();
    if (u === 'feed') toca('[data-vista-p="horario"]'); // "Volume x views" só existe nos reels
    toca(u === 'feed' ? '#tab-exc' : '#tab-feed');
    toca(`[data-periodo="${u === 'feed' ? 'tudo' : '15'}"]`);
    SG.diaSel = null;
    if (SG.aoTrocarTipo) SG.aoTrocarTipo(u);
  };

  // Cada área lembra o período e os filtros que estavam escolhidos nela
  const FILTROS = ['o_per', 'mes', 'de', 'ate', 'dia_semana', 'periodo'], guardados = {};
  SG.escolheTipo = (u) => {
    const p = dash.params(), antes = daUrl();
    if (u === antes) return;
    guardados[antes] = Object.fromEntries(FILTROS.map((f) => [f, p[f] ?? null]));
    dash.setParams({ ...Object.fromEntries(FILTROS.map((f) => [f, null])), ...guardados[u], tipo: u === 'feed' ? 'estaticos' : null });
  };
  SG.ajustaTipo();

  // ---------- O que só existe nos estáticos ----------
  const mediana = (a) => { const s = a.filter((v) => v != null).sort((x, y) => x - y), k = s.length >> 1; return !s.length ? null : s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
  const n0 = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR'));
  dash.calc('estaticos', {
    title: 'Estáticos no ar', description: 'Fotos e carrosséis publicados que continuam no perfil, com os números da última leitura.', inputs: ['todas'],
    fn: (todas) => todas.filter((p) => p.tipo === 'feed' && !p.excluida_em).sort((a, b) => b.completo.localeCompare(a.completo)),
  });
  dash.calc('estaticos_meses', {
    title: 'Estáticos, mês a mês', description: 'Por mês de publicação: quantos posts, quantos são carrossel ou foto, a soma e a mediana das visualizações e a soma das interações. A última linha de cada ano é o total.', inputs: ['estaticos'],
    fn: (l) => {
      const linha = (chave, nome, ps) => ({
        chave, nome, posts: ps.length, carrosseis: ps.filter((p) => p.formato === 'carrossel').length, fotos: ps.filter((p) => p.formato === 'foto').length, sem_formato: ps.filter((p) => !p.formato).length, mediana: mediana(ps.map((p) => p.visualizacoes)),
        ...Object.fromEntries(['visualizacoes', 'curtidas', 'comentarios', 'compartilhamentos', 'salvamentos'].map((c) => [c, ps.reduce((s, p) => s + (p[c] || 0), 0)])),
      });
      return [...new Set(l.map((p) => p.data.slice(0, 4)))].flatMap((ano) => {
        const doAno = l.filter((p) => p.data.startsWith(ano));
        return [...[...new Set(doAno.map((p) => p.data.slice(0, 7)))].map((m) => { const t = SG.MESES_LONGOS[Number(m.slice(5)) - 1]; return linha(m, t[0].toUpperCase() + t.slice(1), doAno.filter((p) => p.data.startsWith(m))); }), linha(ano, 'Total de ' + ano, doAno)];
      });
    },
  });
  const lista = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data : null; };
  dash.draw('t-est-meses', (tb) => {
    tb.replaceChildren(...(lista('estaticos_meses') || []).map((r) => {
      const tr = document.createElement('tr'); if (r.chave.length === 4) tr.className = 'rm-total';
      const formato = (n) => (r.sem_formato ? (n ? n0(n) + '+' : '—') : n0(n)); // até o painel ler o formato de todos
      for (const v of [r.nome, n0(r.posts), formato(r.carrosseis), formato(r.fotos), n0(r.visualizacoes), n0(r.mediana), n0(r.curtidas), n0(r.comentarios), n0(r.compartilhamentos), n0(r.salvamentos)]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
      return tr;
    }));
  });
  const doAno = () => (lista('estaticos') || []).filter((p) => p.data.startsWith(SG.hojeBR().slice(0, 4)));
  const ultimo = () => (lista('estaticos') || [])[0];
  dash.draw('es-ano', (e) => { e.textContent = SG.hojeBR().slice(0, 4); });
  dash.draw('es-n', (e) => { e.textContent = n0(doAno().length); });
  dash.draw('es-med', (e) => { e.textContent = n0(mediana(doAno().map((p) => p.visualizacoes))); });
  dash.draw('es-semana', (e) => { const r = lista('resumo'); e.textContent = r ? SG.num((r[0].total_reels * 7) / (SG.JANELA + 1)) : '—'; });
  dash.draw('es-ult', (e) => { e.textContent = ultimo() ? SG.fmtDia(ultimo().data) : '—'; });
  dash.draw('es-ult-views', (e) => { e.textContent = n0(ultimo()?.visualizacoes); });
})();
