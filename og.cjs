// 공유 그림 생성: node build.mjs 뒤에 node og.cjs, 그리고 다시 node build.mjs (playwright 필요)
const { chromium } = require('playwright'); const { readFileSync, readdirSync } = require('fs');
(async () => {
  const { lid } = await import('./build.mjs'), read = (f) => readFileSync(`${__dirname}/${f}`, 'utf8');
  const h = read('public/index.html'), css = h.match(/<style>([\s\S]*?)<\/style>/)[1], shelf = h.match(/<ul class="shelf"[\s\S]*?<\/ul>/)[0];
  const words = Object.fromEntries(JSON.parse(read('data/braille.json')).products.map((p) => [p.id, p.word ?? '']));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const shot = async (file, body, more = '') => { await p.setContent(`<style>${css} body{background:#0e1617;color:#dfe8e6;padding:56px 64px}h1{font-size:68px;font-weight:800;margin-bottom:44px}${more}</style>${body}`); await p.screenshot({ path: `${__dirname}/static/${file}` }); };
  await shot('og.png', `<h1>AI가 추천한 음료,<br>점자만으로 고를 수 있을까요?</h1>${shelf}`, '.shelf{grid-template-columns:repeat(4,1fr);gap:28px}.lid{max-width:240px}.take,.read{display:none}');
  const two = 'body{height:630px;display:grid;grid-template-columns:1fr 400px;gap:56px;align-items:center}h1{font-size:62px;margin:0 0 24px}p{font-size:30px;margin:0;color:#b4c2c0}svg{width:400px;display:block}';
  for (const k of ['p', 'q', 'c']) for (const id of readdirSync(`${__dirname}/public/${k}`)) {
    const t = read(`public/${k}/${id}/index.html`).match(/<h1>([\s\S]*?)<\/h1>/)[1];
    await shot(`og-${k}-${id}.png`, `<div><h1>${t}</h1><p>${k === 'p' ? '음료: AI가 추천한 캔, 손끝으로 고를 수 있을까' : k === 'q' ? '이 질문에 AI가 부른 것 중 손끝으로 고를 수 있는 것' : '음료: AI가 권한 제품의 점자'}</p></div><div>${lid(k === 'p' ? words[id] : k === 'q' ? (id.includes('beer') ? '맥주' : /water|instant|meal/.test(id) && !id.includes('sparkling') ? '' : '음료') : id === 'beer' ? '맥주' : id === 'noodle' || id === 'water' ? '' : '탄산')}</div>`, two);
  }
  await b.close();
})();
