// 산 캔들 가운데 점자가 같은 것을 찾아 고무줄 수로 가른다. 화면과 검사가 같이 쓴다.
// read: 뚜껑에서 읽히는 말. 점자가 없으면 '', 아직 모르면 null
export function marks(cans) {
  const groups = new Map(), todo = cans.filter((c) => c.read === null);
  for (const c of cans) if (c.read !== null) groups.set(c.read, [...(groups.get(c.read) ?? []), c]);
  const rows = [];
  // 많이 겹치는 묶음부터. 묶음 안에서는 고른 순서대로 0개, 1개, 2개를 감는다.
  for (const [read, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) list.forEach((c, i) => rows.push({ ...c, read, bands: i, twins: list.length - 1 }));
  return { rows, todo, bands: rows.reduce((n, r) => n + r.bands, 0), mixed: rows.filter((r) => r.twins).length };
}
export const memo = ({ rows, todo }) => [
  ...rows.map((r) => `${r.label}: ${r.bands ? `고무줄 ${r.bands}개` : '그대로'} (점자 ${r.read ? `‘${r.read}’` : '없음'})`),
  ...todo.map((c) => `${c.label}: 뚜껑 점자 확인 필요`)].join('\n');
// 지난번에 담을 때와 점자 자료가 달라진 캔
export const changed = (saved, now) => saved.filter((s) => now[s.id] && s.feel && now[s.id].feel !== s.feel).map((s) => ({ ...now[s.id], before: s.feel }));
