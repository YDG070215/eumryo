// 공유 이미지 생성: node build.mjs 뒤에 node og.cjs (playwright 필요)
const { chromium } = require('playwright'); const { readFileSync } = require('fs');
(async () => {
  const h = readFileSync(__dirname + '/public/index.html', 'utf8'), css = h.match(/<style>([\s\S]*?)<\/style>/)[1], shelf = h.match(/<ul class="shelf"[\s\S]*?<\/ul>/)[0];
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  await p.setContent(`<style>${css} body{background:#0e1617;color:#dfe8e6;padding:56px 64px}h1{font-size:68px;font-weight:800;margin-bottom:44px}.shelf{grid-template-columns:repeat(4,1fr);gap:28px}.lid{max-width:240px}.take,.read{display:none}</style><h1>AI가 추천한 음료,<br>눈 감고 고를 수 있을까요?</h1>${shelf}`);
  await p.screenshot({ path: __dirname + '/static/og.png' }); await b.close();
})();
