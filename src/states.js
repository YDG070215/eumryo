// 자료를 불러올 때의 네 가지 화면: 불러오는 중, 느림, 빈 결과, 오류.
// 주소 뒤에 ?try=slow, ?try=empty, ?try=error를 붙이면 각 화면을 직접 볼 수 있다.
export const TEXT = {
  loading: '불러오는 중입니다.',
  slow: '평소보다 오래 걸립니다. 8초가 지나면 멈추고 알려 드리겠습니다.',
  offline: '인터넷이 끊겨 있습니다.',
  error: '자료를 불러오지 못했습니다.',
};
export const trying = ['slow', 'empty', 'error'].includes(new URLSearchParams(globalThis.location?.search ?? '').get('try'));
let forced = new URLSearchParams(globalThis.location?.search ?? '').get('try');
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };

export async function fetchJson(url) {
  const now = forced; forced = null; // 예시 상태는 한 번만 보여 준다. 다시 시도하면 실제로 불러온다.
  if (now === 'slow') await new Promise((r) => setTimeout(r, 5000));
  if (now === 'error') throw new Error('HTTP 503');
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
// work가 null을 돌려주면 빈 결과로 보고 empty 문구를 보여 준다.
// tell은 느림과 오류처럼 기다리는 사람이 바로 알아야 할 말을 화면낭독기에 전한다.
const turn = new WeakMap(); // 뒤에 시작한 요청이 있으면 먼저 시작한 요청은 화면을 바꾸지 않는다
export const stop = (box) => { turn.set(box, {}); box.replaceChildren(); };
export async function show(box, work, { loading = TEXT.loading, empty, keep = '', tell }) {
  const me = {}; turn.set(box, me); const stale = () => turn.get(box) !== me;
  const say = (kind, text, ...more) => { if (stale()) return; if (kind !== 'loading') tell?.(text); box.dataset.state = kind; box.replaceChildren(el('p', text), ...more); };
  say('loading', loading);
  const slow = setTimeout(() => say('slow', TEXT.slow), 2500);
  try {
    const none = forced === 'empty'; if (none) forced = null;
    const node = none ? null : await work();
    if (stale()) return; if (node) { box.dataset.state = 'ok'; box.replaceChildren(node); } else say('empty', typeof empty === 'function' ? empty() : empty);
  } catch {
    const retry = el('button', '다시 시도', 'retry'); retry.type = 'button';
    retry.addEventListener('click', () => { box.tabIndex = -1; box.focus({ preventScroll: true }); show(box, work, { loading, empty, keep, tell }); });
    say('error', `${navigator.onLine === false ? TEXT.offline : TEXT.error} ${keep}`.trim(), retry);
  } finally { clearTimeout(slow); }
}
