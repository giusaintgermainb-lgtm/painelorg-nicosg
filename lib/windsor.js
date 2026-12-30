import { gravarDias, gravarLeituras, gravarPublicacoes, marcarExcluidas, marcarVistas, registrar, sql } from './banco.js';
import { guardarCapas } from './capas.js';
import { hojeBR, somaDias } from './datas.js';
import { falha, limpar } from './sessao.js';

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));

async function consultar(campos, de, ate, limite = 100000) {
  const { WINDSOR_API_KEY: chave, WINDSOR_CONTA: conta } = process.env;
  if (!chave || !conta) throw falha('Faltam WINDSOR_API_KEY e WINDSOR_CONTA nas variáveis da Vercel.', 500);
  const u = new URL('https://connectors.windsor.ai/instagram');
  u.search = new URLSearchParams({ api_key: chave, fields: ['account_id', ...campos].join(','), date_from: de, date_to: ate, select_accounts: conta, _renderer: 'json' });
  let r, corpo;
  try {
    r = await fetch(u, { signal: AbortSignal.timeout(limite) });
    corpo = await r.json();
  } catch (e) { throw falha(e.name === 'TimeoutError' ? 'o Windsor demorou demais' : 'o Windsor não respondeu: ' + limpar(e.message), 502); }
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

// A duração vem dentro do endereço do vídeo, num trecho em base64 ({"duration_s": 13, ...}).
export function duracaoDoVideo(url) {
  try {
    const n = JSON.parse(Buffer.from(new URL(url).searchParams.get('efg') || '', 'base64').toString()).duration_s;
    return Number.isInteger(n) && n > 0 && n < 36000 ? n : null;
  } catch { return null; }
}

export function lerPublicacao(l) {
  if (!l.media_shortcode || Number.isNaN(Date.parse(l.timestamp))) return null;
  const p = String(l.media_product_type || '').toUpperCase();
  return {
    codigo: String(l.media_shortcode), tipo: p === 'REELS' ? 'reel' : p === 'STORY' ? 'story' : 'feed',
    publicado_em: new Date(l.timestamp).toISOString(), link: l.media_permalink || null, legenda: l.media_caption ? String(l.media_caption).slice(0, 2200) : null,
    duracao_s: p === 'REELS' ? duracaoDoVideo(l.media_url) : null, formato: String(l.media_type || '').toUpperCase() === 'CAROUSEL_ALBUM' ? 'carrossel' : p === 'REELS' ? 'reel' : String(l.media_type || '').toUpperCase() === 'IMAGE' ? 'foto' : null,
    capa_url: l.media_thumbnail_url || (p === 'REELS' ? null : l.media_url) || null,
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

const CAMPOS_POST = ['timestamp', 'media_shortcode', 'media_permalink', 'media_product_type', 'media_caption', 'media_views', 'media_reach', 'media_like_count', 'media_comments_count', 'media_shares', 'media_saved', 'media_type', 'media_thumbnail_url', 'media_url'];
const DIAS_POR_PARTE = 3, JUNTAS = 3, PRAZO = 230000; // a função da Vercel para em 300 s

// O Windsor busca os números de cada publicação uma a uma na Meta: 30 dias de uma vez estouram o tempo.
// Pede de 3 em 3 dias, das mais novas para as mais antigas, e guarda cada parte assim que ela chega.
async function publicacoesEmPartes(hoje, inicio) {
  const partes = [];
  for (let n = 0; n <= 30; n += DIAS_POR_PARTE) partes.push([somaDias(hoje, -Math.min(30, n + DIAS_POR_PARTE - 1)), somaDias(hoje, -n)]);
  let total = 0, novas = 0, i = 0; const falhas = [], comCapa = [];
  await Promise.all(Array.from({ length: JUNTAS }, async () => {
    while (i < partes.length) {
      const [de, ate] = partes[i++], resta = PRAZO - (Date.now() - inicio);
      try {
        if (resta < 5000) throw falha('faltou tempo');
        const lidas = semNulos((await consultar(CAMPOS_POST, de, ate, Math.min(100000, resta))).map(lerPublicacao), 'codigo');
        const n = await gravarPublicacoes(lidas, true);
        await marcarVistas(lidas.map((l) => l.codigo));
        total += n.total; novas += n.novas; comCapa.push(...lidas);
      } catch (e) { falhas.push(`${de.slice(8)}/${de.slice(5, 7)} a ${ate.slice(8)}/${ate.slice(5, 7)}: ${limpar(e.message)}`); }
    }
  }));
  // As capas vêm por último e nunca derrubam a atualização: o que faltar entra na próxima.
  const capas = await guardarCapas(comCapa.sort((a, b) => b.publicado_em.localeCompare(a.publicado_em)), inicio + 280000).catch(() => 0);
  const excluidas = falhas.length ? 0 : await marcarExcluidas(new Date(inicio).toISOString());
  if (falhas.length) throw falha(`${total} guardadas, faltou ${falhas.join('; ')}`, 502);
  return { texto: `${total} publicações${capas ? ` (${capas} capas novas)` : ''}`, novas, excluidas };
}

const semNulos = (linhas, chave) => [...new Map(linhas.filter(Boolean).map((l) => [l[chave], l])).values()];

// Cada rodada relê a janela inteira de 30 dias: se a rotina falhar alguns dias, a próxima recupera.
export async function atualizar(tipo) {
  const inicio = Date.now(), hoje = hojeBR(), de = somaDias(hoje, -30), ontem = somaDias(hoje, -1);
  let perfil = {};
  const partes = [
    ['dias', async () => gravarDias(semNulos((await consultar(['date', 'follower_count_1d', 'follows_and_unfollows', 'reach', 'views', 'likes', 'comments', 'shares', 'saves', 'total_interactions'], de, ontem)).map((l) => lerDia(l, hoje)), 'data'))],
    ['publicações', () => publicacoesEmPartes(hoje, inicio)],
    ['stories', async () => gravarPublicacoes(semNulos((await consultar(['story_timestamp', 'story_id', 'story_permalink', 'story_views', 'story_reach', 'story_shares'], ontem, hoje)).map(lerStory), 'codigo'))],
    ['total de seguidores', async () => {
      const l = (await consultar(['date', 'followers_count', 'media_count'], hoje, hoje)).find((x) => num(x.followers_count));
      if (l) perfil = { seguidores: num(l.followers_count), posts_no_perfil: num(l.media_count) };
      return l ? gravarDias([{ data: hoje, origem: 'windsor', seguidores_total: num(l.followers_count) }]) : 0;
    }],
  ];
  // Uma parte que falha não impede as outras de serem guardadas.
  const res = await Promise.allSettled(partes.map(([, f]) => f()));
  const ok = res.every((r) => r.status === 'fulfilled');
  const mensagem = res.map((r, i) => (r.status === 'fulfilled' ? r.value.texto || `${r.value} ${partes[i][0]}` : `${partes[i][0]}: FALHOU (${limpar(r.reason.message)})`)).join(' · ');
  if (res[1].status === 'fulfilled') {
    const [d] = await sql(`select count(*) filter (where tipo = 'reel' and excluida_em is null)::int as reels_hoje, count(*) filter (where tipo = 'feed' and excluida_em is null)::int as feed_hoje,
      count(*) filter (where excluida_em is not null and tipo <> 'story')::int as excluidas_hoje from publicacoes where (publicado_em at time zone 'America/Sao_Paulo')::date = $1::date`, [hoje]);
    await gravarLeituras([{ em: new Date().toISOString(), ...perfil, ...d, novas: res[1].value.novas }]);
  }
  await registrar(tipo, ok, mensagem);
  return { ok, mensagem };
}
