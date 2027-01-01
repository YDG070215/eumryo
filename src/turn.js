// AI가 추천한 이름을 손끝에 읽히는 말로 바꾸는 구역(#questions)
import { $, S, el, tick, send } from './base.js';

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
$('#sendturn').addEventListener('click', () => {
  const text = `“${q.text}”\nAI가 추천한 이름: ${q.items.map((x) => x.label).join(', ')}\n손끝으로 읽으면: ${q.items.map((x) => x.hand).join(' / ')}\n(GenRank ${S.week} 측정 주)`, url = `${location.origin}/q/${q.slug}/`;
  send(text, url, $('#turnsent'));
});
