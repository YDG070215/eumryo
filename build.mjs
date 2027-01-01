// data/(GenRank 수집 결과와 점자 자료) -> public/ 정적 페이지. 주소는 아래 main()에서 한꺼번에 만든다.
//   /            pages/home.mjs
//   /p/{제품}/   /c/{종류}/   /q/{질문}/   pages/sub.mjs
//   제목, 설명, 공유 그림   pages/layout.mjs
//   숫자 세기   pages/count.mjs
import { readFile, writeFile, mkdir, rm, cp } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { GROUPS, merge, facts, room, overlap, feel, byQuestion, nowLink } from './pages/count.mjs';
import { SITE, page } from './pages/layout.mjs';
import { home } from './pages/home.mjs';
import { product, category, question } from './pages/sub.mjs';

async function main() {
  const read = (f) => readFile(new URL(f, import.meta.url), 'utf8');
  const w = JSON.parse(await read('data/week.json')), b = JSON.parse(await read('data/braille.json'));
  const list = merge(w, b); list.sources = b.sources;
  for (const p of list) if (p.quote) p.quote.text = p.quote.text.replace(/ +([,.])/g, '$1').replace(/([가-힣]) (을|를|은|는|과|와)(?= )/g, '$1$2'); // 굵은 글씨 표시를 지운 자리의 빈칸
  const hist = JSON.parse(await read('data/history.json')).slice(-10); // 늘 최근 10개 측정 주만 센다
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
  await writeFile(out('index.html'), home(w, list));
  for (const p of list) { await mkdir(out(`p/${p.id}/`), { recursive: true }); await writeFile(out(`p/${p.id}/index.html`), product(p, w, list)); }
  for (const q of qs) { await mkdir(out(`q/${q.slug}/`), { recursive: true }); await writeFile(out(`q/${q.slug}/index.html`), question(q, w)); }
  for (const g of Object.keys(GROUPS)) { await mkdir(out(`c/${g}/`), { recursive: true }); await writeFile(out(`c/${g}/index.html`), category(g, w, list)); }
  await cp(new URL('static/', import.meta.url), out(''), { recursive: true });
  await writeFile(out('data/products.json'), JSON.stringify({ week: w.week, products: list.map((p) => ({ id: p.id, label: p.label, kind: p.kind, group: p.group, find: p.alias ? `${p.match}|${p.alias}` : p.match, feel: feel(p), name: p.name, not: p.group === 'beer' ? undefined : p.not, answers: p.answers, ...nowLink(p), swap: p.swap ?? null })) }));
  const names = (o) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).map(([s, n]) => [s, w.names[s] ?? s, n]);
  await writeFile(out('data/sums.json'), JSON.stringify({ week: w.week, from: w.span.from, weeks: w.span.weeks, products: Object.fromEntries(list.map((p) => [p.id, { label: p.label, n: { t: p.total, w: p.answers }, t: names(p.items), w: names(p.itemsNow) }])) }));
  await writeFile(out('404.html'), page({ title: '없는 주소예요', desc: '주소를 확인해 주세요.', path: '/404.html', body: '<main class="sub"><h1>이 칸은 비어 있어요</h1><p>주소가 바뀌었거나 없는 제품이에요.</p><p><a href="/">선반으로 돌아가기</a></p></main>' }));
  const urls = ['/', ...Object.keys(GROUPS).map((g) => `/c/${g}/`), ...list.map((p) => `/p/${p.id}/`), ...qs.map((q) => `/q/${q.slug}/`)];
  await writeFile(out('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${w.collected_at.slice(0, 10)}</lastmod></url>`).join('')}</urlset>`);
  await writeFile(out('robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
  await cp(new URL('src/', import.meta.url), out(''), { recursive: true }); // 화면 코드와 style.css
  console.log('페이지', urls.length + 1, SITE, facts(list), room(list));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch((e) => { console.error(`빌드 실패: ${e.message}`); process.exit(1); });
