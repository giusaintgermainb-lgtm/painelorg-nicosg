import { sql, DETALHES_POST, METRICAS_DIA, METRICAS_POST } from '../lib/banco.js';
import { json, logado, protegido } from '../lib/sessao.js';

const numeros = (l, nomes) => { for (const n of nomes) if (l[n] !== null) l[n] = Number(l[n]); return l; };

export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  if (req.method !== 'GET') return json({ erro: 'Método não aceito.' }, 405);
  const [dias, publicacoes, leituras, extras, registros] = await Promise.all([
    sql(`select to_char(data, 'YYYY-MM-DD') as data, origem, ${METRICAS_DIA.join(', ')} from conta_diario order by data`),
    sql(`select codigo, tipo, publicado_em, link, legenda, ${[...METRICAS_POST, ...DETALHES_POST].join(', ')}, atualizado_em, exists (select 1 from capas c where c.id = p.codigo) as capa from publicacoes p order by publicado_em`),
    sql(`select * from leituras order by em`),
    sql(`select nome, dados from extras where nome in ('tendencias', 'feed')`),
    sql(`select em, tipo, ok, mensagem from registros order by id desc limit 15`),
  ]);
  return json({ formato: 'painel-instagram-1', dias: dias.map((l) => numeros(l, METRICAS_DIA)), publicacoes: publicacoes.map((l) => numeros(l, METRICAS_POST)), leituras: leituras.map((l) => numeros(l, ['seguidores'])), tendencias: extras.find((e) => e.nome === 'tendencias')?.dados || [], feed: extras.find((e) => e.nome === 'feed')?.dados || [],
    integracoes: { apify: !!process.env.APIFY_TOKEN, gemini: !!process.env.GEMINI_API_KEY }, registros });
});
