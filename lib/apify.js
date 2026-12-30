import { gravarExtra, lerExtra, sql } from './banco.js';
import { guardarCapas } from './capas.js';
import { hojeBR, somaDias } from './datas.js';
import { falha, limpar } from './sessao.js';

// Hashtags públicas e grade do perfil, pelo Apify. O teto por rodada mantém uma leitura por dia dentro do plano gratuito.
const NICHO = ['relogiofeminino', 'relogiomasculino', 'oculosdesol', 'acessoriosfemininos'], MARCA = ['saintgermainbrand', 'saintgermain'];
const POR_HASHTAG = 9, TETO_HASHTAGS = 0.15, TETO_PERFIL = 0.02, DIAS = 60, MAX_FONTE = 45;

async function rodar(ator, entrada, teto) {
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
const doNicho = (l) => /rel[oó]gio|[oó]culos|acess[oó]rio|@saintgermain\b/i.test(l); // #saintgermain sozinha traz o bairro e o time de Paris

export function lerReferencia(p, agora) {
  const codigo = cod(p.shortCode), quando = Date.parse(p.timestamp);
  if (!codigo || Number.isNaN(quando) || quando < Date.parse(agora) - DIAS * 864e5) return null;
  const legenda = String(p.caption || ''), tag = /explore\/tags\/([^/?]+)/.exec(p.inputUrl || '')?.[1]?.toLowerCase();
  const fonte = [...NICHO, ...MARCA].includes(tag) ? tag : [...MARCA, ...NICHO].find((h) => legenda.toLowerCase().includes('#' + h));
  if (!fonte) return null;
  const marca = MARCA.includes(fonte) || citaMarca(legenda);
  if (fonte === 'saintgermain' && !doNicho(legenda)) return null;
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : ''); // -1 = curtidas ocultas
  const curtidas = n(p.likesCount), comentarios = n(p.commentsCount);
  return {
    secao: marca ? 'em_alta_sg' : 'trend', fonte: '#' + fonte, codigo, autor: String(p.ownerUsername || '').slice(0, 40), publicado_em: new Date(quando).toISOString(),
    curtidas: String(curtidas), comentarios: String(comentarios), engajamento: String((curtidas || 0) + (comentarios || 0)), formato: p.type === 'Video' ? 'video' : p.type === 'Sidecar' ? 'carrossel' : 'foto',
    legenda: legenda.slice(0, 400), link: `https://www.instagram.com/p/${codigo}/`, sprite: 'tr-' + codigo, sprite_i: '0', sprite_cols: '1', sprite_rows: '1', lido_em: agora, capa_url: p.displayUrl,
  };
}

// Junta com as leituras anteriores: atualiza as repetidas, tira as de mais de 60 dias e guarda as de maior engajamento.
export function juntar(novas, antigas, hoje) {
  const limite = somaDias(hoje, -DIAS), por = new Map(antigas.map((t) => [t.codigo, t]));
  for (const t of novas) por.set(t.codigo, t);
  const g = {};
  for (const t of por.values()) if (t.publicado_em.slice(0, 10) >= limite) (g[t.secao + t.fonte] ??= []).push(t);
  return Object.values(g).flatMap((l) => l.sort((a, b) => b.engajamento - a.engajamento).slice(0, MAX_FONTE)).sort((a, b) => b.lido_em.localeCompare(a.lido_em));
}

async function hashtags(agora, prazo) {
  const itens = await rodar('apify~instagram-hashtag-scraper', { hashtags: [...NICHO, ...MARCA], resultsType: 'posts', resultsLimit: POR_HASHTAG }, TETO_HASHTAGS);
  const novas = itens.map((p) => lerReferencia(p, agora)).filter(Boolean);
  if (!novas.length) throw falha('o Apify não trouxe nenhum post das hashtags', 502);
  await guardarCapas(novas.map((t) => ({ codigo: t.sprite, capa_url: t.capa_url })), prazo);
  const lista = juntar(novas.map(({ capa_url, ...t }) => t), (await lerExtra('tendencias'))?.dados || [], hojeBR());
  await gravarExtra('tendencias', lista);
  await sql(`delete from capas where id like 'tr-%' and not (id = any($1::text[]))`, [lista.map((t) => t.sprite)]);
  return `${novas.length} referências`;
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

// Uma leitura por dia. Se só uma das partes falhar, só ela é repetida na rodada seguinte.
export async function lerInstagramPublico(prazo) {
  const agora = new Date().toISOString(), velho = async (n) => { const e = await lerExtra(n); return !e || Date.now() - Date.parse(e.dados[0]?.lido_em || 0) > 20 * 36e5; };
  const tarefas = [];
  if (await velho('tendencias') || !(await lerExtra('apify_ok'))) tarefas.push(hashtags(agora, prazo).then(async (r) => { await gravarExtra('apify_ok', [agora]); return r; }));
  if (await velho('feed')) tarefas.push(grade(agora, prazo));
  const res = await Promise.allSettled(tarefas);
  return { textos: res.map((r) => (r.status === 'fulfilled' ? r.value : `FALHOU (${limpar(r.reason.message)})`)), ok: res.every((r) => r.status === 'fulfilled') };
}
