// 여러 구역이 같이 쓰는 것: 첫 HTML에 든 자료(S), 소리와 진동, 공유.
import { pulse } from './feel.js';

export const $ = (s, r = document) => r.querySelector(s), S = JSON.parse($('#state').textContent);
export const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
export const jong = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c < 0 || c > 11171 ? `${a}(${b})` : c % 28 ? a : b; }; // 한글이 아니면 둘 다 적는다
export const NS = 'http://www.w3.org/2000/svg';

let audio;
// 점자 한 칸마다 짧은 '톡' 소리. 진동이 없는 아이폰에서도 손끝 대신 귀로 칸을 센다.
export function tick(hz = 1250, len = 0.045, buzz = pulse([1]), loud = 0.16) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.frequency.value = hz; g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len + 0.01);
  } catch { /* 소리가 막혀도 글자로 읽힌다 */ }
  navigator.vibrate?.(buzz);
}
export const bump = (dots) => tick(1250, 0.045, pulse(dots), 0.08 + 0.05 * Math.max(...dots)); // 점이 많은 줄은 더 길게 울리고 더 크게 들린다
export function say(word) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(word); u.lang = 'ko-KR'; speechSynthesis.speak(u);
}
// 공유할 수 있으면 공유하고, 아니면 복사한다
export async function send(text, url, note) {
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); note.textContent = '결과를 복사했어요.'; } catch { note.textContent = `복사가 안 되네요. 직접 복사해 주세요: ${text}`; }
}
