// ---------- Menu Tráfego (Orgânico / Pago) recolhido ----------
(() => {
  document.querySelectorAll('.sg .frente-menu').forEach((m) => {
    const sum = m.querySelector('summary');
    const opts = Array.from(m.querySelectorAll('[data-frente]'));
    const sync = () => {
      const on = opts.some((b) => b.getAttribute('aria-pressed') === 'true');
      m.classList.toggle('ativo', on);
      if (sum) sum.setAttribute('aria-current', on ? 'true' : 'false');
    };
    opts.forEach((b) => {
      b.addEventListener('click', () => { m.open = false; });
      if (window.MutationObserver) new MutationObserver(sync).observe(b, { attributes: true, attributeFilter: ['aria-pressed'] });
    });
    document.addEventListener('click', (ev) => { if (m.open && !m.contains(ev.target)) m.open = false; });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && m.open) { m.open = false; if (sum) sum.focus(); } });
    sync();
  });
})();

// ---------- Orgânico: calendário de período (um botão que abre o mês) ----------
(() => {
  const MIN = '2026-01-01';
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const ehData = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const br = (d) => d.slice(8) + '/' + d.slice(5, 7);
  const iso = (a, m, d) => a + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  let ini = null;   // primeiro dia tocado, à espera do último
  let visto = null; // mês à mostra, 'AAAA-MM'
  const escolhido = () => {
    const p = dash.params() || {};
    const a = ehData(p.de) ? String(p.de) : ehData(p.ate) ? String(p.ate) : null;
    if (!a) return null;
    const b = ehData(p.ate) ? String(p.ate) : a;
    return a <= b ? [a, b] : [b, a];
  };
  const pops = () => Array.from(document.querySelectorAll('.sg .f-cal-pop'));
  const aberto = () => pops().some((p) => !p.hidden);
  const redesenha = () => {
    const mesHoje = hojeBR().slice(0, 7);
    document.querySelectorAll('.sg [data-cal-nav]').forEach((b) => { b.disabled = Number(b.dataset.calNav) < 0 ? visto <= MIN.slice(0, 7) : visto >= mesHoje; });
    dash.draw('f-cal-mes'); dash.draw('f-cal-dias'); dash.draw('f-cal-dica');
  };
  const abre = (sim) => {
    if (sim) { const e = escolhido(); ini = null; visto = (e ? e[1] : hojeBR()).slice(0, 7); }
    pops().forEach((p) => { p.hidden = !sim; });
    document.querySelectorAll('.sg .f-cal-btn').forEach((b) => b.setAttribute('aria-expanded', String(sim)));
    if (sim) redesenha();
  };
  const anda = (n) => {
    let a = Number(visto.slice(0, 4)), m = Number(visto.slice(5)) + n;
    if (m < 1) { m = 12; a -= 1; }
    if (m > 12) { m = 1; a += 1; }
    const novo = iso(a, m, 1).slice(0, 7);
    if (novo < MIN.slice(0, 7) || novo > hojeBR().slice(0, 7)) return;
    visto = novo; redesenha();
  };
  document.querySelectorAll('.sg .f-cal-btn').forEach((b) => b.addEventListener('click', () => abre(!aberto())));
  document.querySelectorAll('.sg [data-cal-nav]').forEach((b) => b.addEventListener('click', () => anda(Number(b.dataset.calNav))));
  document.querySelectorAll('.sg [data-cal-limpar]').forEach((b) => b.addEventListener('click', () => { ini = null; dash.setParams({ de: null, ate: null }); abre(false); }));
  // composedPath: o dia tocado some no redesenho antes de o clique chegar aqui
  document.addEventListener('click', (ev) => {
    if (!aberto()) return;
    const dentro = (ev.composedPath ? ev.composedPath() : []).some((n) => n.classList && n.classList.contains('f-cal'));
    if (!dentro) abre(false);
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !aberto()) return;
    abre(false);
    const b = document.querySelector('.sg .f-cal-btn'); if (b) b.focus();
  });

  dash.draw('f-cal-rotulo', (el) => {
    const e = escolhido();
    el.textContent = !e ? 'Escolher datas' : e[0] === e[1] ? br(e[0]) : br(e[0]) + ' a ' + br(e[1]);
    const b = el.closest('.f-cal-btn'); if (b) b.classList.toggle('ativo', !!e);
    document.querySelectorAll('.sg [data-cal-limpar]').forEach((x) => { x.hidden = !e; });
  });
  dash.draw('f-cal-mes', (el) => {
    const v = visto || hojeBR().slice(0, 7);
    el.textContent = MESES[Number(v.slice(5)) - 1] + ' de ' + v.slice(0, 4);
  });
  dash.draw('f-cal-dias', (el) => {
    if (!visto) visto = hojeBR().slice(0, 7);
    const a = Number(visto.slice(0, 4)), m = Number(visto.slice(5)), hoje = hojeBR();
    const e = ini ? [ini, ini] : escolhido();
    const vazios = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7; // a semana começa na segunda
    const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const nos = [];
    for (let i = 0; i < vazios; i++) nos.push(document.createElement('span'));
    for (let d = 1; d <= dias; d++) {
      const dia = iso(a, m, d), b = document.createElement('button');
      const ponta = !!e && (dia === e[0] || dia === e[1]);
      b.type = 'button'; b.textContent = String(d);
      b.disabled = dia < MIN || dia > hoje;
      b.setAttribute('aria-label', br(dia) + '/' + a);
      b.setAttribute('aria-pressed', String(ponta));
      if (dia === hoje) b.classList.add('hoje');
      if (ponta) b.classList.add('ponta');
      else if (e && dia > e[0] && dia < e[1]) b.classList.add('dentro');
      b.onclick = () => {
        if (!ini) { ini = dia; redesenha(); return; }
        const de = ini < dia ? ini : dia, ate = ini < dia ? dia : ini;
        ini = null;
        dash.setParams({ de, ate, mes: null });
        abre(false);
      };
      nos.push(b);
    }
    el.replaceChildren(...nos);
  });
  dash.draw('f-cal-dica', (el) => {
    el.textContent = ini ? 'Agora toque no último dia. Para um dia só, toque em ' + br(ini) + ' de novo.' : 'Toque no primeiro e no último dia.';
  });
})();

// ---------- App: capa de boas-vindas ----------
(() => {
  const raiz = document.querySelector('.sg');
  const capa = document.getElementById('capa');
  if (!raiz || !capa) return;
  const alvo = decodeURIComponent((location.hash || '').slice(1));
  const fechar = () => {
    raiz.classList.remove('na-capa');
    raiz.classList.add('entrou');
    const topo = document.getElementById('topo');
    if (topo && topo.scrollIntoView) topo.scrollIntoView({ block: 'start' });
  };
  const abrir = () => {
    raiz.classList.remove('entrou');
    raiz.classList.add('na-capa');
    if (capa.scrollIntoView) capa.scrollIntoView({ block: 'start' });
  };
  if (['', 'capa', 'capa-hoje', 'pg-resumo', 'pg-ano', 'pg-hoje', 'topo'].includes(alvo)) raiz.classList.add('na-capa');
  document.querySelectorAll('.sg #capa-entrar').forEach((b) => b.addEventListener('click', fechar));
  document.querySelectorAll('.sg #abrir-capa').forEach((b) => b.addEventListener('click', abrir));
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && raiz.classList.contains('na-capa') && document.activeElement === document.body) fechar(); });
})();
