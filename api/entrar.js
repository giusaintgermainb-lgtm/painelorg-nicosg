import { entrar, cookieNovo, cookieVazio, json, protegido } from '../lib/sessao.js';

export default protegido(async (req) => {
  if (req.method === 'DELETE') return json({ ok: true }, 200, { 'set-cookie': cookieVazio() });
  if (req.method !== 'POST') return json({ erro: 'Método não aceito.' }, 405);
  const { senha } = await req.json().catch(() => ({}));
  const r = await entrar(req, typeof senha === 'string' ? senha : '');
  if (r === 'bloqueado') return json({ erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' }, 429);
  if (r !== 'ok') return json({ erro: 'Senha incorreta.' }, 401);
  return json({ ok: true }, 200, { 'set-cookie': cookieNovo() });
});
