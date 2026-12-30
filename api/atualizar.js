import { sql, travar, destravar } from '../lib/banco.js';
import { atualizar } from '../lib/windsor.js';
import { ehRotina, json, logado, protegido } from '../lib/sessao.js';

// GET: rotina diária da Vercel (com CRON_SECRET). POST: botão "Atualizar agora" (com login).
export default protegido(async (req) => {
  const rotina = req.method === 'GET' && ehRotina(req);
  if (!rotina && !(req.method === 'POST' && logado(req))) return json({ erro: 'Sem permissão.' }, 401);
  if (!rotina) {
    const [r] = await sql(`select 1 from registros where tipo in ('manual', 'diaria') and ok and em > now() - interval '10 minutes' limit 1`);
    if (r) return json({ erro: 'Os dados foram atualizados há menos de 10 minutos.' }, 429);
  }
  if (!(await travar())) return json({ erro: 'Já há uma atualização em andamento. Ela termina em alguns minutos.' }, 409);
  try {
    const r = await atualizar(rotina ? 'diaria' : 'manual');
    return json(r, r.ok ? 200 : 502);
  } finally { await destravar().catch(() => {}); }
});
