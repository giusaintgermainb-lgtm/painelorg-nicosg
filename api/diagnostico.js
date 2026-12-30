// Temporário: compara formas de buscar posts recentes, com amostras de poucos centavos do crédito gratuito.
import { json, logado, protegido } from '../lib/sessao.js';
const T = [
  ['marcados', 'apify~instagram-tagged-scraper', { username: ['saintgermain'], resultsLimit: 8 }],
  ['mencoes', 'apify~instagram-scraper', { directUrls: ['https://www.instagram.com/saintgermain/'], resultsType: 'mentions', resultsLimit: 8 }],
  ['perfis', 'apify~instagram-profile-scraper', { usernames: ['nerddotempo', 'li.garimpa', 'nvacessorios_'] }],
];
export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  const h = { authorization: 'Bearer ' + process.env.APIFY_TOKEN, 'content-type': 'application/json' };
  return json(await Promise.all(T.map(async ([nome, ator, e]) => {
    try {
      const r = await fetch(`https://api.apify.com/v2/acts/${ator}/run-sync-get-dataset-items?timeout=50&maxTotalChargeUsd=0.03`, { method: 'POST', headers: h, body: JSON.stringify(e), signal: AbortSignal.timeout(55000) });
      const l = await r.json();
      return [nome, r.status, Array.isArray(l) ? l.map((p) => (p.latestPosts ? [p.username, p.private, p.latestPosts.length, ...p.latestPosts.map((q) => `${String(q.timestamp).slice(0, 10)} ${q.likesCount} ${q.type} ${!!q.displayUrl} ${q.ownerUsername}`)] : `${String(p.timestamp).slice(0, 10)} ${p.likesCount} ${p.ownerUsername} ${!!p.displayUrl} ${p.shortCode} ${p.error || ''} ${String(p.caption || '').slice(0, 60)}`)) : l.error?.message];
    } catch (x) { return [nome, String(x.message)]; }
  })));
});
