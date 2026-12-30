import { gravarDias, gravarPublicacoes, registrar } from './banco.js';
import { hojeBR, somaDias } from './datas.js';
import { falha, limpar } from './sessao.js';

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));

async function consultar(campos, de, ate) {
  const { WINDSOR_API_KEY: chave, WINDSOR_CONTA: conta } = process.env;
  if (!chave || !conta) throw falha('Faltam WINDSOR_API_KEY e WINDSOR_CONTA nas variáveis da Vercel.', 500);
  const u = new URL('https://connectors.windsor.ai/instagram');
  u.search = new URLSearchParams({ api_key: chave, fields: ['account_id', ...campos].join(','), date_from: de, date_to: ate, select_accounts: conta, _renderer: 'json' });
  let r, corpo;
  try {
    r = await fetch(u, { signal: AbortSignal.timeout(50000) });
    corpo = await r.json();
  } catch (e) { throw falha('O Windsor não respondeu: ' + limpar(e.message), 502); }
  if (!r.ok || corpo.error) throw falha('O Windsor recusou a consulta: ' + limpar(typeof corpo.error === 'string' ? corpo.error : 'erro ' + r.status).slice(0, 200), 502);
  if (!Array.isArray(corpo.data)) throw falha('O Windsor devolveu um formato inesperado.', 502);
  // Acima da cota, o Windsor responde 200 com uma linha de aviso no lugar dos dados. Ela não pode entrar no banco.
  const validas = corpo.data.filter((l) => /^\d{5,}$/.test(String(l.account_id ?? '')));
  if (corpo.data.length && !validas.length) throw falha('O Windsor enviou um aviso no lugar dos dados: ' + limpar(Object.values(corpo.data[0]).find((v) => typeof v === 'string' && v.length > 12) || 'sem detalhe').slice(0, 200), 502);
  return validas;
}

export function lerDia(l, hoje) {
  const data = String(l.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data >= hoje) return null; // o dia de hoje ainda não fechou
  if (!num(l.views) && !num(l.reach)) return null; // dia sem dados não vira zero
  const novos = num(l.follower_count_1d) || null; // a Meta manda 0 enquanto o número não sai
  const total = num(l.follows_and_unfollows);
  return {
    data, origem: 'windsor',
    visualizacoes: num(l.views), alcance: num(l.reach), interacoes: num(l.total_interactions),
    novos_seguidores: novos,
    deixaram_de_seguir: novos !== null && total !== null && total >= novos ? total - novos : null,
    curtidas: num(l.likes), comentarios: num(l.comments), compartilhamentos: num(l.shares), salvamentos: num(l.saves),
  };
}

export function lerPublicacao(l) {
  if (!l.media_shortcode || Number.isNaN(Date.parse(l.timestamp))) return null;
  const p = String(l.media_product_type || '').toUpperCase();
  return {
    codigo: String(l.media_shortcode), tipo: p === 'REELS' ? 'reel' : p === 'STORY' ? 'story' : 'feed',
    publicado_em: new Date(l.timestamp).toISOString(), link: l.media_permalink || null, legenda: l.media_caption ? String(l.media_caption).slice(0, 300) : null,
    visualizacoes: num(l.media_views), alcance: num(l.media_reach), curtidas: num(l.media_like_count),
    comentarios: num(l.media_comments_count), compartilhamentos: num(l.media_shares), salvamentos: num(l.media_saved),
  };
}

export function lerStory(l) {
  if (!l.story_id || Number.isNaN(Date.parse(l.story_timestamp))) return null;
  // O mesmo número aparece no fim do link que o Business Suite exporta, o que evita story repetido.
  const id = /\/(\d{10,})\/?(?:\?|$)/.exec(l.story_permalink || '')?.[1] || String(l.story_id);
  return {
    codigo: 'story-' + id, tipo: 'story', publicado_em: new Date(l.story_timestamp).toISOString(), link: l.story_permalink || null, legenda: null,
    visualizacoes: num(l.story_views), alcance: num(l.story_reach), curtidas: null, comentarios: null, compartilhamentos: num(l.story_shares), salvamentos: null,
  };
}

const semNulos = (linhas, chave) => [...new Map(linhas.filter(Boolean).map((l) => [l[chave], l])).values()];

// Cada rodada relê a janela inteira de 30 dias: se a rotina falhar alguns dias, a próxima recupera.
export async function atualizar(tipo) {
  const hoje = hojeBR(), de = somaDias(hoje, -30), ontem = somaDias(hoje, -1);
  const partes = [
    ['dias', async () => gravarDias(semNulos((await consultar(['date', 'follower_count_1d', 'follows_and_unfollows', 'reach', 'views', 'likes', 'comments', 'shares', 'saves', 'total_interactions'], de, ontem)).map((l) => lerDia(l, hoje)), 'data'))],
    ['publicações', async () => gravarPublicacoes(semNulos((await consultar(['timestamp', 'media_shortcode', 'media_permalink', 'media_product_type', 'media_caption', 'media_views', 'media_reach', 'media_like_count', 'media_comments_count', 'media_shares', 'media_saved'], de, hoje)).map(lerPublicacao), 'codigo'))],
    ['stories', async () => gravarPublicacoes(semNulos((await consultar(['story_timestamp', 'story_id', 'story_permalink', 'story_views', 'story_reach', 'story_shares'], ontem, hoje)).map(lerStory), 'codigo'))],
    ['total de seguidores', async () => {
      const l = (await consultar(['date', 'followers_count'], hoje, hoje)).find((x) => num(x.followers_count));
      return l ? gravarDias([{ data: hoje, origem: 'windsor', seguidores_total: num(l.followers_count) }]) : 0;
    }],
  ];
  // Uma parte que falha não impede as outras de serem guardadas.
  const res = await Promise.allSettled(partes.map(([, f]) => f()));
  const ok = res.every((r) => r.status === 'fulfilled');
  const mensagem = res.map((r, i) => (r.status === 'fulfilled' ? `${r.value} ${partes[i][0]}` : `${partes[i][0]}: FALHOU (${limpar(r.reason.message)})`)).join(' · ');
  await registrar(tipo, ok, mensagem);
  return { ok, mensagem };
}
