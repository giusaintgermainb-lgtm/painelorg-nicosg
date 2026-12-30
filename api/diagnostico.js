// Temporário: compara formas de buscar posts recentes, com amostras de poucos centavos do crédito gratuito.
import { json, logado, protegido } from '../lib/sessao.js';
const T = [
  ['reels', 'apify~instagram-hashtag-scraper', { hashtags: ['relogiofeminino'], resultsType: 'reels', resultsLimit: 8 }],
  ['palavra', 'apify~instagram-hashtag-scraper', { hashtags: ['relogio feminino'], keywordSearch: true, resultsType: 'posts', resultsLimit: 8 }],
  ['palavra-reels', 'apify~instagram-hashtag-scraper', { hashtags: ['relogio feminino'], keywordSearch: true, resultsType: 'reels', resultsLimit: 8 }],
  ['geral-60d', 'apify~instagram-scraper', { directUrls: ['https://www.instagram.com/explore/tags/relogiofeminino/'], resultsType: 'posts', resultsLimit: 8, onlyPostsNewerThan: '60 days' }],
];
export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  const h = { authorization: 'Bearer ' + process.env.APIFY_TOKEN, 'content-type': 'application/json' };
  return json(await Promise.all(T.map(async ([nome, ator, e]) => {
    try {
      const r = await fetch(`https://api.apify.com/v2/acts/${ator}/run-sync-get-dataset-items?timeout=50&maxTotalChargeUsd=0.03`, { method: 'POST', headers: h, body: JSON.stringify(e), signal: AbortSignal.timeout(55000) });
      const l = await r.json();
      return [nome, r.status, Array.isArray(l) ? l.map((p) => `${String(p.timestamp).slice(0, 10)} ${p.likesCount} ${p.error || ''}`) : l.error?.message];
    } catch (x) { return [nome, String(x.message)]; }
  })));
});
