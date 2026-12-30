import test from 'node:test';
import assert from 'node:assert/strict';
import { lerBusinessSuite, lerCSV } from '../lib/arquivos.js';
import { instante } from '../lib/datas.js';
import { lerDia, lerPublicacao, lerStory } from '../lib/windsor.js';
import { resumoSeguidores, ritmo, soma } from '../public/calculos.js';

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
test('somas não trocam "sem leitura" por zero', () => {
  assert.equal(soma([{ a: null }, {}], 'a').total, null);
  const r = resumoSeguidores([{ novos_seguidores: 10, deixaram_de_seguir: 4 }, { novos_seguidores: 20, deixaram_de_seguir: null }]);
  assert.deepEqual([r.novos, r.sairam, r.saldo, r.diasSaldo], [30, 4, 6, 1]);
});
test('ritmo de reels conta só dias fechados', () => {
  const ps = [...Array(15).fill({ tipo: 'reel', dia: '2026-01-01' }), { tipo: 'feed', dia: '2026-01-01' }, { tipo: 'reel', dia: '2026-01-02' }];
  const r = ritmo(ps, ['2026-01-01', '2026-01-02'], '2026-01-02');
  assert.deepEqual([r.media, r.naMeta, r.fechados], [15, 1, 1]);
});
