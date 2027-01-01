// 한글 -> 점자 칸. 제품 이름에 필요한 한국 점자 규정의 자모, 약자(가·사, ㅏ 생략, 억~인, 성류)만 다룬다.
const CHO = ['4', '4', '14', '24', '24', '5', '15', '45', '45', '6', '6', '', '46', '46', '56', '124', '125', '145', '245'];
const DOUBLE = new Set([1, 4, 8, 10, 13]);
const JUNG = ['126', '1235', '345', '345 1235', '234', '1345', '156', '34', '136', '1236', '1236 1235', '13456', '346', '134', '1234', '1234 1235', '134 1235', '146', '246', '2456', '135'];
const JONG = ['', '1', '1 1', '1 3', '25', '25 13', '25 356', '35', '2', '2 1', '2 26', '2 12', '2 3', '2 236', '2 256', '2 356', '26', '12', '12 3', '3', '34', '2356', '13', '23', '235', '236', '256', '356'];
// 중성,종성 -> 약자
const RIME = { '4,1': '1456', '4,4': '23456', '4,8': '2345', '6,4': '16', '6,8': '1256', '6,21': '12456', '8,1': '1346', '8,4': '12356', '8,21': '123456', '13,4': '1245', '13,8': '12346', '18,4': '1356', '18,8': '2346', '20,4': '12345' };
const DROP_A = new Set([2, 3, 4, 6, 7, 8, 12, 13, 15, 16, 17, 18]); // 나 다 따 마 바 빠 자 짜 카 타 파 하

// 일본 맥주 캔에 찍힌 ‘おさけ(술)’ 3칸과 ‘さけ(술)’ 2칸. 일본 점자는 한 글자가 한 칸이다.
const KANA = { お: '24', さ: '156', け: '1246' };
export function cells(word) {
  const s = [...String(word).normalize('NFC')], out = [];
  s.forEach((ch, n) => {
    const c = ch.charCodeAt(0) - 0xac00;
    if (KANA[ch]) out.push(KANA[ch]);
    if (c < 0 || c > 11171) return;
    const cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28, put = (v) => v && out.push(...v.split(' '));
    const next = s[n + 1] ? s[n + 1].charCodeAt(0) - 0xac00 : -1;
    const vowelNext = !jong && next >= 0 && next <= 11171 && Math.floor(next / 588) === 11;
    if (jung === 0 && (cho === 0 || cho === 1 || cho === 9 || cho === 10)) { if (DOUBLE.has(cho)) out.push('6'); out.push(cho < 2 ? '1246' : '123'); put(JONG[jong]); return; }
    if (DOUBLE.has(cho)) out.push('6');
    put(CHO[cho]);
    if (jung === 0 && DROP_A.has(cho) && !vowelNext) { put(JONG[jong]); return; }
    // 성 정 청은 ㅅ ㅈ ㅊ + '영' 약자로 적는다.
    if (jung === 4 && jong === 21 && [9, 10, 12, 13, 14].includes(cho)) { out.push('12456'); return; }
    if (jung === 6 && jong === 21 && [9, 10, 12, 13, 14].includes(cho)) { put(JUNG[6]); put(JONG[21]); return; }
    if (ch === '것' || ch === '껏') { out.splice(-1, 1, '456', '234'); return; }
    // 겹받침은 앞 받침까지 약자로 적고 나머지 받침을 잇는다.
    const parts = JONG[jong].split(' '), base = parts.length === 2 ? JONG.indexOf(parts[0]) : jong;
    const r = RIME[`${jung},${base}`];
    if (r) { put(r); if (base !== jong) put(parts[1]); return; }
    put(JUNG[jung]); put(JONG[jong]);
  });
  return out;
}
export const unicode = (list) => list.map((c) => String.fromCharCode(0x2800 + [...c].reduce((n, d) => n + (1 << (d - 1)), 0))).join('');
// 캔 뚜껑 위 점자 그림. 처음 화면을 만들 때와, 이름이 찍힌 캔으로 바꿔 볼 때 같이 쓴다.
export function lidDots(word, flat = false) {
  const list = cells(word ?? ''), gap = list.length > 4 ? 21 : 24, left = 100 - (gap * (list.length - 1) + 9) / 2; // 테두리 안에서 가운데로
  if (list.length > 5 && !flat) return list.map((c, i) => `<g data-cell="${i}" transform="rotate(${(i - (list.length - 1) / 2) * 16} 100 100)">${[...c].map(Number).map((d) => `<circle cx="${d > 3 ? 104 : 96}" cy="${25 + ((d - 1) % 3) * 8}" r="2.7"/>`).join('')}</g>`).join(''); // 긴 이름은 뚜껑 둘레를 따라 둥글게
  return list.map((c, i) => `<g data-cell="${i}">${[...c].map(Number).map((d) => `<circle cx="${left + i * gap + (d > 3 ? 9 : 0)}" cy="${33 + ((d - 1) % 3) * 9}" r="2.7"/>`).join('')}</g>`).join('');
}
