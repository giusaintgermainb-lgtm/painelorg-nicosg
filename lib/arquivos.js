import { DETALHES_POST, METRICAS_DIA, METRICAS_POST } from './banco.js';
import { instante, somaDias } from './datas.js';
import { falha } from './sessao.js';

export function lerCSV(texto) {
  const t = texto.replace(/^\uFEFF/, '').replace(/^sep=.\r?\n/, '');
  const linhas = []; let l = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; }
    else if (x === '"') q = true;
    else if (x === ',') { l.push(c); c = ''; }
    else if (x === '\n' || x === '\r') { if (x === '\r' && t[i + 1] === '\n') i++; l.push(c); c = ''; if (l.some((v) => v !== '')) linhas.push(l); l = []; }
    else c += x;
  }
  l.push(c); if (l.some((v) => v !== '')) linhas.push(l);
  return linhas;
}

const simples = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
// Título dentro do arquivo → coluna. A ordem importa: "visitas ao perfil do instagram" antes de "seguidores".
const TITULOS = [[/^visualiza/, 'visualizacoes'], [/^alcance/, 'alcance'], [/^intera/, 'interacoes'], [/^visitas/, 'visitas'], [/^cliques/, 'cliques'], [/^seguidores/, 'novos_seguidores']];
const num = (v) => (v === undefined || v === null || v === '' || !/^\d+$/.test(String(v)) ? null : Number(v));

export function lerBusinessSuite(texto, hoje) {
  const l = lerCSV(texto);
  if (!l.length) throw falha('O arquivo está vazio.');
  if (l[0].length === 1 && l[1] && simples(l[1][0]) === 'data') {
    const campo = TITULOS.find(([r]) => r.test(simples(l[0][0])))?.[1];
    if (!campo) throw falha(`Não reconheci a métrica "${l[0][0].slice(0, 60)}".`);
    // Os dois últimos dias ainda mudam na Meta, então ficam provisórios até a próxima leitura.
    const limite = somaDias(hoje, -2);
    const dias = l.slice(2).map(([d, v]) => ({ data: String(d).slice(0, 10), [campo]: num(v) }))
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.data) && x.data < hoje && x[campo] !== null)
      .map((x) => ({ ...x, origem: x.data < limite ? 'business_suite' : 'provisorio' }));
    return { dias, publicacoes: [] };
  }
  const cab = l[0].map(simples), i = (n) => cab.indexOf(simples(n));
  if (i('Link permanente') < 0 || i('Horário de publicação') < 0 || i('Tipo de post') < 0) throw falha('Não reconheci este arquivo. Envie os CSVs do Business Suite como foram baixados.');
  const contas = {};
  for (const r of l.slice(1)) { const n = r[i('Nome de usuário da conta')]; contas[n] = (contas[n] || 0) + 1; }
  const dona = Object.entries(contas).sort((a, b) => b[1] - a[1])[0]?.[0]; // collabs publicadas por outro perfil ficam de fora
  const publicacoes = l.slice(1).filter((r) => r[i('Nome de usuário da conta')] === dona).map((r) => {
    const v = (n) => (i(n) < 0 ? null : r[i(n)]);
    const m = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)$/.exec(v('Horário de publicação') || '');
    const link = v('Link permanente') || '', tipoTxt = simples(v('Tipo de post'));
    const tipo = tipoTxt.startsWith('reel') ? 'reel' : tipoTxt.startsWith('story') ? 'story' : 'feed';
    const cod = tipo === 'story' ? /\/(\d{10,})\/?$/.exec(link)?.[1] : /\/(?:reel|p|tv)\/([\w-]+)/.exec(link)?.[1];
    if (!m || !cod) return null;
    return {
      codigo: tipo === 'story' ? 'story-' + cod : cod, tipo, link, legenda: (v('Descrição') || '').slice(0, 2200) || null, duracao_s: tipo === 'reel' ? num(v('Duração (s)')) || null : null,
      formato: tipoTxt.startsWith('carrossel') ? 'carrossel' : tipoTxt.startsWith('imagem') ? 'foto' : null,
      publicado_em: instante(+m[3], +m[1], +m[2], +m[4], +m[5], 'America/Los_Angeles'),
      visualizacoes: num(v('Visualizações')), alcance: num(v('Alcance')), curtidas: num(v('Curtidas')),
      comentarios: num(v('Comentários')), compartilhamentos: num(v('Compartilhamentos')), salvamentos: num(v('Salvamentos')),
    };
  }).filter(Boolean);
  return { dias: [], publicacoes: [...new Map(publicacoes.map((p) => [p.codigo, p])).values()] };
}

// Cópia de segurança gerada pelo próprio painel (e o histórico inicial).
export function lerCopia(texto) {
  let j; try { j = JSON.parse(texto); } catch { throw falha('O arquivo JSON está incompleto ou com erro.'); }
  if (j?.formato !== 'painel-instagram-1' || !Array.isArray(j.dias) || !Array.isArray(j.publicacoes)) throw falha('Este JSON não é uma cópia deste painel.');
  const escolhe = (o, nomes) => Object.fromEntries(nomes.map((n) => [n, Number.isSafeInteger(o[n]) && o[n] >= 0 ? o[n] : null]));
  const dias = j.dias.map((d) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data)) throw falha('A cópia tem uma data inválida.');
    return { data: d.data, origem: ['business_suite', 'windsor', 'provisorio'].includes(d.origem) ? d.origem : 'provisorio', ...escolhe(d, METRICAS_DIA) };
  });
  const publicacoes = j.publicacoes.map((p) => {
    if (!/^[\w-]{5,80}$/.test(p.codigo) || Number.isNaN(Date.parse(p.publicado_em))) throw falha('A cópia tem uma publicação inválida.');
    return { codigo: p.codigo, tipo: ['reel', 'feed', 'story'].includes(p.tipo) ? p.tipo : 'feed', publicado_em: new Date(p.publicado_em).toISOString(), link: /^https:\/\/www\.instagram\.com\//.test(p.link || '') ? p.link : null, legenda: p.legenda ? String(p.legenda).slice(0, 2200) : null, ...escolhe(p, METRICAS_POST),
      ...Object.fromEntries(DETALHES_POST.map((n) => [n, n === 'duracao_s' ? (Number.isInteger(p[n]) && p[n] > 0 ? p[n] : null) : n === 'excluida_em' ? (Number.isNaN(Date.parse(p[n])) ? null : p[n]) : p[n] ? String(p[n]).slice(0, 60) : null])) };
  });
  const leituras = (Array.isArray(j.leituras) ? j.leituras : []).filter((l) => !Number.isNaN(Date.parse(l.em)))
    .map((l) => ({ em: new Date(l.em).toISOString(), ...escolhe(l, ['seguidores', 'posts_no_perfil', 'reels_hoje', 'feed_hoje', 'novas', 'excluidas_hoje']) }));
  const CAMPOS = ['secao', 'fonte', 'codigo', 'autor', 'publicado_em', 'curtidas', 'comentarios', 'engajamento', 'formato', 'legenda', 'link', 'sprite', 'sprite_i', 'sprite_cols', 'sprite_rows', 'lido_em'];
  const tendencias = (Array.isArray(j.tendencias) ? j.tendencias : []).slice(0, 1000).map((t) => Object.fromEntries(CAMPOS.map((c) => [c, String(t[c] ?? '').slice(0, 400)])));
  const capas = Object.entries(j.capas || {}).filter(([id, b]) => /^[\w-]{3,80}$/.test(id) && typeof b === 'string').map(([id, b]) => [id, Buffer.from(b, 'base64')])
    .filter(([, b]) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP');
  return { dias, publicacoes, leituras, tendencias, capas };
}
