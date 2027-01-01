import { cells } from './braille.js';
(() => {
  const $ = (s, r = document) => r.querySelector(s), S = JSON.parse($('#state').textContent);
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const jong = (w, a, b) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : b);
  const by = Object.fromEntries(S.shelf.map((p) => [p.id, p]));
  const shelf = $('#shelf'), result = $('#result'), fridge = $('#fridge'), ask = $('#ask');
  let target = by[S.targets[0]], audio, round = 0;

  // 점 하나가 짧은 '톡' 소리. 진동이 없는 아이폰에서도 손끝 대신 귀로 센다.
  function tick(hz = 1250, len = 0.045) {
    try {
      audio ??= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
      o.frequency.value = hz; g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.01);
    } catch { /* 소리가 막혀도 글자로 읽힌다 */ }
    navigator.vibrate?.(12);
  }
  function say(word) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(word); u.lang = 'ko-KR'; speechSynthesis.speak(u);
  }
  function touch(cell) { if (cell.classList.contains('on')) return; cell.classList.add('on'); tick(); }
  function finish(li, aloud) { $('.read', li).textContent = `‘${by[li.dataset.id].word}’`; if (aloud) say(by[li.dataset.id].word); }

  function bind(li) {
    const lid = $('.lid', li), cells = [...li.querySelectorAll('[data-cell]')];
    let down = false, dragged = false, timer;
    const clear = () => { clearInterval(timer); cells.forEach((c) => c.classList.remove('on')); };
    const at = (x) => cells.forEach((c) => { const b = c.getBoundingClientRect(); if (x >= b.left - 3 && x <= b.right + 3) touch(c); });
    lid.addEventListener('pointerdown', (e) => { down = true; dragged = false; clear(); lid.dataset.x = e.clientX; if (e.pointerType === 'mouse') lid.setPointerCapture(e.pointerId); });
    lid.addEventListener('pointermove', (e) => { if (!down) return; if (Math.abs(e.clientX - lid.dataset.x) > 8) dragged = true; if (dragged) at(e.clientX); });
    const up = () => { if (down && dragged && cells.filter((c) => c.classList.contains('on')).length >= 3) finish(li, true); down = false; };
    lid.addEventListener('pointerup', up); lid.addEventListener('pointercancel', () => { down = false; });
    lid.addEventListener('click', (e) => { // 누르기와 키보드. 화면낭독기는 aria-live로 읽으므로 음성은 겹치지 않게 뺀다.
      if (dragged) { dragged = false; return; }
      clear(); let i = 0; timer = setInterval(() => { touch(cells[i++]); if (i === cells.length) { clearInterval(timer); finish(li, e.detail > 0); } }, 170);
    });
    $('.take', li).addEventListener('click', () => { clear(); reveal(li); });
  }

  function reveal(li) {
    const got = by[li.dataset.id], same = S.shelf.filter((p) => p.word === target.word);
    fridge.classList.add('lit'); li.classList.add('picked');
    shelf.querySelectorAll('li').forEach((x) => { const p = by[x.dataset.id]; $('.read', x).textContent = p.label; $('.lid', x).disabled = true; });
    result.replaceChildren();
    result.append(el('h2', got === target ? `${target.label}${jong(target.label, '이', '가')} 맞습니다. 운이 좋았습니다.` : `꺼낸 것은 ${got.label}입니다.`));
    result.append(el('p', got !== target && got.word !== target.word
      ? `${got.label}에는 ‘${got.word}’, ${target.label}에는 ‘${target.word}’${jong(target.word, '이라고', '라고')} 찍혀 있습니다. 그래도 ‘${target.word}’ 캔은 이 선반에만 ${same.length}개입니다.`
      : `${same.map((p) => p.label).join(', ')}에는 모두 ‘${target.word}’${jong(target.word, '이라고만', '라고만')} 찍혀 있습니다. 점자로는 가를 수 없습니다.`));
    const stamp = el('a', `이 캔에 ‘${nameOf(target.id).name}’ 찍어 주기`, 'main'); stamp.href = '#press'; stamp.addEventListener('click', () => choose(nameOf(target.id)));
    if (target.quote) { // AI가 이 음료를 두고 실제로 한 말
      const q = el('blockquote'), c = el('cite', `${target.quote.by}, `), a = el('a', 'GenRank 원문'); a.href = target.quote.url; c.append(a); q.append(el('p', target.quote.text), c); result.append(q);
    }
    const alt = target.swap, swap = alt ? el('a', alt.id === target.id ? `${alt.label}는 500mL 페트병에 이름이 찍혀 있습니다` : `AI가 같은 질문에서 ${alt.n}번 권한 ${alt.label}${jong(alt.label, '은', '는')} ${alt.pet ? '500mL 페트병에 ' : ''}이름이 찍혀 있습니다`, 'plain') : el('p', `AI가 ${target.label}${jong(target.label, '과', '와')} 함께 권한 것 중에는 이름이 찍힌 제품이 없었습니다.`);
    if (alt) swap.href = `/p/${alt.id}/`;
    const help = el('button', '직원에게 보여 줄 문장', 'plain'), again = el('button', '다른 음료 찾기', 'plain'); help.type = again.type = 'button';
    const card = el('p', `${target.label} 캔을 찾고 있어요. 점자로는 구별이 안 돼서요. 하나만 집어 주시겠어요?`, 'card'); card.hidden = true;
    help.addEventListener('click', () => { card.hidden = !card.hidden; help.setAttribute('aria-expanded', String(!card.hidden)); if (!card.hidden) card.scrollIntoView({ block: 'nearest' }); });
    again.addEventListener('click', () => { round++; start(); ask.scrollIntoView({ block: 'center' }); });
    result.append(stamp, swap, help, again, card); result.hidden = false; result.focus({ preventScroll: true }); result.scrollIntoView({ block: 'nearest' });
  }

  function start() {
    target = by[S.targets[round % S.targets.length]];
    fridge.classList.remove('lit'); result.hidden = true;
    const items = [...shelf.children];
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    items.forEach((li, i) => { li.classList.remove('picked'); $('.read', li).textContent = '\u00a0'; $('.lid', li).disabled = false;
      $('.lid', li).setAttribute('aria-label', `${i + 1}번 캔 점자 읽기`); $('.take', li).setAttribute('aria-label', `${i + 1}번 캔 꺼내기`); shelf.append(li); });
    if (round) ask.replaceChildren(`${S.weeks}주 동안 AI가 ${target.total}번 권한 `, el('b', target.label), `${jong(target.label, '을', '를')} 찾아 주세요. 캔 위 점자를 문지르면 적힌 말을 읽어 드립니다.`);
  }
  [...shelf.children].forEach(bind); start();
  document.querySelectorAll('a[href="#proof"]').forEach((a) => a.addEventListener('click', () => { $('#proof').open = true; }));

  // 이름 찍기: 누를 때마다 점자 한 칸
  const NS = 'http://www.w3.org/2000/svg', blank = $('#blank'), dots = $('.dots', blank), count = $('#count'), made = $('#made'), letter = $('#letter');
  let cur, list = [], done = 0;
  const nameOf = (id) => S.names.find((p) => p.id === id);
  function drawBlank() {
    dots.replaceChildren(...list.map((c, i) => {
      const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `rotate(${(i - (list.length - 1) / 2) * 17} 100 100)`);
      for (let d = 1; d <= 6; d++) { const o = document.createElementNS(NS, 'circle');
        o.setAttribute('cx', d > 3 ? 103.8 : 96.2); o.setAttribute('cy', 23 + ((d - 1) % 3) * 7.6); o.setAttribute('r', c.includes(d) && i < done ? 2.9 : 1);
        o.setAttribute('class', i < done ? (c.includes(d) ? 'up' : 'none') : 'wait'); g.append(o); }
      return g;
    }));
  }
  function choose(p) {
    cur = p; list = cells(p.name); done = 0; made.hidden = true; blank.disabled = false; $('#all').hidden = false; $('#copied').textContent = '';
    document.querySelectorAll('#names button').forEach((b) => b.setAttribute('aria-pressed', String(S.names[b.dataset.i] === p)));
    count.textContent = `빈 캔을 ${list.length}번 누르면 ‘${p.name}’${jong(p.name, '이', '가')} 찍힙니다.`; drawBlank();
  }
  function stamp() {
    if (done >= list.length) return;
    done++; tick(170, 0.11); drawBlank();
    if (done < list.length) { count.textContent = `${done}칸 찍음, ${list.length - done}칸 남음`; return; }
    const now = cells(cur.now ?? '탄산').length, gap = list.length - now;
    count.textContent = `‘${cur.name}’ ${list.length}칸. ${cur.none ? '지금은 점자가 없습니다' : `지금 찍힌 ‘${cur.now ?? '탄산'}’보다 ${gap === 0 ? '길지 않습니다. 칸 수가 같습니다' : `${Math.abs(gap)}칸 ${gap < 0 ? '짧습니다' : '깁니다'}`}`}.${list.length <= 5 ? ' ‘맥주’가 찍히는 5칸 안에 들어갑니다.' : ''}`;
    letter.textContent = cur.label
      ? `안녕하세요. ${cur.label} 캔 윗면에 점자가 ${cur.said ? '일본어 ‘술(おさけ)’이라' : cur.none ? '없어서' : cur.now ? `‘${cur.now}’${jong(cur.now, '이라', '라')}` : '‘탄산’이나 ‘음료’라'} 다른 음료와 구별할 수 없습니다. ‘${cur.name}’${jong(cur.name, '은', '는')} 점자 ${list.length}칸입니다. 이름을 넣어 주실 수 있을까요?`
      : `안녕하세요. ‘${cur.name}’${jong(cur.name, '은', '는')} 점자 ${list.length}칸이면 적을 수 있습니다. 캔 윗면에 제품 이름을 점자로 넣어 주실 수 있을까요?`;
    keep(cur.name); if (cur.answers) count.append(' ', el('a', '결론이 어떻게 바뀌는지 보기', 'next')), count.lastChild.href = '#end'; made.hidden = false; blank.disabled = true; $('#all').hidden = true; say(cur.name);
  }
  // 찍은 이름은 이 기기에만 남긴다. 저장값이 깨졌거나 저장이 막혀 있으면 빈 목록으로 시작한다.
  const KEY = 'eumryo:made', okName = (n) => typeof n === 'string' && /^[가-힣]{1,6}$/.test(n);
  let kept = []; try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) kept = v.filter(okName).slice(0, 12); } catch { /* 빈 목록 */ }
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* 이번 방문에만 보인다 */ } };
  // 결론 막대: 내가 찍은 이름의 AI 추천 횟수를 지금 비율에 더한다
  function grow() {
    const mine = S.names.filter((p) => kept.includes(p.name)), sum = mine.reduce((n, p) => n + p.answers, 0), pct = (n) => Math.round((n / S.all) * 100), now = pct(S.now), v = pct(S.now + sum);
    $('#mine i').style.width = `${v}%`; $('#mine b').textContent = `${v}%`;
    $('#gain').textContent = mine.length ? `내가 찍은 ${mine.map((p) => `‘${p.name}’`).join(', ')}${jong(mine.at(-1).name, '으로', '로')} AI 추천 ${sum}번의 이름이 읽힙니다. ${now}%에서 ${v}%로 늘었습니다.` : '위에서 이름을 찍으면 가운데 막대가 자랍니다.';
  }
  function drawKept() {
    grow();
    $('#kept').hidden = !kept.length;
    $('#keptlist').replaceChildren(...kept.map((n) => { const li = el('li'), b = el('button', n); b.type = 'button'; b.append(el('small', `${cells(n).length}칸`)); b.addEventListener('click', () => choose(S.names.find((p) => p.name === n) ?? { name: n })); li.append(b); return li; }));
  }
  function keep(n) { kept = [n, ...kept.filter((x) => x !== n)].slice(0, 12); store(); drawKept(); }
  $('#forget').addEventListener('click', () => { kept = []; store(); drawKept(); });
  drawKept();
  const days = Math.floor((Date.now() - Date.parse(S.week)) / 864e5);
  if (days > 13) { $('#old').hidden = false; $('#old').textContent = `${S.week} 자료입니다. ${days}일이 지나 지금 AI 추천과 다를 수 있습니다.`; }
  blank.addEventListener('click', stamp);
  $('#all').addEventListener('click', () => { while (done < list.length) stamp(); });
  $('#names').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(S.names[b.dataset.i]); });
  $('#own').addEventListener('submit', (e) => {
    e.preventDefault(); const name = $('#ownname').value.replace(/\s/g, '');
    if (!/^[가-힣]{1,6}$/.test(name)) { count.textContent = '한글로 1자에서 6자까지 넣어 주세요.'; return; }
    choose({ name });
  });
  async function copy(text, ok) {
    try { await navigator.clipboard.writeText(text); $('#copied').textContent = ok; } catch { $('#copied').textContent = `복사가 막혀 있습니다. 직접 복사해 주세요: ${text}`; }
  }
  $('#copy').addEventListener('click', () => copy(letter.textContent, '글을 복사했습니다.'));
  $('#share').addEventListener('click', async () => {
    const url = `${location.origin}/?name=${encodeURIComponent(cur.name)}#press`, text = `‘${cur.name}’${jong(cur.name, '은', '는')} 점자 ${list.length}칸. 캔에 직접 찍어 보세요.`;
    if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copy(`${text} ${url}`, '주소를 복사했습니다.');
  });
  const from = new URLSearchParams(location.search).get('name') ?? '';
  choose(S.names.find((p) => p.name === from) ?? (/^[가-힣]{1,6}$/.test(from) ? { name: from } : S.names[0]));

  // 질문을 바꾸면 그 질문에서 AI가 부른 제품만 다시 센다
  $('#q').addEventListener('change', (e) => {
    const q = S.qs[e.target.value], ul = el('ul', '', 'picks'), a = el('a', 'GenRank에서 이 질문의 답변 보기'), p = el('p'); a.href = q.url; const only = el('a', '이 질문만 보기', 'next'); only.href = `/q/${q.slug}/`; p.append(a, ' ', only);
    for (const x of q.items) { const li = el('li'), l = el('a', x.label); l.href = `/p/${x.id}/`; li.append(l, ' ', el('span', `AI ${x.n}곳`), ' ', el('b', x.feel, x.name === null ? 'dim' : x.name ? 'yes' : 'no')); ul.append(li); }
    $('#picked').replaceChildren(el('p', q.verdict, 'lead'), ul, p);
  });

  const found = $('#found'), input = $('#answer'); let cache;
  async function load() {
    if (cache) return cache;
    const res = await fetch('/data/products.json', { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (cache = await res.json());
  }
  async function search() {
    const text = input.value.trim();
    if (!text) { found.replaceChildren(el('p', '제품 이름이나 AI 답변을 먼저 넣어 주세요.')); return; }
    found.replaceChildren(el('p', '제품을 찾는 중입니다.'));
    const slow = setTimeout(() => found.replaceChildren(el('p', '평소보다 오래 걸립니다. 8초가 지나면 멈추고 알려 드리겠습니다.')), 2500);
    try {
      const { products } = await load(), hits = products.filter((p) => new RegExp(p.match, 'i').test(text));
      if (!hits.length) { found.replaceChildren(el('p', `아는 제품이 없습니다. 지금은 ${products.map((p) => p.label).join(', ')}만 확인할 수 있습니다.`)); return; }
      const ul = el('ul');
      for (const p of hits) { const li = el('li'), a = el('a', p.label); a.href = `/p/${p.id}/`; li.append(a, `: 손끝에는 ${p.feel}. ${p.swap ?? ''}`); ul.append(li); }
      found.replaceChildren(ul);
    } catch (e) {
      const b = el('button', '다시 시도', 'retry'); b.type = 'button'; b.addEventListener('click', search);
      found.replaceChildren(el('p', navigator.onLine === false ? '인터넷이 끊겨 있습니다. 넣은 글은 그대로 있습니다.' : '점자 자료를 불러오지 못했습니다. 넣은 글은 그대로 있습니다.'), b);
    } finally { clearTimeout(slow); }
  }
  $('#form').addEventListener('submit', (e) => { e.preventDefault(); search(); });
})();
