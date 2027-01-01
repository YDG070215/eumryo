// 까만 화면에서 찾기. 네 구역 가운데 어디에 어느 캔이 있는지 보이지 않고, 점자 줄을 지날 때만 소리와 진동이 난다.
import { cells } from './braille.js';
import { EDGE, PUNCH, bumps } from './feel.js';

// 점자 한 칸은 세로 두 줄이다. 점이 있는 줄만 가로 위치(0~1)로 돌려준다. 점이 없는 줄에서는 아무 느낌도 나지 않는다.
export function columns(word) {
  const list = cells(word);
  return list.flatMap((c, i) => [0, 1].filter((k) => [...c].some((d) => (d > 3) === !!k)).map((k) => 0.12 + (0.76 * (i + (k ? 0.68 : 0.32))) / list.length));
}
// 손가락이 a에서 b로 움직이는 사이에 지나간 줄의 번호. 빨리 문질러도 빠뜨리지 않는다.
export const crossed = (cols, a, b) => cols.flatMap((x, i) => (x > Math.min(a, b) && x <= Math.max(a, b) ? [i] : []));

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
const btn = (text, cls, run) => { const b = el('button', text, cls); b.type = 'button'; b.addEventListener('click', run); return b; };

// 불을 켜서 본 자리 그대로면 답을 아니까, 다시 찾을 때는 캔을 섞는다.
const mix = (list) => list.map((p) => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
// cans: [{ id, label, word }] 네 개. take(id)는 꺼낸 캔으로 원래 화면의 결과를 연다.
export function openDark({ cans, target, named, josa, lid, tick, bump, say, take, send, pair, wake }) {
  const box = el('dialog', '', 'dark'), close = () => box.close();
  box.setAttribute('aria-labelledby', 'darktitle');
  box.addEventListener('close', () => { globalThis.speechSynthesis?.cancel(); box.remove(); });
  document.body.append(box);

  function intro() {
    const h = el('h2', '까만 화면에서 찾아 보세요'), ol = el('ol'); h.id = 'darktitle';
    const goal = el('p', '찾을 음료: '); goal.append(el('b', target.label));
    for (const t of ['화면을 넷으로 나눠서 캔을 하나씩 놨어요. 옆으로 천천히 문질러 보세요.', '점자를 지나면 톡톡 울려요. 점이 많은 줄은 더 묵직해요. 다른 캔으로 넘어갈 때는 낮은 소리가 나요. 끝까지 읽으면 뭐라고 찍혀 있는지 들려 드려요.', '이거다 싶으면 그 자리를 두 번 두드리세요.']) ol.append(el('li', t));
    box.className = 'dark intro'; box.replaceChildren(h, goal, ol, el('p', navigator.vibrate ? '소리와 진동을 켜 주세요.' : '소리를 켜 주세요. 이 브라우저는 진동이 안 돼서 소리로만 알려 드려요.', 'dim'), btn('시작하기', 'main', () => { wake(); off(); }), btn('그만두기', 'plain', close));
  }

  function off() {
    const field = el('div', '', 'field'), live = el('p', '', 'sr'), t0 = Date.now(), trail = [], heard = new Map(); live.setAttribute('role', 'status');
    let virtual = false, zone = -1, last = null, seen = new Set(), down = null, tap = { zone: -1, at: 0 };
    const cols = cans.map((p) => columns(p.word)), dots = cans.map((p) => bumps(p.word));
    const hear = (i, aloud) => { heard.set(i, cans[i].word); live.textContent = `${i + 1}번 캔, ‘${cans[i].word}’`; if (aloud) say(cans[i].word); };
    const spots = cans.map((p, i) => { const b = el('button'); b.type = 'button'; b.setAttribute('aria-label', `${i + 1}번 캔 점자 읽기. 읽은 뒤 다시 누르면 꺼냅니다`);
      b.addEventListener('click', (e) => { if (e.detail && !virtual) return; virtual = false; if (heard.has(i)) return light(i); cols[i].forEach((_, k) => setTimeout(() => bump([dots[i][k]]), k * 110)); hear(i, false); }); return b; }); // 키보드와 화면낭독기
    const where = (e) => { const r = field.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, cx = Math.min(1, Math.max(0, x * 2 >= 1 ? 1 : 0)), cy = y >= 0.5 ? 1 : 0; return { x, y, zone: cy * 2 + cx, in: x * 2 - cx }; };
    field.append(...spots);
    field.addEventListener('pointerdown', (e) => { virtual = e.width <= 1 && e.height <= 1 && !e.pressure; if (virtual) return; const w = where(e); down = { x: e.clientX, y: e.clientY, at: Date.now(), moved: false }; zone = w.zone; last = w.in; seen = new Set(); trail.push([[w.x, w.y]]); });
    field.addEventListener('pointermove', (e) => {
      if (!down) return;
      const w = where(e); if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) down.moved = true;
      if (trail.at(-1).length < 1500) trail.at(-1).push([w.x, w.y]);
      if (w.zone !== zone) {
        const rest = []; crossed(cols[zone], last, w.zone % 2 === zone % 2 ? w.in : w.zone % 2 ? 1 : 0).forEach((k) => { if (!seen.has(k)) rest.push(k); seen.add(k); }); const late = rest.length ? 100 : 0; if (late) bump((w.zone % 2 < zone % 2 ? rest.reverse() : rest).map((k) => dots[zone][k])); if (seen.size === cols[zone].length) hear(zone, true); // 빨리 넘어가도 앞 캔의 마지막 줄을 빠뜨리지 않는다
        const from = w.zone % 2 === zone % 2 ? w.in : w.zone % 2 ? 0 : 1, hit = crossed(cols[w.zone], from, w.in); if (w.in < from) hit.reverse(); zone = w.zone; last = w.in; seen = new Set(hit); setTimeout(() => tick(170, 0.09, EDGE), late); if (hit.length) setTimeout(() => bump(hit.map((k) => dots[w.zone][k])), 100 + late); return; } // 다른 캔으로 넘어가면 낮은 소리
      const hit = crossed(cols[zone], last, w.in); if (w.in < last) hit.reverse();
      if (hit.length) { hit.forEach((k) => seen.add(k)); bump(hit.map((k) => dots[zone][k])); }
      last = w.in;
      if (seen.size === cols[zone].length) { seen = new Set(); hear(zone, true); }
    });
    const up = (e) => {
      if (!down) return; const d = down, z = where(e).zone; down = null;
      if (e.type !== 'pointerup' || d.moved || Date.now() - d.at > 400) return;
      if (tap.zone === z && Date.now() - tap.at < 600) return light(z);
      tap = { zone: z, at: Date.now() };
    };
    field.addEventListener('pointerup', up); field.addEventListener('pointercancel', up);

    let lit = false;
    function light(i) {
      if (lit) return; lit = true; // 세 번 두드려도 결과는 한 번만 붙는다
      navigator.vibrate?.(PUNCH);
      const got = cans[i], right = got.id === target.id, sec = Math.max(1, Math.round((Date.now() - t0) / 1000)), words = [...heard.values()], want = cans.find((p) => p.id === target.id).word, twins = cans.filter((p) => p.word === want), both = right || named ? null : pair(got.id);
      const sheet = el('div', '', 'sheet'), h = el('h2', right ? `찾던 ${got.label} 맞아요.` : `${target.label}${josa(target.label, '을', '를')} 찾았는데, ${got.label}${josa(got.label, '을', '를')} 꺼냈어요.`); h.id = 'darktitle'; h.tabIndex = -1;
      const story = `캔 ${cans.length}개 중에 ${heard.size}개를 읽었고, ${sec}초 걸렸어요.${words.length ? ` 손끝에 읽힌 말은 ‘${words.join('’, ‘')}’${josa(words.at(-1), '이에요', '예요')}.` : ''}`;
      const count = ['', '한', '두', '세', '네'][twins.length] ?? twins.length, why = twins.length < 2 ? (right ? '' : `${got.label}에는 ‘${got.word}’, ${target.label}에는 ‘${want}’${josa(want, '이', '가')} 찍혀 있어요.`)
        : right ? `그런데 똑같은 ‘${want}’ 캔이 ${['', '하나', '두 개', '세 개'][twins.length - 1]} 더 있었어요. 다음에도 고를 수 있을까요?`
        : got.word === want ? `${twins.map((p) => p.label).join(', ')}. ${count} 캔 모두 ‘${want}’${josa(want, '이라고', '라고')} 찍혀 있어요.` : `${got.label}에는 ‘${got.word}’${josa(got.word, '이', '가')} 찍혀 있어요. ‘${want}’${josa(want, '이', '가')} 찍힌 캔은 ${count} 개나 돼요.`;
      spots.forEach((b, k) => { b.disabled = true; b.removeAttribute('aria-label'); b.innerHTML = lid(cans[k].word); b.dataset.id = cans[k].id; if (k === i) b.className = 'got'; b.append(el('span', cans[k].label)); });
      const r = field.getBoundingClientRect(), NS = 'http://www.w3.org/2000/svg', path = document.createElementNS(NS, 'svg');
      path.setAttribute('viewBox', `0 0 ${r.width} ${r.height}`); path.setAttribute('preserveAspectRatio', 'none'); path.setAttribute('class', 'trail'); path.setAttribute('aria-hidden', 'true'); // 결과가 붙어 구역이 낮아져도 지나간 자리에 맞춘다
      for (const s of trail) if (s.length > 1) { const l = document.createElementNS(NS, 'polyline'); l.setAttribute('points', s.map(([x, y]) => `${(x * r.width).toFixed(1)},${(y * r.height).toFixed(1)}`).join(' ')); path.append(l); }
      field.append(path); corner.remove(); live.textContent = '';
      const sent = el('p'); sent.setAttribute('role', 'status');
      if (why) sheet.append(el('p', why, 'why'));
      if (both) sheet.append(both);
      sheet.prepend(h); sheet.append(el('p', `${trail.some((s) => s.length > 1) ? '노란 선은 손가락이 지나간 길이에요. ' : ''}${story}`, 'small'), btn(named ? '사진이랑 근거 보기' : '우리 집 캔도 구별해 보기', 'main', () => { close(); take(got.id); }), btn('다시 찾기', 'plain', () => { cans = mix(cans); intro(); }),
        btn('결과 보내기', 'plain', () => send(`${named ? '캔에 이름이 찍혔다고 치고, ' : ''}까만 화면에서 점자로 ${target.label}${josa(target.label, '을', '를')} 찾아봤는데 ${right ? '맞혔어요' : `${got.label}${josa(got.label, '이', '가')} 나왔어요`}. ${story}`, sent)), sent);
      box.className = 'dark on'; box.append(sheet); h.focus({ preventScroll: true });
    }
    const corner = btn('그만두기', 'corner', close);
    box.className = 'dark off'; box.setAttribute('aria-label', '까만 화면에서 찾는 중'); box.replaceChildren(field, corner, live); spots[0].focus({ preventScroll: true });
  }
  intro(); box.showModal();
}
