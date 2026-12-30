import { sql } from '../lib/banco.js';
import { json, logado, protegido } from '../lib/sessao.js';

// Várias capas numa consulta só: o navegador junta os pedidos (public/sw.js) para poupar o banco.
export default protegido(async (req) => {
  if (!logado(req)) return json({ erro: 'Entre com a senha.' }, 401);
  const ids = [...new Set((new URL(req.url).searchParams.get('c') || '').split(',').filter((c) => /^[\w-]{3,80}$/.test(c)))].slice(0, 24);
  const l = await sql('select id, dados from capas where id = any($1::text[])', [ids]);
  return json(Object.fromEntries(l.map((c) => [c.id, c.dados.toString('base64')])));
});
