import { sql, METRICAS_DIA, METRICAS_POST } from '../lib/banco.js';
import { json, logado, protegido } from '../lib/sessao.js';

const numeros = (l, nomes) => { for (const n of nomes) if (l[n] !== null) l[n] = Number(l[n]); return l; };

export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  if (req.method !== 'GET') return json({ erro: 'Método não aceito.' }, 405);
  const [dias, publicacoes, registros] = await Promise.all([
    sql(`select to_char(data, 'YYYY-MM-DD') as data, origem, ${METRICAS_DIA.join(', ')} from conta_diario order by data`),
    sql(`select codigo, tipo, publicado_em, link, legenda, ${METRICAS_POST.join(', ')} from publicacoes order by publicado_em`),
    sql(`select em, tipo, ok, mensagem from registros order by id desc limit 15`),
  ]);
  return json({ formato: 'painel-instagram-1', dias: dias.map((l) => numeros(l, METRICAS_DIA)), publicacoes: publicacoes.map((l) => numeros(l, METRICAS_POST)), registros });
});
