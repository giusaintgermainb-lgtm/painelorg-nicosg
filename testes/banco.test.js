// Precisa de um Postgres de teste: TESTE_DATABASE_URL. Nunca aponte para o banco real.
import test from 'node:test';
import assert from 'node:assert/strict';

const url = process.env.TESTE_DATABASE_URL;
test('banco, login, importação e Windsor', { skip: !url }, async (t) => {
  Object.assign(process.env, { DATABASE_URL: url, SENHA_PAINEL: 'senha-de-teste', CRON_SECRET: 'segredo-de-teste-123456', WINDSOR_API_KEY: 'CHAVE-SECRETA', WINDSOR_CONTA: '1' });
  const { sql, gravarDias } = await import('../lib/banco.js');
  const { hojeBR, somaDias } = await import('../lib/datas.js');
  const api = async (n) => (await import(`../api/${n}.js`)).default.fetch;
  const [entrar, dados, atualizar, importar] = await Promise.all(['entrar', 'dados', 'atualizar', 'importar'].map(api));
  const req = (m, corpo, h = {}) => new Request('http://x/', { method: m, body: corpo, headers: h });
  await sql('truncate conta_diario, publicacoes, registros, tentativas, trava, capas, leituras, extras'); // recomeça vazio
  const hoje = hojeBR(), d = (n) => somaDias(hoje, -n);

  await t.test('sem login nada abre', async () => {
    assert.equal((await dados(req('GET'))).status, 401);
    assert.equal((await importar(req('POST', 'x'))).status, 401);
    assert.equal((await atualizar(req('POST'))).status, 401);
    assert.equal((await atualizar(req('GET', undefined, { authorization: 'Bearer errado' }))).status, 401);
    assert.equal((await dados(req('GET', undefined, { cookie: `sg=${Date.now() + 1e9}.abc` }))).status, 401);
  });

  let cookie;
  await t.test('login: senha errada, bloqueio e senha certa', async () => {
    const tenta = (senha, ip) => entrar(req('POST', JSON.stringify({ senha }), { 'x-forwarded-for': ip }));
    for (let i = 0; i < 10; i++) assert.equal((await tenta('nao', '9.9.9.9')).status, 401);
    assert.equal((await tenta('senha-de-teste', '9.9.9.9')).status, 429);
    const r = await tenta('senha-de-teste', '8.8.8.8');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
    cookie = r.headers.get('set-cookie').split(';')[0];
    assert.equal((await dados(req('GET', undefined, { cookie }))).status, 200);
  });

  const ler = async () => (await dados(req('GET', undefined, { cookie }))).json();
  const dia = async (x) => (await ler()).dias.find((l) => l.data === x);
  const serie = (nome, linhas) => `sep=,\n"${nome}"\n"Data","Primary"\n` + linhas.map(([a, v]) => `"${a}T00:00:00","${v}"`).join('\n');

  await t.test('importa séries do Business Suite, inclusive em UTF-16', async () => {
    assert.equal((await importar(req('POST', serie('Visualizações', [[d(5), 100], [d(40), 77]]), { cookie }))).status, 200);
    const u16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(serie('Cliques no link do Instagram', [[d(5), 9]]), 'utf16le')]);
    assert.equal((await importar(req('POST', u16, { cookie }))).status, 200);
    const l = await dia(d(5));
    assert.deepEqual([l.visualizacoes, l.cliques, l.alcance], [100, 9, null]);
    assert.equal((await importar(req('POST', 'qualquer coisa', { cookie }))).status, 400);
  });

  const original = globalThis.fetch;
  const windsor = (f) => { globalThis.fetch = async (u) => { const r = f(new URL(u)); return new Response(JSON.stringify(r), { status: r.error ? 400 : 200 }); }; };
  t.after(() => { globalThis.fetch = original; });

  await t.test('Windsor completa o que falta e não troca o dado conferido', async () => {
    windsor((u) => {
      const c = u.searchParams.get('fields');
      if (c.includes('follower_count_1d')) return { data: [{ account_id: '123456', date: d(5), views: 999, reach: 50, follower_count_1d: 4, follows_and_unfollows: 7 }, { account_id: '123456', date: d(1), views: 30, reach: 20, follower_count_1d: 0 }] };
      if (c.includes('media_shortcode')) return { data: [{ account_id: '123456', media_shortcode: 'AbCdE1', timestamp: d(1) + 'T10:00:00+0000', media_product_type: 'REELS', media_views: 10, media_like_count: 3 }] };
      if (c.includes('story_id')) return { data: [{ account_id: '123456', story_id: null, story_timestamp: null }] };
      return { data: [{ account_id: '123456', date: hoje, followers_count: 1000 }] };
    });
    const r = await atualizar(req('GET', undefined, { authorization: 'Bearer segredo-de-teste-123456' }));
    assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
    const l = await dia(d(5));
    assert.deepEqual([l.visualizacoes, l.alcance, l.deixaram_de_seguir, l.origem], [100, 50, 3, 'business_suite']);
    assert.equal((await dia(d(1))).novos_seguidores, null);
    assert.equal((await dia(hoje)).seguidores_total, 1000);
    assert.equal((await dia(d(40))).visualizacoes, 77, 'dia fora da janela continua guardado');
    assert.equal((await atualizar(req('POST', undefined, { cookie }))).status, 429, 'botão respeita o intervalo');
  });

  await t.test('publicações vão em partes: uma que falha não perde as outras', async () => {
    await sql('delete from registros');
    let pedidas = 0;
    windsor((u) => {
      const c = u.searchParams.get('fields'), ate = u.searchParams.get('date_to');
      if (!c.includes('media_shortcode')) return { data: [] };
      pedidas++;
      return ate === d(3) ? { error: 'instável' } : { data: [{ account_id: '123456', media_shortcode: 'Parte_' + ate, timestamp: ate + 'T15:00:00+0000', media_product_type: 'REELS', media_views: 5 }] };
    });
    const r = await atualizar(req('POST', undefined, { cookie }));
    assert.equal(r.status, 502);
    assert.match((await r.json()).mensagem, /10 guardadas, faltou/);
    assert.equal(pedidas, 11);
    const cods = (await ler()).publicacoes.map((p) => p.codigo);
    assert.ok(cods.includes('Parte_' + hoje) && cods.includes('Parte_' + d(30)) && !cods.includes('Parte_' + d(3)));
  });

  await t.test('duas atualizações não rodam juntas', async () => {
    await sql("insert into trava values ('atualizar', now() + interval '1 minute')");
    assert.equal((await atualizar(req('POST', undefined, { cookie }))).status, 409);
    await sql('delete from trava');
  });

  await t.test('valor vazio não apaga o que já existe', async () => {
    await gravarDias([{ data: d(1), origem: 'windsor', visualizacoes: null, alcance: 21 }]);
    const l = await dia(d(1));
    assert.deepEqual([l.visualizacoes, l.alcance], [30, 21]);
  });

  await t.test('aviso de cota ou erro do Windsor não entra no banco nem mostra a chave', async () => {
    const antes = JSON.stringify((await ler()).dias);
    await sql('delete from registros');
    windsor(() => ({ data: [{ account_id: 'Your plan quota was exceeded', date: d(2), views: 0 }] }));
    let r = await atualizar(req('POST', undefined, { cookie }));
    assert.equal(r.status, 502);
    windsor(() => ({ error: 'Please check the API key used: CHAVE-SECRETA' }));
    r = await atualizar(req('POST', undefined, { cookie }));
    const texto = JSON.stringify(await r.json()) + JSON.stringify((await ler()).registros);
    assert.ok(!texto.includes('CHAVE-SECRETA'));
    assert.equal(JSON.stringify((await ler()).dias), antes);
  });

  await t.test('a cópia de segurança volta igual', async () => {
    const { formato, dias, publicacoes } = await ler(), semHora = ({ atualizado_em, ...x }) => x;
    await sql('truncate conta_diario, publicacoes');
    assert.equal((await importar(req('POST', JSON.stringify({ formato, dias, publicacoes }), { cookie }))).status, 200);
    const n = await ler();
    assert.deepEqual([n.dias, n.publicacoes.map(semHora)], [dias, publicacoes.map(semHora)]);
    assert.equal((await importar(req('POST', '{"formato":"outro"}', { cookie }))).status, 400);
  });

  await t.test('exclusão, capas, leituras e referências', async () => {
    const sharp = (await import('sharp')).default;
    const foto = await sharp({ create: { width: 90, height: 160, channels: 3, background: '#123' } }).jpeg().toBuffer();
    await sql('truncate publicacoes, registros, leituras, capas');
    let some = false, pedidos = [];
    globalThis.fetch = async (u) => {
      u = new URL(u);
      if (u.hostname.endsWith('cdninstagram.com')) { pedidos.push(u.href); return new Response(foto); }
      const c = u.searchParams.get('fields');
      if (c.includes('followers_count')) return new Response(JSON.stringify({ data: [{ account_id: '123456', followers_count: 50, media_count: 9 }] }));
      if (!c.includes('media_shortcode') || u.searchParams.get('date_to') !== d(3)) return new Response('{"data":[]}');
      const p = (cod, host) => ({ account_id: '123456', media_shortcode: cod, timestamp: d(4) + 'T15:00:00+0000', media_product_type: 'REELS', media_thumbnail_url: `https://${host}/${cod}.jpg` });
      return new Response(JSON.stringify({ data: [p('Fica1', 'a.cdninstagram.com'), ...(some ? [] : [p('Some1', 'malicioso.example')])] }));
    };
    await atualizar(req('POST', undefined, { cookie }));
    some = true; await sql('delete from registros');
    const r = await atualizar(req('POST', undefined, { cookie }));
    assert.equal(r.status, 200, JSON.stringify(await r.clone().json()));
    const l = await ler(), por = Object.fromEntries(l.publicacoes.map((p) => [p.codigo, p]));
    assert.ok(por.Some1.excluida_em && !por.Fica1.excluida_em);
    assert.deepEqual([por.Fica1.capa, por.Some1.capa, pedidos.length], [true, false, 1], 'só baixa do Instagram, uma vez');
    assert.deepEqual([l.leituras.length, l.leituras[0].seguidores, l.leituras[0].posts_no_perfil], [2, 50, 9]);
    const capa = await api('capa'), q = (c, k) => capa(new Request('http://x/?c=' + c, { headers: k ? { cookie } : {} }));
    assert.deepEqual([(await q('Fica1')).status, (await q('Fica1', 1)).status, (await q('nada', 1)).status], [401, 200, 404]);
    const lote = await api('capas');
    assert.equal((await lote(new Request('http://x/?c=Fica1'))).status, 401);
    assert.deepEqual(Object.keys(await (await lote(new Request("http://x/?c=Fica1,nada,x';drop", { headers: { cookie } }))).json()), ['Fica1']);
    const webp = Buffer.from(await (await q('Fica1', 1)).arrayBuffer()).toString('base64');
    const j = { formato: 'painel-instagram-1', dias: [], publicacoes: [], leituras: [{ em: '2026-12-17T10:00:00-03:00', seguidores: 7 }], tendencias: [{ codigo: 'x', secao: 'trend', sprite: 'tr-1' }], capas: { 'tr-1': webp, 'tr-2': Buffer.from('<script>').toString('base64') } };
    assert.equal((await importar(req('POST', JSON.stringify(j), { cookie }))).status, 200);
    const n = await ler();
    assert.deepEqual([n.leituras.length, n.tendencias[0].codigo], [3, 'x']);
    assert.deepEqual([(await q('tr-1', 1)).status, (await q('tr-2', 1)).status], [200, 404], 'só aceita imagem');
  });

  await t.test('hashtags, feed e classificação', async () => {
    const extras = await api('extras'), sharp = (await import('sharp')).default;
    const webp = await sharp({ create: { width: 9, height: 12, channels: 3, background: '#123' } }).webp().toBuffer(), agora = new Date().toISOString();
    assert.equal((await extras(req('POST'))).status, 401);
    assert.match((await (await extras(req('POST', undefined, { cookie }))).json()).mensagem, /Nenhuma/);
    Object.assign(process.env, { APIFY_TOKEN: 'TOKEN-APIFY', GEMINI_API_KEY: 'CHAVE-GEMINI' });
    t.after(() => { delete process.env.APIFY_TOKEN; delete process.env.GEMINI_API_KEY; });
    await sql(`update publicacoes set abertura = null`);
    let rodadas = 0, resposta = { n: 1, abertura: 'Pulso em close', texto_na_tela: 'Sem texto na tela', cenario: 'Barco e mar', tipo_video: 'Oferta ou preço' };
    const p = (shortCode, tag, caption, mais) => ({ shortCode, inputUrl: `https://www.instagram.com/explore/tags/${tag}`, caption, timestamp: agora, likesCount: 5, commentsCount: 2, type: 'Video', ownerUsername: 'perfil.x', displayUrl: 'https://a.cdninstagram.com/x.jpg', ...mais });
    globalThis.fetch = async (u, o) => {
      u = new URL(u);
      if (u.hostname === 'api.apify.com') {
        rodadas++; assert.equal(u.searchParams.has('token'), false); assert.ok(Number(u.searchParams.get('maxTotalChargeUsd')) <= 0.15);
        return new Response(JSON.stringify(u.pathname.includes('profile') ? JSON.parse(o.body).usernames[0] !== 'saintgermain' ? [{ latestPosts: [p('Nicho2', '', 'Novo relógio #relogiofeminino'), p('Pessoal', '', 'minhas férias')] }] : [{ latestPosts: [{ shortCode: 'Fixo12', type: 'Sidecar', isPinned: true, displayUrl: 'https://a.cdninstagram.com/x.jpg' }] }]
          : [p('Nicho1', 'relogiofeminino', 'lindo relógio', { likesCount: -1 }), p('Marca1', 'relogiofeminino', 'amo este óculos da Saint Germain'), p('Paris1', 'saintgermain', 'Paris'), p('Velho1', 'oculosdesol', 'x', { timestamp: '2020-01-01T00:00:00Z' })]), { status: 201 });
      }
      if (u.hostname.startsWith('generativelanguage')) { assert.equal(o.headers['x-goog-api-key'], 'CHAVE-GEMINI'); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '```json\n' + JSON.stringify([resposta]) + '\n```' }] } }] })); }
      return new Response(webp);
    };
    resposta.cenario = 'Marte';
    let r = await (await extras(req('POST', undefined, { cookie }))).json();
    assert.equal(r.ok, true, r.mensagem);
    let l = await ler();
    assert.equal(l.publicacoes.filter((x) => x.abertura).length, 0, 'resposta fora da lista não entra');
    const s = Object.fromEntries(l.tendencias.map((x) => [x.codigo, x]));
    assert.deepEqual([s.Nicho1.secao, s.Nicho1.fonte, s.Nicho1.curtidas, s.Marca1.secao, s.Nicho2.fonte, s.Paris1, s.Velho1, s.Pessoal], ['trend', 'Relógios', '', 'em_alta_sg', '#relogiofeminino', undefined, undefined, undefined]);
    assert.deepEqual([l.feed[0].codigo, l.feed[0].fixado], ['Fixo12', true]);
    resposta.cenario = 'Barco e mar';
    r = await (await extras(req('GET', undefined, { authorization: 'Bearer segredo-de-teste-123456' }))).json();
    assert.equal(r.mensagem, '1 capas classificadas'); assert.equal(rodadas, 3, 'Apify só uma vez por dia');
    l = await ler(); assert.equal(l.publicacoes.find((x) => x.abertura).cenario, 'Barco e mar');
    assert.ok(!JSON.stringify(l).includes('TOKEN-APIFY'));
  });
});
