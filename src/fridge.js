// 산 캔들 가운데 점자가 같은 것을 찾아 고무줄 수로 가른다. 화면과 검사가 같이 쓴다.
// read: 뚜껑에서 읽히는 말. 점자가 없으면 '', 다른 말이면 '?', 아직 모르면 null
// ‘다른 모양’끼리는 서로 같은지 알 수 없으므로 겹친다고 보고 고무줄로 가른다.
const group = (c) => c.read;
// 고무줄 수는 캔을 담을 때 한 번 정하고 바꾸지 않는다. 다른 캔을 빼도 이미 감은 고무줄은 그대로여야 한다.
export function assign(cans) {
  const out = [];
  for (const c of cans) {
    if (c.read === null) { out.push({ ...c, band: null }); continue; }
    const used = [...out, ...cans.slice(out.length + 1)].filter((o) => o.read !== null && group(o) === group(c) && Number.isInteger(o.band)).map((o) => o.band);
    let band = c.band; if (!Number.isInteger(band)) for (band = 0; used.includes(band);) band++;
    out.push({ ...c, band });
  }
  return out;
}
export function marks(cans) {
  const known = cans.filter((c) => c.read !== null), todo = cans.filter((c) => c.read === null);
  const rows = known.map((c) => ({ ...c, twins: known.filter((o) => group(o) === group(c)).length - 1 })).sort((a, b) => b.twins - a.twins || group(a).localeCompare(group(b)) || a.band - b.band);
  return { rows, todo, banded: rows.filter((r) => r.band).length, mixed: rows.filter((r) => r.twins).length, kinds: new Set(rows.filter((r) => r.twins).map(group)).size };
}
// 사람이 뚜껑을 보고 고른 점자(read)를 그대로 적는다. 자료의 설명으로 덮어쓰지 않는다.
export const said = (c) => c.read === '' ? '점자 없음' : c.read === '?' ? '다른 모양의 점자' : c.read === 'おさけ' ? '일본 점자 ‘술’' : c.read === 'さけ' ? '일본 점자 ‘술’ 2칸' : `‘${c.read}’`;
export const why = (c) => (said(c).includes('점자') ? '' : '점자 ') + said(c);
// 붙여 넣은 글을 찾기 좋게 다듬는다. 쉼표, 줄바꿈, 마침표는 | 로 남겨 앞뒤 제품이 섞이지 않게 한다.
export const tidy = (t) => t.replace(/[,;:!?/·•\n]|\.(?=\s|$)/g, '|').replace(/[^\p{L}\p{N}\s|]/gu, ' ').replace(/[\s]*\|[\s|]*/g, ' | ').replace(/\s+/g, ' ').replace(/^[ |]+|[ |]+$/g, '');
// 붙여 넣은 글에서 맥주 이름 바로 앞이나 뒤에 무알코올 표시가 있으면 다른 제품이다. 수집할 때의 not 규칙과 같은 뜻이다.
export const noAlcohol = (before, after) => /(무\s?알\S*|논\s?알\S*|알콜\s?프리|non\s?alc\S*)\s*$/i.test(before) || /^\s*(올\s?)?(제로|zero|0\s0|논\s?알|무\s?알|알콜\s?프리|non\s?alc|프리(?![가-힣]))/i.test(after);
export const memo = ({ rows, todo }) => [
  ...rows.map((r) => `${r.label}: ${r.band ? `고무줄 ${r.band}개` : '고무줄 없음'} (${/점자/.test(said(r)) ? said(r) : `점자 ${said(r)}`})`),
  ...todo.map((c) => `${c.label}: 뚜껑 점자 확인 필요`)].join('\n');
// 지난번에 담을 때와 점자 자료가 달라진 캔
export const changed = (saved, now) => saved.filter((s) => now[s.id] && s.feel && now[s.id].feel !== s.feel).map((s) => ({ ...now[s.id], before: s.feel }));
