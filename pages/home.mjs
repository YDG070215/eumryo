// 첫 화면 /
import { cells, lidDots } from '../src/braille.js';
import { josa, GROUPS, KIND, brandUrl, facts, room, ending, floor, feel, strip, hand, nowLink, swapFor, byQuestion, verdict } from './count.mjs';
import { esc, page, Q, GC, SUMS, md, foot, row, lid, cat, sumLink, short } from './layout.mjs';

const OTHER = /파우더|분말|페트|\d\s?(L|리터)(?![a-z])|\d\s?병(?![가-힣])/i;
// 첫 화면의 질문 구역: 같은 답을 이름으로, 그리고 손끝에 읽히는 말로 보여 준다.
const turn = (q, week) => `<ol class="turn" id="turn">${q.items.map((p) => `<li${p.name ? ' class="named"' : ''}><span class="ai">${esc(p.label)}</span> <span class="hand">${esc(p.hand)}</span>${p.dots}</li>`).join('')}</ol><p class="verdict" id="verdict">${esc(verdict(q))}</p><p class="turnlinks"><span id="asked">AI ${q.asked}곳의 답을 모은 거예요.</span> <a id="qsrc" href="${Q(q.slug)}">GenRank ${week} 측정 주 답변</a></p>`;

export function home(w, list) {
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
<p class="problem">한국 음료 캔 점자는 대부분 ‘탄산’, <span>‘음료’뿐이라</span> 어떤 제품인지 구별하기 어려워요.</p><h1>AI가 추천한 음료, 점자만으로 고를 수 있을까요?</h1>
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
<p id="mynote" hidden></p><div class="bar"><button type="button" class="blind" id="blind" hidden>까만 화면에서 찾기</button><a class="togo" id="togo" href="#home"><b>장 봐 온 캔 담기</b> <small>담아 두면 헷갈리기 쉬운 캔을 알려 드려요</small></a></div>
<div class="result" id="result" tabindex="-1" hidden></div><noscript><p>캔을 만져 보려면 자바스크립트를 켜야 해요. 아래 표와 제품별 페이지는 그대로 볼 수 있어요.</p></noscript><p id="old" class="note" hidden></p>
</section>
<section class="reading" id="questions"><h2>AI가 추천한 이름을 손끝으로 읽으면</h2>
<label for="q">AI에게 물어본 질문</label><select id="q">${qs.map((q, i) => `<option value="${i}">${esc(q.text)}</option>`).join('')}</select>
<button type="button" class="main" id="byhand" aria-pressed="false">손끝으로 읽기</button><div id="picked">${turn(qs[0], w.week)}</div><p class="sr" id="turnsay" role="status"></p><button type="button" class="plain" id="sendturn">이 결과 보내기</button><p id="turnsent" role="status"></p></section>
<section class="fact"><h2>점자를 확인한 캔을 AI가 두 종 이상 추천하면, 답 100편 중 ${ov.pct}편에는 점자가 똑같은 캔이 들어 있어요.</h2>
<p>${w.span.weeks}주 동안 나온 답 중에서 점자를 확인한 캔이 두 종 이상 든 것만 세어 보니 <a href="#same">${ov.two.toLocaleString('ko')}편 중 ${ov.same.toLocaleString('ko')}편</a>이었어요. AI는 서로 다른 음료를 추천했는데, 점자만 읽으면 구별이 안 돼요.</p>
<ol class="pairs">${ov.pairs.slice(0, 4).map(({ n, questions, weeks, cans: [a, b] }) => `<li id="with-${a.id}-${b.id}"><p class="duo"><span>${esc(a.label)}</span> <span>${esc(b.label)}</span></p><p class="both">${strip(a.word)}<b>${esc(hand(a))}</b></p><details><summary>함께 나온 답 ${n}편 확인하기</summary><p>${short(w)}에 이 질문들에서 나왔어요. 누르면 GenRank에서 그 질문의 답을 볼 수 있어요.</p><ul>${questions.map(([s, k]) => `<li><a href="${Q(s)}">${esc(w.texts[s] ?? s)}</a> ${k}편</li>`).join('')}</ul><p>측정 주별: ${Object.entries(weeks).sort().map(([d, k]) => `${md(d)} ${k}편`).join(', ')}</p><p>각각 추천한 횟수: ${esc(a.label)} ${sumLink(a)}, ${esc(b.label)} ${sumLink(b)}</p></details></li>`).join('')}</ol>
<h3>${lead ? `점자를 확인한 캔 중 추천 1위부터 ${lead}위까지, 이름이 찍힌 캔은 하나도 없어요` : `AI가 추천한 캔 ${f.cans}종 중 이름이 찍힌 건 ${f.canNamed}종이에요`}</h3>
<ol class="top">${ranked.slice(0, lead + 1).map((p) => `<li${p.name ? ' class="named"' : ''}><b>${esc(p.label)}</b> <span>${esc(feel(p))}</span> ${sumLink(p)}</li>`).join('')}</ol><p class="note">여러 맛을 합친 횟수예요. 누르면 제품 이름별 횟수와 GenRank 링크가 펼쳐져요.</p>
<p>이름이 찍혔는지 제가 확인한 캔 ${f.cans}종을 AI가 ${w.span.weeks}주 동안 <a href="#proof">${f.canCalls.toLocaleString('ko')}번</a> 추천했어요. 그중에 이름이 찍힌 캔은 ${f.canNamed ? `${named.map((p) => p.label).join(', ')} ${f.canNamed}종뿐이에요` : '하나도 없어요'}. AI 답변 ${w.span.answers.toLocaleString('ko')}편을 다 찾아봤는데, ‘점자’나 ‘시각장애’ 같은 말이 나온 답은 ${w.span.braille ? `${w.span.braille}편뿐이었어요` : '한 편도 없었어요'}.</p>
<p class="note">GenRank ${cat('soda', '탄산음료')}, ${cat('energy', '에너지 음료')}, ${cat('beer', '맥주')}, ${w.span.from}~${w.week} 측정 주</p>
<p>제가 직접 찍은 캔 ${shots.length}종 중 4종이에요. 점자는 고리 옆에 찍혀 있었고, 제품 이름은 없었어요. 숫자는 AI가 ${short(w)}에 추천한 횟수예요.</p><ul class="photos">${[['monster', '‘탄산’'], ['pepsi', '‘탄산’'], ['cass', '‘맥주’'], ['sapporo', '일본 점자 ‘술’']].map(([id, t]) => { const p = list.find((x) => x.id === id); return `<li><img src="/photo/${id}.jpg" width="1000" height="1000" loading="lazy" alt="직접 찍은 ${p.label} 캔 윗면. 점자는 ${t}"><b>${p.label}</b> ${t}, ${sumLink(p)}</li>`; }).join('')}</ul>
<h3>지금도 이름을 읽고 고를 수 있는 음료</h3><ul class="now">${list.filter((p) => (p.name || p.swap) && p.total && p.group !== 'noodle').map((p) => `<li><b>${esc(p.label)}</b> ${p.name ? KIND[p.kind] : '500mL 페트병'}</li>`).join('')}</ul>
<details id="same"><summary>${ov.two.toLocaleString('ko')}편 중 ${ov.same.toLocaleString('ko')}편, 질문별로 확인하기</summary><p>${w.span.from}~${w.week} 측정 주예요. 앞은 캔을 두 종 이상 추천한 답, 뒤는 그중 점자가 똑같은 캔이 든 답이에요. 질문을 누르면 GenRank로 가요.</p><ul class="qs">${Object.entries(ov.qs).sort((a, b) => b[1].two - a[1].two).map(([s, x]) => `<li><a href="${Q(s)}">${esc(w.texts[s] ?? s)}</a> ${x.two}편 중 ${x.same}편</li>`).join('')}</ul></details>
<details id="proof"><summary>어떤 질문에서 나온 숫자인지 보기</summary><p>${w.week} 측정 주에 AI에게 물어본 질문 ${w.questions.length}개예요. ${w.span.weeks}주 합계는 매주 ${w.span.qmin}~${w.span.qmax}개 질문의 답을 더한 거예요. 제품마다 어느 질문에서, 어느 주에 몇 번 나왔는지는 바로 아래 표에서 이름을 누르면 볼 수 있어요. 횟수를 누르면 그 안에 든 제품 이름별 횟수와 GenRank 링크가 펼쳐져요.</p><ul class="qs">${w.questions.map((q) => `<li><a href="${Q(q.slug)}">${esc(q.text)}</a></li>`).join('')}</ul></details>
<details class="all"><summary>제품별로 이번 주 횟수와 점자 보기</summary><table><caption>${w.week} 측정 주에 AI가 추천한 제품과 점자</caption><thead><tr><th scope="col">제품</th><th scope="col">AI 추천</th><th scope="col">손끝에는</th></tr></thead><tbody>${list.filter((p) => p.answers && p.level !== 'unverified').map((p) => row(p, w, false)).join('')}</tbody></table></details>
<details><summary>이렇게 셌어요</summary><p>칠성사이다는 제가 찍은 사진이 아니라 최근 올라온 사진과 2021년 보도로 확인했어요. 2025년 기사에는 ‘음료’라고 나오거든요. 이 캔의 점자를 모른다고 치면 100편 중 ${ov.pct}편이 아니라 ${w.overlapLess.pct}편이에요. 함께 추천한 답은, 점자를 확인한 캔이 두 종 이상 나온 답만 셌어요. 점자가 아예 없는 캔끼리는 같은 것으로 치지 않았어요. ‘탄산’인지 ‘음료’인지 확실하지 않은 캔도 마찬가지예요. 점자를 모르는 캔을 뺐으니 실제 비율은 이보다 높을 수도, 낮을 수도 있어요.</p><p>GenRank가 AI 답변에서 추천으로 뽑은 제품 이름을 셌어요. 한 답변에 여러 번 나와도 한 번만 셌고요. 점자를 확인했거나, 이름이 없다는 걸 회사 보도로 확인한 제품만 넣었어요. 파워에이드처럼 제가 아직 안 찾아본 제품은 이 숫자에 없어요. 탄산·에너지 음료는 제로나 다른 맛도 같은 브랜드로 묶었어요. GenRank에는 맛마다 페이지가 따로 있어서, 횟수를 누르면 그 안에 든 제품 이름별 횟수와 GenRank 링크가 펼쳐져요. 다만 맛마다 캔의 점자를 하나하나 확인하진 못했어요.${packed ? ` AI가 페트병이나 파우더라고 적은 이름도 모두 ${packed}번 들어 있어요. 제품별 페이지에서 이름마다 볼 수 있어요.` : ''} 무알코올 맥주는 다른 제품이라 안 넣었어요. 점자 얘기를 한 답이 있는지는 ‘점자’, ‘시각장애’, ‘시력’, ‘촉각’, ‘손끝’ 같은 말로 찾았어요. 컵라면은 확인한 ${f.cups}종 중에 ${f.cupNamed}종을 손끝으로 구별할 수 있어요.</p><p>점자를 아직 확인 못 해서 안 넣은 제품도 있어요. ${dim.map((p) => `${esc(p.label)} ${sumLink(p)}`).join(', ')}이에요. ${short(w)} 기준이에요.</p></details></section>
<section class="home" id="home"><h2>지금은 고무줄로 구별해요</h2>
<p>장 봐 온 캔을 골라 주세요. 점자가 같으면 하나는 그냥 두고, 나머지에 고무줄을 1개, 2개씩 감으면 돼요. 같은 음료가 여러 개면 똑같이 감아 주세요.</p>
<div id="tool"><div id="cans" role="group" aria-label="산 캔"><div class="names">${cans.slice(0, 12).map((p) => `<button type="button" aria-pressed="false" data-id="${p.id}">${esc(p.label)}</button>`).join('')}</div>
<details class="more"><summary>다른 캔 ${cans.length - 12}종 더 보기</summary><div class="names">${cans.slice(12).map((p) => `<button type="button" aria-pressed="false" data-id="${p.id}">${esc(p.label)}</button>`).join('')}</div></details></div>
<p class="lead" id="bagsum" tabindex="-1">아직 고른 캔이 없어요. 사 온 캔을 눌러 주세요.</p><p class="sr" id="bagsay" role="status"></p><ul class="bag" id="bag"></ul><div id="watch" hidden></div>
<div id="live"></div><details id="wrong" class="more" hidden><summary>실제 뚜껑이 다른 캔이 있나요?</summary><p>그 캔을 누르고, 뚜껑에 있는 점 모양을 다시 골라 주세요.</p><div class="names"></div></details><div id="bagtools" hidden><button type="button" class="main" id="copybag">냉장고 메모 복사</button><button type="button" class="plain" id="clearbag">비우기</button><p id="bagcopied" role="status"></p></div>
<form id="form"><label for="answer">AI가 추천해 준 글이나 제품 이름으로 찾기. 목록에 없는 캔도 담을 수 있어요.</label><textarea id="answer" rows="2" maxlength="5000" placeholder="AI 답변을 통째로 붙여 넣어도 돼요"></textarea><button type="submit">점자 확인하기</button></form><div id="found" role="status"></div></div>
<p class="note">AI 추천은 ${w.week} 측정 주 자료예요.${w.failed ? '' : `<span id="nextweek"> 다음 자료는 ${next.getUTCMonth() + 1}월 ${next.getUTCDate()}일 월요일에 들어와요.</span>`} 점자는 제가 직접 찍은 캔 ${shots.length}종이랑 ${era} 기사를 보고 적었어요. 기사로 확인한 캔 중 ${list.filter((p) => p.recent).length}종은 최근 올라온 제품 사진으로 한 번 더 봤어요. 혹시 실제 뚜껑이랑 다르면 뚜껑을 믿으세요.</p></section>
<section class="press" id="press"><h2>앞으로는 캔에 이름을 찍어요</h2>
<p>맥주 캔에 찍힌 ‘맥주’는 점자 ${rm.fit}칸이에요. 칸 수만 보면 그 자리에 들어가는 음료 이름이 ${rm.nearKinds}개예요. 골라서 찍어 보세요.</p>

<figure class="photo"><img src="/photo/terra.jpg" width="1000" height="1000" loading="lazy" alt="테라 500mL 캔 윗면. 왼쪽에 ‘테라’ 점자 4칸, 오른쪽에 ‘맥주’ 점자 5칸이 찍혀 있어요."><figcaption>제가 직접 찍은 테라 500mL 캔이에요. 뚜껑 하나에 ‘테라’ ${cells('테라').length}칸이랑 ‘맥주’ ${cells('맥주').length}칸, 모두 ${cells('테라').length + cells('맥주').length}칸이 들어가 있어요. (2027-01-01 촬영)</figcaption></figure>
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
<div class="who2"><details><summary>음료 회사가 먼저 바꿔 주면 좋을 캔 ${en.todo.length}종</summary><p>${short(w)}에 AI가 많이 추천한 순서예요.</p><ol>${en.todo.map((p) => `<li><b>${esc(p.label)}</b> 캔에 ‘${esc(p.short)}’ ${cells(p.short).length}칸, ${sumLink(p)}</li>`).join('')}</ol></details>
</div>
<details id="each"><summary>퍼센트는 이렇게 계산했어요</summary><p class="note">점자를 확인한 캔 ${f.cans}종을 AI가 ${w.span.weeks}주 동안 추천한 ${en.all.toLocaleString('ko')}번을 100으로 놓고 계산했어요. 점자를 모르는 캔을 추천한 ${dim.filter((p) => p.kind === 'can').reduce((n, p) => n + p.total, 0).toLocaleString('ko')}번은 안 넣었어요. 그 캔에도 전부 이름이 없다고 치면 ${fl.now}%에서 ${fl.after}%로 늘어요. ${en.all.toLocaleString('ko')}번 중 ${seen.toLocaleString('ko')}번은 제가 직접 찍은 캔 ${shots.length}종이에요. 나머지는 ${era} 기사에 나온 점자고, ${list.filter((p) => p.recent).length}종은 최근 올라온 제품 사진으로 한 번 더 봤어요. 지금 캔이랑 다를 수 있어요. AI가 앞으로도 지금처럼 추천한다고 보고 계산했고요. 이름을 읽어도 무슨 맛인지, 제로인지까지는 몰라요.</p><p>캔별 횟수를 더하면 이 숫자가 나와요. ${w.span.from}~${w.week} 측정 주예요.</p><ul class="note">${ranked.map((p) => `<li>${esc(p.label)} ${sumLink(p)}${p.name ? ', 이미 이름이 찍혀 있어요' : en.todo.includes(p) ? `, ${cells(p.short).length}칸이면 ‘${esc(p.short)}’${josa(p.short, '을', '를')} 찍을 수 있어요` : ''}</li>`).join('')}</ul></details>
<h3>종류별로 보기</h3><ul class="kinds">${Object.entries(GROUPS).map(([g, t]) => `<li><a href="/c/${g}/">${t}</a></li>`).join('')}</ul>
</section>
</main><dialog class="bagbox" id="bagbox" aria-labelledby="bagtitle"><h2 id="bagtitle" tabindex="-1">장 봐 온 캔 구별하기</h2><p>사 온 캔을 눌러 주세요. 점자가 같으면 고무줄 수로 구별해요.</p><div id="bagslot"></div><div class="bagfoot"><p id="bandline"></p><button type="button" class="main" id="bagdone">닫기</button></div></dialog>${foot(w)}`;
  return page({ title: '음료: AI가 추천한 캔, 손끝으로 고를 수 있을까', desc: `캔 위 점자를 문질러 AI가 추천한 음료를 찾아 보세요. ${w.span.weeks}주 동안 AI가 ${f.canCalls.toLocaleString('ko')}번 추천한 캔 ${f.cans}종 중 이름이 점자로 찍힌 캔은 ${f.canNamed}종이에요. 점자가 같은 캔을 고무줄로 구별하는 법도 알려 드려요.`, path: '/', body,
    script: `<script type="application/json" id="state">${JSON.stringify(state).replace(/</g, '\\u003c')}</script><script type="module" src="/app.js"></script>${SUMS}` });
}
