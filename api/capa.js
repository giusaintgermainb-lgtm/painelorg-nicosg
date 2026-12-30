import { sql } from '../lib/banco.js';
import { json, logado, protegido } from '../lib/sessao.js';

export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  const [c] = await sql('select dados from capas where id = $1', [new URL(req.url).searchParams.get('c') || '']);
  if (!c) return json({ erro: 'Capa não encontrada.' }, 404);
  return new Response(c.dados, { headers: { 'content-type': 'image/webp', 'cache-control': 'private, max-age=604800' } });
});
