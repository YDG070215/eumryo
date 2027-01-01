// data/week.json, data/history.json(GenRank) + data/braille.json(점자 보도) -> public/ 정적 페이지
import { readFile, writeFile, mkdir, rm, copyFile, cp } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { cells, lidDots } from './src/braille.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
let WEEKS = 1;
const HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const SITE = (process.env.SITE_URL ?? (HOST ? `https://${HOST}` : 'http://localhost:4173')).replace(/\/$/, '');
const Q = (slug) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
const josa = (w, a, b) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : b);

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

export function lid(word) {
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle class="rim" cx="100" cy="100" r="97"/><circle class="well" cx="100" cy="100" r="86"/>
<g transform="translate(12 27) scale(.88)"><path class="panel" d="M64 76c0-17 15-27 36-27s36 10 36 27c0 17 10 26 10 46 0 27-20 46-46 46s-46-19-46-46c0-20 10-29 10-46z"/><ellipse class="mouth" cx="100" cy="135" rx="31" ry="25"/>
<rect class="tab" x="79" y="55" width="42" height="66" rx="20"/><ellipse class="hole" cx="100" cy="75" rx="12" ry="11"/><circle class="rivet" cx="100" cy="106" r="7"/></g><g class="dots">${lidDots(word)}</g></svg>`;
}

// 공유 그림에 쓰는 컵라면과 페트병. 점자는 확인한 제품만 그린다.
export function pack(kind, word) {
  const dots = word ? `<g class="dots" transform="translate(${kind === 'cup' ? '20 58) scale(.8' : '45 74) scale(.55'})">${lidDots(word, true)}</g>` : '';
  return kind === 'cup' ? `<svg viewBox="0 0 200 200" aria-hidden="true"><path class="well" d="M30 62h140l-18 118q-2 10-12 10H60q-10 0-12-10z"/><rect class="rim" x="22" y="42" width="156" height="22" rx="8"/>${dots}</svg>`
    : `<svg viewBox="0 0 200 200" aria-hidden="true"><path class="well" d="M84 34h32v18q24 12 24 40v88q0 14-14 14H74q-14 0-14-14V92q0-28 24-40z"/><rect class="rim" x="80" y="8" width="40" height="24" rx="5"/><rect class="panel" x="60" y="120" width="80" height="38"/>${dots}</svg>`;
}
// AI가 부른 이름 옆에 그 캔에 실제로 찍힌 점자를 그린다. 점자가 없거나 모르면 비운다.
export const strip = (word) => { const list = word ? cells(word) : []; return list.length ? `<svg class="strip" viewBox="0 0 ${list.length * 20 - 4} 24" width="${list.length * 20 - 4}" height="24" aria-hidden="true">${list.map((c, i) => [...c].map((d) => `<circle cx="${4 + i * 20 + (d > 3 ? 8 : 0)}" cy="${4 + ((d - 1) % 3) * 8}" r="3"/>`).join('')).join('')}</svg>` : ''; };
export const hand = (p) => (p.name === null || p.level === 'unverified' ? '모름' : /さけ$/.test(p.word ?? '') ? `술 ${p.word === 'さけ' ? 2 : 3}칸, 일본 점자` : p.said ? '점자 없음' : feel(p) === '제품 이름' ? '이름 있음' : feel(p).replace(/[‘’]/g, ''));
// 제목처럼 짧게 적는 자리에서 쓴다. ‘2022년 보도에서는 점자 없음’은 ‘점자 없음’으로 줄인다.
const brief = (p) => (p.said?.endsWith('점자 없음') ? '점자 없음' : feel(p));
// 질문 주소로 종류를 안다. 새로 생긴 질문도 종류가 정해진다.
export const groupOf = (slug) => /soft-?drinks/.test(slug) ? 'soda' : /energy|sports/.test(slug) ? 'energy' : /beer/.test(slug) ? 'beer' : /instant|noodle|ramen/.test(slug) ? 'noodle' : 'water';
// 제품과 질문마다 og.cjs로 만든 공유 그림. 새로 생긴 질문은 그림이 생길 때까지 종류별 그림을 쓴다.
const ogOf = (path) => { const name = (x) => `og${x.replace(/\/$/, '').replaceAll('/', '-')}.png`, own = name(path); if (path === '/') return 'og.png';
  return [own, path.startsWith('/q/') && name(`/c/${groupOf(path)}/`)].find((f) => f && existsSync(new URL(`static/${f}`, import.meta.url))) ?? 'og.png'; };
const page = ({ title, desc, path, body, script = '', css }) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:locale" content="ko_KR"><meta property="og:image" content="${SITE}/${ogOf(path)}"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="color-scheme" content="only light"><meta name="theme-color" content="#0e1617"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230e1617'/%3E%3Cg fill='%23dfe8e6'%3E%3Ccircle cx='11' cy='16' r='3'/%3E%3Ccircle cx='21' cy='8' r='3'/%3E%3Ccircle cx='21' cy='24' r='3'/%3E%3C/g%3E%3C/svg%3E">
<style>${css}</style></head><body>${body}${script}</body></html>`;

const md = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`, short = (w) => `${md(w.span.from)}~${md(w.week)}`;
const foot = (w) => `<footer><p>출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>, ${w.week} 측정 주, 질문 ${w.questions.length}개의 AI 답변 ${w.answers}편. 점자는 직접 찍은 사진이랑 기사를 보고 옮긴 거라, 지금 파는 제품과 다를 수 있어요.</p></footer>`;
const ref = (s, text) => s.url ? `<a href="${esc(s.url)}">${esc(text)}</a>` : esc(text);
const diff = (p) => !p.total ? '' : `${WEEKS}주 ${sumLink(p)}`;
// 종류별 페이지 /c/{종류}/
export const GROUPS = { soda: '탄산음료', energy: '에너지·이온 음료', beer: '맥주', water: '생수', noodle: '컵라면' };
const GC = { soda: 'softdrinks', energy: 'energy-drinks', beer: 'beer', water: 'water', noodle: 'instant' }, cat = (g, t) => `<a href="https://www.genrank.com/ko-kr/c/products-food-${GC[g]}">${t}</a>`; // GenRank의 종류 페이지
const KIND = { can: '캔', cup: '컵라면', pet: '페트병' };
// 제품 횟수를 누르면 더한 이름과 GenRank 링크가 펼쳐진다(src/sums.js). 이름이 하나뿐이면 바로 GenRank의 그 페이지로 간다. 질문별, 주별 내역은 제품 이름을 눌러 여는 /p/ 페이지에 있다.
export const brandUrl = (p) => `https://www.genrank.com/ko-kr/e/${encodeURIComponent(p.genrank)}`;
const brand = (p, t, k = 'w') => { const list = Object.keys((k === 't' ? p.items : p.itemsNow) ?? {}), many = list.length > 1; return `<a href="${list.length === 1 ? brandUrl({ genrank: list[0] }) : brandUrl(p)}"${many ? ` data-sum="${p.id}" data-k="${k}" aria-expanded="false"` : ''} aria-label="${t === esc(p.label) ? t : `${esc(p.label)} ${t}`}. ${many ? '더한 이름과 GenRank 링크 펼치기' : 'GenRank에서 보기'}">${t}</a>`; }, sumLink = (p) => brand(p, `${p.total}번`, 't');
const SUMS = '<script type="module" src="/sums.js"></script>';
// src: 점자 근거 링크까지 달지. 첫 화면 표에서는 줄이고, 종류별 페이지와 제품 페이지에 둔다.
const row = (p, w, src = true) => {
  return `<tr><th scope="row"><a href="/p/${p.id}/">${esc(p.label)}</a><small>${KIND[p.kind]}</small></th>
<td class="n">${p.answers ? `${brand(p, `${p.answers}번`)}` : '0번'}<small>${diff(p)}</small></td>
<td class="${p.level === 'unverified' ? 'dim' : p.name ? 'yes' : 'no'}">${esc(feel(p))}${p.src ? `<small>${src ? ref(p.src, p.src.asof) : esc(p.src.asof)}${p.recent ? ', 최근 사진으로도 확인' : ''}</small>` : ''}</td></tr>`;
};

// 찾던 제품과 같은 질문에 AI가 추천한 것 중(같은 답이 아닐 수 있다) 손끝으로 고를 수 있는 것. 없으면 null
const OTHER = /파우더|분말|페트|\d\s?(L|리터)(?![a-z])|\d\s?병(?![가-힣])/i;
// 이번 주 횟수의 링크. 이름이 하나뿐이면 그 페이지로 바로 가고, 여럿이면 펼친다.
const nowLink = (p) => { const l = Object.keys(p.itemsNow ?? {}); return { url: brandUrl(l.length === 1 ? { genrank: l[0] } : p), many: l.length > 1 }; };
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
const pick = (q, week) => `<p class="lead">${esc(verdict(q))}</p>${q.items.length ? '<ul class="picks">' : ''}${q.items.map((p) => `<li><a href="/p/${p.id}/">${esc(p.label)}</a> <span>AI ${p.n}곳이 추천</span> <b class="${p.name === null ? 'dim' : p.name ? 'yes' : 'no'}">${esc(p.feel)}</b></li>`).join('')}${q.items.length ? '</ul>' : ''}<p><a href="${Q(q.slug)}">GenRank ${week} 측정 주 답변 보기</a></p>`;

// 첫 화면의 질문 구역: 같은 답을 이름으로, 그리고 손끝에 읽히는 말로 보여 준다.
const turn = (q, week) => `<ol class="turn" id="turn">${q.items.map((p) => `<li${p.name ? ' class="named"' : ''}><span class="ai">${esc(p.label)}</span> <span class="hand">${esc(p.hand)}</span>${p.dots}</li>`).join('')}</ol><p class="verdict" id="verdict">${esc(verdict(q))}</p><p class="turnlinks"><span id="asked">AI ${q.asked}곳의 답을 모은 거예요.</span> <a id="qsrc" href="${Q(q.slug)}">GenRank ${week} 측정 주 답변</a></p>`;

export function home(w, list, css) {
  const f = facts(list), shelf = list.filter((p) => p.kind === 'can' && p.level === 'product' && ['탄산', '음료'].includes(p.word)).slice(0, 4);
  // 같은 점자를 가진 캔이 선반에 또 있는 제품만 찾을 대상으로 삼는다.
  const targets = shelf.filter((p) => shelf.some((o) => o !== p && o.word === p.word));
  if (!targets.length) throw new Error('선반에 점자가 같은 캔이 없습니다. data/braille.json을 확인하세요. 이전 배포를 그대로 둡니다.');
  const t = targets[0], qs = byQuestion(w, list).filter((q) => q.known >= 2);
  // 처음 보여 줄 질문: 찾던 음료가 나온 질문 가운데 점자를 확인한 제품이 가장 많은 것
  const first = Math.max(0, qs.findIndex((q) => q.items.some((p) => p.id === t.id))); qs.unshift(...qs.splice(first, 1));
  const names = list.filter((p) => p.short && p.name === false).map((p) => ({ id: p.id, label: p.label, name: p.short, now: p.word, none: p.none, said: p.said, answers: p.total, n: cells(p.short).length })), rm = room(list), ov = w.overlap, en = ending(list), fl = floor(list), named = list.filter((p) => p.kind === 'can' && p.name && p.total), dim = list.filter((p) => p.level === 'unverified' && p.total);
  names.sort((a, b) => (b.n <= rm.fit) - (a.n <= rm.fit) || b.answers - a.answers); // 5칸 안에 들어가는 이름부터
  const sure = (p) => p.level === 'product', cans = list.filter((p) => p.kind === 'can' && p.total).sort((a, b) => sure(b) - sure(a) || b.total - a.total), next = new Date(Date.parse(w.week) + 8 * 864e5);
  const shots = list.filter((p) => p.src?.url?.startsWith('/photo/')), seen = shots.filter((p) => p.kind === 'can').reduce((n, p) => n + p.total, 0), years = Object.values(list.sources).map((x) => +x.asof.match(/^(\d{4})년/)?.[1]).filter(Boolean), era = `${Math.min(...years)}~${Math.max(...years)}년`;
  const ranked = list.filter((p) => p.kind === 'can' && p.level !== 'unverified' && p.total).sort((a, b) => b.total - a.total), lead = Math.max(0, ranked.findIndex((p) => p.name)); // 많이 추천한 순서로 이름 찍힌 캔이 처음 나오기 전까지
  // 캔으로 세었지만 이름에 다른 포장이 적힌 것
  const packed = list.filter((p) => p.kind === 'can' && p.level !== 'unverified').reduce((a, p) => a + Object.entries(p.items ?? {}).reduce((b, [s, n]) => b + (OTHER.test(w.names?.[s] ?? s) ? n : 0), 0), 0);
  const state = { lead, pairs: Object.fromEntries(ov.pairs.map((x) => [x.cans.map((p) => p.id).sort().join(','), { n: x.n, q: x.questions, w: Object.entries(x.weeks).sort().map(([d, k]) => `${md(d)} ${k}편`).join(', ') }])), texts: Object.fromEntries([...new Set(ov.pairs.flatMap((x) => x.questions.map(([s]) => s)))].map((s) => [s, w.texts[s] ?? s])), cans: cans.map((p) => ({ id: p.id, label: p.label, feel: feel(p), cat: `https://www.genrank.com/ko-kr/c/products-food-${GC[p.group]}`, read: p.level === 'unverified' ? null : p.word ?? (p.none ? '' : null), wk: w.products.find((x) => x.id === p.id)?.answers ?? 0, ...nowLink(p) })), week: w.week, weeks: w.span.weeks, span: short(w), shelf: shelf.map((p) => ({ id: p.id, label: p.label, word: p.word, short: p.short, total: p.total, url: brandUrl(p), swap: swapFor(p, list), quote: p.quote && { text: p.quote.text, by: w.models[p.quote.model] ?? p.quote.model, url: Q(p.quote.slug) } })), targets: targets.map((p) => p.id), names, photos: shots.map((p) => p.id), todo: en.todo.length, now: en.now, all: en.all, after: en.after, qs: qs.map((q) => ({ ...q, verdict: verdict(q), url: Q(q.slug) })) };
  const nameBtn = (p, i) => `<button type="button" aria-pressed="${!i}" data-i="${i}">${esc(p.name)}<small>${p.n}칸</small></button>`;
  const body = `<main><section class="fridge" id="fridge">
<button type="button" class="again" id="again" hidden></button><h1>AI가 추천한 음료, 점자만으로 고를 수 있을까요?</h1>
<p class="ask" id="ask" tabindex="-1">캔 위 점자를 문질러 <b>${esc(t.label)}</b>${josa(t.label, '을', '를')} 찾아 보세요. <small>AI가 ${sumLink(t)} 추천한 음료예요. <span>GenRank, ${short(w)}</span></small></p>${w.failed ? `<p class="note failed" role="status">${esc(w.failed.at.slice(0, 10))}에 ${w.failed.code ? `GenRank API 오류(${esc(w.failed.code)})` : '수집 오류'}로 새 자료를 못 받았어요. 지금 보시는 건 ${w.week} 측정 주 자료예요. 월요일과 화요일마다 다시 받아 봐요.</p>` : ''}
<svg aria-hidden="true" width="0" height="0" style="position:absolute"><defs>
  <linearGradient id="metal" x2="1" y2="1">
    <stop stop-color="#a7b5b4"/><stop offset=".32" stop-color="#526365"/>
    <stop offset=".68" stop-color="#788889"/><stop offset="1" stop-color="#39494b"/>
  </linearGradient>
  <linearGradient id="pull" x2=".1" y2="1">
    <stop stop-color="#bac7c8"/><stop offset=".52" stop-color="#78898c"/><stop offset="1" stop-color="#546467"/>
  </linearGradient>
</defs></svg>
<ul class="shelf" id="shelf">${shelf.map((p, i) => `<li data-id="${p.id}"><button class="lid" type="button" aria-label="${i + 1}번 캔 점자 읽기">${lid(p.word)}</button><p class="read" aria-live="polite">&nbsp;</p><button class="take" type="button" aria-label="${i + 1}번 캔 꺼내기">꺼내기</button></li>`).join('')}</ul>
<p id="mynote" hidden></p><div class="bar"><button type="button" class="blind" id="blind" hidden>까만 화면에서 찾기</button><a class="togo" id="togo" href="#home"><b>장 봐 온 캔 담기</b> <small>다음에 장 볼 때 헷갈릴 캔을 알려 드려요</small></a></div>
<div class="result" id="result" tabindex="-1" hidden></div><noscript><p>캔을 만져 보려면 자바스크립트를 켜야 해요. 아래 표랑 제품별 페이지는 그냥 보셔도 돼요.</p></noscript><p id="old" class="note" hidden></p>
</section>
<section class="reading" id="questions"><h2>AI가 추천한 이름을 손끝으로 읽으면</h2>
<label for="q">AI한테 물은 질문</label><select id="q">${qs.map((q, i) => `<option value="${i}">${esc(q.text)}</option>`).join('')}</select>
<button type="button" class="main" id="byhand" aria-pressed="false">손끝으로 읽기</button><div id="picked">${turn(qs[0], w.week)}</div><p class="sr" id="turnsay" role="status"></p><button type="button" class="plain" id="sendturn">이 결과 보내기</button><p id="turnsent" role="status"></p></section>
<section class="fact"><h2>점자를 확인한 캔을 AI가 두 종 이상 추천하면, 답 100편 중 ${ov.pct}편에는 점자가 똑같은 캔이 들어 있어요.</h2>
<p>${w.span.weeks}주 치에서 점자를 확인한 캔이 두 종 이상 나온 답만 세어 보니 <a href="#same">${ov.two.toLocaleString('ko')}편 중 ${ov.same.toLocaleString('ko')}편</a>이었어요. AI는 다른 음료를 골라 줬는데, 점자만 읽으면 구별이 안 돼요.</p>
<ol class="pairs">${ov.pairs.slice(0, 4).map(({ n, questions, weeks, cans: [a, b] }) => `<li id="with-${a.id}-${b.id}"><p class="duo"><span>${esc(a.label)}</span> <span>${esc(b.label)}</span></p><p class="both">${strip(a.word)}<b>${esc(hand(a))}</b></p><details><summary>함께 나온 답 ${n}편 확인하기</summary><p>${short(w)}에 이 질문들에서 나왔어요. 누르면 GenRank에서 그 질문의 답을 볼 수 있어요.</p><ul>${questions.map(([s, k]) => `<li><a href="${Q(s)}">${esc(w.texts[s] ?? s)}</a> ${k}편</li>`).join('')}</ul><p>측정 주별: ${Object.entries(weeks).sort().map(([d, k]) => `${md(d)} ${k}편`).join(', ')}</p><p>따로 추천한 횟수: ${esc(a.label)} ${sumLink(a)}, ${esc(b.label)} ${sumLink(b)}</p></details></li>`).join('')}</ol>
<h3>${lead ? `점자를 확인한 캔 중 추천 1위부터 ${lead}위까지, 이름이 하나도 없어요` : `AI가 추천한 캔 ${f.cans}종 중 이름이 찍힌 건 ${f.canNamed}종이에요`}</h3>
<ol class="top">${ranked.slice(0, lead + 1).map((p) => `<li${p.name ? ' class="named"' : ''}><b>${esc(p.label)}</b> <span>${esc(feel(p))}</span> ${sumLink(p)}</li>`).join('')}</ol><p class="note">여러 맛을 더한 횟수예요. 누르면 이름별 횟수와 GenRank 링크가 펼쳐져요.</p>
<p>이름이 찍혔는지 제가 확인한 캔 ${f.cans}종을, AI는 ${w.span.weeks}주 동안 <a href="#proof">${f.canCalls.toLocaleString('ko')}번</a> 추천했어요. 그중에 이름이 찍힌 캔은 ${f.canNamed ? `${named.map((p) => p.label).join(', ')} ${f.canNamed}종뿐이에요` : '하나도 없어요'}. AI 답변 ${w.span.answers.toLocaleString('ko')}편을 다 찾아봤는데, ‘점자’나 ‘시각장애’ 같은 말이 나온 답은 ${w.span.braille ? `${w.span.braille}편뿐이었어요` : '한 편도 없었어요'}.</p>
<p class="note">GenRank ${cat('soda', '탄산음료')}, ${cat('energy', '에너지 음료')}, ${cat('beer', '맥주')}, ${w.span.from}~${w.week} 측정 주</p>
<p>제가 직접 찍은 캔 ${shots.length}종 중 네 개예요. 점자는 고리 옆에 찍혀 있었고, 제품 이름은 없었어요. 숫자는 AI가 ${short(w)}에 추천한 횟수예요.</p><ul class="photos">${[['monster', '‘탄산’'], ['pepsi', '‘탄산’'], ['cass', '‘맥주’'], ['sapporo', '일본 점자 ‘술’']].map(([id, t]) => { const p = list.find((x) => x.id === id); return `<li><img src="/photo/${id}.jpg" width="1000" height="1000" loading="lazy" alt="직접 찍은 ${p.label} 캔 윗면. 점자는 ${t}"><b>${p.label}</b> ${t}, ${sumLink(p)}</li>`; }).join('')}</ul>
<h3>지금도 이름을 읽고 고를 수 있는 음료</h3><ul class="now">${list.filter((p) => (p.name || p.swap) && p.total && p.group !== 'noodle').map((p) => `<li><b>${esc(p.label)}</b> ${p.name ? KIND[p.kind] : '500mL 페트병'}</li>`).join('')}</ul>
<details id="same"><summary>${ov.two.toLocaleString('ko')}편 중 ${ov.same.toLocaleString('ko')}편, 질문별로 확인하기</summary><p>${w.span.from}~${w.week} 측정 주예요. 앞은 캔을 두 종 이상 추천한 답, 뒤는 그중 점자가 똑같은 캔이 든 답이에요. 질문을 누르면 GenRank로 가요.</p><ul class="qs">${Object.entries(ov.qs).sort((a, b) => b[1].two - a[1].two).map(([s, x]) => `<li><a href="${Q(s)}">${esc(w.texts[s] ?? s)}</a> ${x.two}편 중 ${x.same}편</li>`).join('')}</ul></details>
<details id="proof"><summary>어떤 질문에서 나온 숫자인지 보기</summary><p>${w.week} 측정 주에 AI한테 물어본 질문 ${w.questions.length}개예요. ${w.span.weeks}주 합계는 매주 ${w.span.qmin}~${w.span.qmax}개 질문의 답을 더한 거예요. 제품마다 어느 질문에서, 어느 주에 몇 번 나왔는지는 바로 아래 표에서 이름을 누르면 볼 수 있어요. 횟수를 누르면 더한 이름마다 횟수와 GenRank 링크가 펼쳐져요.</p><ul class="qs">${w.questions.map((q) => `<li><a href="${Q(q.slug)}">${esc(q.text)}</a></li>`).join('')}</ul></details>
<details class="all"><summary>제품별로 이번 주 횟수와 점자 보기</summary><table><caption>${w.week} 측정 주에 AI가 추천한 제품과 점자</caption><thead><tr><th scope="col">제품</th><th scope="col">AI 추천</th><th scope="col">손끝에는</th></tr></thead><tbody>${list.filter((p) => p.answers && p.level !== 'unverified').map((p) => row(p, w, false)).join('')}</tbody></table></details>
<details><summary>이렇게 셌어요</summary><p>칠성사이다는 제가 찍은 사진이 아니라 최근 올라온 사진과 2021년 보도로 확인했어요. 2025년 기사에는 ‘음료’라고 나오거든요. 이 캔을 모른다고 치면 100편 중 ${ov.pct}편이 아니라 ${w.overlapLess.pct}편이에요. 함께 추천한 답은, 점자를 확인한 캔이 두 종 이상 나온 답만 셌어요. 점자가 아예 없는 캔끼리는 같다고 안 쳤어요. ‘탄산’인지 ‘음료’인지 확실하지 않은 캔도 마찬가지예요. 점자를 모르는 캔을 뺐으니 실제 비율은 이보다 높을 수도, 낮을 수도 있어요.</p><p>GenRank가 AI 답변에서 추천으로 뽑은 제품 이름을 셌어요. 한 답변에 여러 번 나와도 한 번만 셌고요. 점자를 확인했거나, 이름이 없다는 걸 회사 보도로 확인한 제품만 넣었어요. 파워에이드처럼 제가 아직 안 찾아본 제품은 이 숫자에 없어요. 탄산·에너지 음료는 제로나 다른 맛도 같은 브랜드로 묶었어요. GenRank에는 맛마다 페이지가 따로 있어서, 횟수를 누르면 더한 이름마다 횟수와 GenRank 링크가 펼쳐져요. 그런데 그 캔들 점자까지 하나하나 확인하진 못했어요.${packed ? ` AI가 페트병이나 파우더라고 적은 이름도 모두 ${packed}번 들어 있어요. 제품별 페이지에서 이름마다 볼 수 있어요.` : ''} 무알코올 맥주는 다른 제품이라 안 넣었어요. 점자 얘기를 한 답이 있는지는 ‘점자’, ‘시각장애’, ‘시력’, ‘촉각’, ‘손끝’ 같은 말로 찾았어요. 컵라면은 확인한 ${f.cups}종 중에 ${f.cupNamed}종을 손끝으로 구별할 수 있어요.</p><p>점자를 아직 확인 못 해서 안 넣은 제품도 있어요. ${dim.map((p) => `${esc(p.label)} ${sumLink(p)}`).join(', ')}이에요. ${short(w)} 기준이에요.</p></details></section>
<section class="home" id="home"><h2>지금은 고무줄로 구별해요</h2>
<p>장 봐 온 캔을 골라 주세요. 점자가 같으면 하나는 그냥 두고, 나머지에 고무줄을 1개, 2개씩 감으면 돼요. 같은 음료가 여러 개면 똑같이 감아 주세요.</p>
<div id="tool"><div id="cans" role="group" aria-label="산 캔"><div class="names">${cans.slice(0, 12).map((p) => `<button type="button" aria-pressed="false" data-id="${p.id}">${esc(p.label)}</button>`).join('')}</div>
<details class="more"><summary>다른 캔 ${cans.length - 12}종 더 보기</summary><div class="names">${cans.slice(12).map((p) => `<button type="button" aria-pressed="false" data-id="${p.id}">${esc(p.label)}</button>`).join('')}</div></details></div>
<p class="lead" id="bagsum" tabindex="-1">아직 고른 캔이 없어요. 사 온 캔을 눌러 주세요.</p><p class="sr" id="bagsay" role="status"></p><ul class="bag" id="bag"></ul><div id="watch" hidden></div>
<div id="live"></div><details id="wrong" class="more" hidden><summary>실제 뚜껑이 다른 캔이 있나요?</summary><p>그 캔을 누르고, 뚜껑에 있는 점 모양을 다시 골라 주세요.</p><div class="names"></div></details><div id="bagtools" hidden><button type="button" class="main" id="copybag">냉장고 메모 복사</button><button type="button" class="plain" id="clearbag">비우기</button><p id="bagcopied" role="status"></p></div>
<form id="form"><label for="answer">AI가 추천해 준 글이나 제품 이름으로 찾기. 목록에 없는 캔도 담을 수 있어요.</label><textarea id="answer" rows="2" maxlength="5000" placeholder="AI 답변을 통째로 붙여 넣어도 돼요"></textarea><button type="submit">점자 확인하기</button></form><div id="found" role="status"></div></div>
<p class="note">AI 추천은 ${w.week} 측정 주 자료예요.${w.failed ? '' : `<span id="nextweek"> 다음 자료는 ${next.getUTCMonth() + 1}월 ${next.getUTCDate()}일 월요일에 들어와요.</span>`} 점자는 제가 직접 찍은 캔 ${shots.length}종이랑 ${era} 기사를 보고 적었어요. 그중 ${list.filter((p) => p.recent).length}종은 최근 올라온 제품 사진으로 한 번 더 봤어요. 혹시 실제 뚜껑이랑 다르면 뚜껑을 믿으세요.</p></section>
<section class="press" id="press"><h2>앞으로는 캔에 이름을 찍어요</h2>
<p>‘맥주’가 ${rm.fit}칸이에요. 칸 수만 보면 음료 이름 ${rm.nearKinds}종도 하나씩 들어갈 수 있어요. 골라서 찍어 보세요.</p>

<figure class="photo"><img src="/photo/terra.jpg" width="1000" height="1000" loading="lazy" alt="테라 500mL 캔 윗면. 왼쪽에 ‘테라’ 점자 4칸, 오른쪽에 ‘맥주’ 점자 5칸이 찍혀 있다."><figcaption>제가 직접 찍은 테라 500mL 캔이에요. 뚜껑 하나에 ‘테라’ ${cells('테라').length}칸이랑 ‘맥주’ ${cells('맥주').length}칸, 모두 ${cells('테라').length + cells('맥주').length}칸이 들어가 있어요. (2027-01-01 촬영)</figcaption></figure>
<h3>어떤 이름을 찍어 볼까요?</h3>
<div id="names" role="group" aria-label="찍을 이름"><div class="names">${names.slice(0, 6).map(nameBtn).join('')}</div><details class="more"><summary>다른 이름 ${names.length - 6}개 더 보기</summary><div class="names">${names.slice(6).map((p, i) => nameBtn(p, i + 6)).join('')}</div></details></div>
<div class="bench"><button type="button" class="lid" id="blank" aria-label="점자 한 칸 찍기">${lid('')}</button>
<div><p class="count" id="count" tabindex="-1" aria-live="polite">빈 캔을 ${names[0].n}번 누르면 ‘${names[0].name}’${josa(names[0].name, '이', '가')} 찍혀요.</p><button type="button" class="plain" id="all">한 번에 찍기</button>
<div id="made" hidden><p id="letter" class="letter"></p><button type="button" class="main" id="copy">제조사에 보낼 글 복사</button><button type="button" class="plain" id="share">내가 찍은 캔 보내기</button><p id="copied" role="status"></p></div></div></div>
<form id="own"><label for="ownname">다른 이름</label><input id="ownname" maxlength="6" autocomplete="off" placeholder="한글 6자까지"><button type="submit">이 이름으로</button></form>
<p id="unkept" role="status" hidden>이 기기에 저장을 못 했어요. 페이지를 닫으면 찍은 이름이 지워져요.</p><div id="kept" hidden><h3>내가 찍은 캔</h3><ul id="keptlist"></ul><button type="button" class="plain" id="forget">모두 지우기</button></div>
<h3>캔에 이름을 넣을 자리가 있을까요?</h3>
<p>맥주 캔에는 이미 ${rm.fit}칸짜리 ‘맥주’가 찍혀 있어요. ${rm.fit}칸만 있으면, AI가 ${w.span.weeks}주 동안 이름 없는 캔을 추천한 <a href="#each">${rm.all.toLocaleString('ko')}번</a> 중 <a href="#each">${rm.near.toLocaleString('ko')}번</a>은 이름을 읽을 수 있게 돼요. ‘코카’는 ${cells('코카').length}칸이라, 지금 코카콜라 캔에 찍힌 ‘음료’ ${cells('음료').length}칸보다도 짧아요. GenRank ${short(w)} 측정 주 기준이에요.</p>
<p class="note">‘칠성’, ‘코카’처럼 줄인 이름은 제가 생각해 본 거예요. 진짜 이름은 만드는 회사가 정해야죠. 칸 수는 한국 점자 규정대로 셌어요. 테라를 만드는 회사는 <a href="${esc(list.sources.ntoday.url)}">이름이 짧아서 점자를 넣을 수 있었다</a>고 했고, 롯데칠성음료는 <a href="${esc(list.sources.khan17.url)}">서너 글자는 캔에서 알아보기 어렵다</a>고 했어요. 그래서 점자가 5칸 안에 들어가는 이름만 골랐는데, 세 글자 이름도 있어서 만져 보고 확인해야 해요. 실제로 들어갈지는 공장 설비에 따라 달라요.</p></section>
<section class="end" id="end">
<h2><span class="headline-number">${en.pct(en.now)}% → <strong>${en.pct(en.after)}%</strong></span>
캔에 이름 ${en.todo.length}개를 더 찍으면</h2>
<p>제가 점자를 확인한 캔을 AI가 100번 추천한다고 해 볼게요. 지금은 이름을 읽을 수 있는 게 ${en.pct(en.now)}번뿐이에요. 캔에 이름 ${en.todo.length}개를 더 찍으면 ${en.pct(en.after)}번이 돼요.</p>
<p>GenRank ${cat('soda', '탄산음료')}, ${cat('energy', '에너지 음료')}, ${cat('beer', '맥주')}, ${w.span.from}~${w.week} 측정 주 기준</p><dl class="bars">${[['지금', en.now, ''], ['내가 찍은 이름까지', en.now, ' id="mine"'], [`이름 ${en.todo.length}개가 찍히면`, en.after, '']].map(([t, n, id]) => `<div${id}><dt>${t}</dt><dd><i style="width:${en.pct(n)}%"></i><b>${en.pct(n)}%</b></dd></div>`).join('')}</dl>
<p id="gain" aria-live="polite">위에서 이름을 찍으면 가운데 막대가 길어져요.</p>
<div class="who2"><details><summary>캔 만드는 회사가 먼저 바꿔 주면 좋을 ${en.todo.length}개</summary><p>${short(w)}에 AI가 많이 추천한 순서예요.</p><ol>${en.todo.map((p) => `<li><b>${esc(p.label)}</b> 캔에 ‘${esc(p.short)}’ ${cells(p.short).length}칸, ${sumLink(p)}</li>`).join('')}</ol></details>
</div>
<details id="each"><summary>퍼센트는 이렇게 계산했어요</summary><p class="note">점자를 확인한 캔 ${f.cans}종을 AI가 ${w.span.weeks}주 동안 추천한 ${en.all.toLocaleString('ko')}번을 100으로 놓고 계산했어요. 점자를 모르는 캔을 추천한 ${dim.filter((p) => p.kind === 'can').reduce((n, p) => n + p.total, 0).toLocaleString('ko')}번은 안 넣었어요. 그 캔에도 전부 이름이 없다고 치면 ${fl.now}%에서 ${fl.after}%예요. ${en.all.toLocaleString('ko')}번 중 ${seen.toLocaleString('ko')}번은 제가 직접 찍은 캔 ${shots.length}종이에요. 나머지는 ${era} 기사에 나온 점자고, ${list.filter((p) => p.recent).length}종은 최근 올라온 제품 사진으로 한 번 더 봤어요. 지금 캔이랑 다를 수 있어요. AI가 앞으로도 지금처럼 추천한다고 보고 계산했고요. 이름을 읽어도 무슨 맛인지, 제로인지까지는 몰라요.</p><p>캔마다 더하면 이 숫자가 나와요. ${w.span.from}~${w.week} 측정 주예요.</p><ul class="note">${ranked.map((p) => `<li>${esc(p.label)} ${sumLink(p)}${p.name ? ', 지금 이름이 있어요' : en.todo.includes(p) ? `, ${cells(p.short).length}칸이면 ‘${esc(p.short)}’${josa(p.short, '을', '를')} 찍을 수 있어요` : ''}</li>`).join('')}</ul></details>
<h3>종류별로 보기</h3><ul class="kinds">${Object.entries(GROUPS).map(([g, t]) => `<li><a href="/c/${g}/">${t}</a></li>`).join('')}</ul>
</section>
</main><dialog class="bagbox" id="bagbox" aria-labelledby="bagtitle"><h2 id="bagtitle" tabindex="-1">장 봐 온 캔 구별하기</h2><p>사 온 캔을 눌러 주세요. 점자가 같으면 고무줄 수로 구별해요.</p><div id="bagslot"></div><div class="bagfoot"><p id="bandline"></p><button type="button" class="main" id="bagdone">닫기</button></div></dialog>${foot(w)}`;
  return page({ title: '음료: AI가 추천한 캔, 손끝으로 고를 수 있을까', desc: `캔 위 점자를 문질러 AI가 추천한 음료를 찾아 보세요. ${w.span.weeks}주 동안 AI가 ${f.canCalls.toLocaleString('ko')}번 추천한 캔 ${f.cans}종 중 이름이 점자로 찍힌 캔은 ${f.canNamed}종이에요. 점자가 같은 캔을 고무줄로 구별하는 법도 알려 드려요.`, path: '/', body, css,
    script: `<script type="application/json" id="state">${JSON.stringify(state).replace(/</g, '\\u003c')}</script><script type="module" src="/app.js"></script>${SUMS}` });
}

// 여러 맛을 더한 횟수는 무엇을 더했는지 이름마다 보여 주고, 이름마다 GenRank 페이지로 잇는다.
export function items(p, w) {
  const all = Object.entries(p.items ?? {}).sort((a, b) => b[1] - a[1]); if (all.length < 2) return '';
  const li = ([s, n]) => `<li><a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(s)}">${esc(w.names?.[s] ?? s)}</a> ${n}번</li>`, ul = (a) => `<ul class="qs">${a.map(li).join('')}</ul>`;
  return `<h2 id="items">이 횟수에 들어간 제품 이름 ${all.length}개</h2><p><b>${w.span.from}~${w.week}, ${w.span.weeks}개 측정 주를 더한 횟수예요.</b> AI가 맛이나 묶음까지 적은 이름도 모두 ${esc(p.label)}${josa(p.label, '으로', '로')} 셌어요. 한 답에 여러 개가 나오면 ${p.total}번에는 한 번만 넣었어요. 그래서 아래를 다 더하면 더 많을 수 있어요. 이름을 누르면 GenRank로 가요.</p>${ul(all.slice(0, 6))}${all.length > 6 ? `<details><summary>나머지 ${all.length - 6}개도 보기</summary>${ul(all.slice(6))}</details>` : ''}`;
}

export function product(p, w, list, css) {
  // 대안은 같은 질문에서 AI가 함께 추천한 제품에서만 고른다. 콜라를 찾는 사람에게 맥주를 추천하지 않는다.
  const alt = swapFor(p, list);
  const next = p.level === 'unverified' ? '점자를 확인할 자료를 아직 못 찾았어요.' : p.name ? '이름이 찍혀 있어서 손끝으로 고를 수 있어요.' : p.swap ?? (alt ? `같은 질문에 AI가 추천한 ${alt.label}${josa(alt.label, '은', '는')} ${alt.pet ? '500mL 페트병에 ' : ''}이름이 찍혀 있어요.` : '같은 질문에서 AI가 추천한 것 중에 이름이 찍힌 제품은 없어요.');
  const body = `<main class="sub"><p><a href="/">선반으로 돌아가기</a>, <a href="/c/${p.group}/">${GROUPS[p.group]}</a></p><h1>${esc(p.label)}, 손끝에는 ${esc(brief(p))}</h1><p class="lead">${esc(next)}</p>${p.kind === 'can' && !p.name ? '<p><a href="/#home">다른 캔이랑 섞일 것 같으면 고무줄로 구별하기</a></p>' : ''}
<p>${w.week} 측정 주에는 AI 답변 ${w.answers}편 중 ${p.answers ? brand(p, `${p.answers}편`) : '0편'}이 ${esc(p.label)}${josa(p.label, '을', '를')} 추천했어요. ${w.span.from}부터 ${WEEKS}주를 다 더하면 ${sumLink(p)}이에요.${p.company ? ` 이 제품만 따로 확인한 건 아니고, ${esc(p.company)}를 보고 적었어요.` : ''}${p.note ? ` ${esc(p.note)}` : ''}</p>
${p.quote ? `<blockquote><p>${esc(p.quote.text)}</p><cite>${esc(w.models[p.quote.model] ?? p.quote.model)}, <a href="${Q(p.quote.slug)}">GenRank ${w.week} 측정 주 원문</a></cite></blockquote>` : ''}
<h2 id="week">${w.week} 측정 주에 AI가 이 이름을 꺼낸 질문</h2>${p.answers ? `<ul class="qs">${Object.entries(p.questions).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<li><a href="${Q(s)}">${esc(w.questions.find((q) => q.slug === s)?.text ?? s)}</a> ${n}편</li>`).join('')}</ul>` : '<p>이번 주에는 안 나왔어요.</p>'}
${p.total ? `<h2 id="sum">${WEEKS}주 ${p.total}번의 근거</h2><p>한 질문에 AI 한 곳이 추천하면 1번으로 셌어요. 질문별로 다 더하면 ${p.total}번이에요. ${w.span.from}~${w.week}, ${cat(p.group, 'GenRank에서 이 종류 보기')}</p><ul class="qs">${Object.entries(p.sum).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<li><a href="${Q(s)}">${esc(w.texts[s] ?? s)}</a> ${n}번</li>`).join('')}</ul><p>측정 주별: ${w.dates.map((d, i) => `${md(d)} ${p.trend[i]}번`).join(', ')}. 주마다 답한 AI 수가 조금씩 달라서, 줄거나 늘었다고 바로 보긴 어려워요.</p>` : ''}
${items(p, w)}${[p.src, p.swap_source && list.sources?.[p.swap_source]].filter(Boolean).map((s) => `<p>점자 근거: ${ref(s, s.title)} (${esc(s.asof)})</p>`).join('')}</main>${foot(w)}`;
  return page({ title: `${p.label} 점자: 손끝에는 ${brief(p)}`, desc: `${p.label}의 점자 표기와 이번 주 AI 추천 ${p.answers}번. ${next}`, path: `/p/${p.id}/`, body, css, script: SUMS });
}

export function category(g, w, list, css) {
  const t = GROUPS[g], all = list.filter((p) => p.group === g && p.total).sort((a, b) => b.total - a.total), known = all.filter((p) => p.level !== 'unverified'), yes = known.filter((p) => p.name);
  const lead = known.length ? yes.length === known.length ? `지금까지 점자를 확인한 건 ${yes.map((p) => p.label).join(', ')}뿐이고, 이름이 찍혀 있어요.` : yes.length ? `점자를 확인한 ${known.length}종 중 ${yes.map((p) => p.label).join(', ')} ${yes.length}종에만 이름이 찍혀 있어요.` : `${known.length}종의 점자를 사진과 기사로 찾아봤는데, 이름이 찍힌 건 없어요.` : '점자를 확인한 제품이 아직 없어요.';
  const swap = known.find((p) => p.swap), qs = w.questions.filter((q) => all.some((p) => p.questions[q.slug]));
  const body = `<main class="sub"><p><a href="/">선반으로 돌아가기</a></p><h1>${t}, 손끝으로 고를 수 있는 것</h1><p class="lead">${esc(lead)}</p>${swap ? `<p>${esc(swap.label)}: ${esc(swap.swap)}</p>` : ''}
<table><caption>${w.week} 측정 주와 ${WEEKS}주 합계, AI가 추천한 횟수</caption><thead><tr><th scope="col">제품</th><th scope="col">AI 추천</th><th scope="col">손끝에는</th></tr></thead><tbody>${all.map((p) => row(p, w)).join('')}</tbody></table>
<p>${cat(g, 'GenRank에서 이 종류 보기')}</p><h2>AI한테 물은 질문</h2><ul class="qs">${qs.map((q) => `<li><a href="/q/${q.slug}/">${esc(q.text)}</a></li>`).join('')}</ul><p>${Object.entries(GROUPS).filter(([x]) => x !== g).map(([x, n]) => `<a href="/c/${x}/">${n}</a>`).join(', ')}도 있어요.</p></main>${foot(w)}`;
  return page({ title: `${t} 점자: 손끝으로 고를 수 있는 것`, desc: `AI가 추천한 ${t} ${all.length}종의 점자를 모아 봤어요. ${lead}`, path: `/c/${g}/`, body, css, script: SUMS });
}

export function question(q, w, css) {
  const body = `<main class="sub"><p><a href="/">선반으로 돌아가기</a></p><h1>“${esc(q.text)}”</h1>${pick(q, w.week)}${q.items.length ? `<p>${w.week} 측정 주에 AI ${w.questions.find((x) => x.slug === q.slug).answers}곳이 답한 이름을, ${q.unit === '제품' ? '제품' : q.unit}에 찍힌 점자랑 하나씩 맞춰 봤어요.</p>` : ''}</main>${foot(w)}`;
  return page({ title: `“${q.text}” 점자로 고를 수 있는 것`, desc: q.items.length ? `“${q.text}”에 AI가 부른 ${q.items.slice(0, 3).map((p) => p.label).join(', ')}. ${verdict(q)}` : `${w.week} 측정 주에 “${q.text}”에 AI가 답한 이름을 살펴봤어요. ${verdict(q)}`, path: `/q/${q.slug}/`, body, css });
}

async function main() {
  const read = (f) => readFile(new URL(f, import.meta.url), 'utf8');
  const w = JSON.parse(await read('data/week.json')), b = JSON.parse(await read('data/braille.json')), css = await read('src/style.css');
  const list = merge(w, b); list.sources = b.sources;
  for (const p of list) if (p.quote) p.quote.text = p.quote.text.replace(/ +([,.])/g, '$1').replace(/([가-힣]) (을|를|은|는|과|와)(?= )/g, '$1$2'); // 굵은 글씨 표시를 지운 자리의 빈칸
  const hist = JSON.parse(await read('data/history.json')).slice(-10); WEEKS = hist.length; // 늘 최근 10개 측정 주만 센다
  w.texts = JSON.parse(await read('data/questions.json')); w.dates = hist.map((h) => h.week);
  w.names = JSON.parse(await read('data/names.json'));
  for (const p of list) { p.itemsNow = hist.at(-1).items?.[p.id] ?? {}; p.items = {}; for (const h of hist) for (const [s, n] of Object.entries(h.items?.[p.id] ?? {})) p.items[s] = (p.items[s] ?? 0) + n; p.trend = hist.map((h) => h.products[p.id] ?? 0); p.total = p.trend.reduce((a, n) => a + n, 0); p.sum = {}; for (const h of hist) for (const [s, n] of Object.entries(h.by?.[p.id] ?? {})) p.sum[s] = (p.sum[s] ?? 0) + n; }
  list.sort((a, b) => b.answers - a.answers || b.total - a.total);
  w.failed = await read('data/status.json').then(JSON.parse, () => null).then((x) => (x?.ok === false ? x : null));
  const qn = hist.map((h) => h.questions);
  w.span = { qmin: Math.min(...qn), qmax: Math.max(...qn), weeks: hist.length, from: hist[0].week, answers: hist.reduce((n, h) => n + h.answers, 0), braille: hist.reduce((n, h) => n + h.braille_words, 0) };
  w.overlap = overlap(hist, list); w.overlapLess = overlap(hist, list.map((p) => (p.id === 'chilsung-cider' ? { ...p, word: null, level: 'unverified' } : p))); // 직접 찍지 못한 칠성사이다를 모른다고 볼 때
  const qs = byQuestion(w, list);
  const out = (f) => new URL(`public/${f}`, import.meta.url);
  await rm(out(''), { recursive: true, force: true }); await mkdir(out('data/'), { recursive: true });
  await writeFile(out('index.html'), home(w, list, css));
  for (const p of list) { await mkdir(out(`p/${p.id}/`), { recursive: true }); await writeFile(out(`p/${p.id}/index.html`), product(p, w, list, css)); }
  for (const q of qs) { await mkdir(out(`q/${q.slug}/`), { recursive: true }); await writeFile(out(`q/${q.slug}/index.html`), question(q, w, css)); }
  for (const g of Object.keys(GROUPS)) { await mkdir(out(`c/${g}/`), { recursive: true }); await writeFile(out(`c/${g}/index.html`), category(g, w, list, css)); }
  await cp(new URL('static/', import.meta.url), out(''), { recursive: true });
  await writeFile(out('data/products.json'), JSON.stringify({ week: w.week, products: list.map((p) => ({ id: p.id, label: p.label, kind: p.kind, group: p.group, find: p.alias ? `${p.match}|${p.alias}` : p.match, feel: feel(p), name: p.name, not: p.group === 'beer' ? undefined : p.not, answers: p.answers, ...nowLink(p), swap: p.swap ?? null })) }));
  const names = (o) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).map(([s, n]) => [s, w.names[s] ?? s, n]);
  await writeFile(out('data/sums.json'), JSON.stringify({ week: w.week, from: w.span.from, weeks: w.span.weeks, products: Object.fromEntries(list.map((p) => [p.id, { label: p.label, n: { t: p.total, w: p.answers }, t: names(p.items), w: names(p.itemsNow) }])) }));
  await writeFile(out('404.html'), page({ title: '없는 주소예요', desc: '주소를 확인해 주세요.', path: '/404.html', css, body: '<main class="sub"><h1>이 칸은 비어 있어요</h1><p>주소가 바뀌었거나 없는 제품이에요.</p><p><a href="/">선반으로 돌아가기</a></p></main>' }));
  const urls = ['/', ...Object.keys(GROUPS).map((g) => `/c/${g}/`), ...list.map((p) => `/p/${p.id}/`), ...qs.map((q) => `/q/${q.slug}/`)];
  await writeFile(out('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${w.collected_at.slice(0, 10)}</lastmod></url>`).join('')}</urlset>`);
  await writeFile(out('robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
  await copyFile(new URL('src/app.js', import.meta.url), out('app.js'));
  for (const f of ['braille.js', 'dark.js', 'feel.js', 'fridge.js', 'states.js', 'sums.js']) await copyFile(new URL(`src/${f}`, import.meta.url), out(f));
  console.log('페이지', urls.length + 1, SITE, facts(list), room(list));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch((e) => { console.error(`빌드 실패: ${e.message}`); process.exit(1); });
