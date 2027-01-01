// 손끝에 닿는 느낌. 휴대폰 웹에서는 진동의 세기를 정할 수 없어 길이로 나타낸다. 한 줄에 점이 많을수록 길고 묵직하다.
import { cells } from './braille.js';

const MS = [0, 30, 48, 72]; // 한 줄에 점이 1, 2, 3개일 때. 0.018초로 시작했다가 갤럭시에서 약하게 느껴져 늘렸다
// 점자 한 칸은 세로 두 줄이다. 점이 있는 줄마다 점의 개수를 차례로 돌려준다.
export const dotsIn = (cell) => [0, 1].map((k) => [...cell].filter((d) => (d > 3) === !!k).length).filter(Boolean);
export const bumps = (word) => cells(word).flatMap(dotsIn);
// 빨리 문질러 여러 줄을 한꺼번에 지나도 하나로 뭉치지 않게 사이를 띄운다.
export const pulse = (dots) => dots.flatMap((n, i) => (i ? [30, MS[n]] : [MS[n]]));
export const EDGE = [22, 45, 22]; // 다른 캔으로 넘어갈 때. 캔 테두리 두 줄
export const PUNCH = [90]; // 캔에 점자를 찍거나 캔을 꺼낼 때
