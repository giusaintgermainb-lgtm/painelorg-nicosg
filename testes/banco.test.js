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
  await sql('truncate conta_diario, publicacoes, registros, tentativas, trava'); // recomeça vazio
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
    const { formato, dias, publicacoes } = await ler();
    await sql('truncate conta_diario, publicacoes');
    assert.equal((await importar(req('POST', JSON.stringify({ formato, dias, publicacoes }), { cookie }))).status, 200);
    const n = await ler();
    assert.deepEqual([n.dias, n.publicacoes], [dias, publicacoes]);
    assert.equal((await importar(req('POST', '{"formato":"outro"}', { cookie }))).status, 400);
  });
});
