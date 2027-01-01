// GenRank API v2 수집기. 실행: GENRANK_API_KEY=grk_... node collect.mjs
// 호출 경로 3개: GET /runs (완료된 주 확인), GET /questions/results (질문별 AI 답변),
// GET /questions/{slug}/results?week= (지난 주들. node collect.mjs --history 10)
// 답변 원문은 저장하지 않고, 제품별 언급과 짧은 인용만 남긴다.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const BASE = 'https://www.genrank.com/api/v2';
export const QUESTIONS = [
  'food-softdrinks-best-sparkling-water', 'soft-drinks-juices-offer-value-ko', 'food-softdrinks-best-zero-soda',
  'food-softdrinks-best-sparkling-water-2', 'food-softdrinks-transactional-zero-soda', 'soft-drinks-juices-ko',
  'food-softdrinks-best-fruit-juice-2', 'food-softdrinks-transactional-fruit-juice', 'soft-drinks-people-cutting-back-sugar-ko',
  'food-softdrinks-best-fruit-juice', 'food-energy-drinks-best-stamina-fatigue', 'food-energy-drinks-transactional-stamina-fatigue',
  'food-energy-drinks-best-sugar-free', 'energy-sports-drinks-ko', 'sports-drinks-hydration-during-workouts-ko',
  'energy-drinks-offer-value-money-ko', 'food-energy-drinks-best-caffeine-content', 'food-energy-drinks-best-sugar-free-2',
  'food-energy-drinks-transactional-electrolyte-replenishment', 'food-beer-best-convenience-store-beer', 'food-beer-best-dark-beer',
  'food-beer-best-wheat-beer', 'food-beer-best-non-alcoholic-beer', 'beers-offer-value-money-ko',
  'food-beer-best-general', 'food-beer-best-general-2', 'food-beer-best-lager',
  'food-beer-best-ipa-beer', 'beers-considered-overall-ko', 'food-beer-transactional-general',
  'craft-beers-enthusiasts-ko', 'food-water-best-general', 'food-water-best-general-2',
  'food-water-best-general-3', 'food-water-transactional-general', 'bottled-alkaline-water-brands',
  'bottled-water-subscription-delivery', 'small-bottled-water-guests', 'food-instant-best-spicy-ramen',
  'instant-noodles-ready-meals-ko', 'food-instant-best-diet-meal', 'instant-meals-offer-value-money-ko',
  'food-instant-transactional-solo-meal',
];

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 분당 한도(RATE_LIMITED)는 Retry-After만큼 기다렸다가 최대 3번까지 시도한다. 하루·한 달 한도(QUOTA_EXCEEDED)는 기다리지 않고 멈춘다.
export async function get(path, { key, fetchFn = fetch, wait = sleep, tries = 3 }) {
  for (let i = 1; ; i++) {
    let res;
    try {
      res = await fetchFn(BASE + path, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(45000) });
    } catch (e) {
      if (i >= tries) throw new ApiError(0, 'NETWORK', `GenRank에 연결하지 못했습니다: ${e.message}`);
      await wait(2000 * i); continue;
    }
    if (res.ok) return { body: await res.json(), left: Number(res.headers.get('x-quota-remaining') ?? NaN), perMinute: Number(res.headers.get('x-ratelimit-limit')) || 10 };
    const err = await res.json().catch(() => ({}));
    const retryable = res.status === 503 || (res.status === 429 && err.code === 'RATE_LIMITED');
    if (!retryable || i >= tries) throw new ApiError(res.status, err.code ?? 'HTTP', err.error ?? `HTTP ${res.status}`);
    await wait(1000 * Math.min(90, Number(res.headers.get('retry-after')) || 10));
  }
}

const clean = (t) => t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]+/g, '').replace(/[#>|]+/g, ' ').replace(/\s+/g, ' ').trim();
const WHY = /추천|인기|맛있|무난|좋[은습아]|대표적|선호/; // 추천한 이유가 담긴 문장을 먼저 고른다
export function quoteFor(text, re, not) {
  const hit = (text ?? '').split(/\n+|(?<=[.!?])\s+/).map((s) => clean(s).replace(/^[-•\d.]+\s+/, ''))
    .filter((s) => re.test(s) && !not?.test(s) && s.length >= 18 && s.length <= 110 && /[다요]\.?$/.test(s) && !/^\W*\(|\([^)]*$/.test(s) && !new RegExp(`(${re.source})[^,.]{0,12}(보다|비하면|비해)`, 'i').test(s)); // 다른 제품을 설명하려고 견준 문장은 뺀다
  return hit.find((s) => WHY.test(s)) ?? hit[0] ?? null;
}

// 이름은 GenRank가 뽑은 entities에서만 찾는다. 본문 글자 일치로 세지 않는다.
export function mentions(results, products, week) {
  const now = results.filter((r) => r.week_start === week);
  const out = products.map((p) => ({ id: p.id, answers: 0, questions: {}, models: {}, quote: null })), sets = {}, setsBy = {}, items = {}, names = {}; // items: 더한 제품 이름(맛)별 횟수, names: 그 이름. 둘 다 GenRank entities의 slug로 적는다
  //  // sets: 한 답에서 함께 추천한 제품 묶음과 그런 답의 수. setsBy: 그것을 질문별로 나눈 것
  let answers = 0;
  for (const r of now) for (const a of r.responses ?? []) {
    if (!a.response_text) continue;
    answers++; const together = [];
    products.forEach((p, i) => {
      const re = new RegExp(p.match, 'i'), not = p.not && new RegExp(p.not, 'i'); // not: 이름은 같아도 다른 제품(무알코올 맥주 등)
      const hits = (a.entities ?? []).filter((e) => re.test(e.name) && !not?.test(e.name)); if (!hits.length) return;
      for (const [slug, name] of new Map(hits.filter((e) => e.slug).map((e) => [e.slug, e.name]))) { const c = items[p.id] ??= {}; c[slug] = (c[slug] ?? 0) + 1; names[slug] = name; }
      const o = out[i];
      o.answers++; together.push(p.id);
      o.questions[r.question.slug] = (o.questions[r.question.slug] ?? 0) + 1;
      o.models[a.model_id] = (o.models[a.model_id] ?? 0) + 1;
      if (!o.quote || !WHY.test(o.quote.text)) { const q = quoteFor(a.response_text, re, not); if (q && (!o.quote || WHY.test(q))) o.quote = { text: q, model: a.model_id, slug: r.question.slug }; }
    });
    if (together.length > 1) { const k = together.sort().join(','); sets[k] = (sets[k] ?? 0) + 1; const q = setsBy[r.question.slug] ??= {}; q[k] = (q[k] ?? 0) + 1; }
  }
  return { answers, braille_words: now.flatMap((r) => r.responses ?? []).filter((a) => /점자|시각\s?장애|시력|촉각|손끝|braille/i.test(a.response_text ?? '')).length,
    questions: now.map((r) => ({ slug: r.question.slug, text: r.question.text, answers: r.responses.filter((a) => a.response_text).length })),
    models: Object.fromEntries(now.flatMap((r) => r.models ?? []).map((m) => [m.model_id, m.name])), products: out, sets, setsBy, items, names };
}

export const slim = (d) => ({ week: d.week, questions: d.questions.length, answers: d.answers, braille_words: d.braille_words, products: Object.fromEntries(d.products.filter((p) => p.answers).map((p) => [p.id, p.answers])), by: Object.fromEntries(d.products.filter((p) => p.answers).map((p) => [p.id, p.questions])), sets: d.sets ?? {}, setsBy: d.setsBy ?? {}, items: d.items ?? {} });

async function main() {
  const key = process.env.GENRANK_API_KEY;
  if (!key) throw new Error('GENRANK_API_KEY가 없습니다. .env.example을 보세요.');
  const file = new URL('data/week.json', import.meta.url), histFile = new URL('data/history.json', import.meta.url), textFile = new URL('data/questions.json', import.meta.url), nameFile = new URL('data/names.json', import.meta.url);
  const old = await readFile(file, 'utf8').then(JSON.parse, () => null);
  const { body: runs, left, perMinute } = await get('/runs?language=ko&scope=national&weeks=4', { key });
  const week = runs.runs.filter((r) => r.status === 'completed').map((r) => r.week_start).sort().at(-1);
  if (!week) throw new Error('완료된 측정 주가 없습니다. 이전 자료를 그대로 둡니다.');
  if (old?.week === week && !process.argv.includes('--force') && !process.argv.includes('--history')) return console.log(`${week} 자료가 이미 있습니다. 질문은 요청하지 않았습니다.`);
  if (left < QUESTIONS.length) throw new Error(`오늘 남은 한도 ${left}건 < 필요한 ${QUESTIONS.length}건. 이전 자료를 그대로 둡니다.`);
  const { body } = await get(`/questions/results?language=ko&slugs=${QUESTIONS.join(',')}`, { key });
  const { products } = JSON.parse(await readFile(new URL('data/braille.json', import.meta.url), 'utf8'));
  const m = mentions(body.results, products, week);
  if (!m.answers) throw new Error(`${week} 주의 답변이 비어 있습니다. 이전 자료를 그대로 둡니다.`);
  await mkdir(new URL('data/', import.meta.url), { recursive: true });
  // 지난 주들은 제품별 횟수만 남긴다. 새 주는 뒤에 붙고, 같은 주는 덮어쓴다.
  let used = QUESTIONS.length + 1;
  const hist = await readFile(histFile, 'utf8').then(JSON.parse, () => []);
  const put = (d) => { const i = hist.findIndex((h) => h.week === d.week); i < 0 ? hist.push(slim(d)) : hist.splice(i, 1, slim(d)); };
  put({ week, ...m });
  // 질문 문장은 따로 모아 둔다. 지난 주에만 잰 질문도 제품 페이지의 근거 목록에 나온다.
  const texts = await readFile(textFile, 'utf8').then(JSON.parse, () => ({}));
  const keepTexts = (list) => { for (const q of list) texts[q.slug] = q.text; return writeFile(textFile, JSON.stringify(texts, null, 1)); };
  const names = await readFile(nameFile, 'utf8').then(JSON.parse, () => ({})), keepNames = (o) => writeFile(nameFile, JSON.stringify(Object.assign(names, o), null, 1));
  await keepTexts(m.questions); await keepNames(m.names);
  await writeFile(histFile, JSON.stringify(hist.sort((a, b) => (a.week < b.week ? -1 : 1)))); // 지난 주를 받다가 멈춰도 이번 주는 남는다
  // week.json은 맨 뒤에 쓴다. 앞에서 멈추면 다음 수집이 같은 주를 처음부터 다시 받는다.
  await writeFile(file, JSON.stringify({ source: 'GenRank.com', week, collected_at: new Date().toISOString(), ...m, sets: undefined, setsBy: undefined, items: undefined, names: undefined }, null, 1));
  const back = Number(process.argv[process.argv.indexOf('--history') + 1]) || 0;
  for (let i = 1; process.argv.includes('--history') && i < back; i++) {
    const before = new Date(Date.parse(week) - i * 7 * 864e5).toISOString().slice(0, 10), got = [];
    if (hist.some((h) => h.week === before)) continue;
    for (const slug of QUESTIONS) {
      try { got.push((await get(`/questions/${slug}/results?language=ko&week=${before}`, { key })).body); } catch (e) { if (e.status !== 404) throw e; } // 404: 그 주에 재지 않은 질문
      used++; await sleep(66000 / perMinute);
    }
    const past = mentions(got, products, before);
    if (!past.answers) continue; // 잰 질문이 없는 주는 남기지 않는다
    put({ week: before, ...past }); await keepTexts(past.questions); await keepNames(past.names);
    await writeFile(histFile, JSON.stringify(hist.sort((a, b) => (a.week < b.week ? -1 : 1))));
  }
  await writeFile(histFile, JSON.stringify(hist.sort((a, b) => (a.week < b.week ? -1 : 1))));
  console.log(`${week}: 질문 ${m.questions.length}개, 답변 ${m.answers}편, 사용량 ${used}건`);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // 마지막 수집이 성공했는지 남긴다. 실패했으면 build.mjs가 첫 화면에 알린다.
  const note = (s) => writeFile(new URL('data/status.json', import.meta.url), JSON.stringify(s)).catch(() => {});
  main().then(() => note({ ok: true }), async (e) => { console.error(`수집 실패: ${e.message}`); if (process.env.GENRANK_API_KEY || process.env.CI) await note({ ok: false, at: new Date().toISOString(), code: e.status ? `${e.status} ${e.code ?? ''}`.trim() : e.code ?? null }); process.exitCode = 1; });
}
