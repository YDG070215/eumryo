// 집계: GenRank 추천 횟수(data/)와 점자 자료를 맞대어 화면에 나오는 숫자를 만든다.
import { cells } from '../src/braille.js';

export const josa = (w, a, b) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : b);
export const GROUPS = { soda: '탄산음료', energy: '에너지·이온 음료', beer: '맥주', water: '생수', noodle: '컵라면' };
export const KIND = { can: '캔', cup: '컵라면', pet: '페트병' };
export const brandUrl = (p) => `https://www.genrank.com/ko-kr/e/${encodeURIComponent(p.genrank)}`;

export function merge(week, braille) {
  const by = Object.fromEntries(week.products.map((p) => [p.id, p]));
  return braille.products.map((p) => ({ ...p, ...(by[p.id] ?? { answers: 0, questions: {}, models: {}, quote: null }), src: braille.sources[p.source] ?? null }))
    .sort((a, b) => b.answers - a.answers);
}
export function facts(list) {
  const known = list.filter((p) => p.level !== 'unverified' && p.total > 0);
  const sum = (a) => a.reduce((n, p) => n + p.total, 0);
  const cans = known.filter((p) => p.kind === 'can'), cups = known.filter((p) => p.kind === 'cup');
  return { cans: cans.length, canCalls: sum(cans), canNamed: cans.filter((p) => p.name).length,
    cups: cups.length, cupNamed: cups.filter((p) => p.name).length };
}
// 맥주 캔에는 5칸짜리 ‘맥주’가 이미 찍혀 있다. 그 자리에 들어가는 이름을 AI가 추천한 횟수로 센다.
export function room(list) {
  const fit = cells('맥주').length, cans = list.filter((p) => p.short && p.kind === 'can' && p.name === false && p.total);
  const near = cans.filter((p) => cells(p.short).length <= fit), sum = (a) => a.reduce((n, p) => n + p.total, 0);
  return { fit, all: sum(cans), near: sum(near), kinds: cans.length, nearKinds: near.length };
}
// 결론: 점자를 확인한 캔을 AI가 추천한 횟수 중 이름이 읽히는 몫. 지금과, 5칸 안에 들어가는 이름을 모두 바꾼 뒤.
export function ending(list) {
  const cans = list.filter((p) => p.kind === 'can' && p.level !== 'unverified' && p.total), sum = (a) => a.reduce((n, p) => n + p.total, 0);
  const todo = cans.filter((p) => !p.name && p.short && cells(p.short).length <= cells('맥주').length).sort((a, b) => b.total - a.total);
  const all = sum(cans), now = sum(cans.filter((p) => p.name)), after = now + sum(todo);
  return { all, now, after, todo, pct: (n) => all ? Math.round((n / all) * 100) : 0 };
}
// 한 답에서 캔을 두 종 이상 추천했을 때, 그 안에 점자가 똑같은 캔이 있는지 센다. 점자가 없는 캔과 ‘탄산’인지 ‘음료’인지 모르는 캔은 겹친 것으로 치지 않는다.
export function overlap(hist, list) {
  const by = Object.fromEntries(list.map((p) => [p.id, p])), pairs = {}, at = {}, qs = {}; let two = 0, same = 0;
  const usable = (key) => key.split(',').map((id) => by[id]).filter((p) => p?.kind === 'can' && p.level !== 'unverified'), twins = (cans) => cans.flatMap((a, i) => cans.slice(i + 1).filter((b) => a.word && !a.name && a.word === b.word).map((b) => [a.id, b.id].sort().join(',')));
  // 숫자를 눌러 확인할 수 있게, 같은 답을 질문별로도 센다
  for (const h of hist) for (const [slug, sets] of Object.entries(h.setsBy ?? {})) for (const [key, n] of Object.entries(sets)) {
    const cans = usable(key); if (cans.length < 2) continue;
    const q = qs[slug] ??= { two: 0, same: 0 }, hits = twins(cans); q.two += n; if (hits.length) q.same += n;
    for (const k of hits) { const p = at[k] ??= { q: {}, w: {} }; p.q[slug] = (p.q[slug] ?? 0) + n; p.w[h.week] = (p.w[h.week] ?? 0) + n; }
  }
  for (const h of hist) for (const [key, n] of Object.entries(h.sets ?? {})) {
    const cans = usable(key);
    if (cans.length < 2) continue;
    two += n; const hits = twins(cans); for (const k of hits) pairs[k] = (pairs[k] ?? 0) + n;
    if (hits.length) same += n;
  }
  return { two, same, qs, pct: two ? Math.round((same / two) * 100) : 0, pairs: Object.entries(pairs).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ n, questions: Object.entries(at[k]?.q ?? {}).sort((a, b) => b[1] - a[1]), weeks: at[k]?.w ?? {}, cans: k.split(',').map((id) => by[id]).sort((a, b) => b.total - a.total) })) };
}
// 점자를 모르는 캔까지 모두 이름이 없다고 볼 때의 가장 낮은 값
export function floor(list) {
  const e = ending(list), every = list.filter((p) => p.kind === 'can' && p.total).reduce((n, p) => n + p.total, 0), pct = (n) => every ? Math.round((n / every) * 100) : 0;
  return { every, now: pct(e.now), after: pct(e.after) };
}
export const feel = (p) => p.level === 'unverified' ? '아직 확인 못 함'
  : p.said ?? (p.none ? '점자 없음' : p.word ? `‘${p.word}’` : p.name ? '제품 이름' : p.kind === 'cup' ? '점자 없음' : '‘탄산’ 또는 ‘음료’');
// AI가 부른 이름 옆에 그 캔에 실제로 찍힌 점자를 그린다. 점자가 없거나 모르면 비운다.
export const strip = (word) => { const list = word ? cells(word) : []; return list.length ? `<svg class="strip" viewBox="0 0 ${list.length * 20 - 4} 24" width="${list.length * 20 - 4}" height="24" aria-hidden="true">${list.map((c, i) => [...c].map((d) => `<circle cx="${4 + i * 20 + (d > 3 ? 8 : 0)}" cy="${4 + ((d - 1) % 3) * 8}" r="3"/>`).join('')).join('')}</svg>` : ''; };
export const hand = (p) => (p.name === null || p.level === 'unverified' ? '모름' : /さけ$/.test(p.word ?? '') ? `술 ${p.word === 'さけ' ? 2 : 3}칸, 일본 점자` : p.said ? '점자 없음' : feel(p) === '제품 이름' ? '이름 있음' : feel(p).replace(/[‘’]/g, ''));
// 제목처럼 짧게 적는 자리에서 쓴다. ‘2022년 보도에서는 점자 없음’은 ‘점자 없음’으로 줄인다.
export const brief = (p) => (p.said?.endsWith('점자 없음') ? '점자 없음' : feel(p));
// 질문 주소로 종류를 안다. 새로 생긴 질문도 종류가 정해진다.
export const groupOf = (slug) => /soft-?drinks/.test(slug) ? 'soda' : /energy|sports/.test(slug) ? 'energy' : /beer/.test(slug) ? 'beer' : /instant|noodle|ramen/.test(slug) ? 'noodle' : 'water';
// 이번 주 횟수의 링크. 이름이 하나뿐이면 그 페이지로 바로 가고, 여럿이면 펼친다.
export const nowLink = (p) => { const l = Object.keys(p.itemsNow ?? {}); return { url: brandUrl(l.length === 1 ? { genrank: l[0] } : p), many: l.length > 1 }; };
// 찾던 제품과 같은 질문에 AI가 추천한 것 중(같은 답이 아닐 수 있다) 손끝으로 고를 수 있는 것. 없으면 null
export function swapFor(t, list) {
  const near = list.map((p) => ({ p, n: Object.keys(p.questions).filter((q) => t.questions[q]).reduce((a, q) => a + p.questions[q], 0) }))
    .filter(({ p, n }) => n && p.group === t.group && (p.name || p.swap)).sort((a, b) => b.n - a.n)[0];
  return near ? { id: near.p.id, n: near.n, label: near.p.label, pet: !near.p.name, ...(near.p.genrank ? { url: brandUrl(near.p) } : {}) } : null;
}
// 질문 하나에서 AI가 부른 제품을 모으고, 점자만으로 맞게 집을 수 있는지 센다.
export function byQuestion(w, list) {
  return w.questions.map((q) => {
    const items = list.filter((p) => p.questions[q.slug]).map((p) => ({ id: p.id, label: p.label, n: p.questions[q.slug], feel: feel(p), hand: hand(p), dots: strip(p.word), name: p.name })).sort((a, b) => b.n - a.n);
    const pet = list.find((p) => p.questions[q.slug] && p.swap);
    const kinds = new Set(list.filter((p) => p.questions[q.slug] && p.name !== null).map((p) => p.kind));
    return { slug: q.slug, text: q.text, asked: q.answers, unit: kinds.size === 1 ? KIND[[...kinds][0]] ?? '제품' : '제품', items, pet: pet ? { id: pet.id, label: pet.label } : null, noodle: list.some((p) => p.group === 'noodle' && p.questions[q.slug]), known: items.filter((p) => p.name !== null).length, named: items.filter((p) => p.name).length };
  }).sort((a, b) => a.noodle - b.noodle || b.known - a.known);
}
export const verdict = (q) => !q.items.length ? '이 질문에는 제가 점자를 찾아본 제품이 안 나왔어요.' : !q.known ? 'AI가 추천한 제품의 점자를 아직 확인 못 했어요.' : q.named ? q.known === 1 ? `점자를 확인한 건 ${q.items.find((p) => p.name).label}뿐인데, 다행히 이름이 찍혀 있어요.` : `점자를 확인한 ${q.known}종 중 ${q.named}종은 손끝으로 고를 수 있어요. ${q.items.find((p) => p.name).label}부터 찾아 보세요.`
  : `${q.unit} ${q.known}종의 점자를 사진과 기사로 찾아봤는데, 이름이 찍힌 건 없어요.${q.pet ? ` 대신 ${q.pet.label}${josa(q.pet.label, '은', '는')} 500mL 페트병에 이름이 찍혀 있어요.` : ''}`;
