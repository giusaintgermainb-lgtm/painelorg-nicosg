import test from 'node:test';
import assert from 'node:assert/strict';
import { lerBusinessSuite, lerCSV } from '../lib/arquivos.js';
import { instante } from '../lib/datas.js';
import { lerDia, lerPublicacao, lerStory } from '../lib/windsor.js';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { duracaoDoVideo } from '../lib/windsor.js';

test('CSV com aspas, vírgulas e quebras de linha', () => assert.deepEqual(lerCSV('sep=,\r\n"a","b, ""c"""\r\n"1","x\ny"\r\n\r\n'), [['a', 'b, "c"'], ['1', 'x\ny']]));
test('série diária: reconhece a métrica, ignora hoje e marca os dias recentes como provisórios', () => {
  const r = lerBusinessSuite('\uFEFFsep=,\n"Seguidores no Instagram"\n"Data","Primary"\n"2026-01-01T00:00:00","5"\n"2026-01-09T00:00:00","7"\n"2026-01-10T00:00:00","1"\n', '2026-01-10');
  assert.deepEqual(r.dias, [{ data: '2026-01-01', novos_seguidores: 5, origem: 'business_suite' }, { data: '2026-01-09', novos_seguidores: 7, origem: 'provisorio' }]);
});
test('métrica desconhecida é recusada', () => assert.throws(() => lerBusinessSuite('"Outra coisa"\n"Data","Primary"\n"2026-01-01T00:00:00","5"', '2026-02-01'), /Não reconheci/));
test('horário do Business Suite sai do Pacífico, com e sem horário de verão', () => {
  assert.equal(instante(2026, 1, 3, 15, 55, 'America/Los_Angeles'), '2026-01-03T23:55:00.000Z');
  assert.equal(instante(2026, 7, 3, 15, 55, 'America/Los_Angeles'), '2026-07-03T22:55:00.000Z');
});
test('Windsor: zero de seguidores vira vazio e o dia de hoje fica de fora', () => {
  const l = { date: '2026-01-05', views: 10, reach: 5, follower_count_1d: 0, follows_and_unfollows: null };
  assert.equal(lerDia(l, '2026-01-06').novos_seguidores, null);
  assert.equal(lerDia(l, '2026-01-05'), null);
  assert.equal(lerDia({ ...l, follower_count_1d: 8, follows_and_unfollows: 11 }, '2026-01-06').deixaram_de_seguir, 3);
  assert.equal(lerDia({ date: '2026-01-05', views: 0, reach: 0 }, '2026-01-06'), null);
});
test('Windsor: publicação e story vazios são ignorados', () => {
  assert.equal(lerPublicacao({ timestamp: null }), null);
  assert.equal(lerStory({ story_id: null }), null);
  assert.equal(lerPublicacao({ media_shortcode: 'Abc_-12', timestamp: '2026-01-05T10:00:00+0000', media_product_type: 'REELS' }).tipo, 'reel');
});
const janela = {}; vm.runInNewContext(readFileSync(new URL('../public/dados.js', import.meta.url), 'utf8'), { window: janela, Intl, Date });
const post = (x) => ({ codigo: 'a', tipo: 'reel', publicado_em: '2026-12-30T02:30:00Z', legenda: 'Oi', atualizado_em: '2026-12-30T12:00:00Z', ...x });
test('telas: fuso de Brasília, legenda, duração e meses', () => {
  const d = janela.SGDados({
    dias: [{ data: '2026-12-28', visualizacoes: 10, alcance: 4, visitas: 3 }, { data: '2026-12-29', visualizacoes: 20, alcance: 6, visitas: null }],
    publicacoes: [post({ legenda: 'Qual seu favorito? 40% OFF #natal', duracao_s: 12, curtidas: 5 }), post({ codigo: 'b', tipo: 'story' }), post({ codigo: 'c', excluida_em: '2026-12-30T10:00:00Z' })],
    leituras: [], tendencias: [], registros: [],
  });
  assert.deepEqual([d.publicacoes[0].data, d.publicacoes[0].hora], ['2026-12-29', '23:30']);
  const e = d.estrutura[0];
  assert.deepEqual([e.chamada, e.preco, e.duracao, e.hashtags], ['Pede comentário ou envio', 'Com preço ou desconto', '11 a 15 s', '#natal']);
  assert.equal(d.historico_ano.length, 1, 'excluída não entra');
  const m = d.geral_meses[0];
  assert.deepEqual([m.views, m.alcance_soma, m.visitas, m.visitas_ate, m.cliques, m.stories], [30, 10, 3, '2026-12-28', undefined, 1]);
});
test('duração sai do endereço do vídeo', () => {
  assert.equal(duracaoDoVideo('https://x.cdninstagram.com/a.mp4?efg=' + Buffer.from('{"duration_s":13}').toString('base64')), 13);
  assert.equal(duracaoDoVideo('https://x.cdninstagram.com/a.mp4'), null);
  assert.equal(duracaoDoVideo(null), null);
});
test('estáticos: formato do post e conjunto separado dos reels', async () => {
  const { lerAntigo } = await import('../lib/apify.js');
  assert.equal(lerPublicacao({ media_shortcode: 'Abc_-12', timestamp: '2026-01-05T10:00:00+0000', media_product_type: 'FEED', media_type: 'IMAGE' }).formato, 'foto');
  assert.equal(lerAntigo({ shortCode: 'Abc_-12', type: 'Sidecar', displayUrl: 'x' }).formato, 'carrossel');
  assert.equal(lerAntigo({ error: 'not_found' }), null);
  const d = janela.SGDados({ dias: [], leituras: [], tendencias: [], registros: [], publicacoes: [post({}), post({ codigo: 'f', tipo: 'feed', formato: 'carrossel', visualizacoes: 7 })] });
  assert.deepEqual([d.historico_ano.length, d.historico_ano[0].codigo, d['historico_ano@feed'].length, d['historico_ano@feed'][0].codigo], [1, 'a', 1, 'f']);
  assert.deepEqual([d.publicacoes.length, d['publicacoes@feed'].length, d['publicacoes@feed'][0].tipo, d['estrutura@feed'][0].formato], [2, 1, 'reel', 'Carrossel']);
});
