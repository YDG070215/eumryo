// 첫 화면의 점자 찾기: 캔 네 개의 점자를 문질러 읽고, 꺼내고, 결과를 본다.
import { cells, lidDots } from './braille.js';
import { openDark } from './dark.js';
import { dotsIn } from './feel.js';
import { $, S, el, jong, tick, bump, say, send } from './base.js';
import { choose, nameOf } from './press.js';
import { atHome } from './bag.js';
import './turn.js';

const by = Object.fromEntries(S.shelf.map((p) => [p.id, p]));
const shelf = $('#shelf'), result = $('#result'), fridge = $('#fridge'), ask = $('#ask');
let target = by[S.targets[0]], round = 0, named = false; // named: 네 캔에 모두 이름이 찍혔다고 보고 다시 찾는 중
// 두 캔을 함께 추천한 답이 어느 질문에서 나왔는지 바로 펼쳐 보여 준다.
function together(a, b) {
  const x = S.pairs[[a.id, b.id].sort().join(',')]; if (!x) return null;
  const box = el('details', '', 'proof'), sum = el('summary', `AI가 ${a.label}${jong(a.label, '과', '와')} ${b.label}${jong(b.label, '을', '를')} 같이 추천한 ${x.n >= 50 ? '답이' : '답은'} `), ul = el('ul', '', 'qs');
  const line = el('span', sum.textContent); line.append(el('b', `${x.n}편`), `${x.n >= 50 ? '이나 돼요' : '이에요'}. 어느 질문인지 보기 (GenRank, ${S.span})`); sum.replaceChildren(line);
  for (const [s, n] of x.q) { const li = el('li'), link = el('a', S.texts[s]); link.href = `https://www.genrank.com/ko-kr/q/${encodeURIComponent(s)}`; li.append(link, ` ${n}편`); ul.append(li); }
  box.append(sum, ul, el('p', `측정 주별: ${x.w}. 질문을 누르면 GenRank에서 그 질문의 답을 볼 수 있어요.`)); return box;
}
const dotsOf = (p) => (named ? p.short : p.word);
function touch(cell, word) { if (cell.classList.contains('on')) return; cell.classList.add('on'); bump(dotsIn(cells(word)[cell.dataset.cell])); }
function finish(li, aloud) { $('.read', li).textContent = `‘${dotsOf(by[li.dataset.id])}’`; if (aloud) say(dotsOf(by[li.dataset.id])); }

const stopReads = [];
function bind(li) {
  const lid = $('.lid', li), word = () => dotsOf(by[li.dataset.id]); let spots = [];
  let down = false, dragged = false, timer, last = 0;
  const clear = () => { clearInterval(timer); spots = [...li.querySelectorAll('[data-cell]')]; spots.forEach((c) => c.classList.remove('on')); };
  stopReads.push(() => { down = false; clear(); });
  // 빨리 문질러도 건너뛰지 않게, 바로 앞 위치와 지금 위치 사이의 칸을 모두 읽는다
  const at = (x) => { const a = Math.min(last, x), z = Math.max(last, x); last = x; spots.forEach((c) => { const b = c.getBoundingClientRect(); if (z >= b.left - 3 && a <= b.right + 3) touch(c, word()); }); };
  lid.addEventListener('pointerdown', (e) => { down = true; dragged = false; clear(); lid.dataset.x = last = e.clientX; if (e.pointerType === 'mouse') lid.setPointerCapture(e.pointerId); });
  lid.addEventListener('pointermove', (e) => { if (!down) return; if (Math.abs(e.clientX - lid.dataset.x) > 8) dragged = true; if (dragged) at(e.clientX); });
  const up = () => { if (down && dragged && spots.filter((c) => c.classList.contains('on')).length >= Math.max(3, spots.length - 1)) finish(li, true); down = false; setTimeout(() => { dragged = false; }); };
  lid.addEventListener('pointerup', up); lid.addEventListener('pointercancel', () => { down = false; });
  lid.addEventListener('click', (e) => { // 누르기와 키보드. 화면낭독기는 aria-live로 읽으므로 음성은 겹치지 않게 뺀다.
    if (dragged) { dragged = false; return; }
    clear(); let i = 0; timer = setInterval(() => { touch(spots[i++], word()); if (i === spots.length) { clearInterval(timer); finish(li, e.detail > 0); } }, 170);
  });
  $('.take', li).addEventListener('click', () => { clear(); reveal(li); });
}

function reveal(li) {
  const got = by[li.dataset.id], same = S.shelf.filter((p) => p.word === target.word);
  stopReads.forEach(stop => stop());
  fridge.classList.add('lit'); li.classList.add('picked');
  shelf.querySelectorAll('li').forEach((x) => { const p = by[x.dataset.id]; $('.read', x).textContent = p.label; $('.lid', x).disabled = true; });
  result.replaceChildren();
  const pct = (n) => Math.round((n / S.all) * 100), when = `${S.span}, ${S.weeks}개 측정 주`;
  const photo = (id, text) => { const f = el('figure', '', 'proofpic'), i = el('img'); i.src = `/photo/${id}.jpg`; i.alt = text; i.width = i.height = 150; f.append(i, el('figcaption', text)); return f; };
  const basis = () => { const p = el('p', `${when} 기준으로, 점자를 확인한 캔을 AI가 추천한 ${S.all.toLocaleString('ko')}번 중 ${S.now.toLocaleString('ko')}번이에요. `, 'when'), a = el('a', '근거 보기'); a.href = '#proof'; a.addEventListener('click', () => { $('#proof').open = true; }); p.append(a); return p; };
  const fold = (label, ...items) => {
    const section = el('details');
    section.append(el('summary', label), ...items);
    return section;
  };
  if (named) { // 이름이 찍힌 캔으로 다시 찾은 결과
    result.append(el('h2', got === target ? `찾던 ${target.label} 맞아요. 이름이 찍혀 있으니까 고를 수 있네요.` : `꺼낸 건 ${got.label}${jong(got.label, '이에요', '예요')}. ‘${target.short}’${jong(target.short, '이라고', '라고')} 찍힌 캔이 ${target.label}${jong(target.label, '이에요', '예요')}.`));
    const model = fold('계산 근거 보기', el('p', `이름이 찍혔다고 치고 바꿔 본 캔이에요. 지금은 AI가 캔을 100번 추천해도 이렇게 고를 수 있는 건 ${pct(S.now)}번뿐이에요. 이름 ${S.todo}개가 더 찍히면 ${pct(S.after)}번으로 늘어요.`), basis());
    result.append(photo('terra', '제가 직접 찍은 테라 캔이에요. 뚜껑 하나에 ‘테라’ 4칸이랑 ‘맥주’ 5칸이 들어가 있어요.'));
    const go = el('a', `이 캔에 ‘${target.short}’ 직접 찍어 보기`, 'main'), back = el('button', '다른 음료 찾기', 'plain'); go.href = '#press'; go.addEventListener('click', () => choose(nameOf(target.id)));
    back.type = 'button'; back.addEventListener('click', () => { named = false; round++; start(); fridge.scrollIntoView(); ask.focus({ preventScroll: true }); });
    result.append(go, model, back); result.hidden = false; result.focus({ preventScroll: true }); result.scrollIntoView({ block: 'nearest' }); return;
  }
  result.append(el('p', got === target ? `찾던 ${target.label} 맞아요.` : `꺼낸 건 ${got.label}${jong(got.label, '이에요', '예요')}.`, 'choice'));
  if (got.word !== target.word) {
    result.append(el('h2', `${got.label}에는 ‘${got.word}’, ${target.label}에는 ‘${target.word}’${jong(target.word,'이','가')} 찍혀 있어요.`));
  } else {
    result.append(el('h2', `${['', '한', '두', '세', '네'][same.length]} 캔 모두 ‘${target.word}’\u2060${jong(target.word, '이라고', '라고')} 적혀 있어요.`));
  }
  result.append(el('p', `${got.word !== target.word ? `‘${target.word}’${jong(target.word, '이', '가')} 찍힌 캔: ` : ''}${same.map((p) => p.label).join(', ')}`, 'same'));
  const both = got !== target && together(got, target); if (both) result.append(both);
  result.append(el('p', `‘${target.word}’만 읽어서는 어느 게 ${target.label}인지 알 수가 없어요.`));
  if (S.photos.includes(target.id)) result.append(photo(target.id, `제가 직접 찍은 ${target.label} 캔이에요. ‘${target.word}’만 찍혀 있어요.`));
  const proof = fold('AI가 한 말이랑 근거 보기', el('p', `${S.lead ? `제가 점자를 확인한 캔 중에서, AI가 많이 추천한 1위부터 ${S.lead}위까지 이름이 찍힌 건 하나도 없어요. ` : ''}캔을 100번 추천하면 이름을 읽을 수 있는 건 ${pct(S.now)}번뿐이에요.`), basis());
  const stamp = el('a', `이 캔에 ‘${nameOf(target.id).name}’ 찍어 보기`, 'plain'); stamp.href = '#press'; stamp.addEventListener('click', () => choose(nameOf(target.id)));
  if (target.quote) { // AI가 이 음료를 두고 실제로 한 말
    const q = el('blockquote'), c = el('cite', `${target.quote.by}, ${S.week} 측정 주, `), a = el('a', 'GenRank 원문'); a.href = target.quote.url; c.append(a); q.append(el('p', target.quote.text), c); proof.append(q);
  }
  const alt = target.swap, swap = alt ? el('a', alt.id === target.id ? `${alt.label}${jong(alt.label, '은', '는')} 500mL 페트병에 이름이 찍혀 있어요` : `${S.week} 측정 주에 같은 질문들에서 AI가 모두 ${alt.n}번 추천한 ${alt.label}${jong(alt.label, '은', '는')} ${alt.pet ? '500mL 페트병에 ' : ''}이름이 찍혀 있어요`, 'plain') : el('p', `${S.week} 측정 주에 AI가 ${target.label}${jong(target.label, '과', '와')} 같은 질문에서 추천한 것 중에는 이름이 찍힌 제품이 없었어요.`);
  if (alt) swap.href = alt.url && alt.id !== target.id ? alt.url : `/p/${alt.id}/`; // 횟수를 적은 문장은 GenRank의 그 브랜드로 보낸다
  const help = el('button', '가게에서 보여 줄 문장', 'plain'), again = el('button', '다른 음료 찾기', 'plain'); help.type = again.type = 'button';
  const card = el('p', `${target.label} 캔을 찾고 있는데, 점자로는 구별이 안 돼요. 하나만 집어 주시겠어요?`, 'card'); card.hidden = true;
  help.addEventListener('click', () => { card.hidden = !card.hidden; help.setAttribute('aria-expanded', String(!card.hidden)); if (!card.hidden) card.scrollIntoView({ block: 'nearest' }); });
  again.addEventListener('click', () => { round++; start(); fridge.scrollIntoView(); ask.focus({ preventScroll: true }); });
  const redo = el('button', '이름이 찍힌 캔으로 다시 찾기', 'plain'); redo.type = 'button'; redo.addEventListener('click', () => { named = true; start(); fridge.scrollIntoView(); ask.focus({ preventScroll: true }); });
  result.append(atHome(target.word), redo, proof, fold('가게에서 구별하는 방법', swap, help, card), stamp, again); result.hidden = false; result.focus({ preventScroll: true }); result.scrollIntoView({ block: 'nearest' });
}

function start() {
  target = by[S.targets[round % S.targets.length]];
  fridge.classList.remove('lit'); result.hidden = true; fridge.querySelector('.sum')?.remove(); $('[data-sum]', ask)?.setAttribute('aria-expanded', 'false');
  const items = [...shelf.children];
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  items.forEach((li, i) => { li.classList.remove('picked'); $('.dots', li).innerHTML = lidDots(dotsOf(by[li.dataset.id])); $('.read', li).textContent = '\u00a0'; $('.lid', li).disabled = false;
    $('.lid', li).setAttribute('aria-label', `${i + 1}번 캔 점자 읽기`); $('.take', li).setAttribute('aria-label', `${i + 1}번 캔 꺼내기`); shelf.append(li); });
  if (!round && !named) return; // 안내 글은 첫 HTML 그대로 두고, 캔 순서만 섞는다
  const n = el('a', `${target.total}번`), note = el('small'); n.href = target.url; n.dataset.sum = target.id; n.dataset.k = 't'; n.setAttribute('aria-label', `${target.label} ${target.total}번. 들어간 이름과 GenRank 링크 펼치기`); const from = el('a', 'GenRank'); from.href = S.cans.find((c) => c.id === target.id).cat; note.append('AI가 ', n, ' 추천한 음료예요. ', from, `, ${S.span}`);
  if (named) ask.replaceChildren('이번에는 네 캔에 다 이름을 찍어 놨어요. 다시 ', el('b', target.label), `${jong(target.label, '을', '를')} 찾아 보세요.`);
  else ask.replaceChildren('캔 위 점자를 문질러 ', el('b', target.label), `${jong(target.label, '을', '를')} 찾아 보세요. `, note);
}
function dark() {
  if (fridge.classList.contains('lit')) { named = false; round++; }
  start(); stopReads.forEach((f) => f());
  openDark({ cans: [...shelf.children].map((li) => ({ id: li.dataset.id, label: by[li.dataset.id].label, word: dotsOf(by[li.dataset.id]) })), target, named, josa: jong, wake: () => tick(1250, 0.02, 0, 0.002), pair: (id) => together(by[id], target), tick, bump, say, send: (text, note) => send(text, `${location.origin}/#blind`, note),
    lid: (word) => { const s = $('.lid svg', shelf).cloneNode(true); $('.dots', s).innerHTML = lidDots(word); return s.outerHTML; },
    take: (id) => { reveal([...shelf.children].find((li) => li.dataset.id === id)); $('.athome', result)?.scrollIntoView(); } });
}
if ('showModal' in HTMLDialogElement.prototype) { $('#blind').hidden = false; $('#blind').addEventListener('click', dark); }
[...shelf.children].forEach(bind); start(); if (location.hash === '#blind' && !$('#blind').hidden) dark(); shelf.addEventListener('pointerdown', () => shelf.classList.add('felt'), { once: true }); // 한 번 만지면 손가락 안내를 멈춘다
if (['#proof', '#same', '#each'].includes(location.hash)) { $(location.hash).open = true; $(location.hash).scrollIntoView(); }
for (const id of ['#proof', '#same', '#each']) document.querySelectorAll(`a[href="${id}"]`).forEach((a) => a.addEventListener('click', () => { $(id).open = true; }));
