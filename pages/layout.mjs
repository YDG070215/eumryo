// 모든 페이지가 같이 쓰는 틀: 페이지마다 다른 제목, 설명(meta description), 공유 그림(og:image)과 GenRank로 가는 링크.
import { existsSync } from 'node:fs';
import { lidDots } from '../src/braille.js';
import { KIND, brandUrl, feel, groupOf } from './count.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const HOST = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE = (process.env.SITE_URL ?? (HOST ? `https://${HOST}` : 'http://localhost:4173')).replace(/\/$/, '');

// 제품과 질문마다 og.cjs로 만든 공유 그림. 새로 생긴 질문은 그림이 생길 때까지 종류별 그림을 쓴다.
const ogOf = (path) => { const name = (x) => `og${x.replace(/\/$/, '').replaceAll('/', '-')}.png`, own = name(path); if (path === '/') return 'og.png';
  return [own, path.startsWith('/q/') && name(`/c/${groupOf(path)}/`)].find((f) => f && existsSync(new URL(`../static/${f}`, import.meta.url))) ?? 'og.png'; };
export const page = ({ title, desc, path, body, script = '' }) => `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:locale" content="ko_KR"><meta property="og:image" content="${SITE}/${ogOf(path)}"><meta property="og:image:alt" content="${esc(title)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="color-scheme" content="only light"><meta name="theme-color" content="#0e1617"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230e1617'/%3E%3Cg fill='%23dfe8e6'%3E%3Ccircle cx='11' cy='16' r='3'/%3E%3Ccircle cx='21' cy='8' r='3'/%3E%3Ccircle cx='21' cy='24' r='3'/%3E%3C/g%3E%3C/svg%3E">
<link rel="stylesheet" href="/style.css"></head><body>${body}${script}</body></html>`;

// GenRank로 가는 링크: 질문(/q/), 종류(/c/), 브랜드(/e/)
export const Q = (slug) => `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
export const GC = { soda: 'softdrinks', energy: 'energy-drinks', beer: 'beer', water: 'water', noodle: 'instant' }, cat = (g, t) => `<a href="https://www.genrank.com/ko-kr/c/products-food-${GC[g]}">${t}</a>`; // GenRank의 종류 페이지
// 제품 횟수를 누르면 더한 이름과 GenRank 링크가 펼쳐진다(src/sums.js). 이름이 하나뿐이면 바로 GenRank의 그 페이지로 간다. 질문별, 주별 내역은 제품 이름을 눌러 여는 /p/ 페이지에 있다.
export const brand = (p, t, k = 'w') => { const list = Object.keys((k === 't' ? p.items : p.itemsNow) ?? {}), many = list.length > 1; return `<a href="${list.length === 1 ? brandUrl({ genrank: list[0] }) : brandUrl(p)}"${many ? ` data-sum="${p.id}" data-k="${k}" aria-expanded="false"` : ''} aria-label="${t === esc(p.label) ? t : `${esc(p.label)} ${t}`}. ${many ? '들어간 이름과 GenRank 링크 펼치기' : 'GenRank에서 보기'}">${t}</a>`; }, sumLink = (p) => brand(p, `${p.total}번`, 't');
export const SUMS = '<script type="module" src="/sums.js"></script>';
export const md = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`, short = (w) => `${md(w.span.from)}~${md(w.week)}`;
export const foot = (w) => `<footer><p>출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>, ${w.week} 측정 주, 질문 ${w.questions.length}개의 AI 답변 ${w.answers}편. 점자는 직접 찍은 사진이랑 기사를 보고 옮긴 거라, 지금 파는 제품과 다를 수 있어요.</p></footer>`;
export const ref = (s, text) => s.url ? `<a href="${esc(s.url)}">${esc(text)}</a>` : esc(text);
// src: 점자 근거 링크까지 달지. 첫 화면 표에서는 줄이고, 종류별 페이지와 제품 페이지에 둔다.
export const row = (p, w, src = true) => {
  return `<tr><th scope="row"><a href="/p/${p.id}/">${esc(p.label)}</a><small>${KIND[p.kind]}</small></th>
<td class="n">${p.answers ? `${brand(p, `${p.answers}번`)}` : '0번'}<small>${p.total ? `${w.span.weeks}주 ${sumLink(p)}` : ''}</small></td>
<td class="${p.level === 'unverified' ? 'dim' : p.name ? 'yes' : 'no'}">${esc(feel(p))}${p.src ? `<small>${src ? ref(p.src, p.src.asof) : esc(p.src.asof)}${p.recent ? ', 최근 사진으로도 확인' : ''}</small>` : ''}</td></tr>`;
};

export function lid(word) {
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle class="rim" cx="100" cy="100" r="97"/><circle class="well" cx="100" cy="100" r="86"/>
<g transform="translate(12 27) scale(.88)"><path class="panel" d="M64 76c0-17 15-27 36-27s36 10 36 27c0 17 10 26 10 46 0 27-20 46-46 46s-46-19-46-46c0-20 10-29 10-46z"/><ellipse class="mouth" cx="100" cy="135" rx="31" ry="25"/>
<rect class="tab" x="79" y="55" width="42" height="66" rx="20"/><ellipse class="hole" cx="100" cy="75" rx="12" ry="11"/><circle class="rivet" cx="100" cy="106" r="7"/></g><g class="dots">${lidDots(word)}</g></svg>`;
}

// 공유 그림에 쓰는 컵라면과 페트병. 점자는 확인한 제품만 그린다.
export function pack(kind, word) {
  const dots = word ? `<g class="dots" transform="translate(${kind === 'cup' ? '20 58) scale(.8' : '45 74) scale(.55'})">${lidDots(word, true)}</g>` : '';
  return kind === 'cup' ? `<svg viewBox="0 0 200 200" aria-hidden="true"><path class="well" d="M30 62h140l-18 118q-2 10-12 10H60q-10 0-12-10z"/><rect class="rim" x="22" y="42" width="156" height="22" rx="8"/>${dots}</svg>`
    : `<svg viewBox="0 0 200 200" aria-hidden="true"><path class="well" d="M84 34h32v18q24 12 24 40v88q0 14-14 14H74q-14 0-14-14V92q0-28 24-40z"/><rect class="rim" x="80" y="8" width="40" height="24" rx="5"/><rect class="panel" x="60" y="120" width="80" height="38"/>${dots}</svg>`;
}
