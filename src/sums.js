// 제품 횟수는 여러 맛을 더한 수다. 누르면 그 자리에서 더한 이름마다 횟수와 GenRank 링크를 펼친다.
// 자바스크립트가 없으면 링크 그대로 GenRank의 대표 페이지로 간다.
import { fetchJson } from './states.js';
const el = (t, text, c) => { const n = document.createElement(t); if (text) n.textContent = text; if (c) n.className = c; return n; };
const link = (s, text) => { const a = el('a', text); a.href = `https://www.genrank.com/ko-kr/e/${encodeURIComponent(s)}`; return a; };
let cache; const load = () => (cache ??= fetchJson('/data/sums.json').catch((e) => { cache = undefined; throw e; }));
const rows = (list) => { const ul = el('ul'); ul.append(...list.map(([s, name, n]) => { const li = el('li'); li.append(link(s, name), ` ${n}번`); return li; })); return ul; };

export function fill(box, d, id, k) {
  const p = d.products[id], list = p[k];
  box.append(el('p', `${p.label} ${p.n[k]}번에 들어간 이름 ${list.length}개`, 'sumhead'), el('p', `${k === 't' ? `${d.from}~${d.week}, ${d.weeks}개 측정 주를 더한 횟수예요.` : `${d.week} 측정 주예요.`}${list.reduce((a, x) => a + x[2], 0) > p.n[k] ? ` 한 답에 여러 개가 나오면 ${p.n[k]}번에는 한 번만 넣었어요.` : ''} 이름을 누르면 GenRank로 가요.`), rows(list.slice(0, 5)));
  if (list.length > 5) { const more = el('details'); more.append(el('summary', `나머지 ${list.length - 5}개도 보기`), rows(list.slice(5))); box.append(more); }
}

document.addEventListener('click', async (e) => {
  const a = e.target.closest?.('a[data-sum]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  e.preventDefault();
  if (a.sum?.isConnected) { a.sum.remove(); a.setAttribute('aria-expanded', 'false'); return; }
  const td = a.closest('td'), at = td?.closest('tr') ?? a.closest('.photos') ?? a.closest('li, p'), box = el('div', '', 'sum'); let out = box;
  const shut = () => { out.remove(); a.setAttribute('aria-expanded', 'false'); a.focus({ preventScroll: true }); };
  if (td) { out = el('tr', '', 'sumrow'); const cell = el('td'); cell.colSpan = at.cells.length; cell.append(box); out.append(cell); at.after(out); } else if (at.tagName === 'LI') at.append(box); else at.after(box);
  a.sum = out; a.setAttribute('aria-expanded', 'true'); box.tabIndex = -1; const wait = el('p', '불러오고 있어요.'), close = el('button', '접기', 'plain'); close.type = 'button'; close.addEventListener('click', shut); box.append(wait, close);
  const slow = setTimeout(() => { wait.textContent = '평소보다 오래 걸리고 있어요. 조금만 기다려 주세요.'; }, 2500);
  try { const d = await load(); box.replaceChildren(); fill(box, d, a.dataset.sum, a.dataset.k); }
  catch { const p = el('p', '목록을 못 불러왔어요. '), g = el('a', 'GenRank에서 보기'); g.href = a.href; p.append(g); box.replaceChildren(p); }
  clearTimeout(slow); box.append(close); if (out.isConnected) box.focus({ preventScroll: true });
});
