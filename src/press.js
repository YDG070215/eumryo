// 이름 찍기(#press)와 결론 막대(#end). 찍은 이름은 이 기기에만 저장한다.
import { cells } from './braille.js';
import { PUNCH } from './feel.js';
import { $, S, el, jong, NS, tick, say } from './base.js';

// 이름 찍기: 누를 때마다 점자 한 칸
const blank = $('#blank'), dots = $('.dots', blank), count = $('#count'), made = $('#made'), letter = $('#letter');
let cur, list = [], done = 0;
export const nameOf = (id) => S.names.find((p) => p.id === id);
function drawBlank() {
  dots.replaceChildren(...list.map((c, i) => {
    const g = document.createElementNS(NS, 'g'); g.setAttribute('transform', `rotate(${(i - (list.length - 1) / 2) * Math.min(17, 236 / list.length)} 100 100)`);
    for (let d = 1; d <= 6; d++) { const o = document.createElementNS(NS, 'circle');
      o.setAttribute('cx', d > 3 ? 103.8 : 96.2); o.setAttribute('cy', 23 + ((d - 1) % 3) * 7.6); o.setAttribute('r', i < done ? (c.includes(d) ? 3.4 : 0) : 2.2);
      o.setAttribute('class', i < done ? (c.includes(d) ? 'up' : 'none') : 'wait'); g.append(o); }
    return g;
  }));
}
export function choose(p) {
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
