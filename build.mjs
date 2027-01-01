// data/week.json, data/history.json(GenRank) + data/braille.json(점자 보도) -> public/ 정적 페이지
import { readFile, writeFile, mkdir, rm, copyFile, cp } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { existsSync } from 'node:fs';
import { cells } from './src/braille.js';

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
// 맥주 캔에는 5칸짜리 ‘맥주’가 이미 찍혀 있다. 그 자리에 들어가는 이름을 AI가 권한 횟수로 센다.
export function room(list) {
  const fit = cells('맥주').length, cans = list.filter((p) => p.short && p.kind === 'can' && p.name === false && p.total);
  const near = cans.filter((p) => cells(p.short).length <= fit), sum = (a) => a.reduce((n, p) => n + p.total, 0);
  return { fit, all: sum(cans), near: sum(near), kinds: cans.length, nearKinds: near.length };
}
// 결론: 점자를 확인한 캔을 AI가 권한 횟수 중 이름이 읽히는 몫. 지금과, 5칸 안에 들어가는 이름을 모두 바꾼 뒤.
export function ending(list) {
  const cans = list.filter((p) => p.kind === 'can' && p.level !== 'unverified' && p.total), sum = (a) => a.reduce((n, p) => n + p.total, 0);
  const todo = cans.filter((p) => !p.name && p.short && cells(p.short).length <= cells('맥주').length).sort((a, b) => b.total - a.total);
  const all = sum(cans), now = sum(cans.filter((p) => p.name)), after = now + sum(todo);
  return { all, now, after, todo, pct: (n) => all ? Math.round((n / all) * 100) : 0 };
}
export const feel = (p) => p.level === 'unverified' ? '아직 확인 못 함'
  : p.said ?? (p.none ? '점자 없음' : p.word ? `‘${p.word}’` : p.name ? '제품 이름' : p.kind === 'cup' ? '점자 없음' : '‘탄산’ 또는 ‘음료’');

export function lid(word) {
  const list = cells(word ?? ''), gap = list.length > 4 ? 21 : 24, left = 100 - (gap * (list.length - 1) + 9) / 2; // 테두리 안에서 가운데로
  const dots = list.map((c, i) => `<g data-cell="${i}">${[...c].map(Number).map((d) => {
    const x = left + i * gap + (d > 3 ? 9 : 0), y = 33 + ((d - 1) % 3) * 9;
    return `<circle cx="${x}" cy="${y}" r="2.7"/>`;
  }).join('')}</g>`).join('');
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle class="rim" cx="100" cy="100" r="97"/><circle class="well" cx="100" cy="100" r="86"/>
<path class="panel" d="M36 112c0-32 26-46 64-46s64 14 64 46-26 58-64 58-64-26-64-58z"/><path class="mouth" d="M118 92c22-8 38 4 38 22s-16 32-38 24z"/>
<path class="tab" d="M48 115c0-18 14-24 34-22l34 6c10 2 14 8 14 16s-4 14-14 16l-34 6c-20 2-34-4-34-22z"/><ellipse class="hole" cx="70" cy="115" rx="13" ry="12"/><circle class="rivet" cx="112" cy="115" r="8"/><g class="dots">${dots}</g></svg>`;
}

// 제품과 질문마다 og.cjs로 만든 공유 그림. 새로 생긴 질문은 다음에 만들 때까지 기본 그림을 쓴다.
const ogOf = (path) => { const f = `og${path.replace(/\/$/, '').replaceAll('/', '-')}.png`; return path !== '/' && existsSync(new URL(`static/${f}`, import.meta.url)) ? f : 'og.png'; };
const page = ({ title, desc, path, body, script = '', css }) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:locale" content="ko_KR"><meta property="og:image" content="${SITE}/${ogOf(path)}"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0e1617"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230e1617'/%3E%3Cg fill='%23dfe8e6'%3E%3Ccircle cx='11' cy='16' r='3'/%3E%3Ccircle cx='21' cy='8' r='3'/%3E%3Ccircle cx='21' cy='24' r='3'/%3E%3C/g%3E%3C/svg%3E">
<style>${css}</style></head><body>${body}${script}</body></html>`;

const foot = (w) => `<footer><p>출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>, ${w.week} 측정 주, 질문 ${w.questions.length}개의 AI 답변 ${w.answers}편. 점자는 언론 보도와 사진을 옮긴 것이라 지금 파는 제품과 다를 수 있습니다.</p></footer>`;
const ref = (s, text) => s.url ? `<a href="${esc(s.url)}">${esc(text)}</a>` : esc(text);
const diff = (p) => p.total == null ? '' : `${WEEKS}주 ${p.total}번`;
const KIND = { can: '캔', cup: '컵라면', pet: '페트병' };
const row = (p, w) => {
  const slug = Object.entries(p.questions).sort((a, b) => b[1] - a[1])[0]?.[0];
  return `<tr><th scope="row"><a href="/p/${p.id}/">${esc(p.label)}</a><small>${KIND[p.kind]}</small></th>
<td class="n">${slug ? `<a href="${Q(slug)}" aria-label="${esc(p.label)}, AI 답변 ${p.answers}편. GenRank 원문 보기">${p.answers}번</a>` : '0번'}<small>${diff(p)}</small></td>
<td class="${p.level === 'unverified' ? 'dim' : p.name ? 'yes' : 'no'}">${esc(feel(p))}${p.src ? `<small>${ref(p.src, p.src.asof)}</small>` : ''}</td></tr>`;
};

// 찾던 제품과 같은 질문에서 AI가 함께 권한 것 중 손끝으로 고를 수 있는 것. 없으면 null
export function swapFor(t, list) {
  const near = list.map((p) => ({ p, n: Object.keys(p.questions).filter((q) => t.questions[q]).reduce((a, q) => a + p.questions[q], 0) }))
    .filter(({ p, n }) => n && (p.name || p.swap)).sort((a, b) => b.n - a.n)[0];
  return near ? { id: near.p.id, n: near.n, label: near.p.label, pet: !near.p.name } : null;
}
// 질문 하나에서 AI가 부른 제품을 모으고, 점자만으로 맞게 집을 수 있는지 센다.
export function byQuestion(w, list) {
  return w.questions.map((q) => {
    const items = list.filter((p) => p.questions[q.slug]).map((p) => ({ id: p.id, label: p.label, n: p.questions[q.slug], feel: feel(p), name: p.name })).sort((a, b) => b.n - a.n);
    return { slug: q.slug, text: q.text, items, known: items.filter((p) => p.name !== null).length, named: items.filter((p) => p.name).length };
  }).filter((q) => q.known >= 2).sort((a, b) => b.known - a.known);
}
export const verdict = (q) => q.named ? `확인한 ${q.known}종 중 ${q.named}종은 손끝으로 고를 수 있습니다. ${q.items.find((p) => p.name).label}부터 찾으세요.`
  : `확인한 ${q.known}종 모두 손끝으로는 고를 수 없습니다. 직원에게 이름을 말하는 편이 빠릅니다.`;
const pick = (q) => `<p class="lead">${esc(verdict(q))}</p><ul class="picks">${q.items.map((p) => `<li><a href="/p/${p.id}/">${esc(p.label)}</a> <span>AI ${p.n}곳</span> <b class="${p.name === null ? 'dim' : p.name ? 'yes' : 'no'}">${esc(p.feel)}</b></li>`).join('')}</ul><p><a href="${Q(q.slug)}">GenRank에서 이 질문의 답변 보기</a> <a class="next" href="/q/${q.slug}/">이 질문만 보기</a></p>`;

export function home(w, list, css) {
  const f = facts(list), shelf = list.filter((p) => p.kind === 'can' && p.level === 'product' && ['탄산', '음료'].includes(p.word)).slice(0, 4);
  // 같은 점자를 가진 캔이 선반에 또 있는 제품만 찾을 대상으로 삼는다.
  const targets = shelf.filter((p) => shelf.some((o) => o !== p && o.word === p.word));
  const t = targets[0], qs = byQuestion(w, list);
  const names = list.filter((p) => p.short && p.name === false).map((p) => ({ id: p.id, label: p.label, name: p.short, now: p.word, none: p.none, said: p.said, answers: p.total, n: cells(p.short).length })), rm = room(list), en = ending(list), named = list.filter((p) => p.kind === 'can' && p.name && p.total), dim = list.filter((p) => p.level === 'unverified' && p.total);
  names.sort((a, b) => (b.n <= rm.fit) - (a.n <= rm.fit) || b.answers - a.answers); // 5칸 안에 들어가는 이름부터
  const cans = list.filter((p) => p.kind === 'can' && p.total).sort((a, b) => b.total - a.total), next = new Date(Date.parse(w.week) + 8 * 864e5);
  const state = { cans: cans.map((p) => ({ id: p.id, label: p.label, feel: feel(p), read: p.level === 'unverified' ? null : p.word ?? (p.none ? '' : null) })), week: w.week, weeks: w.span.weeks, shelf: shelf.map((p) => ({ id: p.id, label: p.label, word: p.word, total: p.total, swap: swapFor(p, list), quote: p.quote && { text: p.quote.text, by: w.models[p.quote.model] ?? p.quote.model, url: Q(p.quote.slug) } })), targets: targets.map((p) => p.id), names, now: en.now, all: en.all, qs: qs.map((q) => ({ ...q, verdict: verdict(q), url: Q(q.slug) })) };
  const body = `<main><section class="fridge" id="fridge">
<h1>AI가 추천한 음료, 눈&nbsp;감고 고를 수 있을까요?</h1>
<p class="who">점자로 음료를 고르는 사람의 가족이, 장 봐 온 캔을 냉장고에 넣기 전에 엽니다.</p>
<p class="mybox" id="mybox"><a href="#home">산 캔 담기</a><span>다음에 열면 여기서 고무줄 개수와 바뀐 점자를 봅니다.</span></p>
<p class="ask" id="ask">${w.span.weeks}주 동안 AI가 <a href="${Q(Object.keys(t.questions)[0])}">${t.total}번</a> 권한 <b>${esc(t.label)}</b>${josa(t.label, '을', '를')} 찾아 주세요. 캔 위 점자를 옆으로 문지르면 적힌 말을 읽어 드립니다.</p>
<ul class="shelf" id="shelf">${shelf.map((p, i) => `<li data-id="${p.id}"><button class="lid" type="button" aria-label="${i + 1}번 캔 점자 읽기">${lid(p.word)}</button><p class="read" aria-live="polite">&nbsp;</p><button class="take" type="button" aria-label="${i + 1}번 캔 꺼내기">꺼내기</button></li>`).join('')}</ul>
<div class="result" id="result" tabindex="-1" hidden></div><noscript><p>캔을 만지는 체험에는 자바스크립트가 필요합니다. 아래 표와 제품별 페이지는 그대로 볼 수 있습니다.</p></noscript>${w.failed ? `<p class="note" role="status">${esc(w.failed.at.slice(0, 10))}에 GenRank API 오류(${esc(w.failed.code)})로 새 자료를 받지 못해 ${w.week} 측정 주 자료를 보여 드립니다.</p>` : ''}<p id="old" class="note" hidden></p></section>
<section class="home" id="home"><h2>방금 산 캔을 고르세요. 고무줄 몇 개면 갈리는지 알려 드립니다.</h2>
<p>점자가 같은 캔이 둘 이상이면 하나는 그대로 두고, 나머지에 고무줄을 1개, 2개씩 감습니다.</p>
<div id="cans" role="group" aria-label="산 캔"><div class="names">${cans.slice(0, 12).map((p) => `<button type="button" aria-pressed="false" data-id="${p.id}">${esc(p.label)}</button>`).join('')}</div>
<details class="more"><summary>다른 캔 ${cans.length - 12}종 더 보기</summary><div class="names">${cans.slice(12).map((p) => `<button type="button" aria-pressed="false" data-id="${p.id}">${esc(p.label)}</button>`).join('')}</div></details></div>
<p class="lead" id="bagsum" role="status">아직 고른 캔이 없습니다. 방금 산 캔을 눌러 주세요.</p><ul class="bag" id="bag"></ul>
<div id="live" role="status"></div><div id="bagtools" hidden><button type="button" class="main" id="copybag">냉장고 메모 복사</button><button type="button" class="plain" id="clearbag">비우기</button><p id="bagcopied" role="status"></p></div>
<form id="form"><label for="answer">AI에게 받은 추천이나 제품 이름으로 찾기</label><textarea id="answer" rows="2" maxlength="5000" placeholder="예: 갈증엔 펩시 제로나 밀키스를 추천해요"></textarea><button type="submit">손끝에 뭐가 남는지 보기</button></form><div id="found" role="status"></div>
<p class="note">AI 추천은 ${w.week} 측정 주 자료입니다. 다음 자료는 ${next.getUTCMonth() + 1}월 ${next.getUTCDate()}일 월요일에 들어옵니다. 점자는 2017~2024년 보도와 직접 찍은 사진이 근거라, 실제 뚜껑이 다르면 뚜껑을 믿어 주세요.</p></section>
<section class="press" id="press"><h2>이름 없는 캔 ${rm.kinds}종 중 ${rm.nearKinds}종은 ‘맥주’가 찍히는 칸 수로 이름을 적을 수 있습니다.</h2>
<p>맥주 캔에는 ${rm.fit}칸짜리 ‘맥주’가 이미 찍혀 있습니다. ${rm.fit}칸이면 AI가 ${w.span.weeks}주 동안 이 캔들을 권한 <a href="#proof">${rm.all.toLocaleString('ko')}번</a> 중 ${rm.near.toLocaleString('ko')}번이 이름으로 바뀝니다. 지금 찍힌 ‘탄산’은 ${cells('탄산').length}칸입니다. ‘사이다’는 오히려 ${cells('사이다').length}칸입니다. 빈 캔을 눌러 이름을 직접 찍어 보세요. <a href="https://www.genrank.com/ko-kr">GenRank</a> ${w.span.weeks}개 측정 주(${w.span.from}~${w.week}) 기준입니다.</p>
<figure class="photo"><img src="/photo/terra.jpg" width="1000" height="1000" loading="lazy" alt="테라 500mL 캔 윗면. 왼쪽에 ‘테라’ 점자 4칸, 오른쪽에 ‘맥주’ 점자 5칸이 찍혀 있다."><figcaption>직접 찍은 테라 500mL 캔입니다. 한 뚜껑에 ‘테라’ ${cells('테라').length}칸과 ‘맥주’ ${cells('맥주').length}칸, 모두 ${cells('테라').length + cells('맥주').length}칸이 들어가 있습니다. (2027-01-01 촬영)</figcaption></figure>
<ul class="photos">${[['monster', '‘탄산’', '이름 없음'], ['pepsi', '‘탄산’', '이름 없음'], ['cass', '‘맥주’', '이름 없음'], ['sapporo', '일본 점자 ‘술’', '이름 없음']].map(([id, t, n]) => { const p = list.find((x) => x.id === id); return `<li><a href="/p/${id}/"><img src="/photo/${id}.jpg" width="1000" height="1000" loading="lazy" alt="직접 찍은 ${p.label} 캔 윗면. 점자는 ${t}"></a><b>${p.label}</b> ${t}<br>${n}, AI가 ${p.total}번 권함</li>`; }).join('')}</ul>
<div class="names" id="names" role="group" aria-label="찍을 이름">${names.map((p, i) => `<button type="button" aria-pressed="${!i}" data-i="${i}">${esc(p.name)}<small>${p.n}칸</small></button>`).join('')}</div>
<form id="own"><label for="ownname">다른 이름</label><input id="ownname" maxlength="6" autocomplete="off" placeholder="한글 6자까지"><button type="submit">이 이름으로</button></form>
<div class="bench"><button type="button" class="lid" id="blank" aria-label="점자 한 칸 찍기">${lid('')}</button>
<div><p class="count" id="count" aria-live="polite">빈 캔을 ${names[0].n}번 누르면 ‘${names[0].name}’${josa(names[0].name, '이', '가')} 찍힙니다.</p><button type="button" class="plain" id="all">한 번에 찍기</button>
<div id="made" hidden><p id="letter" class="letter"></p><button type="button" class="main" id="copy">제조사에 보낼 글 복사</button><button type="button" class="plain" id="share">내가 찍은 캔 보내기</button><p id="copied" role="status"></p></div></div></div>
<div id="kept" hidden><h3>내가 찍은 캔</h3><ul id="keptlist"></ul><button type="button" class="plain" id="forget">모두 지우기</button></div>
<p class="note">‘사이다’와 ‘콜라’는 종류 이름이라 브랜드까지 가르지는 못합니다. 칸 수는 한국 점자 규정으로 계산했습니다. 실제 캔에 들어가는지는 제조 설비에 따라 다릅니다.</p></section>
<section class="end" id="end"><h2>AI가 캔을 100번 권하면 이름이 읽히는 건 ${en.pct(en.now)}번. 이름 ${en.todo.length}개만 바꾸면 ${en.pct(en.after)}번입니다.</h2>
<dl class="bars">${[['지금', en.now, ''], ['내가 찍은 이름까지', en.now, ' id="mine"'], [`이름 ${en.todo.length}개를 바꾸면`, en.after, '']].map(([t, n, id]) => `<div${id}><dt>${t}</dt><dd><i style="width:${en.pct(n)}%"></i><b>${en.pct(n)}%</b></dd></div>`).join('')}</dl>
<p id="gain" aria-live="polite">위에서 이름을 찍으면 가운데 막대가 자랍니다.</p>
<div class="who2"><div><h3>캔을 만드는 회사라면</h3><p>AI가 많이 권한 순서로 바꾸면 효과가 큽니다.</p><ol>${en.todo.map((p) => `<li><a href="/p/${p.id}/">${esc(p.label)}</a> 캔에 ‘${esc(p.short)}’ ${cells(p.short).length}칸, ${p.total}번</li>`).join('')}</ol></div>
<div><h3>오늘 음료를 고른다면</h3><p>지금도 이름으로 고를 수 있는 것들입니다.</p><ul>${list.filter((p) => (p.name || p.swap) && p.total).map((p) => `<li><a href="/p/${p.id}/">${esc(p.label)}</a> ${p.name ? KIND[p.kind] : '500mL 페트병'}</li>`).join('')}</ul></div></div>
<p class="note">점자를 확인한 캔 ${f.cans}종을 AI가 ${w.span.weeks}주 동안 권한 <a href="#proof">${en.all.toLocaleString('ko')}번</a>을 100으로 본 비율입니다. 이름이 읽혀도 맛이나 제로 여부까지는 알 수 없습니다.</p></section>
<section class="ask2" id="questions"><h2>내가 물을 질문에서는 뭘 고를 수 있을까요?</h2><label for="q">AI에게 물을 말</label>
<select id="q">${qs.map((q, i) => `<option value="${i}">${esc(q.text)}</option>`).join('')}</select><div id="picked" aria-live="polite">${pick(qs[0])}</div></section>
<section class="fact"><h2>${w.span.weeks}주 동안 AI가 캔 ${f.cans}종을 ${f.canCalls.toLocaleString('ko')}번 권했습니다. 이름이 찍힌 캔은 ${f.canNamed ? `${named.map((p) => p.label).join(', ')} ${f.canNamed}종` : '없었'}입니다.</h2>
<p><b>${w.span.from}부터 ${w.week}까지 ${w.span.weeks}개 측정 주, <a href="#proof">AI 답변 ${w.span.answers.toLocaleString('ko')}편</a>.</b> 점자를 확인한 제품만 셌습니다. 확인한 컵라면은 ${f.cups}종 가운데 ${f.cupNamed}종이 손끝으로 구별됩니다. 점자나 시각장애를 말한 답은 ${w.span.braille}편이었습니다.</p>
<details id="proof"><summary>숫자의 근거: GenRank 질문 ${w.questions.length}개 보기</summary><ul class="qs">${w.questions.map((q) => `<li><a href="${Q(q.slug)}">${esc(q.text)}</a></li>`).join('')}</ul></details>
<details class="all"><summary>제품별로 이번 주 횟수와 점자 보기</summary><table><caption>이번 주 AI가 권한 제품과 손끝에 남는 말</caption><thead><tr><th scope="col">제품</th><th scope="col">AI가 권함</th><th scope="col">손끝에는</th></tr></thead><tbody>${list.filter((p) => p.answers && p.level !== 'unverified').map((p) => row(p, w)).join('')}</tbody></table></details>
<p class="note">한 답변에 여러 번 나와도 한 번으로 셉니다. 맛이나 제로 제품은 같은 브랜드로 묶었고, 캔이나 컵으로 샀을 때를 기준으로 합니다. </p><p class="note">AI가 권했지만 점자를 아직 확인하지 못해 뺀 제품: ${dim.map((p) => `<a href="/p/${p.id}/">${esc(p.label)}</a> ${p.total}번`).join(', ')}.</p></section>
</main>${foot(w)}`;
  return page({ title: '음료: AI가 추천한 캔, 손끝으로 고를 수 있을까', desc: `${w.span.weeks}주 동안 AI가 ${f.canCalls}번 권한 캔 ${f.cans}종 중 이름이 점자로 찍힌 캔은 ${f.canNamed}종. 캔 위 점자를 직접 문질러 보세요.`, path: '/', body, css,
    script: `<script type="application/json" id="state">${JSON.stringify(state).replace(/</g, '\\u003c')}</script><script type="module" src="/app.js"></script>` });
}

export function product(p, w, list, css) {
  const alt = list.find((o) => o.kind === p.kind && o.name && o.id !== p.id && o.answers);
  const next = p.level === 'unverified' ? '이 제품은 점자를 확인한 자료를 아직 찾지 못했습니다.' : p.name ? '이름으로 고를 수 있습니다.' : p.swap ?? (alt ? `손끝으로 구별되는 걸 찾는다면 ${alt.label}${josa(alt.label, '이', '가')} 있습니다.` : '캔만으로는 고를 수 없어 직원에게 물어야 합니다.');
  const body = `<main class="sub"><p><a href="/">선반으로 돌아가기</a></p><h1>${esc(p.label)}, 손끝에는 ${esc(feel(p))}</h1><p class="lead">${esc(next)}</p>
<p>이번 주 AI 답변 ${w.answers}편 중 ${p.answers}편이 ${esc(p.label)}${josa(p.label, '을', '를')} 권했습니다. 최근 ${WEEKS}개 측정 주를 더하면 ${p.total}번입니다.${p.company ? ` 점자는 제품이 아니라 회사 기준입니다. ${esc(p.company)}가 근거입니다.` : ''}${p.note ? ` ${esc(p.note)}` : ''}</p>
${p.quote ? `<blockquote><p>${esc(p.quote.text)}</p><cite>${esc(w.models[p.quote.model] ?? p.quote.model)}, <a href="${Q(p.quote.slug)}">GenRank 원문</a></cite></blockquote>` : ''}
<h2>AI가 이 이름을 꺼낸 질문</h2>${p.answers ? `<ul class="qs">${Object.entries(p.questions).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<li><a href="${Q(s)}">${esc(w.questions.find((q) => q.slug === s)?.text ?? s)}</a> ${n}편</li>`).join('')}</ul>` : '<p>이번 주에는 없었습니다.</p>'}
${[p.src, p.swap_source && list.sources?.[p.swap_source]].filter(Boolean).map((s) => `<p>점자 근거: ${ref(s, s.title)} (${esc(s.asof)})</p>`).join('')}</main>${foot(w)}`;
  return page({ title: `${p.label} 점자: 손끝에는 ${feel(p)}`, desc: `${p.label}의 점자 표기와 이번 주 AI 추천 ${p.answers}번. ${next}`, path: `/p/${p.id}/`, body, css });
}

export function question(q, w, css) {
  const body = `<main class="sub"><p><a href="/">선반으로 돌아가기</a></p><h1>“${esc(q.text)}”</h1>${pick(q).replace(/ <a class="next"[^>]*>이 질문만 보기<\/a>/, '')}<p>${w.week} 측정 주에 AI ${w.questions.find((x) => x.slug === q.slug).answers}곳이 답한 이름과 캔이나 컵에 찍힌 점자를 맞춰 본 결과입니다.</p></main>${foot(w)}`;
  return page({ title: `${q.text} 손끝으로 고를 수 있는 것`, desc: `“${q.text}”에 AI가 부른 ${q.items.slice(0, 3).map((p) => p.label).join(', ')}. ${verdict(q)}`, path: `/q/${q.slug}/`, body, css });
}

async function main() {
  const read = (f) => readFile(new URL(f, import.meta.url), 'utf8');
  const w = JSON.parse(await read('data/week.json')), b = JSON.parse(await read('data/braille.json')), css = await read('src/style.css');
  const list = merge(w, b); list.sources = b.sources;
  for (const p of list) if (p.quote) p.quote.text = p.quote.text.replace(/ +([,.])/g, '$1').replace(/([가-힣]) (을|를|은|는|과|와)(?= )/g, '$1$2'); // 굵은 글씨 표시를 지운 자리의 빈칸
  const hist = JSON.parse(await read('data/history.json')); WEEKS = hist.length;
  for (const p of list) { p.trend = hist.map((h) => h.products[p.id] ?? 0); p.total = p.trend.reduce((a, n) => a + n, 0); }
  list.sort((a, b) => b.answers - a.answers || b.total - a.total);
  w.failed = await read('data/status.json').then(JSON.parse, () => null).then((x) => (x?.ok === false ? x : null));
  w.span = { weeks: hist.length, from: hist[0].week, answers: hist.reduce((n, h) => n + h.answers, 0), braille: hist.reduce((n, h) => n + h.braille_words, 0) };
  const qs = byQuestion(w, list);
  const out = (f) => new URL(`public/${f}`, import.meta.url);
  await rm(out(''), { recursive: true, force: true }); await mkdir(out('data/'), { recursive: true });
  await writeFile(out('index.html'), home(w, list, css));
  for (const p of list) { await mkdir(out(`p/${p.id}/`), { recursive: true }); await writeFile(out(`p/${p.id}/index.html`), product(p, w, list, css)); }
  for (const q of qs) { await mkdir(out(`q/${q.slug}/`), { recursive: true }); await writeFile(out(`q/${q.slug}/index.html`), question(q, w, css)); }
  await cp(new URL('static/', import.meta.url), out(''), { recursive: true });
  await writeFile(out('data/products.json'), JSON.stringify({ week: w.week, products: list.map((p) => ({ id: p.id, label: p.label, kind: p.kind, match: p.match, feel: feel(p), name: p.name, answers: p.answers, url: (() => { const q = Object.entries(p.questions).sort((a, b) => b[1] - a[1])[0]; return q ? Q(q[0]) : null; })(), swap: p.swap ?? null })) }));
  await writeFile(out('404.html'), page({ title: '없는 주소입니다', desc: '주소를 확인해 주세요.', path: '/404.html', css, body: '<main class="sub"><h1>이 칸은 비어 있습니다</h1><p>주소가 바뀌었거나 없는 제품입니다.</p><p><a href="/">선반으로 돌아가기</a></p></main>' }));
  const urls = ['/', ...list.map((p) => `/p/${p.id}/`), ...qs.map((q) => `/q/${q.slug}/`)];
  await writeFile(out('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${SITE}${u}</loc><lastmod>${w.collected_at.slice(0, 10)}</lastmod></url>`).join('')}</urlset>`);
  await writeFile(out('robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
  await copyFile(new URL('src/app.js', import.meta.url), out('app.js'));
  for (const f of ['braille.js', 'fridge.js', 'states.js']) await copyFile(new URL(`src/${f}`, import.meta.url), out(f));
  console.log('페이지', urls.length + 1, SITE, facts(list), room(list));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main().catch((e) => { console.error(`빌드 실패: ${e.message}`); process.exit(1); });
