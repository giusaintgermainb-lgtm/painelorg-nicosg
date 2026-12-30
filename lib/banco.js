import pg from 'pg';
import { attachDatabasePool } from '@vercel/functions';

let pool, pronto;

export const METRICAS_DIA = ['visualizacoes', 'alcance', 'interacoes', 'novos_seguidores', 'deixaram_de_seguir', 'visitas', 'cliques', 'curtidas', 'comentarios', 'compartilhamentos', 'salvamentos', 'seguidores_total'];
export const METRICAS_POST = ['visualizacoes', 'alcance', 'curtidas', 'comentarios', 'compartilhamentos', 'salvamentos'];

const ESQUEMA = `
create table if not exists conta_diario (
  data date primary key,
  ${METRICAS_DIA.map((m) => `${m} bigint`).join(',\n  ')},
  origem text not null,
  atualizado_em timestamptz not null default now()
);
create table if not exists publicacoes (
  codigo text primary key,
  tipo text not null,
  publicado_em timestamptz not null,
  link text,
  legenda text,
  ${METRICAS_POST.map((m) => `${m} bigint`).join(',\n  ')},
  atualizado_em timestamptz not null default now()
);
create index if not exists publicacoes_data on publicacoes (publicado_em);
create table if not exists registros (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  tipo text not null,
  ok boolean not null,
  mensagem text not null
);
create table if not exists trava (nome text primary key, ate timestamptz not null);
create table if not exists tentativas (quem text not null, em timestamptz not null default now());
`;

function abrir() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('O banco de dados não está conectado: falta DATABASE_URL.');
  pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000 });
  attachDatabasePool(pool);
}

// Cria as tabelas na primeira vez. O bloqueio evita que duas chamadas simultâneas criem juntas.
async function preparar() {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(72110326)');
    await c.query(ESQUEMA);
    await c.query('commit');
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally { c.release(); }
}

export async function sql(texto, valores) {
  if (!pool) abrir();
  pronto ??= preparar().catch((e) => { pronto = undefined; throw e; });
  await pronto;
  return (await pool.query(texto, valores)).rows;
}

const colunas = (linhas, nomes, base) => [...base, ...nomes].map((n) => linhas.map((l) => l[n] ?? null));

// Regra de ouro: um valor vazio nunca apaga um valor já guardado, e nenhuma linha é excluída.
// 'business_suite' é o dado conferido: o Windsor só completa o que estiver vazio nele.
export async function gravarDias(linhas) {
  if (!linhas.length) return 0;
  const m = METRICAS_DIA;
  const r = await sql(
    `insert into conta_diario (data, origem, ${m.join(', ')})
     select * from unnest($1::date[], $2::text[], ${m.map((_, i) => `$${i + 3}::bigint[]`).join(', ')})
     on conflict (data) do update set
       ${m.map((c) => `${c} = case when conta_diario.origem = 'business_suite' and excluded.origem <> 'business_suite'
         then coalesce(conta_diario.${c}, excluded.${c}) else coalesce(excluded.${c}, conta_diario.${c}) end`).join(',\n       ')},
       origem = case when conta_diario.origem = 'business_suite' then 'business_suite' else excluded.origem end,
       atualizado_em = now()
     returning 1`, colunas(linhas, m, ['data', 'origem']));
  return r.length;
}

export async function gravarPublicacoes(linhas) {
  if (!linhas.length) return 0;
  const m = METRICAS_POST;
  const r = await sql(
    `insert into publicacoes (codigo, tipo, publicado_em, link, legenda, ${m.join(', ')})
     select * from unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[], $5::text[], ${m.map((_, i) => `$${i + 6}::bigint[]`).join(', ')})
     on conflict (codigo) do update set
       tipo = excluded.tipo,
       link = coalesce(excluded.link, publicacoes.link),
       legenda = coalesce(excluded.legenda, publicacoes.legenda),
       ${m.map((c) => `${c} = coalesce(excluded.${c}, publicacoes.${c})`).join(',\n       ')},
       atualizado_em = now()
     returning 1`, colunas(linhas, m, ['codigo', 'tipo', 'publicado_em', 'link', 'legenda']));
  return r.length;
}

// Só uma atualização por vez. A trava vence sozinha em 5 minutos, caso o servidor caia no meio.
export async function travar() {
  const r = await sql(`insert into trava (nome, ate) values ('atualizar', now() + interval '5 minutes')
    on conflict (nome) do update set ate = excluded.ate where trava.ate < now() returning 1`);
  return r.length > 0;
}
export const destravar = () => sql(`delete from trava where nome = 'atualizar'`);

export const registrar = (tipo, ok, mensagem) =>
  sql('insert into registros (tipo, ok, mensagem) values ($1, $2, $3)', [tipo, ok, String(mensagem).slice(0, 500)]);
