import { META, MESES, nomePeriodo, diaBR, br, diasDoPeriodo, soma, valor, resumoSeguidores, ritmo } from './calculos.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos.filter((f) => f != null)); return e; };
const n0 = (v) => (v == null ? '—' : Math.round(v).toLocaleString('pt-BR'));
const n1 = (v) => (v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
const curto = (v) => new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }).format(v);
const pct = (v) => v.toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 2 });
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const CONTA = [['visualizacoes', 'Visualizações'], ['alcance', 'Alcance por dia, em média'], ['interacoes', 'Interações'], ['novos_seguidores', 'Novos seguidores'], ['visitas', 'Visitas ao perfil'], ['cliques', 'Cliques no link']];
const TEXTO = new Set(['Tipo', 'Legenda', 'Resultado']);
const TIPOS = { reel: 'Reel', feed: 'Feed', story: 'Story' };

let D, hoje, periodo, metrica = 'visualizacoes', limite = 20;

async function api(caminho, opcoes) {
  const r = await fetch('/api/' + caminho, opcoes);
  const j = await r.json().catch(() => ({ erro: 'O servidor não respondeu como esperado.' }));
  if (r.status === 401 && caminho !== 'entrar') { mostrarLogin(); throw new Error('Entre de novo com a senha.'); }
  if (!r.ok) throw new Error(j.erro || j.mensagem || 'Algo falhou.');
  return j;
}
function mostrarLogin() { $('app').hidden = true; $('login').hidden = false; $('senha').focus(); }

async function carregar() {
  D = await api('dados');
  hoje = diaBR(new Date());
  for (const p of D.publicacoes) p.dia = diaBR(p.publicado_em);
  const meses = [...new Set([...D.dias.map((d) => d.data.slice(0, 7)), ...D.publicacoes.map((p) => p.dia.slice(0, 7))])].sort().reverse();
  const ops = [];
  for (const m of meses) { if (!ops.some((o) => o === m.slice(0, 4))) ops.push(m.slice(0, 4)); ops.push(m); }
  if (!ops.includes(periodo)) periodo = meses[0] || hoje.slice(0, 7);
  $('periodo').replaceChildren(...(ops.length ? ops : [periodo]).map((o) => new Option(nomePeriodo(o), o)));
  $('periodo').value = periodo;
  $('login').hidden = true; $('app').hidden = false;
  if (!D.dias.length && !D.publicacoes.length) location.hash = 'dados';
  desenhar();
}

// Além da rotina diária, abrir o painel renova os dados. O Windsor repete a mesma resposta por 6 horas, então antes disso não adianta.
let renovando = false;
async function renovar() {
  const u = D.registros.find((r) => r.tipo !== 'importacao');
  if (renovando || !D.dias.length || (u && Date.now() - Date.parse(u.em) < 6 * 36e5)) return;
  renovando = true;
  $('renovando').hidden = false;
  try { await api('atualizar', { method: 'POST' }); } catch { /* o motivo fica em Dados > Últimas atualizações */ }
  if (D) await carregar().catch(() => {});
  $('renovando').hidden = true;
  renovando = false;
}

const pagina = () => (['resumo', 'publicacoes', 'seguidores', 'dados'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'resumo');
const noPeriodo = (d, p = periodo) => d.startsWith(p);
const diasDe = (p) => D.dias.filter((l) => noPeriodo(l.data, p));
const mesesDoAno = () => { const a = periodo.slice(0, 4), s = new Set([...D.dias.map((d) => d.data), ...D.publicacoes.map((p) => p.dia)].filter((d) => d.startsWith(a)).map((d) => d.slice(0, 7))); return [...s].sort().reverse(); };

function kpis(id, itens) { $(id).replaceChildren(...itens.map(([nome, v, sub]) => el('div', { className: 'kpi' }, el('span', { textContent: nome }), el('b', { textContent: v }), typeof sub === 'string' ? el('span', { textContent: sub }) : sub))); }
function tabela(id, cab, linhas) {
  $(id).replaceChildren(el('thead', {}, el('tr', {}, ...cab.map((c) => el('th', { textContent: c, scope: 'col', className: TEXTO.has(c) ? 'txt' : '' })))),
    el('tbody', {}, ...(linhas.length ? linhas.map(({ cels, total }) => el('tr', { className: total ? 'total' : '' }, ...cels.map((c) => (c instanceof HTMLTableCellElement ? c : el('td', {}, c))))) : [el('tr', {}, el('td', { colSpan: cab.length, textContent: 'Ainda não há dados neste período.' }))])));
}
function botaoMes(p, nome) { const b = el('button', { type: 'button', textContent: nome, onclick: () => { periodo = $('periodo').value = p; desenhar(); } }); b.setAttribute('aria-pressed', p === periodo); return b; }

const NS = 'http://www.w3.org/2000/svg';
const s = (t, a, txt) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; return e; };
function barras(id, pontos, { nome, meta }) {
  const cx = $(id); cx.replaceChildren();
  if (!pontos.some((p) => p.v)) { cx.append(el('p', { className: 'fraco', textContent: 'Ainda não há dados neste período.' })); return; }
  const W = cx.clientWidth, H = cx.clientHeight, L = 52, B = 26, T = 12;
  if (W < 120) return; // ainda sem largura: o observador redesenha
  const maior = Math.max(meta || 0, ...pontos.map((p) => p.v || 0)), pot = 10 ** Math.floor(Math.log10(maior / 4 || 1));
  const passo = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((k) => k * 4 >= maior), topo = Math.max(passo * Math.ceil(maior / passo), passo);
  const y = (v) => H - B - (v / topo) * (H - B - T), w = (W - L) / pontos.length;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${nome}: de ${pontos[0].longo} a ${pontos.at(-1).longo}. Maior valor: ${pontos.reduce((a, b) => ((b.v || 0) > (a.v || 0) ? b : a)).texto}.` });
  for (let v = 0; v <= topo + passo / 100; v += passo) svg.append(s('line', { class: 'grade', x1: L, x2: W, y1: y(v), y2: y(v) }), s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, curto(v)));
  const cada = Math.ceil(30 / w);
  pontos.forEach((p, i) => {
    const g = s('g', {}), x = L + i * w, lb = Math.max(1, Math.min(w * 0.7, 44)), h = p.v ? Math.max(1, y(0) - y(p.v)) : 0, r = Math.min(3, lb / 2, h), x0 = x + (w - lb) / 2, y0 = y(0) - h;
    if (h) g.append(s('path', { class: 'barra' + (p.parcial ? ' parcial' : ''), d: `M${x0},${y(0)}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + lb - r}Q${x0 + lb},${y0} ${x0 + lb},${y0 + r}V${y(0)}Z` }));
    g.append(s('rect', { class: 'alvo', x, y: T, width: w, height: H - T }));
    if (i % cada === 0) g.append(s('text', { x: x + w / 2, y: H - 6, 'text-anchor': 'middle' }, p.rotulo));
    g.addEventListener('pointermove', (ev) => { const d = $('dica'); d.textContent = p.texto; d.hidden = false; d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, ev.clientX - d.offsetWidth / 2)) + 'px'; d.style.top = Math.max(8, ev.clientY - 48) + 'px'; });
    g.addEventListener('pointerleave', () => { $('dica').hidden = true; });
    svg.append(g);
  });
  if (meta) svg.append(s('line', { class: 'meta', x1: L, x2: W, y1: y(meta), y2: y(meta) }));
  cx.append(svg);
}
// Um ponto por dia no mês, ou por mês no ano
function pontosConta(campo, nome) {
  if (periodo.length === 4) return mesesDoAno().reverse().map((m) => { const v = valor(diasDe(m), campo), t = MESES[m.slice(5) - 1]; return { v, rotulo: t.slice(0, 3).toLowerCase(), longo: t, texto: `${t}: ${n0(v)}`, parcial: m === hoje.slice(0, 7) }; });
  const idx = Object.fromEntries(D.dias.map((l) => [l.data, l]));
  return diasDoPeriodo(periodo, hoje).filter((d) => d < hoje).map((d) => { const v = idx[d]?.[campo] ?? null; return { v, rotulo: String(+d.slice(8)), longo: br(d), texto: `${br(d)}: ${v == null ? 'sem leitura' : n0(v)}` }; });
}

function comparacao(campo) {
  if (periodo.length === 4) return el('span', { textContent: campo === 'alcance' ? 'contas diferentes em cada dia' : `${n0(soma(diasDe(periodo), campo).media)} por dia` });
  const [a, m] = periodo.split('-').map(Number), ant = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`;
  const x = soma(diasDe(periodo), campo).media, y = soma(diasDe(ant), campo).media;
  if (x == null || !y) return el('span', { textContent: x == null ? 'sem leitura' : `${n0(x)} por dia` });
  const v = x / y - 1;
  return el('span', {}, el('span', { className: v >= 0 ? 'sobe' : 'cai', textContent: `${v >= 0 ? '+' : '−'}${Math.abs(v).toLocaleString('pt-BR', { style: 'percent', maximumFractionDigits: 0 })}` }), ` por dia, contra ${MESES[ant.slice(5) - 1].toLowerCase()}`);
}

function resumo() {
  const l = diasDe(periodo);
  kpis('kpis-conta', CONTA.map(([c, nome]) => [nome, n0(valor(l, c)), comparacao(c)]));
  const nome = CONTA.find(([c]) => c === metrica)[1];
  $('tit-conta').textContent = nome + (periodo.length === 4 ? ', por mês' : ', por dia');
  barras('g-conta', pontosConta(metrica, nome), { nome });
  const linha = (p, t, total) => ({ total, cels: [botaoMes(p, t), ...CONTA.map(([c]) => n0(valor(diasDe(p), c)))] });
  const a = periodo.slice(0, 4), ms = mesesDoAno();
  tabela('t-meses', ['Mês', 'Visualizações', 'Alcance por dia', 'Interações', 'Novos seguidores', 'Visitas ao perfil', 'Cliques no link'], ms.length ? [...ms.map((m) => linha(m, MESES[m.slice(5) - 1])), linha(a, `Total de ${a}`, true)] : []);
}

function publicacoes() {
  const ps = D.publicacoes.filter((p) => noPeriodo(p.dia)), posts = ps.filter((p) => p.tipo !== 'story'), conta = (t) => ps.filter((p) => p.tipo === t).length;
  const primeiro = D.publicacoes[0]?.dia || hoje, dias = diasDoPeriodo(periodo, hoje).filter((d) => d >= primeiro.slice(0, 7)), r = ritmo(ps, dias, hoje);
  kpis('kpis-pub', [
    ['Reels', n0(conta('reel')), `${n1(r.media)} por dia, em média`], ['Dias na meta', `${r.naMeta} de ${r.fechados}`, `${META} reels ou mais no dia`],
    ['Feed e stories', `${n0(conta('feed'))} e ${n0(conta('story'))}`, 'posts e stories registrados'], ['Visualizações', n0(soma(posts, 'visualizacoes').total), 'reels e feed'],
    ['Curtidas', n0(soma(posts, 'curtidas').total), `${n0(soma(posts, 'comentarios').total)} comentários`], ['Compartilhamentos', n0(soma(posts, 'compartilhamentos').total), `${n0(soma(posts, 'salvamentos').total)} salvamentos`],
  ]);
  const ano = periodo.length === 4;
  $('tit-reels').textContent = ano ? 'Reels por dia, na média de cada mês' : 'Reels por dia';
  barras('g-reels', ano ? mesesDoAno().reverse().map((m) => { const v = ritmo(ps, dias.filter((d) => d.startsWith(m)), hoje).media, t = MESES[m.slice(5) - 1]; return { v, rotulo: t.slice(0, 3).toLowerCase(), longo: t, texto: `${t}: ${n1(v)} por dia`, parcial: m === hoje.slice(0, 7) }; })
    : dias.map((d) => ({ v: r.porDia[d], rotulo: String(+d.slice(8)), longo: br(d), texto: `${br(d)}: ${r.porDia[d]} reels`, parcial: d === hoje })), { nome: 'Reels por dia', meta: META });
  const t = $('tipo').value, o = $('ordem').value, lista = ps.filter((p) => !t || p.tipo === t).sort((a, b) => (o === 'publicado_em' ? b[o].localeCompare(a[o]) : (b[o] ?? -1) - (a[o] ?? -1)));
  tabela('t-pub', ['Publicado', 'Tipo', 'Legenda', 'Visualizações', 'Alcance', 'Curtidas', 'Comentários', 'Compart.', 'Salvam.'], lista.slice(0, limite).map((p) => ({ cels: [
    /^https:\/\//.test(p.link || '') && p.tipo !== 'story' ? el('a', { href: p.link, target: '_blank', rel: 'noopener', textContent: quando(p.publicado_em) }) : quando(p.publicado_em),
    el('td', { className: 'txt', textContent: TIPOS[p.tipo] }), el('td', { className: 'legenda', textContent: p.legenda || '—' }), n0(p.visualizacoes), n0(p.alcance), n0(p.curtidas), n0(p.comentarios), n0(p.compartilhamentos), n0(p.salvamentos)] })));
  $('mais').hidden = lista.length <= limite;
}

function seguidores() {
  const r = resumoSeguidores(diasDe(periodo)), sinal = (v) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + n0(Math.abs(v)));
  const ultimo = D.dias.filter((d) => d.seguidores_total != null).at(-1);
  kpis('kpis-seg', [['Seguidores agora', n0(ultimo?.seguidores_total), ultimo ? `leitura de ${br(ultimo.data)}` : 'sem leitura'], ['Novos seguidores', n0(r.novos), 'começaram a seguir'], ['Deixaram de seguir', n0(r.sairam), 'ou saíram do Instagram'], ['Saldo', sinal(r.saldo), r.saldo == null ? 'sem leitura no período' : `em ${r.diasSaldo} dias com os dois números`]]);
  $('tit-seg').textContent = 'Novos seguidores' + (periodo.length === 4 ? ', por mês' : ', por dia');
  barras('g-seg', pontosConta('novos_seguidores'), { nome: 'Novos seguidores' });
  // Mês com leitura só em alguns dias: diz em quantos, para não parecer o mês inteiro
  const parte = (x, p) => (x.saldo != null && x.diasSaldo < soma(diasDe(p), 'novos_seguidores').dias ? ` (${x.diasSaldo} ${x.diasSaldo === 1 ? 'dia' : 'dias'})` : '');
  const linha = (p, t, total) => { const x = resumoSeguidores(diasDe(p)); return { total, cels: [botaoMes(p, t), n0(x.novos), n0(x.sairam) + parte(x, p), sinal(x.saldo) + parte(x, p), n0(x.total?.seguidores_total)] }; };
  const a = periodo.slice(0, 4), ms = mesesDoAno();
  tabela('t-seg', ['Mês', 'Novos', 'Deixaram de seguir', 'Saldo', 'Total no fim'], ms.length ? [...ms.map((m) => linha(m, MESES[m.slice(5) - 1])), linha(a, `Total de ${a}`, true)] : []);
}

function dados() {
  const u = D.registros.find((r) => r.tipo !== 'importacao');
  $('estado').textContent = u ? `Última consulta ao Windsor: ${quando(u.em)}. ${u.ok ? 'Tudo certo.' : 'Terminou com falha.'}` : 'O Windsor ainda não foi consultado.';
  const tipos = { diaria: 'Automática', manual: 'Pelo botão', importacao: 'Importação' };
  tabela('t-reg', ['Quando', 'Tipo', 'Resultado'], D.registros.map((r) => ({ cels: [quando(r.em), el('td', { className: 'txt', textContent: tipos[r.tipo] || r.tipo }), r.mensagem] })));
}

function desenhar() {
  const pg = pagina();
  document.querySelectorAll('[data-pagina]').forEach((x) => { x.hidden = x.dataset.pagina !== pg; });
  document.querySelectorAll('nav a').forEach((a) => (a.hash === '#' + pg ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('caixa-periodo').hidden = pg === 'dados';
  $('titulo').textContent = pg === 'dados' ? 'Dados do painel' : nomePeriodo(periodo);
  const l = D.dias.filter((d) => d.visualizacoes != null), ult = l.at(-1);
  const noP = l.filter((d) => noPeriodo(d.data));
  $('cobertura').textContent = pg === 'dados' ? (l.length ? `${n0(l.length)} dias e ${n0(D.publicacoes.length)} publicações guardados desde ${br(l[0].data)}/${l[0].data.slice(0, 4)}` : 'O banco ainda está vazio. Importe o arquivo do histórico para começar.') : noP.length ? `Conta: de ${br(noP[0].data)} a ${br(noP.at(-1).data)}` : '';
  const atraso = ult ? Math.round((Date.parse(hoje) - Date.parse(ult.data)) / 864e5) : 0;
  $('alerta').hidden = atraso < 3;
  $('alerta').textContent = `Os dados pararam em ${ult ? br(ult.data) : ''}. Veja o motivo na página Dados: o Windsor só guarda 30 dias.`;
  ({ resumo, publicacoes, seguidores, dados })[pg]();
}

function verSenha(sim) {
  $('senha').type = sim ? 'text' : 'password';
  $('ver-senha').setAttribute('aria-pressed', sim);
  $('ver-senha').setAttribute('aria-label', sim ? 'Esconder senha' : 'Mostrar senha');
}
$('ver-senha').addEventListener('click', () => { verSenha($('senha').type === 'password'); $('senha').focus(); });
$('form-login').addEventListener('submit', async (ev) => {
  ev.preventDefault(); verSenha(false); const b = ev.submitter; if (b) b.disabled = true; $('erro-login').textContent = '';
  try { await api('entrar', { method: 'POST', body: JSON.stringify({ senha: $('senha').value }) }); $('senha').value = ''; await carregar(); renovar(); } catch (e) { $('erro-login').textContent = e.message; }
  if (b) b.disabled = false;
});
$('periodo').addEventListener('change', (e) => { periodo = e.target.value; limite = 20; desenhar(); });
$('metrica').append(...CONTA.map(([c, n]) => new Option(n, c)));
$('metrica').addEventListener('change', (e) => { metrica = e.target.value; resumo(); });
for (const i of ['tipo', 'ordem']) $(i).addEventListener('change', () => { limite = 20; publicacoes(); });
$('mais').addEventListener('click', () => { limite += 50; publicacoes(); });
$('atualizar').addEventListener('click', async (ev) => {
  const b = ev.currentTarget; b.disabled = renovando = true; $('estado').textContent = 'Consultando o Windsor. Pode levar até 4 minutos; deixe esta página aberta…';
  let erro; try { await api('atualizar', { method: 'POST' }); } catch (e) { erro = e.message; }
  await carregar().catch(() => {}); if (erro) $('estado').textContent = erro; b.disabled = renovando = false;
});
$('arquivos').addEventListener('change', async (ev) => {
  const fs = [...ev.target.files], ul = $('resultado'); ev.target.value = ''; ul.replaceChildren();
  for (const f of fs) { const li = el('li', { textContent: `${f.name}: enviando…` }); ul.append(li); try { li.textContent = `${f.name}: ${(await api('importar', { method: 'POST', body: f })).mensagem}`; } catch (e) { li.textContent = `${f.name}: não entrou. ${e.message}`; li.className = 'aviso'; } }
  await carregar().catch(() => {});
});
$('copia').addEventListener('click', () => {
  const { formato, dias, publicacoes: p } = D, url = URL.createObjectURL(new Blob([JSON.stringify({ formato, dias, publicacoes: p.map(({ dia, ...x }) => x) })], { type: 'application/json' }));
  el('a', { href: url, download: `copia-painel-${hoje}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
});
$('sair').addEventListener('click', async () => { await api('entrar', { method: 'DELETE' }).catch(() => {}); D = null; mostrarLogin(); });
addEventListener('hashchange', () => { if (D) { desenhar(); scrollTo(0, 0); } });
let larg = 0;
new ResizeObserver(([x]) => { const w = Math.round(x.contentRect.width); if (D && w && w !== larg) { larg = w; desenhar(); } }).observe($('app'));
document.addEventListener('visibilitychange', () => { if (D && !document.hidden) renovar(); }); // aba deixada aberta também se renova
carregar().then(renovar).catch((e) => { if ($('login').hidden) { mostrarLogin(); $('erro-login').textContent = e.message; } });
