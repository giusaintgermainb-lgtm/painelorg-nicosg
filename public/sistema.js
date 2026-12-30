// Entrada com senha, atualização dos dados e as páginas Publicações e Dados.
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
  const n0 = (v) => (v == null ? '—' : Math.round(v).toLocaleString('pt-BR'));
  const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const linhas = (id) => { const d = dash.data(id); return d.status === 'ok' ? d.data : []; };
  let D = null, ocupado = false;

  async function api(caminho, opcoes) {
    const r = await fetch('/api/' + caminho, opcoes);
    const j = await r.json().catch(() => ({ erro: 'O servidor não respondeu como esperado.' }));
    if (r.status === 401 && caminho !== 'entrar') { mostrarLogin(); throw new Error('Entre de novo com a senha.'); }
    if (!r.ok) throw new Error(j.erro || j.mensagem || 'Algo falhou.');
    return j;
  }
  function mostrarLogin() { $('app').hidden = true; $('login').hidden = false; $('senha').focus(); }
  // Prepara o agrupador de capas antes de desenhar; sem ele, as capas vêm uma a uma
  const agrupador = 'serviceWorker' in navigator ? navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.controller || Promise.race([new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })), new Promise((ok) => setTimeout(ok, 2500))])).catch(() => {}) : null;
  async function carregar() {
    D = await api('dados');
    await agrupador;
    $('login').hidden = true; $('app').hidden = false;
    dash.receber(SGDados(D));
    const l = D.dias.filter((d) => d.visualizacoes != null).at(-1), dias = l ? Math.round((Date.parse(SG.hojeBR()) - Date.parse(l.data)) / 864e5) : 0;
    aviso(dias >= 3 ? `Os dados pararam em ${SG.fmtDia(l.data)}. Veja o motivo em Dados: o Windsor só guarda 30 dias.` : '');
  }
  dash.recarregar = () => carregar().catch(() => {});
  const aviso = (t) => { $('aviso').hidden = !t; $('aviso').textContent = t; };

  // ---------- Atualizar ----------
  let pedida = null;
  dash.draw('agora-hora', (e) => { e.textContent = pedida ? new Date(pedida).toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }) : '—'; });
  const estado = (qual) => {
    document.querySelectorAll('[data-agora]').forEach((p) => { p.hidden = p.dataset.agora !== qual; });
    $('btn-coleta-agora').disabled = qual === 'rodando'; $('btn-coleta-agora').classList.toggle('girando', qual === 'rodando');
  };
  async function atualizar(pelaPessoa) {
    if (ocupado) return;
    ocupado = true; pedida = Date.now(); dash.draw('agora-hora'); estado('rodando');
    let erro = '';
    try { await api('atualizar', { method: 'POST' }); } catch (e) { erro = e.message; }
    if (D && (D.integracoes.apify || D.integracoes.gemini)) await api('extras', { method: 'POST' }).catch(() => {}); // o motivo fica em Dados
    if (D) await carregar().catch(() => {});
    if (erro) { $('agora-erro').textContent = erro; estado(pelaPessoa ? 'falhou' : 'ok'); } else estado('pronto');
    ocupado = false;
  }
  // O Windsor repete a mesma resposta por 6 horas: antes disso não adianta perguntar de novo.
  function renovar() {
    const u = D.registros.find((r) => !['importacao', 'extras'].includes(r.tipo));
    if (D.dias.length && (!u || Date.now() - Date.parse(u.em) > 6 * 36e5)) atualizar(false);
  }
  $('btn-coleta-agora').addEventListener('click', () => atualizar(true));

  // ---------- Publicações ----------
  const TIPOS = { reel: 'Reel', feed: 'Estático', story: 'Story' }, MES = (m) => { const t = SG.MESES_LONGOS[Number(m.slice(5)) - 1]; return t[0].toUpperCase() + t.slice(1) + ' de ' + m.slice(0, 4); };
  let limite = 20, mes = null;
  const lista = () => {
    mes ??= linhas('todas').reduce((m, p) => (p.data > m ? p.data : m), '').slice(0, 7) || null;
    const t = $('pub-tipo').value, o = $('pub-ordem').value;
    return linhas('todas').filter((p) => !p.excluida_em && p.data.startsWith(mes ?? '') && (!t || p.tipo === t)).sort((a, b) => (o === 'publicado_em' ? b.completo.localeCompare(a.completo) : (b[o] ?? -1) - (a[o] ?? -1)));
  };
  const pubs = () => ['pub-total', 't-todas'].forEach((n) => dash.draw(n));
  dash.draw('pub-mes', (s) => {
    const ms = [...new Set(linhas('todas').map((p) => p.data.slice(0, 7)))].sort().reverse(), anos = [...new Set(ms.map((m) => m.slice(0, 4)))];
    if (mes == null && ms.length) mes = ms[0];
    s.replaceChildren(...anos.map((a) => new Option(a + ', o ano todo', a)), ...ms.map((m) => new Option(MES(m), m)));
    s.value = mes ?? '';
  });
  dash.draw('pub-total', (e) => { e.textContent = n0(lista().length) + ' no período'; });
  dash.draw('t-todas', (tb) => {
    const l = lista();
    $('pub-mais').hidden = l.length <= limite;
    if (!l.length) { tb.replaceChildren(el('tr', {}, el('td', { colSpan: 8, className: 'muted', textContent: 'Nenhuma publicação neste filtro.' }))); return; }
    tb.replaceChildren(...l.slice(0, limite).map((p) => {
      const foto = el('span', { className: 'pub-capa' });
      if (p.capa) foto.style.backgroundImage = `url("/api/capa?c=${encodeURIComponent(p.codigo)}")`;
      const texto = el('span', { className: 'pub-texto', textContent: p.legenda || TIPOS[p.tipo] });
      const dentro = SG.seguro(p.link) && p.tipo !== 'story' ? el('a', { href: p.link, target: '_blank', rel: 'noopener', className: 'pub-item' }, foto, texto) : el('span', { className: 'pub-item' }, foto, texto);
      return el('tr', {}, el('td', {}, dentro), ...[`${SG.fmtDia(p.data)} ${p.hora}`, n0(p.visualizacoes), n0(p.alcance), n0(p.curtidas), n0(p.comentarios), n0(p.compartilhamentos), n0(p.salvamentos)].map((t) => el('td', { textContent: t })));
    }));
  });
  $('pub-mes').addEventListener('change', (e) => { mes = e.target.value; limite = 20; pubs(); });
  // Cada área abre a lista no seu tipo
  SG.aoTrocarTipo = (u) => { $('pub-tipo').value = u; limite = 20; };
  SG.aoTrocarTipo(dash.universo());
  for (const i of ['pub-tipo', 'pub-ordem']) $(i).addEventListener('change', () => { limite = 20; pubs(); });
  $('pub-mais').addEventListener('click', () => { limite += 40; dash.draw('t-todas'); });

  // ---------- Dados ----------
  dash.draw('t-registros', (tb) => {
    const nomes = { diaria: 'Automática', manual: 'Ao abrir ou pelo botão', importacao: 'Importação', extras: 'Hashtags, feed e capas' };
    tb.replaceChildren(...linhas('registros').map((r) => el('tr', {}, ...[quando(r.em), nomes[r.tipo] || r.tipo, r.ok ? 'Certo' : 'Com falha', r.mensagem].map((t) => el('td', { textContent: t })))));
  });
  dash.onData(() => {
    if (!D) return;
    const u = D.registros.find((r) => !['importacao', 'extras'].includes(r.tipo)), l = D.dias.filter((d) => d.visualizacoes != null);
    $('estado').textContent = (u ? `Última leitura do Windsor: ${quando(u.em)}. ${u.ok ? 'Tudo certo.' : 'Terminou com falha.'} ` : 'O Windsor ainda não foi consultado. ')
      + (l.length ? `${n0(l.length)} dias e ${n0(D.publicacoes.length)} publicações guardados desde ${SG.fmtDia(l[0].data)}/${l[0].data.slice(0, 4)}.` : 'Importe o arquivo do histórico para começar.');
  });
  dash.onData(() => {
    if (!D) return;
    const li = (nome, sim, faz, chave) => el('li', {}, el('b', { textContent: nome }), ` ${sim ? 'ligado' : 'desligado'}. ${faz}${sim ? '' : ` Para ligar, cadastre ${chave} na Vercel.`}`);
    $('integracoes').replaceChildren(
      li('Hashtags e feed (Apify):', D.integracoes.apify, 'Lê 30 perfis do nicho e a grade do feed uma vez por dia. Usa só o crédito gratuito: se ele acabar, a leitura pausa até o mês seguinte, sem cobrança.', 'APIFY_TOKEN'),
      li('Classificação das capas (Gemini):', D.integracoes.gemini, 'Classifica abertura, texto, cenário e tipo dos reels e dos estáticos três vezes por dia.', 'GEMINI_API_KEY'));
  });
  $('arquivos').addEventListener('change', async (ev) => {
    const fs = [...ev.target.files], ul = $('resultado'); ev.target.value = ''; ul.replaceChildren();
    for (const f of fs) {
      const li = el('li', { textContent: `${f.name}: enviando…` }); ul.append(li);
      try { li.textContent = `${f.name}: ${(await api('importar', { method: 'POST', body: f })).mensagem}`; } catch (e) { li.textContent = `${f.name}: não entrou. ${e.message}`; li.className = 'bad'; }
    }
    await carregar().catch(() => {});
  });
  const baixar = (nome, dados, tipo) => { const url = URL.createObjectURL(new Blob([dados], { type: tipo })); el('a', { href: url, download: nome }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };
  SG.baixar = baixar;
  $('copia').addEventListener('click', () => { const { registros, integracoes, feed, ...resto } = D; baixar(`copia-painel-${SG.hojeBR()}.json`, JSON.stringify(resto), 'application/json'); });
  $('sair').addEventListener('click', async () => { await api('entrar', { method: 'DELETE' }).catch(() => {}); if (window.caches) await caches.delete('capas-1').catch(() => {}); location.href = '/'; });

  // ---------- Entrar ----------
  const verSenha = (sim) => { $('senha').type = sim ? 'text' : 'password'; $('ver-senha').setAttribute('aria-pressed', sim); $('ver-senha').setAttribute('aria-label', sim ? 'Esconder senha' : 'Mostrar senha'); };
  $('ver-senha').addEventListener('click', () => { verSenha($('senha').type === 'password'); $('senha').focus(); });
  $('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault(); verSenha(false); const b = ev.submitter; if (b) b.disabled = true; $('erro-login').textContent = '';
    try { await api('entrar', { method: 'POST', body: JSON.stringify({ senha: $('senha').value }) }); $('senha').value = ''; await carregar(); renovar(); } catch (e) { $('erro-login').textContent = e.message; }
    if (b) b.disabled = false;
  });
  document.addEventListener('visibilitychange', () => { if (D && !document.hidden) renovar(); });
  estado('ok');
  carregar().then(renovar).catch((e) => { if ($('login').hidden) { mostrarLogin(); if (!/senha/.test(e.message)) $('erro-login').textContent = e.message; } });
})();
