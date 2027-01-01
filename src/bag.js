// 산 캔 구별하기(#home): 캔 담기, 고무줄 수, 장 볼 때 헷갈릴 캔, 이번 주 AI 추천 횟수. 계산은 fridge.js가 한다.
import { cells } from './braille.js';
import { watch, said, quick, assign, marks, memo, why, changed, noAlcohol, tidy } from './fridge.js';
import { fetchJson, show, stop, trying } from './states.js';
import { $, S, el, jong, NS } from './base.js';

// 내 냉장고: 산 캔을 고르면 점자가 같은 것끼리 고무줄 수로 가른다. 고른 캔은 이 기기에만 남는다.
const BAG = 'eumryo:bag', MAX = 12, info = Object.fromEntries(S.cans.map((c) => [c.id, c])), READS = ['탄산', '음료', '맥주', 'おさけ', 'さけ', '', '?'];
const okLabel = (t) => typeof t === 'string' && /^[\p{L}\p{N} ]{1,12}$/u.test(t), mineId = (t) => `own:${t}`; // 목록에 없는 캔은 이름을 적어 담는다
let bag = []; try { const v = JSON.parse(localStorage.getItem(BAG)); if (Array.isArray(v)) bag = v.filter((x) => x && (info[x.id] || (okLabel(x.label) && x.id === mineId(x.label)))).slice(0, MAX).map((x) => ({ id: x.id, ...(info[x.id] ? {} : { label: x.label }), feel: String(x.feel ?? ''), read: READS.includes(x.read) ? x.read : null, ...(x.differs === true && info[x.id] ? { differs: true } : {}), band: Number.isInteger(x.band) ? x.band : null })); } catch { /* 빈 냉장고 */ }
let fresh = false, justOut = '', sample = false, news = changed(bag, info);
for (const x of bag) if (news.some((n) => n.id === x.id)) { x.feel = info[x.id].feel; x.band = null; } // 바뀐 점자는 이번 방문에만 알리고, 고무줄도 다시 정한다
let blocked = false; const saveBag = () => { if (!sample) try { localStorage.setItem(BAG, JSON.stringify(bag)); blocked = false; } catch { blocked = true; } };
const full = (x) => { const p = info[x.id] ?? { id: x.id, label: x.label, read: null, mine: true }; return { ...p, read: x.differs ? x.read : p.read ?? x.read ?? null, band: x.band, own: p.read === null || !!x.differs, differs: !!x.differs }; };
const tell = (t) => { $('#bagsay').textContent = t; };
function sayCan(id) { const c = full(bag.find((x) => x.id === id)); tell(`${c.label} 담았어요. ${c.read === null ? '뚜껑의 점자를 골라 주세요.' : c.band ? `고무줄 ${c.band}개를 감아 주세요.` : '고무줄은 안 감아도 돼요.'}`); }
function settle() { const a = assign(bag.map(full)); bag.forEach((x, i) => { x.band = a[i].band; }); saveBag(); }
function canPic(n) { // 옆에서 본 캔과 감은 고무줄
  const g = document.createElementNS(NS, 'svg'); g.setAttribute('viewBox', '0 0 40 68'); g.setAttribute('aria-hidden', 'true'); g.setAttribute('class', 'canpic');
  g.innerHTML = '<path class="side" d="M9 6h22l4 6v49l-4 4H9l-4-4V12z"/><rect class="top" x="8" y="3" width="24" height="3" rx="1"/><path class="top" d="M7 63h26l-2 2H9z"/>' + Array.from({ length: n }, (_, i) => `<rect class="band" x="3.5" y="${20 + i * Math.min(7, 40 / n)}" width="33" height="3.5" rx="1.5"/>`).join('');
  return g;
}
function dotPic(word) { // 점자를 모르는 사람도 뚜껑과 견줄 수 있게 점 모양을 그린다
  const list = cells(word), g = document.createElementNS(NS, 'svg'); g.setAttribute('viewBox', `0 0 ${list.length * 20} 26`); g.setAttribute('class', 'dotpic'); g.setAttribute('aria-hidden', 'true'); g.style.width = `${list.length * 20}px`;
  list.forEach((c, i) => [...c].map(Number).forEach((d) => { const o = document.createElementNS(NS, 'circle'); o.setAttribute('cx', 6 + i * 20 + (d > 3 ? 8 : 0)); o.setAttribute('cy', 5 + ((d - 1) % 3) * 8); o.setAttribute('r', 2.6); g.append(o); })); return g;
}
const button = (text, cls, fn, label) => { const b = el('button', text, cls); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };
function setRead(id, read) { justOut = ''; const x = bag.find((o) => o.id === id); x.read = read; x.band = null; settle(); drawBag(); if (read !== null) sayCan(id); [...$('#bag').children].find((li) => li.dataset.id === id)?.querySelector('a, button')?.focus(); }
function drawBag() {
  const p = marks(bag.map(full)), sum = $('#bagsum'), top = $('#mynote'), item = (c, n, ...kids) => { const li = el('li'), t = el('div'), a = el('span', c.label, 'mineof'); li.dataset.id = c.id; t.append(a, ' ', ...kids); li.append(canPic(n), t); return li; };
  document.querySelectorAll('#cans button, #homecans button').forEach((b) => b.setAttribute('aria-pressed', String(!sample && bag.some((x) => x.id === b.dataset.id))));
  $('#bag').replaceChildren(...p.rows.map((r) => {
    const text = `${why(r)}${r.twins && r.read === '?' ? ', 같은 모양인지 몰라서 나눠 뒀어요' : r.twins ? (r.read === '' ? `, 점자 없는 캔 ${r.twins + 1}종` : `, 점자가 같은 캔 ${r.twins + 1}종`) : ', 점자가 같은 캔 없음'}${r.band && !r.twins ? '. 이미 감은 고무줄은 그대로 두세요' : ''}`;
    const li = item(r, r.band, el('b', r.band ? `고무줄 ${r.band}개` : '그대로 두기', r.band ? 'bandn' : ''), el('small', text));
    if (r.own) li.lastChild.append(button('점자 다시 고르기', 'again', () => setRead(r.id, null), `${r.label} 점자 다시 고르기`));
    if (r.mine) li.lastChild.append(button('빼기', 'again', () => put(r.id), `${r.label} 빼기`));
    return li;
  }), ...p.todo.map((c) => {
    const box = el('div', '', 'reads'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', `${c.label} 뚜껑의 점자`);
    for (const w of READS) { const text = w === '' ? '점자 없음' : w === '?' ? '다른 모양' : w === 'おさけ' ? '일본 점자 ‘술’ 3칸' : w === 'さけ' ? '일본 점자 ‘술’ 2칸' : w, b = button('', '', () => setRead(c.id, w), `${c.label} 뚜껑 점자: ${text}`); if (w && w !== '?') b.append(dotPic(w)); b.append(text); box.append(b); }
    if (c.mine) box.append(button('빼기', '', () => put(c.id), `${c.label} 빼기`));
    return item(c, 0, el('small', c.differs ? '실제 뚜껑을 보고 똑같은 점 모양을 골라 주세요. 고른 대로 고무줄을 다시 정할게요.' : c.feel?.includes('또는') ? `이름은 없고 ${c.feel}라고 알려진 캔이에요. 뚜껑을 보고 똑같은 점 모양을 골라 주세요.` : '이 캔은 점자를 아직 몰라요. 뚜껑을 보고 똑같은 점 모양을 골라 주세요.'), box);
  }));
  const sureOnes = sample ? [] : p.rows.filter((r) => !r.own); $('#wrong').hidden = !sureOnes.length; // 실제 뚜껑이 자료와 다르면 뚜껑을 따른다
  $('#wrong .names').replaceChildren(...sureOnes.map((r) => button(r.label, '', () => { bag.find((x) => x.id === r.id).differs = true; $('#wrong').open = false; setRead(r.id, null); }, `${r.label} 뚜껑 점자 고치기`)));
  $('#bagtools').hidden = !bag.length; $('#bagcopied').textContent = ''; $('#copybag').hidden = !p.rows.length;
  sum.textContent = (sample ? '위 선반에 있던 캔으로 보여 드리는 예시예요. ' : '') + (!bag.length ? '아직 고른 캔이 없어요. 사 온 캔을 눌러 주세요.'
    : p.mixed && p.rows.every((x) => !x.twins || x.read === '') ? `${p.mixed}종에는 점자가 아예 없어요. 아래처럼 고무줄을 감아 두면 손끝으로 구별할 수 있어요.`
    : p.mixed ? `${p.mixed}종은 점자가 ${p.rows.some((x) => x.read === '?' && x.twins) ? '같거나, 같은지 알 수가 없어요' : p.kinds > 1 ? '같은 캔끼리 섞여 있어요' : '똑같아요'}. 아래처럼 고무줄을 감아 두면 손끝으로 구별할 수 있어요.` : p.rows.length ? p.banded ? '지금은 점자가 같은 캔이 없어요. 이미 감은 고무줄은 그냥 두세요.' : p.rows.length > 1 ? `${p.rows.length}종 다 점자가 달라요. 그냥 넣으면 돼요.` : '아직 점자가 같은 캔은 없어요. 그냥 넣으면 돼요.' : '')
    + (p.todo.length ? ` ${p.todo.length}종은 뚜껑을 봐야 알 수 있어요.` : '');
  // 첫 화면에는 바로가기 하나만 둔다. 담은 캔이 있으면 그 수를, 꼭 알아야 할 일이 있으면 한 줄을 더 적는다.
  const mine = sample ? 0 : bag.length, word = blocked ? '이 기기에 저장을 못 했어요. 닫기 전에 메모를 복사해 두세요.'
    : news.length ? `점자 자료가 바뀌었어요. ${news.map((n) => `${n.label} ${n.before} → ${n.feel}`).join(', ')}. 고무줄을 다시 확인해 주세요.` : '';
  const line = p.rows.filter((r) => r.band).map((r) => `${r.label} 고무줄 ${r.band}개`).join(', ') || (p.rows.length ? '고무줄은 안 감아도 돼요' : '');
  top.textContent = word; top.hidden = !word; 
  // 첫 화면의 한 줄 답. 다시 온 사람에게는 지난번 결과부터 보인다.
  const line1 = $('#mineline'); if (line1) line1.textContent = quick({ rows: mine ? p.rows : [], todo: mine ? p.todo : [] }, { fresh, gone: justOut, josa: jong });
  $('#bandline').textContent = !bag.length || sample ? '사 온 캔을 누르면 고무줄 수가 여기 나와요.' : line || '뚜껑의 점자를 골라 주세요.';
  drawWatch(); const spot0 = document.activeElement, y0 = spot0?.getBoundingClientRect().top; drawAgain(); if (spot0 && spot0 !== document.body && scrollY) scrollBy(0, spot0.getBoundingClientRect().top - y0); if (word) sum.append(` ${word}`);
}
const names = (list, n = 3) => list.slice(0, n).map((c) => c.label.replace(' 에너지', '')).join(', ') + (list.length > n ? ` 외 ${list.length - n}종` : '');
const risky = () => sample ? [] : watch(marks(bag.map(full)).rows, S.cans);
function drawWatch() { // 다시 올 이유: 집에 있는 캔과 점자가 같은, 아직 안 산 캔
  const box = $('#watch'), list = risky(), hint = $('#minewatch'); box.hidden = !list.length;
  if (hint) hint.textContent = list.length ? `담아 뒀어요. 다음에 장 볼 때 헷갈릴 캔은 ${names(list.flatMap((g) => g.cans))}${jong(names(list.flatMap((g) => g.cans)), '이에요', '예요')}.` : '';
  if (!list.length) return;
  box.replaceChildren(el('h3', '장 볼 때 헷갈릴 캔'), ...list.flatMap((g) => { const ul = el('ul');
    ul.append(...g.cans.slice(0, 5).map((c) => { const li = el('li'); li.append(el('b', c.label), ' '); if (c.wk) { const a = el('a', `AI가 ${c.wk}번 추천`); opens(a, c); li.append(a); } return li; }));
    const mine = names(g.mine.map((label) => ({ label })), 2); return [el('p', g.read === '' ? `우리 집 ${mine}처럼 점자가 아예 없어요.` : `우리 집 ${mine}처럼 ${said({ read: g.read })}${/칸$/.test(said({ read: g.read })) ? '이' : jong(g.read, '이', '가')} 찍혀 있어요.`), ul]; }), el('p', `추천 횟수는 GenRank ${S.week} 측정 주예요. 매주 바뀌어요.`, 'note'));
}
function drawAgain() { // 다시 온 사람에게 맨 위에서 한 줄로 알린다
  const b = $('#again'), list = risky(), mine = sample ? 0 : bag.length; b.hidden = !mine; $('#togo b').textContent = mine ? '새로 산 캔 담기' : '장 봐 온 캔 담기'; if (!mine) return;
  const cans = list.flatMap((g) => g.cans); b.replaceChildren(el('small', `우리 집 캔: ${names(bag.map(full))}`), el('b', cans.length ? `장 볼 때 헷갈릴 캔: ${names(cans)}` : '아직 헷갈릴 캔이 없어요. 새로 산 캔도 담아 보세요.'));
}
// 횟수 링크: 더한 이름이 여럿이면 그 자리에서 펼친다(sums.js)
function opens(a, x) { a.href = x.url; if (x.many) { a.dataset.sum = x.id; a.dataset.k = 'w'; a.setAttribute('aria-expanded', 'false'); } a.setAttribute('aria-label', `${a.textContent}. ${x.many ? '더한 이름과 GenRank 링크 펼치기' : 'GenRank에서 보기'}`); }
export function atHome(word) { // 꺼내 본 결과 바로 아래에서 집에 있는 캔으로 잇는다
  const box = el('div', '', 'athome'), row = el('div', '', 'names'), same = S.cans.filter((c) => c.read === word), list = [...same, ...S.cans.filter((c) => c.read !== word)].slice(0, 6), line = el('p', '', 'mineline'), hint = el('p'), more = el('button', '다른 캔도 담기', 'plain');
  row.id = 'homecans'; line.id = 'mineline'; hint.id = 'minewatch'; line.setAttribute('role', 'status'); more.type = 'button'; more.addEventListener('click', openBag);
  row.append(...list.map((c) => { const b = el('button', c.label.replace(' 에너지', '')); b.type = 'button'; b.dataset.id = c.id; b.addEventListener('click', () => put(c.id)); return b; }));
  box.append(el('h3', '집에도 이런 캔이 있나요?'), row, line, hint, more); queueMicrotask(drawBag); return box;
}
// 담겼으면 true. 12종이 넘으면 담지 않고 알린다.
function put(id, label) {
  fresh = true;
  if (sample) { sample = false; bag = []; }
  const i = bag.findIndex((x) => x.id === id);
  if (i < 0 && bag.length >= MAX) { const t = `한 번에 ${MAX}종까지만 담을 수 있어요. 다 마신 캔부터 빼 주세요.`; $('#bagsum').textContent = t; if ($('#mineline')) $('#mineline').textContent = t; tell(t); return false; }
  const gone = i >= 0 && full(bag[i]).label;
  i >= 0 ? bag.splice(i, 1) : bag.push({ id, ...(label ? { label } : {}), feel: info[id]?.feel ?? '', read: null, band: null }); justOut = gone || ''; settle(); drawBag(); live(); gone ? tell(`${gone} 뺐어요.`) : sayCan(id); return true;
}
function showSample(list) { if (bag.length) return; sample = true; bag = list.map((p) => ({ id: p.id, feel: '', read: null, band: null })); settle(); drawBag(); live(); }
// 첫 화면에서 바로 쓰기: 고무줄 도구를 그 자리에서 올리고, 닫으면 아래 구역에 도로 놓는다. 도구는 하나뿐이라 고른 캔이 어긋나지 않는다.
const bagbox = $('#bagbox'), tool = $('#tool'), spot = tool.nextSibling, home = tool.parentNode;
let last = null; function openBag() { last = document.activeElement; if (!bagbox.showModal) return home.scrollIntoView(); $('#bagslot').append(tool); bagbox.showModal(); bagbox.scrollTop = 0; $('#bagtitle').focus({ preventScroll: true }); }
bagbox.addEventListener('close', () => { home.insertBefore(tool, spot); drawAgain(); last?.focus({ preventScroll: true }); });
$('#togo').addEventListener('click', (e) => { e.preventDefault(); openBag(); }); $('#again').addEventListener('click', () => { openBag(); if (!$('#watch').hidden) $('#watch').scrollIntoView(); }); $('#bagdone').addEventListener('click', () => bagbox.close());
$('#cans').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) put(b.dataset.id); });
$('#clearbag').addEventListener('click', () => { fresh = true; justOut = ''; sample = false; bag = []; news = []; saveBag(); drawBag(); live(); tell(''); $('#bagsum').focus(); });
$('#copybag').addEventListener('click', async () => { const near = risky().flatMap((g) => g.cans), text = memo(marks(bag.map(full))) + (near.length ? `\n장 볼 때 헷갈릴 캔: ${near.map((c) => c.label).join(', ')}` : ''); try { await navigator.clipboard.writeText(text); $('#bagcopied').textContent = '메모를 복사했어요. 냉장고를 같이 쓰는 사람한테 보내 주세요.'; } catch { $('#bagcopied').textContent = text; } });
// 고른 캔을 이번 주 AI가 얼마나 추천했는지 새 자료에서 읽는다
const live = () => bag.length ? show($('#live'), async () => {
  const d = await load(), hit = d.products.filter((p) => bag.some((x) => x.id === p.id) && p.answers).sort((x, y) => y.answers - x.answers); if (!hit.length) return null;
  const p = el('p', `${d.week} 측정 주에 AI가 추천한 횟수: `);
  hit.forEach((x, i) => { const a = el('a', `${x.label} ${x.answers}번`); opens(a, x); p.append(i ? ', ' : '', a); }); return p;
}, { loading: '이번 주 AI 추천을 불러오고 있어요.', empty: '이번 주 자료에서는 고른 캔을 추천한 기록을 못 찾았어요.', keep: '고른 캔이랑 고무줄 수는 그대로 있어요.', tell }) : stop($('#live'));

const found = $('#found'), input = $('#answer'); let cache;
const load = () => (cache ??= fetchJson('/data/products.json').catch((e) => { cache = undefined; throw e; })); // 같은 파일을 두 번 받지 않는다
function search() {
  const text = tidy(input.value);
  if (!text) { found.replaceChildren(el('p', '제품 이름이나 AI 답변을 먼저 넣어 주세요.')); return; }
  show(found, async () => {
    const { products } = await load(), hits = products.filter((p) => [...text.matchAll(new RegExp(p.find, 'gi'))].some((m) => p.group !== 'beer' ? !(p.not && new RegExp(p.not, 'i').test(text.slice(text.lastIndexOf('|', m.index) + 1).split('|')[0])) : !noAlcohol(text.slice(0, m.index), text.slice(m.index + m[0].length))));
    if (!hits.length) { // 목록에 없어도 이름을 적어 담을 수 있다
      if (!okLabel(text)) return null;
      const box = el('div'), id = mineId(text); box.append(el('p', `‘${text}’${jong(text, '은', '는')} 아직 목록에 없어요. 캔이 옆에 있으면 담은 다음에 뚜껑의 점자를 골라 주세요.`));
      if (sample || !bag.some((x) => x.id === id)) box.append(button('이 이름으로 담기', 'add', () => { if (!put(id, text)) return; const li = [...$('#bag').children].find((x) => x.dataset.id === id); box.replaceChildren(el('p', '담았어요.')); li.scrollIntoView({ block: 'center' }); li.querySelector('button').focus({ preventScroll: true }); }));
      return box;
    }
    const ul = el('ul');
    for (const p of hits) {
      const li = el('li'), a = el('a', p.label); a.href = `/p/${p.id}/`; li.append(a, `: ${p.feel}. ${p.swap ?? ''}`);
      if (info[p.id] && (sample || !bag.some((x) => x.id === p.id))) { const b = el('button', '담기', 'add'); b.type = 'button'; b.setAttribute('aria-label', `${p.label} 담기`); b.addEventListener('click', () => { if (!put(p.id)) return; const ok = el('span', ' 담았어요.'); ok.tabIndex = -1; b.replaceWith(ok); ok.focus({ preventScroll: true }); }); li.append(b); }
      ul.append(li);
    }
    if (hits.length === 1 && okLabel(text) && text !== hits[0].label) { // 제로나 다른 맛을 따로 담는다
      const li = el('li'); li.append(button(`‘${text}’${(/[ㄱ-ㅎ가-힣]$/.test(text) && (text.charCodeAt(text.length - 1) - 0xac00) % 28 === 8 ? '로' : jong(text, '으로', '로'))} 따로 담기`, 'add', () => { if (put(mineId(text), text)) li.replaceChildren(el('span', '담았어요. 뚜껑의 점자를 골라 주세요.')); })); ul.append(li);
    }
    if (hits.length === 1 && text.length <= hits[0].label.length) return ul;
    const all = el('div'); all.append(ul, el('p', '제가 아는 제품만 골랐어요. 빠진 게 있으면 그 이름만 다시 넣어 주세요.')); return all;
  }, { loading: '제품을 찾고 있어요.', empty: '제가 아는 제품이 없네요. 펩시나 카스처럼 제품 이름을 하나만 넣어 보세요.', keep: '넣은 글은 안 지워졌어요.' });
}
$('#form').addEventListener('submit', (e) => { e.preventDefault(); search(); });
settle(); drawBag(); drawAgain(); live();
if (trying && !bag.length) { $('#live').scrollIntoView({ block: 'center' }); showSample(S.shelf); } // ?try=로 열면 그 상태를 바로 보여 준다
