// Temporário: resumo da última leitura das hashtags, sem gastar outra.
import { lerReferencia } from '../lib/apify.js';
import { json, logado, protegido } from '../lib/sessao.js';
export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  const r = await fetch('https://api.apify.com/v2/acts/apify~instagram-hashtag-scraper/runs/last/dataset/items', { headers: { authorization: 'Bearer ' + process.env.APIFY_TOKEN } });
  const l = await r.json(), agora = new Date().toISOString();
  if (!Array.isArray(l)) return json({ status: r.status });
  const u = await (await fetch('https://api.apify.com/v2/acts/apify~instagram-hashtag-scraper/runs/last', { headers: { authorization: 'Bearer ' + process.env.APIFY_TOKEN } })).json();
  const c = await (await fetch('https://api.apify.com/v2/users/me', { headers: { authorization: 'Bearer ' + process.env.APIFY_TOKEN } })).json();
  return json({ total: l.length, plano: c.data?.plan?.id, custo: u.data?.usageTotalUsd, estado: u.data?.status, aviso: u.data?.statusMessage, itens: l.map((p) => [p.inputUrl || p.url || null, p.shortCode || null, String(p.timestamp).slice(0, 10), p.type, p.likesCount, !!p.displayUrl, !!lerReferencia(p, agora), p.error || p.errorDescription || undefined]), campos: Object.keys(l[0] || {}) });
});
