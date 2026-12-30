import pg from 'pg';
import { createHash } from 'node:crypto';
import { attachDatabasePool } from '@vercel/functions';

let pool, pronto;

export const METRICAS_DIA = ['visualizacoes', 'alcance', 'interacoes', 'novos_seguidores', 'deixaram_de_seguir', 'visitas', 'cliques', 'curtidas', 'comentarios', 'compartilhamentos', 'salvamentos', 'seguidores_total'];
export const DETALHES_POST = ['duracao_s', 'formato', 'abertura', 'texto_na_tela', 'cenario', 'tipo_video', 'excluida_em'];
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
alter table publicacoes
  add column if not exists duracao_s int, add column if not exists abertura text, add column if not exists texto_na_tela text,
  add column if not exists cenario text, add column if not exists tipo_video text, add column if not exists formato text,
  add column if not exists visto_em timestamptz, add column if not exists excluida_em timestamptz;
create table if not exists capas (id text primary key, dados bytea not null, em timestamptz not null default now());
create table if not exists leituras (
  em timestamptz primary key, seguidores bigint, posts_no_perfil int, reels_hoje int, feed_hoje int, novas int, excluidas_hoje int
);
create table if not exists extras (nome text primary key, dados jsonb not null, em timestamptz not null default now());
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
  pool = new pg.Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 15000 });
  attachDatabasePool(pool);
}

// Impressão digital do esquema: com ela gravada no banco, as próximas chamadas não repetem a criação das tabelas.
const VERSAO = createHash('sha256').update(ESQUEMA).digest('hex').slice(0, 16);

// Cria as tabelas na primeira vez. O bloqueio evita que duas chamadas simultâneas criem juntas.
async function preparar() {
  const pronto = await pool.query(`select 1 from extras where nome = 'esquema' and dados = to_jsonb($1::text)`, [VERSAO]).catch((e) => { if (e.code === '42P01') return { rowCount: 0 }; throw e; });
  if (pronto.rowCount) return;
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(72110326)');
    await c.query(ESQUEMA);
    await c.query(`insert into extras (nome, dados) values ('esquema', to_jsonb($1::text)) on conflict (nome) do update set dados = excluded.dados`, [VERSAO]);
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

export async function gravarPublicacoes(linhas, contar) {
  if (!linhas.length) return contar ? { total: 0, novas: 0 } : 0;
  const m = METRICAS_POST, d = DETALHES_POST, tipos = { duracao_s: 'int', excluida_em: 'timestamptz' };
  const r = await sql(
    `insert into publicacoes (codigo, tipo, publicado_em, link, legenda, ${[...m, ...d].join(', ')})
     select * from unnest($1::text[], $2::text[], $3::timestamptz[], $4::text[], $5::text[], ${m.map((_, i) => `$${i + 6}::bigint[]`).join(', ')}, ${d.map((c, i) => `$${i + 6 + m.length}::${tipos[c] || 'text'}[]`).join(', ')})
     on conflict (codigo) do update set
       tipo = excluded.tipo,
       link = coalesce(excluded.link, publicacoes.link),
       legenda = coalesce(excluded.legenda, publicacoes.legenda),
       ${[...m, ...d].map((c) => `${c} = coalesce(excluded.${c}, publicacoes.${c})`).join(',\n       ')},
       atualizado_em = case when excluded.visualizacoes is null then publicacoes.atualizado_em else now() end
     returning (xmax = 0) as nova`, colunas(linhas, [...m, ...d], ['codigo', 'tipo', 'publicado_em', 'link', 'legenda']));
  r.novas = r.filter((l) => l.nova).length;
  return contar ? { total: r.length, novas: r.novas } : r.length;
}

// Publicação lida agora no Windsor está no ar (mesmo que tenha sido dada como excluída antes).
export const marcarVistas = (codigos) => sql('update publicacoes set visto_em = now(), excluida_em = null where codigo = any($1::text[])', [codigos]);

// Só vale depois de uma leitura completa dos 30 dias. Muitas ausências juntas são falha de leitura, não exclusão.
export async function marcarExcluidas(inicio) {
  const janela = `tipo in ('reel', 'feed') and publicado_em > now() - interval '28 days' and visto_em is not null and excluida_em is null`;
  const [n] = await sql(`select count(*)::int as total, count(*) filter (where visto_em < $1)::int as faltam from publicacoes where ${janela}`, [inicio]);
  if (!n.faltam || n.faltam > Math.max(5, n.total * 0.1)) return 0;
  return (await sql(`update publicacoes set excluida_em = now() where ${janela} and visto_em < $1 returning 1`, [inicio])).length;
}

export async function gravarLeituras(linhas) {
  const nomes = ['seguidores', 'posts_no_perfil', 'reels_hoje', 'feed_hoje', 'novas', 'excluidas_hoje'];
  if (!linhas.length) return 0;
  return (await sql(`insert into leituras (em, ${nomes.join(', ')}) select * from unnest($1::timestamptz[], ${nomes.map((_, i) => `$${i + 2}::bigint[]`).join(', ')})
    on conflict (em) do update set ${nomes.map((n) => `${n} = coalesce(excluded.${n}, leituras.${n})`).join(', ')} returning 1`, colunas(linhas, nomes, ['em']))).length;
}

export const gravarCapa = (id, dados) => sql('insert into capas (id, dados) values ($1, $2) on conflict (id) do update set dados = excluded.dados, em = now()', [id, dados]);
export const lerExtra = async (nome) => (await sql('select dados, em from extras where nome = $1', [nome]))[0];
export const gravarExtra = (nome, dados) => sql('insert into extras (nome, dados) values ($1, $2) on conflict (nome) do update set dados = excluded.dados, em = now()', [nome, JSON.stringify(dados)]);

// Só uma atualização por vez. A trava vence sozinha em 5 minutos, caso o servidor caia no meio.
export async function travar(nome = 'atualizar') {
  const r = await sql(`insert into trava (nome, ate) values ($1, now() + interval '5 minutes')
    on conflict (nome) do update set ate = excluded.ate where trava.ate < now() returning 1`, [nome]);
  return r.length > 0;
}
export const destravar = (nome = 'atualizar') => sql('delete from trava where nome = $1', [nome]);

export const registrar = (tipo, ok, mensagem) =>
  sql('insert into registros (tipo, ok, mensagem) values ($1, $2, $3)', [tipo, ok, String(mensagem).slice(0, 500)]);
