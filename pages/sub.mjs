// 제품 /p/, 종류 /c/, 질문 /q/ 페이지. 주소마다 본문이 HTML에 들어 있다.
import { josa, GROUPS, brief, swapFor, verdict } from './count.mjs';
import { esc, page, Q, brand, SUMS, md, foot, ref, row, cat, sumLink } from './layout.mjs';

const pick = (q, week) => `<p class="lead">${esc(verdict(q))}</p>${q.items.length ? '<ul class="picks">' : ''}${q.items.map((p) => `<li><a href="/p/${p.id}/">${esc(p.label)}</a> <span>AI ${p.n}곳이 추천</span> <b class="${p.name === null ? 'dim' : p.name ? 'yes' : 'no'}">${esc(p.feel)}</b></li>`).join('')}${q.items.length ? '</ul>' : ''}<p><a href="${Q(q.slug)}">GenRank ${week} 측정 주 답변 보기</a></p>`;

// 여러 맛을 더한 횟수는 무엇을 더했는지 이름마다 보여 주고, 이름마다 GenRank 페이지로 잇는다.
export function items(p, w) {
  const all = Object.entries(p.items ?? {}).sort((a, b) => b[1] - a[1]); if (all.length < 2) return '';
  const li = ([s, n]) => `<li><a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(s)}">${esc(w.names?.[s] ?? s)}</a> ${n}번</li>`, ul = (a) => `<ul class="qs">${a.map(li).join('')}</ul>`;
  return `<h2 id="items">이 횟수에 들어간 제품 이름 ${all.length}개</h2><p><b>${w.span.from}~${w.week}, ${w.span.weeks}개 측정 주를 더한 횟수예요.</b> AI가 맛이나 묶음까지 적은 이름도 모두 ${esc(p.label)}${josa(p.label, '으로', '로')} 셌어요. 한 답에 여러 개가 나오면 ${p.total}번에는 한 번만 넣었어요. 그래서 아래를 다 더하면 더 많을 수 있어요. 이름을 누르면 GenRank로 가요.</p>${ul(all.slice(0, 6))}${all.length > 6 ? `<details><summary>나머지 ${all.length - 6}개도 보기</summary>${ul(all.slice(6))}</details>` : ''}`;
}

export function product(p, w, list) {
  // 대안은 같은 질문에서 AI가 함께 추천한 제품에서만 고른다. 콜라를 찾는 사람에게 맥주를 추천하지 않는다.
  const alt = swapFor(p, list);
  const next = p.level === 'unverified' ? '점자를 확인할 자료를 아직 못 찾았어요.' : p.name ? '이름이 찍혀 있어서 손끝으로 고를 수 있어요.' : p.swap ?? (alt ? `같은 질문에 AI가 추천한 ${alt.label}${josa(alt.label, '은', '는')} ${alt.pet ? '500mL 페트병에 ' : ''}이름이 찍혀 있어요.` : '같은 질문에서 AI가 추천한 것 중에 이름이 찍힌 제품은 없어요.');
  const body = `<main class="sub"><p><a href="/">첫 화면으로</a>, <a href="/c/${p.group}/">${GROUPS[p.group]}</a></p><h1>${esc(p.label)}, ${p.level === 'unverified' ? '점자를 아직 확인 못 했어요' : brief(p) === '점자 없음' ? '손끝에 읽히는 점자가 없어요' : `손끝에는 ${esc(brief(p))}`}</h1><p class="lead">${esc(next)}</p>${p.kind === 'can' && !p.name ? '<p><a href="/#home">다른 캔이랑 헷갈릴 것 같으면 고무줄로 구별하기</a></p>' : ''}
<p>${w.week} 측정 주에는 AI 답변 ${w.answers}편 중 ${p.answers ? brand(p, `${p.answers}편`) : '0편'}이 ${esc(p.label)}${josa(p.label, '을', '를')} 추천했어요. ${w.span.from}부터 ${w.span.weeks}주를 다 더하면 ${sumLink(p)}이에요.${p.company ? ` 이 제품만 따로 확인한 건 아니고, ${esc(p.company)}를 보고 적었어요.` : ''}${p.note ? ` ${esc(p.note)}` : ''}</p>
${p.quote ? `<blockquote><p>${esc(p.quote.text)}</p><cite>${esc(w.models[p.quote.model] ?? p.quote.model)}, <a href="${Q(p.quote.slug)}">GenRank ${w.week} 측정 주 원문</a></cite></blockquote>` : ''}
<h2 id="week">${w.week} 측정 주에 AI가 이 제품을 추천한 질문</h2>${p.answers ? `<ul class="qs">${Object.entries(p.questions).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<li><a href="${Q(s)}">${esc(w.questions.find((q) => q.slug === s)?.text ?? s)}</a> ${n}편</li>`).join('')}</ul>` : '<p>이번 주에는 안 나왔어요.</p>'}
${p.total ? `<h2 id="sum">${w.span.weeks}주 ${p.total}번의 근거</h2><p>한 질문에 AI 한 곳이 추천하면 1번으로 셌어요. 질문별로 다 더하면 ${p.total}번이에요. ${w.span.from}~${w.week}, ${cat(p.group, 'GenRank에서 이 종류 보기')}</p><ul class="qs">${Object.entries(p.sum).sort((a, b) => b[1] - a[1]).map(([s, n]) => `<li><a href="${Q(s)}">${esc(w.texts[s] ?? s)}</a> ${n}번</li>`).join('')}</ul><p>측정 주별: ${w.dates.map((d, i) => `${md(d)} ${p.trend[i]}번`).join(', ')}. 주마다 답한 AI 수가 조금씩 달라서, 줄거나 늘었다고 바로 보긴 어려워요.</p>` : ''}
${items(p, w)}${[p.src, p.swap_source && list.sources?.[p.swap_source]].filter(Boolean).map((s) => `<p>점자 근거: ${ref(s, s.title)} (${esc(s.asof)})</p>`).join('')}</main>${foot(w)}`;
  return page({ title: `${p.label} 점자: ${p.level === 'unverified' ? '아직 확인 못 했어요' : brief(p) === '점자 없음' ? '손끝에 읽히는 게 없어요' : `손끝에는 ${brief(p)}`}`, desc: `${p.label}${josa(p.label, '을', '를')} 점자로 고를 수 있는지 살펴봤어요. ${next} ${w.week} 측정 주에는 ${p.answers ? `AI가 ${p.answers}번 추천했어요` : 'AI가 추천하지 않았어요'}.`, path: `/p/${p.id}/`, body, script: SUMS });
}

export function category(g, w, list) {
  const t = GROUPS[g], all = list.filter((p) => p.group === g && p.total).sort((a, b) => b.total - a.total), known = all.filter((p) => p.level !== 'unverified'), yes = known.filter((p) => p.name);
  const lead = known.length ? yes.length === known.length ? `지금까지 점자를 확인한 건 ${yes.map((p) => p.label).join(', ')}뿐이고, 이름이 찍혀 있어요.` : yes.length ? `점자를 확인한 ${known.length}종 중 ${yes.map((p) => p.label).join(', ')} ${yes.length}종에만 이름이 찍혀 있어요.` : `${known.length}종의 점자를 사진과 기사로 찾아봤는데, 이름이 찍힌 건 없어요.` : '점자를 확인한 제품이 아직 없어요.';
  const swap = known.find((p) => p.swap), qs = w.questions.filter((q) => all.some((p) => p.questions[q.slug]));
  const body = `<main class="sub"><p><a href="/">첫 화면으로</a></p><h1>${t}, 손끝으로 고를 수 있는 것</h1><p class="lead">${esc(lead)}</p>${swap ? `<p>${esc(swap.label)}: ${esc(swap.swap)}</p>` : ''}
<table><caption>${w.week} 측정 주와 ${w.span.weeks}주 합계, AI가 추천한 횟수</caption><thead><tr><th scope="col">제품</th><th scope="col">AI 추천</th><th scope="col">손끝에는</th></tr></thead><tbody>${all.map((p) => row(p, w)).join('')}</tbody></table>
<p>${cat(g, 'GenRank에서 이 종류 보기')}</p><h2>AI에게 물어본 질문</h2><ul class="qs">${qs.map((q) => `<li><a href="/q/${q.slug}/">${esc(q.text)}</a></li>`).join('')}</ul><p>${Object.entries(GROUPS).filter(([x]) => x !== g).map(([x, n]) => `<a href="/c/${x}/">${n}</a>`).join(', ')}도 있어요.</p></main>${foot(w)}`;
  return page({ title: `${t} 점자: 손끝으로 고를 수 있는 것`, desc: `AI가 추천한 ${t} ${all.length}종의 점자를 모아 봤어요. ${lead}`, path: `/c/${g}/`, body, script: SUMS });
}

export function question(q, w) {
  const body = `<main class="sub"><p><a href="/">첫 화면으로</a></p><h1>“${esc(q.text)}”</h1>${pick(q, w.week)}${q.items.length ? `<p>${w.week} 측정 주에 AI ${w.questions.find((x) => x.slug === q.slug).answers}곳이 답한 이름을, ${q.unit === '제품' ? '제품' : q.unit}에 찍힌 점자랑 하나씩 맞춰 봤어요.</p>` : ''}</main>${foot(w)}`;
  return page({ title: `“${q.text}” 점자로 고를 수 있는 것`, desc: q.items.length ? `“${q.text}”에 AI가 추천한 ${q.items.slice(0, 3).map((p) => p.label).join(', ')}. ${verdict(q)}` : `${w.week} 측정 주에 “${q.text}”에 AI가 답한 이름을 살펴봤어요. ${verdict(q)}`, path: `/q/${q.slug}/`, body });
}
