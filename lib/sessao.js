import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { sql } from './banco.js';

const DIAS = 30;
const resumo = (t) => createHash('sha256').update(String(t)).digest();
export const iguais = (a, b) => timingSafeEqual(resumo(a), resumo(b));

function chave() {
  const { SENHA_PAINEL: s, CRON_SECRET: c } = process.env;
  if (!s || s.length < 8) throw new Error('Cadastre SENHA_PAINEL com pelo menos 8 caracteres.');
  if (!c || c.length < 16) throw new Error('Cadastre CRON_SECRET com pelo menos 16 caracteres.');
  return resumo(s + '\n' + c); // trocar a senha derruba todas as sessões
}
const assinar = (v) => createHmac('sha256', chave()).update(v).digest('hex');
const cookie = (v, idade) => `sg=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${idade}`;

export const cookieNovo = () => { const v = String(Date.now() + DIAS * 864e5); return cookie(v + '.' + assinar(v), DIAS * 86400); };
export const cookieVazio = () => cookie('', 0);

export function logado(req) {
  const [v, a] = (/(?:^|;\s*)sg=([^;]+)/.exec(req.headers.get('cookie') || '')?.[1] || '').split('.');
  return !!v && !!a && Number(v) > Date.now() && iguais(a, assinar(v));
}
export const ehRotina = (req) => {
  const c = process.env.CRON_SECRET;
  return !!c && c.length >= 16 && iguais(req.headers.get('authorization') || '', 'Bearer ' + c);
};

export async function entrar(req, senha) {
  const certa = chave();
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'desconhecido';
  const quem = createHmac('sha256', certa).update(ip).digest('hex').slice(0, 24);
  await sql(`delete from tentativas where em < now() - interval '1 day'`);
  const [{ n }] = await sql(`select count(*)::int n from tentativas where quem = $1 and em > now() - interval '15 minutes'`, [quem]);
  if (n >= 10) return 'bloqueado';
  if (iguais(senha, process.env.SENHA_PAINEL)) return 'ok';
  await sql('insert into tentativas (quem) values ($1)', [quem]);
  return 'errada';
}

export const json = (corpo, status = 200, extra = {}) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra } });

// Erros esperados viram mensagem; o detalhe fica só nos logs da Vercel, sem a chave do Windsor.
export const protegido = (fn) => ({
  async fetch(req) {
    try { return await fn(req); } catch (e) {
      console.error(limpar(e.stack || e));
      return json({ erro: e.publico ? limpar(e.message) : /^(Cadastre|O banco)/.test(e.message) ? e.message : 'Algo falhou no servidor. Veja os logs na Vercel.' }, e.status || 500);
    }
  },
});
export function limpar(t) {
  let s = String(t);
  for (const k of ['WINDSOR_API_KEY', 'SENHA_PAINEL', 'CRON_SECRET', 'DATABASE_URL', 'APIFY_TOKEN', 'GEMINI_API_KEY']) if (process.env[k]) s = s.split(process.env[k]).join('***');
  return s;
}
export const falha = (mensagem, status = 400) => Object.assign(new Error(mensagem), { publico: true, status });
