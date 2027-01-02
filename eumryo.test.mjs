import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { get, mentions } from './collect.mjs';
import { facts, room, groupOf, byQuestion, swapFor, ending, floor, verdict, hand, strip, overlap } from './pages/count.mjs';
import { esc, lid } from './pages/layout.mjs';
import { columns, crossed } from './src/dark.js';
import { bumps, pulse } from './src/feel.js';
import { cells, unicode } from './src/braille.js';
import { watch, quick, assign, marks, memo, changed, said, why, noAlcohol, tidy } from './src/fridge.js';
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
  assert.deepEqual([hit('박카스'), hit('테라로사'), hit('하이트제로 0.00'), hit('White Ale'), hit('마열라면'), hit('테라브루 반주에일'), hit('카스 프레시'), hit('테라')], [[], [], ['hite'], [], [], [], ['cass'], ['terra']]);
  assert.deepEqual([hit('아트몬스터'), hit('타이거모닝 진저몬스터'), hit('카스테라'), hit('블랑쉐 드 브뤼셀'), hit('몬스터 울트라')], [[], [], [], [], ['monster']]);
});
test('무알코올 맥주는 세지 않는다', async () => {
  const { products } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('data/braille.json', import.meta.url), 'utf8'));
  const n = (name) => mentions([{ week_start: '1', question: { slug: 's', text: 't' }, responses: [{ model_id: 'm', response_text: 'x', entities: [{ name }] }] }], products, '1').products.filter((p) => p.answers).map((p) => p.id);
  assert.deepEqual([n('카스 올제로'), n('테라 제로'), n('칭따오 논알콜릭'), n('카스 프레시'), n('펩시 제로')], [[], [], [], ['cass'], ['pepsi']]);
});
test('확인 못 한 제품만 나온 질문은 모른다고 적는다', () => {
  const w = { questions: [{ slug: 'a', text: 'a' }] }, x = (id, name) => ({ id, label: id, name, level: name === null ? 'unverified' : 'product', kind: 'can', word: '탄산', questions: { a: 1 } });
  assert.match(verdict(byQuestion(w, [x('1', null)])[0]), /아직 확인 못 했/);
  assert.match(verdict(byQuestion(w, [])[0]), /안 나왔/);
  assert.equal(byQuestion(w, [x('1', true), x('2', false)])[0].named, 1);
});
test('대안은 같은 질문에서 AI가 추천한 제품에서만 고른다', () => {
  const x = (id, name, questions) => ({ id, label: id, name, questions }), t = x('t', false, { a: 1 });
  assert.equal(swapFor(t, [t, x('far', true, { b: 9 })]), null);
  assert.deepEqual(swapFor(t, [t, x('ok', true, { a: 2, b: 9 })]), { id: 'ok', n: 2, label: 'ok', pet: false });
});
test('결론은 AI 추천 횟수로 지금과 바꾼 뒤를 견준다', () => {
  const p = (short, total, name = false, level = 'product') => ({ short, total, name, level, kind: 'can' });
  const e = ending([p('테라', 10, true), p('펩시', 40), p('핫식스', 50), p('레드불', 99, null, 'unverified')]);
  assert.deepEqual([e.all, e.now, e.after, e.todo.length, e.pct(e.now), e.pct(e.after)], [100, 10, 50, 1, 10, 50]);
  assert.deepEqual(floor([p('테라', 10, true), p('펩시', 40), p('핫식스', 50), p('레드불', 100, null, 'unverified')]), { every: 200, now: 5, after: 25 }); // 모르는 캔에도 이름이 없다고 볼 때
});
test('일본 점자 おさけ는 세 칸, さけ는 두 칸이고 서로 다른 점자로 본다', () => {
  assert.deepEqual(cells('おさけ'), ['24', '156', '1246']); assert.deepEqual(cells('さけ'), ['156', '1246']);
  assert.equal(marks(assign([{ id: 'a', label: 'a', read: 'さけ', band: null }, { id: 'b', label: 'b', read: 'おさけ', band: null }])).banded, 0);
});
test('점자가 같은 캔만 고무줄로 가르고, 하나를 빼도 나머지 고무줄은 그대로다', () => {
  const c = (id, read) => ({ id, label: id, read, band: null }), a = assign([c('a', '탄산'), c('t', '테라'), c('b', '탄산'), c('x', null), c('d', '탄산')]);
  assert.deepEqual(a.map((r) => r.band), [0, 0, 1, null, 2]);
  const less = assign(a.slice(1)); assert.deepEqual(less.map((r) => [r.id, r.band]), [['t', 0], ['b', 1], ['x', null], ['d', 2]]);
  assert.equal(assign([...less, c('e', '탄산')]).at(-1).band, 0); // 비어 있는 수를 새 캔이 쓴다
  const m = marks(a); assert.deepEqual([m.banded, m.mixed, m.todo.length], [2, 3, 1]); assert.match(memo(m), /b: 고무줄 1개/);
  assert.deepEqual(marks(assign([c('p', '?'), c('q', '?')])).banded, 1); // ‘다른 모양’끼리는 같은지 몰라 가른다
});
test('AI 답변에 흔한 말로 적은 이름도 찾는다', async () => {
  const { products } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('data/braille.json', import.meta.url), 'utf8'));
  const hit = (n) => products.filter((p) => new RegExp(p.alias ? `${p.match}|${p.alias}` : p.match, 'i').test(n)).map((p) => p.id);
  assert.deepEqual([hit('제로콜라'), hit('사이다'), hit('펩시 콜라'), hit('나랑드 사이다'), hit('코카 제로 콜라'), hit('펩시 제로 콜라')], [['coca-cola', 'pepsi'], ['chilsung-cider', 'narangd'], ['pepsi'], ['narangd'], ['coca-cola'], ['pepsi']]);
});
test('지난번과 점자 자료가 달라진 캔만 알린다', () => {
  const now = { a: { id: 'a', feel: '‘탄산’' }, b: { id: 'b', feel: '‘펩시’' } };
  assert.deepEqual(changed([{ id: 'a', feel: '‘탄산’' }, { id: 'b', feel: '‘탄산’' }, { id: 'gone', feel: 'x' }], now).map((x) => x.id), ['b']);
});
test('제품, 종류, 질문 페이지마다 자기 공유 그림이 있다', async () => {
  const fs = await import('node:fs'), at = (p) => new URL(p, import.meta.url);
  for (const k of ['p', 'c', 'q']) for (const id of fs.readdirSync(at(`public/${k}`))) {
    const img = fs.readFileSync(at(`public/${k}/${id}/index.html`), 'utf8').match(/og:image" content="([^"]+)"/)[1];
    const f = img.split('/').pop(); assert.ok(fs.existsSync(at(`static/${f}`)) && (f === `og-${k}-${id}.png` || (k === 'q' && f === `og-c-${groupOf(id)}.png`)), `${k}/${id}`);
  }
});
test('10주 합계는 질문별 횟수를 더한 값과 같다', async () => {
  const hist = JSON.parse((await import('node:fs')).readFileSync(new URL('data/history.json', import.meta.url), 'utf8'));
  for (const h of hist) for (const [id, n] of Object.entries(h.products)) assert.equal(Object.values(h.by[id]).reduce((a, b) => a + b, 0), n, `${h.week} ${id}`);
});

test('뚜껑을 보고 고른 점자로 묶고, 고른 그대로 적는다', () => {
  const c = (id, read) => ({ id, label: id, read, band: null, feel: '일본 점자 ‘술’' }), m = marks(assign([c('아사히', 'おさけ'), c('기린', 'おさけ'), c('내 캔', '맥주')]));
  assert.deepEqual(m.rows.map((x) => [x.id, x.band]), [['아사히', 0], ['기린', 1], ['내 캔', 0]]);
  assert.equal(said({ read: '맥주', feel: '일본 점자 ‘술’' }), '‘맥주’'); assert.equal(why({ read: 'おさけ' }), '일본 점자 ‘술’ 3칸'); assert.equal(why({ read: '탄산' }), '점자 ‘탄산’');
});
test('붙여 넣은 글의 무알코올 맥주는 일반 맥주로 찾지 않는다', () => {
  assert.deepEqual([['무알코올 ', ''], ['논 알코올 ', ''], ['', ' Zero'], ['', ' 0 0'], ['', ' 제로']].map((a) => noAlcohol(...a)), [true, true, true, true, true]);
  const t = tidy('**무알코올 카스**, 테라, 제로콜라\n카스 0.0'), zero = (w, n) => { const i = [...t.matchAll(new RegExp(w, 'g'))][n].index; return noAlcohol(t.slice(0, i), t.slice(i + w.length)); };
  assert.deepEqual([zero('카스', 0), zero('테라', 0), zero('카스', 1)], [true, false, true]);
  assert.deepEqual([['추천은 ', ' 프레시'], ['', ' 프리미엄'], ['펩시 제로 ', ' 와 테라']].map((a) => noAlcohol(...a)), [false, false, false]);
});
test('빈 문장이 든 설명이나 잘린 숫자가 페이지에 없다', async () => {
  const fs = await import('node:fs'), root = new URL('public/', import.meta.url);
  for (const f of fs.readdirSync(root, { recursive: true }).filter((x) => x.endsWith('index.html'))) assert.doesNotMatch(fs.readFileSync(new URL(f, root), 'utf8').replace(/<style>[\s\S]*?<\/style>/, ''), /부른 \.|undefined|NaN|null번|>번</, f);
});

test('제품 횟수를 보여 주는 곳은 모두 그 브랜드의 GenRank 페이지로 이어진다', async () => {
  const { readFile, readdir } = await import('node:fs/promises'), b = JSON.parse(await readFile('data/braille.json', 'utf8')).products;
  assert.deepEqual(b.filter((p) => !p.genrank).map((p) => p.id), []);
  const files = ['public/index.html', ...(await readdir('public/c')).map((d) => `public/c/${d}/index.html`), ...(await readdir('public/p')).map((d) => `public/p/${d}/index.html`)];
  for (const f of files) {
    const h = (await readFile(f, 'utf8')).replace(/<script[\s\S]*?<\/script>/g, '');
    const inside = [...h.matchAll(/<a [^>]*href="(\/p\/[^"]*)"[^>]*>[\d,]+번<\/a>/g)].map((m) => m[1]);
    assert.deepEqual(inside, [], f);
  }
});
test('첫 질문 구역은 그 주 API 답의 제품과 손끝에 읽히는 말을 그대로 보여 준다', async () => {
  const { readFile } = await import('node:fs/promises'), h = await readFile('public/index.html', 'utf8');
  const st = JSON.parse(h.match(/id="state">([\s\S]*?)<\/script>/)[1]), week = JSON.parse(await readFile('data/week.json', 'utf8')), q = st.qs[0];
  const rows = [...h.match(/id="turn">([\s\S]*?)<\/ol>/)[1].matchAll(/class="ai"[^>]*>([^<]+)<\/span> <span class="hand">([^<]+)</g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(rows, q.items.map((x) => [x.label, x.hand])); assert.ok(q.items.some((x) => x.id === st.targets[0]));
  for (const x of q.items) assert.ok(week.products.find((p) => p.id === x.id).questions[q.slug] > 0, x.id);
});
test('손끝에 읽히는 말: 모르면 모름, 점자가 없으면 그림도 없다', () => {
  assert.deepEqual([hand({ name: null }), hand({ name: false, none: true }), hand({ name: false, word: '탄산' }), hand({ name: false, word: 'おさけ', said: '일본 점자 ‘술’' }), hand({ name: false, kind: 'cup', said: '2022년 보도에서는 점자 없음' })], ['모름', '점자 없음', '탄산', '술 3칸, 일본 점자', '점자 없음']);
  assert.equal(strip(undefined), ''); assert.equal(strip('탄산').match(/<circle/g).length, 10);
});
test('한 답에서 점자가 같은 캔이 함께 나온 비율을 센다', () => {
  const can = (id, word, more) => ({ id, label: id, kind: 'can', level: 'product', word, name: false, total: 1, ...more });
  const list = [can('a', '탄산'), can('b', '탄산'), can('c', '음료'), can('x', null, { none: true }), can('y', null, { none: true }), can('u', '탄산', { level: 'unverified' })];
  const o = overlap([{ sets: { 'a,b': 2, 'a,c': 1, 'x,y': 1, 'a,u': 5 } }, { sets: { 'a,b,c': 1 } }, {}], list);
  assert.deepEqual([o.two, o.same, o.pct, o.pairs.map((p) => [p.cans.map((c) => c.id).join(), p.n])], [5, 3, 60, [['a,b', 3]]]); // 점자 없는 캔끼리와 모르는 캔은 치지 않는다
});
test('까만 화면에서 문지를 때: 점이 있는 줄만, 지나간 만큼 빠짐없이 울린다', () => {
  const c = columns('탄산'); assert.ok(c.length >= 4 && c.every((x, i) => x > 0 && x < 1 && (!i || x > c[i - 1])));
  assert.equal(crossed(c, 0, 1).length, c.length); assert.equal(crossed(c, 1, 0).length, c.length); assert.deepEqual(crossed(c, c[0], c[0]), []);
});
test('진동은 점이 있는 줄마다 한 번이고 점이 많을수록 길다', () => {
  for (const w of ['탄산', '음료', '맥주', '펩시', '몬스터']) assert.equal(bumps(w).length, columns(w).length, w);
  const [a] = pulse([1]), [b] = pulse([2]), [c] = pulse([3]); assert.ok(a < b && b < c);
  assert.equal(pulse([1, 3]).length, 3); assert.equal(pulse([1, 3])[2], c);
});

test('일본 점자라고 적는 것은 실제로 おさけ나 さけ가 찍힌 제품뿐이다', () => {
  const list = JSON.parse(readFileSync(new URL('data/braille.json', import.meta.url), 'utf8')).products;
  for (const p of list) assert.equal(/^술 [23]칸, 일본 점자$/.test(hand(p)), ['おさけ', 'さけ'].includes(p.word), p.id);
});

test('질문별로 나눈 함께 추천한 답의 합은 주별 합과 같다', async () => {
  const { readFile } = await import('node:fs/promises'), hist = JSON.parse(await readFile('data/history.json', 'utf8'));
  for (const h of hist) {
    const sum = {}; for (const sets of Object.values(h.setsBy)) for (const [k, n] of Object.entries(sets)) sum[k] = (sum[k] ?? 0) + n;
    assert.deepEqual(Object.entries(sum).sort(), Object.entries(h.sets).sort(), h.week);
  }
});
test('함께 추천한 답 수마다 GenRank 질문 목록이 있고 그 합이 맞는다', async () => {
  const { readFile } = await import('node:fs/promises'), h = await readFile('public/index.html', 'utf8');
  const rows = [...h.matchAll(/<li id="with-[^"]+">[\s\S]*?<summary>함께 나온 답 (\d+)편 확인하기<\/summary>[\s\S]*?<ul>([\s\S]*?)<\/ul>/g)];
  assert.ok(rows.length > 0 && rows.length <= 4); // 짝이 줄어든 주에도 새 자료가 올라가야 한다
  for (const [, n, list] of rows) { const each = [...list.matchAll(/href="https:\/\/www\.genrank\.com[^"]+">[^<]+<\/a> (\d+)편/g)].map((m) => +m[1]); assert.equal(each.reduce((a, b) => a + b, 0), +n); }
});
test('여러 맛을 더한 횟수는 더한 이름마다, 함께 추천한 편수는 질문마다 GenRank 링크로 펼쳐진다', async () => {
  const { readFile } = await import('node:fs/promises'), h = await readFile('public/p/pepsi/index.html', 'utf8'), part = h.slice(h.indexOf('id="items"'));
  assert.ok((part.match(/genrank\.com\/ko-kr\/e\/[^"]+"[^>]*>[^<]+<\/a> \d+번/g) ?? []).length > 5);
  const st = JSON.parse((await readFile('public/index.html', 'utf8')).match(/id="state">([\s\S]*?)<\/script>/)[1]);
  for (const [k, x] of Object.entries(st.pairs)) { assert.equal(x.q.reduce((n, [, c]) => n + c, 0), x.n, k); for (const [s] of x.q) assert.ok(st.texts[s], s); }
});
test('첫 화면의 한 줄 답은 지금 겹치는 캔만 고무줄을 말한다', () => {
  const c = (label, read, band = null) => ({ id: label, label, read, band }), josa = (w, a) => a, q = (l, o) => quick(marks(assign(l)), { fresh: true, josa, ...o });
  assert.equal(q([c('핫식스', '탄산'), c('몬스터 에너지', '탄산')]), '점자가 같아요. 몬스터 고무줄 1개만 감으면 구별돼요.');
  assert.equal(q([c('몬스터 에너지', '탄산', 1), c('레드불', '')]), '이제 겹치는 캔이 없어요. 감아 둔 고무줄은 그냥 두세요.');
  assert.equal(q([c('레드불', ''), c('하이네켄', '')]), '점자가 아예 없어요. 하이네켄 고무줄 1개만 감으면 구별돼요.');
  assert.equal(q([c('몬스터 에너지', '탄산')], { gone: '핫식스' }), '핫식스 뺐어요. 이제 몬스터만 있어요.');
  assert.equal(q([c('펩시', '탄산')], { fresh: false }), '지난번: 펩시. 새로 산 캔은요?');
});
test('장 볼 때 헷갈리는 캔은 아직 없는 같은 점자만, 이번 주 많이 추천한 순서로 나온다', () => {
  const c = (id, read, wk) => ({ id, label: id, read, wk, band: null }), all = [c('핫식스', '탄산', 23), c('몬스터', '탄산', 25), c('밀키스', '탄산', 4), c('펩시', '탄산', 15), c('테라', '테라', 9), c('모름', null, 99)];
  const rows = marks(assign([all[0], all[1], all[4]])).rows, g = watch(rows, all);
  assert.deepEqual(g.map((x) => [x.read, x.cans.map((o) => o.id)]), [['탄산', ['펩시', '밀키스']]]);
  assert.deepEqual(watch([], all), []);
  assert.deepEqual(watch(marks(assign([c('레드불', '', 20)])).rows, [c('레드불', '', 20), c('하이네켄', '', 8)]).map((x) => x.cans[0].id), ['하이네켄']); // 점자가 없는 캔끼리도 손끝으로는 헷갈린다
});
test('화면의 제품 횟수는 펼쳐지는 맛별 목록의 기간, 횟수와 맞는다', async () => {
  const { readFile } = await import('node:fs/promises'), d = JSON.parse(await readFile('public/data/sums.json', 'utf8')), h = await readFile('public/index.html', 'utf8') + await readFile('public/c/beer/index.html', 'utf8') + await readFile('public/p/pepsi/index.html', 'utf8');
  const links = [...h.matchAll(/data-sum="([^"]+)" data-k="([tw])"[^>]*>(\d+)[번편]</g)]; assert.ok(links.length > 10);
  for (const [, id, k, n] of links) { const p = d.products[id]; assert.equal(p.n[k], +n, id); assert.ok(p[k].length > 1, id); assert.ok(p[k].reduce((a, x) => a + x[2], 0) >= +n, id); }
});

test('제품 표의 10주 횟수와 결론의 합계는 캔마다 GenRank로 이어진다', async () => {
  const h = readFileSync(new URL('public/index.html', import.meta.url), 'utf8');
  assert.deepEqual([...h.matchAll(/<small>\d+주 [\d,]+번<\/small>/g)].map((m) => m[0]), []);
  const box = h.slice(h.indexOf('id="each"')).split('</details>')[0], rows = [...box.matchAll(/<li>.*?<a href="https:\/\/www\.genrank\.com[^>]*>([\d,]+)번<\/a>(.*?)<\/li>/g)];
  const sum = (a) => a.reduce((n, m) => n + +m[1].replace(',', ''), 0), all = +h.match(/추천한 ([\d,]+)번을 100으로/)[1].replace(',', '');
  assert.equal(sum(rows), all);
  const facts = [...h.matchAll(/<a href="#each">([\d,]+)번<\/a>/g)].map((m) => +m[1].replace(',', ''));
  assert.deepEqual(facts, [sum(rows.filter((m) => !m[2].includes('지금 이름이'))), sum(rows.filter((m) => m[2].includes('찍을 수')))]);
});
