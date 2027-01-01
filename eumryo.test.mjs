import test from 'node:test';
import assert from 'node:assert/strict';
import { get, mentions } from './collect.mjs';
import { esc, facts, lid, room, byQuestion, swapFor, ending } from './build.mjs';
import { cells, unicode } from './src/braille.js';
import { marks, memo, changed } from './src/fridge.js';
const reply = (status, body, h = {}) => ({ ok: status < 400, status, headers: new Headers(h), json: async () => body });

test('분당 한도는 기다렸다가 다시 부른다', async () => {
  const q = [reply(429, { code: 'RATE_LIMITED' }, { 'retry-after': '7' }), reply(200, { a: 1 })], waits = [];
  assert.deepEqual((await get('/x', { key: 'k', fetchFn: async () => q.shift(), wait: async (ms) => waits.push(ms) })).body, { a: 1 });
  assert.deepEqual(waits, [7000]);
});
test('하루 한도는 기다리지 않고 멈춘다', async () => {
  let n = 0;
  await assert.rejects(get('/x', { key: 'k', fetchFn: async () => (n++, reply(429, { code: 'QUOTA_EXCEEDED', error: 'x' })), wait: async () => {} }), { code: 'QUOTA_EXCEEDED' });
  assert.equal(n, 1);
});
test('지난 주 답변과 본문에만 나온 이름은 세지 않는다', () => {
  const r = (week_start, name, response_text) => ({ week_start, question: { slug: 's', text: 't' }, responses: [{ model_id: 'm', response_text, entities: [{ name }] }] });
  const m = mentions([r('2', '펩시 제로', '좋아요'), r('1', '펩시', '좋아요'), r('2', '콜라', '펩시도 있어요')], [{ id: 'pepsi', match: '펩시' }], '2');
  assert.equal(m.answers, 2); assert.equal(m.products[0].answers, 1);
});
test('확인 못 한 제품은 집계에서 빠진다', () => {
  assert.deepEqual(facts([{ kind: 'can', level: 'unverified', total: 9 }, { kind: 'can', level: 'product', name: false, total: 2 }]), { cans: 1, canCalls: 2, canNamed: 0, cups: 0, cupNamed: 0 });
});
test('점 개수와 이스케이프', () => {
  assert.equal(lid('음료').match(/r="2\.7"/g).length, 9); assert.equal(lid('탄산').match(/r="2\.7"/g).length, 10);
  assert.equal(esc('<a "b">'), '&lt;a &quot;b&quot;&gt;');
});
test('점자 변환: liblouis ko-g2와 대조해 둔 값', () => {
  for (const [w, b] of [['음료', '⠪⠢⠐⠬'], ['탄산', '⠓⠒⠇⠒'], ['사이다', '⠇⠕⠊'], ['칠성', '⠰⠕⠂⠠⠻'], ['몬스터', '⠑⠷⠠⠪⠓⠎'], ['핫식스', '⠚⠄⠠⠕⠁⠠⠪'], ['하이트', '⠚⠣⠕⠓⠪']]) assert.equal(unicode(cells(w)), b, w);
});
test('‘맥주’ 5칸에 들어가는 이름을 AI 추천 횟수로 센다', () => {
  const p = (short, total) => ({ short, total, kind: 'can', name: false });
  assert.deepEqual(room([p('사이다', 3), p('펩시', 5), p('핫식스', 7), { ...p('콜라', 9), name: null }]), { fit: 5, all: 15, near: 8, kinds: 3, nearKinds: 2 });
});
test('제품 이름 규칙이 비슷한 이름을 섞지 않는다', async () => {
  const { products } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('data/braille.json', import.meta.url), 'utf8'));
  const hit = (n) => products.filter((p) => new RegExp(p.match, 'i').test(n)).map((p) => p.id);
  assert.deepEqual([hit('박카스'), hit('테라로사'), hit('하이트제로 0.00'), hit('White Ale'), hit('마열라면'), hit('테라브루 반주에일'), hit('카스 프레시'), hit('테라')], [[], [], [], [], [], [], ['cass'], ['terra']]);
});
test('확인 못 한 제품만 나온 질문은 뺀다', () => {
  const w = { questions: [{ slug: 'a', text: 'a' }] }, x = (id, name) => ({ id, label: id, name, level: name === null ? 'unverified' : 'product', kind: 'can', word: '탄산', questions: { a: 1 } });
  assert.equal(byQuestion(w, [x('1', null), x('2', false)]).length, 0);
  assert.equal(byQuestion(w, [x('1', true), x('2', false)])[0].named, 1);
});
test('대안은 같은 질문에서 AI가 함께 권한 제품에서만 고른다', () => {
  const x = (id, name, questions) => ({ id, label: id, name, questions }), t = x('t', false, { a: 1 });
  assert.equal(swapFor(t, [t, x('far', true, { b: 9 })]), null);
  assert.deepEqual(swapFor(t, [t, x('ok', true, { a: 2, b: 9 })]), { id: 'ok', n: 2, label: 'ok', pet: false });
});
test('결론은 AI 추천 횟수로 지금과 바꾼 뒤를 견준다', () => {
  const p = (short, total, name = false, level = 'product') => ({ short, total, name, level, kind: 'can' });
  const e = ending([p('테라', 10, true), p('펩시', 40), p('핫식스', 50), p('레드불', 99, null, 'unverified')]);
  assert.deepEqual([e.all, e.now, e.after, e.todo.length, e.pct(e.now), e.pct(e.after)], [100, 10, 50, 1, 10, 50]);
});
test('일본 점자 おさけ는 세 칸이다', () => assert.deepEqual(cells('おさけ'), ['24', '156', '1246']));
test('점자가 같은 캔만 고무줄로 가른다', () => {
  const c = (id, read) => ({ id, label: id, read }), m = marks([c('a', '탄산'), c('t', '테라'), c('b', '탄산'), c('x', null), c('d', '탄산')]);
  assert.deepEqual(m.rows.map((r) => [r.id, r.bands, r.twins]), [['a', 0, 2], ['b', 1, 2], ['d', 2, 2], ['t', 0, 0]]);
  assert.deepEqual([m.bands, m.mixed, m.todo.length], [3, 3, 1]); assert.match(memo(m), /b: 고무줄 1개.*\n/);
});
test('지난번과 점자 자료가 달라진 캔만 알린다', () => {
  const now = { a: { id: 'a', feel: '‘탄산’' }, b: { id: 'b', feel: '‘펩시’' } };
  assert.deepEqual(changed([{ id: 'a', feel: '‘탄산’' }, { id: 'b', feel: '‘탄산’' }, { id: 'gone', feel: 'x' }], now).map((x) => x.id), ['b']);
});
