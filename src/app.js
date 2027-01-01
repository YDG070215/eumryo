import { cells, lidDots } from './braille.js';
import { watch, said, quick, assign, marks, memo, why, changed, noAlcohol, tidy } from './fridge.js';
import { openDark } from './dark.js';
import { PUNCH, dotsIn, pulse } from './feel.js';
import { fetchJson, show, stop, trying } from './states.js';
(() => {
  const $ = (s, r = document) => r.querySelector(s), S = JSON.parse($('#state').textContent);
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const jong = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c < 0 || c > 11171 ? `${a}(${b})` : c % 28 ? a : b; }; // 한글이 아니면 둘 다 적는다
  const by = Object.fromEntries(S.shelf.map((p) => [p.id, p]));
  const shelf = $('#shelf'), result = $('#result'), fridge = $('#fridge'), ask = $('#ask');
  let target = by[S.targets[0]], audio, round = 0, named = false; // named: 네 캔에 모두 이름이 찍혔다고 보고 다시 찾는 중
  // 두 캔을 함께 추천한 답이 어느 질문에서 나왔는지 바로 펼쳐 보여 준다.
  function together(a, b) {
    const x = S.pairs[[a.id, b.id].sort().join(',')]; if (!x) return null;
    const box = el('details', '', 'proof'), sum = el('summary', `AI가 ${a.label}${jong(a.label, '과', '와')} ${b.label}${jong(b.label, '을', '를')} 같이 추천한 ${x.n >= 50 ? '답이' : '답은'} `), ul = el('ul', '', 'qs');
    const line = el('span', sum.textContent); line.append(el('b', `${x.n}편`), `${x.n >= 50 ? '이나 돼요' : '이에요'}. 어느 질문인지 보기 (GenRank, ${S.span})`); sum.replaceChildren(line);
    for (const [s, n] of x.q) { const li = el('li'), link = el('a', S.texts[s]); link.href = `https://www.genrank.com/ko-kr/q/${encodeURIComponent(s)}`; li.append(link, ` ${n}편`); ul.append(li); }
    box.append(sum, ul, el('p', `측정 주별: ${x.w}. 질문을 누르면 GenRank에서 그 질문의 답을 볼 수 있어요.`)); return box;
  }
  const dotsOf = (p) => (named ? p.short : p.word);

  // 점자 한 칸마다 짧은 '톡' 소리. 진동이 없는 아이폰에서도 손끝 대신 귀로 칸을 센다.
  function tick(hz = 1250, len = 0.045, buzz = pulse([1]), loud = 0.16) {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.frequency.value = hz; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.01);
    } catch { /* 소리가 막혀도 글자로 읽힌다 */ }
    navigator.vibrate?.(buzz);
  }
  const bump = (dots) => tick(1250, 0.045, pulse(dots), 0.08 + 0.05 * Math.max(...dots)); // 점이 많은 줄은 더 길게 울리고 더 크게 들린다
  function say(word) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(word); u.lang = 'ko-KR'; speechSynthesis.speak(u);
  }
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
    result.append(atHome(), redo, proof, fold('가게에서 구별하는 방법', swap, help, card), stamp, again); result.hidden = false; result.focus({ preventScroll: true }); result.scrollIntoView({ block: 'nearest' });
  }

  function start() {
    target = by[S.targets[round % S.targets.length]];
    fridge.classList.remove('lit'); result.hidden = true; fridge.querySelector('.sum')?.remove(); $('[data-sum]', ask)?.setAttribute('aria-expanded', 'false');
    const items = [...shelf.children];
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    items.forEach((li, i) => { li.classList.remove('picked'); $('.dots', li).innerHTML = lidDots(dotsOf(by[li.dataset.id])); $('.read', li).textContent = '\u00a0'; $('.lid', li).disabled = false;
      $('.lid', li).setAttribute('aria-label', `${i + 1}번 캔 점자 읽기`); $('.take', li).setAttribute('aria-label', `${i + 1}번 캔 꺼내기`); shelf.append(li); });
    if (!round && !named) return; // 안내 글은 첫 HTML 그대로 두고, 캔 순서만 섞는다
    const n = el('a', `${target.total}번`), note = el('small'); n.href = target.url; n.dataset.sum = target.id; n.dataset.k = 't'; n.setAttribute('aria-label', `${target.label} ${target.total}번. 더한 이름과 GenRank 링크 펼치기`); const from = el('a', 'GenRank'); from.href = S.cans.find((c) => c.id === target.id).cat; note.append('AI가 ', n, ' 추천한 음료예요. ', from, `, ${S.span}`);
    if (named) ask.replaceChildren('이번에는 네 캔에 다 이름을 찍어 놨어요. 다시 ', el('b', target.label), `${jong(target.label, '을', '를')} 찾아 보세요.`);
    else ask.replaceChildren('캔 위 점자를 문질러 ', el('b', target.label), `${jong(target.label, '을', '를')} 찾아 보세요. `, note);
  }
  // 공유할 수 있으면 공유하고, 아니면 복사한다
  async function send(text, note) {
    const url = `${location.origin}/#blind`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); note.textContent = '결과를 복사했어요.'; } catch { note.textContent = `복사가 안 되네요. 직접 복사해 주세요: ${text}`; }
  }
  function dark() {
    if (fridge.classList.contains('lit')) { named = false; round++; }
    start(); stopReads.forEach((f) => f());
    openDark({ cans: [...shelf.children].map((li) => ({ id: li.dataset.id, label: by[li.dataset.id].label, word: dotsOf(by[li.dataset.id]) })), target, named, josa: jong, wake: () => tick(1250, 0.02, 0, 0.002), pair: (id) => together(by[id], target), tick, bump, say, send,
      lid: (word) => { const s = $('.lid svg', shelf).cloneNode(true); $('.dots', s).innerHTML = lidDots(word); return s.outerHTML; },
      take: (id) => { reveal([...shelf.children].find((li) => li.dataset.id === id)); $('.athome', result)?.scrollIntoView(); } });
  }
  if ('showModal' in HTMLDialogElement.prototype) { $('#blind').hidden = false; $('#blind').addEventListener('click', dark); }
  [...shelf.children].forEach(bind); start(); if (location.hash === '#blind' && !$('#blind').hidden) dark(); shelf.addEventListener('pointerdown', () => shelf.classList.add('felt'), { once: true }); // 한 번 만지면 손가락 안내를 멈춘다
  if (['#proof', '#same', '#each'].includes(location.hash)) { $(location.hash).open = true; $(location.hash).scrollIntoView(); }
  for (const id of ['#proof', '#same', '#each']) document.querySelectorAll(`a[href="${id}"]`).forEach((a) => a.addEventListener('click', () => { $(id).open = true; }));

  // 이름 찍기: 누를 때마다 점자 한 칸
  const NS = 'http://www.w3.org/2000/svg', blank = $('#blank'), dots = $('.dots', blank), count = $('#count'), made = $('#made'), letter = $('#letter');
  let cur, list = [], done = 0;
  const nameOf = (id) => S.names.find((p) => p.id === id);
  function drawBlank() {
    dots.replaceChildren(...list.map((c, i) => {
      const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `rotate(${(i - (list.length - 1) / 2) * Math.min(17, 236 / list.length)} 100 100)`);
      for (let d = 1; d <= 6; d++) { const o = document.createElementNS(NS, 'circle');
        o.setAttribute('cx', d > 3 ? 103.8 : 96.2); o.setAttribute('cy', 23 + ((d - 1) % 3) * 7.6); o.setAttribute('r', i < done ? (c.includes(d) ? 3.4 : 0) : 2.2);
        o.setAttribute('class', i < done ? (c.includes(d) ? 'up' : 'none') : 'wait'); g.append(o); }
      return g;
    }));
  }
  function choose(p) {
    cur = p; list = cells(p.name); done = 0; made.hidden = true; blank.disabled = false; $('#all').hidden = false; $('#copied').textContent = '';
    document.querySelectorAll('#names button').forEach((b) => b.setAttribute('aria-pressed', String(S.names[b.dataset.i] === p)));
    count.textContent = `빈 캔을 ${list.length}번 누르면 ‘${p.name}’${jong(p.name, '이', '가')} 찍혀요.`; drawBlank();
  }
  function stamp(aloud, quiet) {
    if (done >= list.length) return;
    done++; if (!quiet) tick(170, 0.11, PUNCH); drawBlank();
    if (done < list.length) { count.textContent = `${done}칸 찍었어요. ${list.length - done}칸 남았어요.`; return; }
    const gap = cur.now && !cur.said ? list.length - cells(cur.now).length : 0;
    count.textContent = `‘${cur.name}’, 점자 ${list.length}칸이에요.${cur.none ? ' 지금 캔에는 점자가 아예 없어요.' : cur.said ? ' 지금 캔에는 일본 점자로 ‘술’이 찍혀 있어요.' : cur.now ? ` 지금 찍힌 ‘${cur.now}’${jong(cur.now, '과', '와')} ${gap === 0 ? '칸 수가 똑같아요.' : `비교하면 ${Math.abs(gap)}칸 ${gap < 0 ? '짧아요.' : '길어요.'}`}` : cur.label ? ' 지금 캔에는 ‘탄산’이나 ‘음료’만 찍혀 있어요.' : ''}${list.length <= 5 ? ' ‘맥주’가 찍히는 5칸 안에 들어가요.' : ''}`;
    letter.textContent = cur.label
      ? `안녕하세요. ${cur.label} 캔 윗면에 점자가 ${cur.said ? `일본어 ‘술(${cur.now})’이라` : cur.none ? '없어서' : cur.now ? `‘${cur.now}’${jong(cur.now, '이라', '라')}` : '‘탄산’이나 ‘음료’뿐이라'} 다른 음료랑 구별이 안 돼요. ‘${cur.name}’${jong(cur.name, '은', '는')} 점자 ${list.length}칸${list.length > 5 ? '입니다. 자리가 모자라면 줄인 이름도 좋습니다.' : '이면 됩니다.'} 캔에 이름을 넣어 주실 수 있을까요?`
      : `안녕하세요. ‘${cur.name}’${jong(cur.name, '은', '는')} 점자 ${list.length}칸${list.length > 5 ? '입니다. 자리가 모자라면 줄인 이름도 좋습니다.' : '이면 됩니다.'} 캔 윗면에 제품 이름을 점자로 넣어 주실 수 있을까요?`;
    keep(cur.name); if (cur.answers) count.append(' ', el('a', '숫자가 얼마나 늘었는지 보기', 'next')), count.lastChild.href = '#end'; made.hidden = false; blank.disabled = true; $('#all').hidden = true; if (aloud) say(cur.name); else count.focus({ preventScroll: true });
  }
  // 찍은 이름은 이 기기에만 남긴다. 저장값이 깨졌거나 저장이 막혀 있으면 빈 목록으로 시작한다.
  const KEY = 'eumryo:made', okName = (n) => typeof n === 'string' && /^[가-힣]{1,6}$/.test(n);
  let kept = []; try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) kept = v.filter(okName).slice(0, 12); } catch { /* 빈 목록 */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); $('#unkept').hidden = true; } catch { $('#unkept').hidden = false; } };
  // 결론 막대: 내가 찍은 이름의 AI 추천 횟수를 지금 비율에 더한다
  function grow() {
    const mine = S.names.filter((p) => kept.includes(p.name)), other = kept.filter((n) => !S.names.some((p) => p.name === n)), sum = mine.reduce((n, p) => n + p.answers, 0), pct = (n) => Math.round((n / S.all) * 100), now = pct(S.now), v = pct(S.now + sum);
    $('#mine i').style.width = `${v}%`; $('#mine b').textContent = `${v}%`;
    $('#gain').textContent = mine.length ? `${mine.map((p) => `‘${p.name}’`).join(', ')}${jong(mine.at(-1).name, '을', '를')} 찍어 줬네요. 진짜 캔에도 이렇게 찍힌다면, AI가 추천한 캔 중에 ${sum}번은 이름을 읽을 수 있어요. ${now}%에서 ${v}%로 늘어요.${mine.some((p) => p.n > 5) ? ' 5칸이 넘는 이름까지 넣어 본 숫자예요.' : ''} (${S.span} 기준)` : '위에서 이름을 찍으면 가운데 막대가 길어져요.';
    if (other.length) $('#gain').append(` ${other.map((n) => `‘${n}’`).join(', ')}${jong(other.at(-1), '은', '는')} 막대에 안 넣었어요. 막대는 지금 이름이 없는 캔에, 위에 있는 이름을 찍을 때만 길어져요.`);
  }
  function drawKept() {
    grow();
    $('#kept').hidden = !kept.length;
    $('#keptlist').replaceChildren(...kept.map((n) => { const li = el('li'), b = el('button', n); b.type = 'button'; b.append(el('small', `${cells(n).length}칸`)); b.addEventListener('click', () => choose(S.names.find((p) => p.name === n) ?? { name: n })); li.append(b); return li; }));
  }
  function keep(n) { kept = [n, ...kept.filter((x) => x !== n)].slice(0, 12); store(); drawKept(); }
  $('#forget').addEventListener('click', () => { kept = []; store(); drawKept(); });
  drawKept();
  const days = Math.floor((Date.now() - Date.parse(S.week)) / 864e5); if (days > 8 && $('#nextweek')) $('#nextweek').hidden = true; // 예정일이 지나면 예정 문구를 지운다
  if (days > 13) { $('#old').hidden = false; $('#old').textContent = `${S.week} 자료예요. ${days}일이 지나서 지금 AI 추천이랑 다를 수 있어요.`; }
  blank.addEventListener('click', (e) => stamp(e.detail > 0)); // 키보드와 화면낭독기에서는 음성이 겹치지 않게 한다
  $('#all').addEventListener('click', (e) => { while (done < list.length) stamp(e.detail > 0, done < list.length - 1); count.focus({ preventScroll: true }); });
  $('#names').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(S.names[b.dataset.i]); });
  $('#own').addEventListener('submit', (e) => {
    e.preventDefault(); const name = $('#ownname').value.replace(/\s/g, '');
    if (!/^[가-힣]{1,6}$/.test(name)) { count.textContent = '한글로 1자에서 6자까지 넣어 주세요.'; return; }
    choose(S.names.find((p) => p.name === name || p.label.replace(/\s/g, '') === name) ?? { name });
  });
  async function copy(text, ok) {
    try { await navigator.clipboard.writeText(text); $('#copied').textContent = ok; } catch { $('#copied').textContent = `복사가 안 되네요. 직접 복사해 주세요: ${text}`; }
  }
  $('#copy').addEventListener('click', () => copy(letter.textContent, '글을 복사했어요.'));
  $('#share').addEventListener('click', async () => {
    const url = `${location.origin}/?name=${encodeURIComponent(cur.name)}#press`, text = `‘${cur.name}’${jong(cur.name, '은', '는')} 점자 ${list.length}칸이에요. 캔에 직접 찍어 보세요.`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copy(`${text} ${url}`, '주소를 복사했어요.');
  });
  const from = new URLSearchParams(location.search).get('name') ?? '';
  choose(S.names.find((p) => p.name === from) ?? (/^[가-힣]{1,6}$/.test(from) ? { name: from } : S.names[0]));

  // 같은 AI 답을 이름으로, 또 손끝에 읽히는 말로 보여 준다. 질문을 바꾸면 그 질문의 답으로 다시 읽는다.
  const byhand = $('#byhand'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let q = S.qs[0], turning = [];
  function flip(on) {
    turning.forEach(clearTimeout); turning = [];
    byhand.setAttribute('aria-pressed', String(on)); byhand.textContent = on ? 'AI가 추천한 이름으로 보기' : '손끝으로 읽기';
    [...$('#turn').children].forEach((li, i) => { if (!on || calm) li.classList.toggle('read-by-hand', on); else turning.push(setTimeout(() => { li.classList.add('read-by-hand'); tick(); }, i * 130)); });
    $('#turnsay').textContent = on ? `손끝으로 읽으면 ${q.items.map((x) => x.hand).join(', ')}` : '';
  }
  function drawTurn() {
    $('#turn').replaceChildren(...q.items.map((x) => { const li = el('li', '', x.name ? 'named' : ''), a = el('span', x.label, 'ai'); li.append(a, ' ', el('span', x.hand, 'hand')); li.insertAdjacentHTML('beforeend', x.dots); return li; }));
    $('#verdict').textContent = q.verdict; $('#qsrc').href = q.url; $('#asked').textContent = `AI ${q.asked}곳의 답을 모은 거예요.`; $('#turnsent').textContent = '';
  }
  byhand.addEventListener('click', () => flip(byhand.getAttribute('aria-pressed') !== 'true'));
  $('#q').addEventListener('change', (e) => { const on = byhand.getAttribute('aria-pressed') === 'true'; q = S.qs[e.target.value]; drawTurn(); flip(on); });
  $('#q').value = '0'; // 뒤로 왔을 때 브라우저가 남겨 둔 선택과 화면이 어긋나지 않게 한다
  $('#sendturn').addEventListener('click', async () => {
    const text = `“${q.text}”\nAI가 추천한 이름: ${q.items.map((x) => x.label).join(', ')}\n손끝으로 읽으면: ${q.items.map((x) => x.hand).join(' / ')}\n(GenRank ${S.week} 측정 주)`, url = `${location.origin}/q/${q.slug}/`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(`${text}\n${url}`); $('#turnsent').textContent = '결과를 복사했어요.'; } catch { $('#turnsent').textContent = `복사가 안 되네요. 직접 복사해 주세요: ${text}`; }
  });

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
  function atHome() { // 꺼내 본 결과 바로 아래에서 집에 있는 캔으로 잇는다
    const box = el('div', '', 'athome'), row = el('div', '', 'names'), same = S.cans.filter((c) => c.read === target.word), list = [...same, ...S.cans.filter((c) => c.read !== target.word)].slice(0, 6), line = el('p', '', 'mineline'), hint = el('p'), more = el('button', '다른 캔도 담기', 'plain');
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
})();
