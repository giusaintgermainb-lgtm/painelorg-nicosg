import { destravar, registrar, travar } from '../lib/banco.js';
import { lerInstagramPublico } from '../lib/apify.js';
import { classificarReels } from '../lib/classificar.js';
import { ehRotina, json, limpar, logado, protegido } from '../lib/sessao.js';

// O que o Windsor não tem: hashtags, grade do perfil e classificação das capas. Cada parte só roda se a chave dela existir.
export default protegido(async (req) => {
  if (!(req.method === 'GET' && ehRotina(req)) && !(req.method === 'POST' && logado(req))) return json({ erro: 'Sem permissão.' }, 401);
  const { APIFY_TOKEN: apify, GEMINI_API_KEY: gemini } = process.env;
  if (!apify && !gemini) return json({ ok: true, mensagem: 'Nenhuma integração configurada.' });
  if (!(await travar('extras'))) return json({ erro: 'Já há uma leitura em andamento.' }, 409);
  try {
    const prazo = Date.now() + 280000, textos = []; let ok = true;
    const [a, g] = await Promise.allSettled([apify ? lerInstagramPublico(prazo) : { textos: [], ok: true }, gemini ? classificarReels(prazo) : '']);
    if (a.status === 'fulfilled') { textos.push(...a.value.textos); ok &&= a.value.ok; } else { ok = false; textos.push('Instagram público: FALHOU (' + limpar(a.reason.message) + ')'); }
    if (g.status === 'fulfilled') textos.push(g.value); else { ok = false; textos.push('Classificação: FALHOU (' + limpar(g.reason.message) + ')'); }
    const mensagem = textos.filter(Boolean).join(' · ');
    if (mensagem) await registrar('extras', ok, mensagem);
    return json({ ok, mensagem }, ok ? 200 : 502);
  } finally { await destravar('extras').catch(() => {}); }
});
