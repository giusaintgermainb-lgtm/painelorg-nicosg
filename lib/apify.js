import { gravarExtra, lerExtra, sql } from './banco.js';
import { guardarCapas } from './capas.js';
import { hojeBR, somaDias } from './datas.js';
import { falha, limpar } from './sessao.js';

// Referências do nicho e grade do perfil, pelo Apify, dentro do crédito gratuito (US$ 5 por mês; ao acabar, ele só pausa).
// A busca por hashtag traz posts antigos: ela serve, uma vez por semana, para descobrir perfis. Os posts recentes vêm dos
// últimos 12 de cada perfil do nicho, em rodízio diário. Gasto previsto: cerca de US$ 3 por mês.
const NICHO = ['relogiofeminino', 'relogiomasculino', 'oculosdesol', 'acessoriosfemininos'], MARCA = ['saintgermainbrand', 'saintgermain'];
const POR_HASHTAG = 8, TETO_HASHTAGS = 0.13, TETO_PERFIL = 0.02, PERFIS_POR_DIA = 30, TETO_PERFIS = 0.09, MAX_PERFIS = 150, DIAS = 60, MAX_FONTE = 45;

// Se a leitura anterior terminou no Apify mas não chegou ao banco, ela é buscada de novo sem gastar crédito.
async function ultima(ator, desde) {
  const h = { headers: { authorization: 'Bearer ' + process.env.APIFY_TOKEN }, signal: AbortSignal.timeout(30000) }, u = `https://api.apify.com/v2/acts/${ator}/runs/last`;
  const r = (await (await fetch(u, h)).json()).data;
  if (r?.status !== 'SUCCEEDED' || Date.parse(r.startedAt) < Date.parse(desde) - 60000) throw falha('a leitura anterior não terminou', 502);
  const l = await (await fetch(u + '/dataset/items', h)).json();
  if (!Array.isArray(l)) throw falha('a leitura anterior não foi encontrada', 502);
  return l;
}

async function rodar(ator, entrada, teto, desde) {
  if (desde) return ultima(ator, desde);
  const u = `https://api.apify.com/v2/acts/${ator}/run-sync-get-dataset-items?timeout=200&maxTotalChargeUsd=${teto}`;
  let r, corpo;
  try {
    r = await fetch(u, { method: 'POST', headers: { authorization: 'Bearer ' + process.env.APIFY_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(entrada), signal: AbortSignal.timeout(220000) });
    corpo = await r.json();
  } catch (e) { throw falha(e.name === 'TimeoutError' ? 'o Apify demorou demais' : 'o Apify não respondeu: ' + limpar(e.message), 502); }
  if (!r.ok || !Array.isArray(corpo)) throw falha('o Apify recusou: ' + limpar(corpo?.error?.message || 'erro ' + r.status).slice(0, 200), 502);
  return corpo;
}

const cod = (c) => (/^[\w-]{5,40}$/.test(c || '') ? c : null);
const citaMarca = (l) => /@saintgermain\b|#saintgermainbrand|saint\s?germain/i.test(l);
const TEMAS = [[/[oó]culos|lupa/i, 'Óculos'], [/rel[oó]gio/i, 'Relógios'], [/acess[oó]rios? (de moda|femin|mascul)|#acess[oó]rios|brinco|colar\b|pulseira|an[eé]l\b|semijoia|joia/i, 'Acessórios']];

export function lerReferencia(p, agora) {
  const codigo = cod(p.shortCode), quando = Date.parse(p.timestamp);
  if (!codigo || Number.isNaN(quando) || quando < Date.parse(agora) - DIAS * 864e5) return null;
  const legenda = String(p.caption || ''), tags = (legenda.toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || []).map((h) => h.slice(1));
  const tema = TEMAS.find(([re]) => re.test(legenda))?.[1], marca = citaMarca(legenda) && (!!tema || /@saintgermain\b|#saintgermainbrand/i.test(legenda));
  const tag = (marca ? [...MARCA, ...NICHO] : NICHO).find((h) => tags.includes(h));
  if (!marca && !tag && !tema) return null; // post pessoal, fora do nicho
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : ''); // -1 = curtidas ocultas
  const curtidas = n(p.likesCount), comentarios = n(p.commentsCount);
  return {
    secao: marca ? 'em_alta_sg' : 'trend', fonte: tag ? '#' + tag : marca ? 'Citam a marca' : tema, codigo, autor: String(p.ownerUsername || '').slice(0, 40), publicado_em: new Date(quando).toISOString(),
    curtidas: String(curtidas), comentarios: String(comentarios), engajamento: String((curtidas || 0) + (comentarios || 0)), formato: p.type === 'Video' ? 'video' : p.type === 'Sidecar' ? 'carrossel' : 'foto',
    legenda: legenda.slice(0, 400), link: `https://www.instagram.com/p/${codigo}/`, sprite: 'tr-' + codigo, sprite_i: '0', sprite_cols: '1', sprite_rows: '1', lido_em: agora, capa_url: p.displayUrl,
  };
}

// Junta com as leituras anteriores: atualiza as repetidas, tira as de mais de 60 dias e guarda as de maior engajamento.
export function juntar(novas, antigas, hoje) {
  const limite = somaDias(hoje, -DIAS), por = new Map(antigas.filter((t) => t.fonte !== 'Acessórios' || TEMAS[2][0].test(t.legenda)).map((t) => [t.codigo, t]));
  for (const t of novas) por.set(t.codigo, t);
  const g = {};
  for (const t of por.values()) if (t.publicado_em.slice(0, 10) >= limite) (g[t.secao + t.fonte] ??= []).push(t);
  return Object.values(g).flatMap((l) => l.sort((a, b) => b.engajamento - a.engajamento).slice(0, MAX_FONTE)).sort((a, b) => b.lido_em.localeCompare(a.lido_em));
}

async function guardar(posts, agora, prazo) {
  const novas = posts.map((p) => lerReferencia(p, agora)).filter(Boolean);
  const lista = juntar(novas, (await lerExtra('tendencias'))?.dados || [], hojeBR());
  await guardarCapas(lista.filter((t) => t.capa_url).map((t) => ({ codigo: t.sprite, capa_url: t.capa_url })), prazo);
  await gravarExtra('tendencias', lista.map(({ capa_url, ...t }) => t));
  await sql(`delete from capas where id like 'tr-%' and not (id = any($1::text[]))`, [lista.map((t) => t.sprite)]);
  return novas.length;
}

// Rodízio: quem nunca foi lido vem primeiro, depois quem foi lido há mais tempo.
export function escolherPerfis(lidos, autores) {
  const nomes = [...new Set([...autores, ...Object.keys(lidos)].map((a) => a.toLowerCase()))].filter((a) => /^[\w.]{2,30}$/.test(a) && a !== 'saintgermain').slice(0, MAX_PERFIS);
  return nomes.sort((a, b) => (lidos[a] || '').localeCompare(lidos[b] || '')).slice(0, PERFIS_POR_DIA);
}
async function perfis(agora, prazo, descobrir, desde) {
  const lidos = (await lerExtra('perfis'))?.dados || {};
  let achados = [];
  if (descobrir) achados = (await rodar('apify~instagram-hashtag-scraper', { hashtags: [...NICHO, ...MARCA], resultsType: 'posts', resultsLimit: POR_HASHTAG }, TETO_HASHTAGS, desde)).filter((p) => p.shortCode && TEMAS.some(([re]) => re.test(p.caption || '')));
  const atuais = ((await lerExtra('tendencias'))?.dados || []).slice().sort((a, b) => b.engajamento - a.engajamento);
  const vez = escolherPerfis(lidos, [...atuais, ...achados.map((p) => ({ autor: String(p.ownerUsername || '') }))].map((t) => t.autor));
  if (!vez.length) throw falha('ainda não há perfis do nicho para ler', 502);
  const contas = (await rodar('apify~instagram-profile-scraper', { usernames: vez }, TETO_PERFIS, desde)).filter((c) => c.username !== 'saintgermain');
  const posts = contas.flatMap((c) => (Array.isArray(c.latestPosts) ? c.latestPosts : []));
  if (!posts.length) throw falha('o Apify não trouxe posts dos perfis', 502);
  for (const n of vez) lidos[n] = agora;
  await gravarExtra('perfis', lidos);
  return `${await guardar([...achados, ...posts], agora, prazo)} referências de ${contas.length} perfis`;
}

export function lerGrade(perfil, agora) {
  return (Array.isArray(perfil?.latestPosts) ? perfil.latestPosts : []).filter((p) => cod(p.shortCode)).slice(0, 12).map((p) => ({
    codigo: p.shortCode, tipo: p.type === 'Video' ? 'reel' : p.type === 'Sidecar' ? 'carrossel' : 'foto', autor: String(p.ownerUsername || 'saintgermain').slice(0, 40),
    link: `https://www.instagram.com/p/${p.shortCode}/`, fixado: p.isPinned === true, lido_em: agora, capa_url: p.displayUrl,
  }));
}
async function grade(agora, prazo) {
  const l = lerGrade((await rodar('apify~instagram-profile-scraper', { usernames: ['saintgermain'] }, TETO_PERFIL))[0], agora);
  if (!l.length) throw falha('o Apify não trouxe a grade do perfil', 502);
  await guardarCapas(l, prazo);
  await gravarExtra('feed', l.map(({ capa_url, ...p }) => p));
  return `grade com ${l.length} posts`;
}

// Fotos e carrosséis antigos: o Windsor só traz os últimos 30 dias, então a capa e o formato dos anteriores vêm daqui.
// Cada post é pedido uma vez só, ou duas se a leitura falhar (cerca de US$ 0,30 no total, uma única vez).
const LOTE_ANTIGOS = 60, TETO_ANTIGOS = 0.18;
const semCapa = (tentados) => sql(`select p.codigo from publicacoes p where p.tipo = 'feed' and p.excluida_em is null and p.publicado_em < now() - interval '2 days'
  and not (p.codigo = any($1::text[])) and (p.formato is null or not exists (select 1 from capas c where c.id = p.codigo)) order by p.publicado_em desc limit $2`, [tentados, LOTE_ANTIGOS]);
export function lerAntigo(p) {
  const formato = { Sidecar: 'carrossel', Image: 'foto' }[p?.type], codigo = cod(p?.shortCode);
  return codigo && formato ? { codigo, formato, capa_url: p.displayUrl } : null;
}
async function antigos(codigos, prazo) {
  const l = (await rodar('apify~instagram-scraper', { directUrls: codigos.map((c) => `https://www.instagram.com/p/${c}/`), resultsType: 'posts', resultsLimit: 1 }, TETO_ANTIGOS)).map(lerAntigo).filter((p) => p && codigos.includes(p.codigo));
  await sql(`update publicacoes p set formato = n.formato from unnest($1::text[], $2::text[]) as n(codigo, formato) where p.codigo = n.codigo and p.formato is null`, [l.map((p) => p.codigo), l.map((p) => p.formato)]);
  return `${l.length} de ${codigos.length} estáticos antigos lidos, ${await guardarCapas(l, prazo)} capas`;
}

// O horário é marcado antes da leitura: uma falha espera a próxima vez, em vez de repetir e gastar o crédito.
export async function lerInstagramPublico(prazo) {
  const agora = new Date().toISOString(), relogio = (await lerExtra('apify_horarios'))?.dados || {};
  const vez = (nome, horas) => { if (Date.now() - Date.parse(relogio[nome] || 0) < horas * 36e5) return false; relogio[nome] = agora; return true; };
  const lerPerfis = vez('perfis', 20), descobrir = lerPerfis && vez('hashtags', 24 * 7 - 4), lerFeed = vez('feed', 20), tarefas = [];
  await gravarExtra('apify_horarios', relogio);
  const feito = async (nome, p) => { const r = await p; await sql(`update extras set dados = jsonb_set(dados, array[$1::text], to_jsonb($2::text)) where nome = 'apify_horarios'`, [nome + '_ok', relogio[nome]]); return r; };
  if (lerPerfis) tarefas.push(feito('perfis', perfis(agora, prazo, descobrir)));
  else if (relogio.perfis_ok !== relogio.perfis && relogio.recuperou !== relogio.perfis) {
    relogio.recuperou = relogio.perfis; await gravarExtra('apify_horarios', relogio);
    tarefas.push(feito('perfis', perfis(agora, prazo, relogio.hashtags === relogio.perfis, relogio.perfis)));
  }
  if (lerFeed) tarefas.push(grade(agora, prazo));
  if (!lerPerfis) { // não disputa tempo com a leitura dos perfis
    const vezes = (await lerExtra('estaticos_lidos'))?.dados || {}, fila = (await semCapa(Object.keys(vezes).filter((c) => vezes[c] >= 2))).map((p) => p.codigo);
    if (fila.length) {
      for (const c of fila) vezes[c] = (vezes[c] || 0) + 1;
      await gravarExtra('estaticos_lidos', vezes);
      tarefas.push(antigos(fila, prazo).then(async (texto) => { for (const c of fila) vezes[c] = 2; await gravarExtra('estaticos_lidos', vezes); return texto; }));
    }
  }
  const res = await Promise.allSettled(tarefas);
  return { textos: res.map((r) => (r.status === 'fulfilled' ? r.value : `FALHOU (${limpar(r.reason.message)})`)), ok: res.every((r) => r.status === 'fulfilled') };
}
