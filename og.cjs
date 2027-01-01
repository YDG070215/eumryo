// 공유 그림 생성: node build.mjs 뒤에 node og.cjs, 그리고 다시 node build.mjs (playwright 필요)
// node og.cjs --list: 그림이 없는 페이지 이름만 적는다. --missing: 없는 그림만 만든다.
const { readFileSync, readdirSync, existsSync } = require('fs');
(async () => {
  const has = (k, id) => existsSync(`${__dirname}/static/og-${k}-${id}.png`), jobs = ['p', 'q', 'c'].flatMap((k) => readdirSync(`${__dirname}/public/${k}`).map((id) => [k, id])), missing = jobs.filter((j) => !has(...j));
  if (process.argv.includes('--list')) { missing.forEach((j) => console.log(j.join('/'))); return; }
  const some = process.argv.includes('--missing'), { chromium } = require('playwright');
  const { lid, pack } = await import('./pages/layout.mjs'), { groupOf } = await import('./pages/count.mjs'), read = (f) => readFileSync(`${__dirname}/${f}`, 'utf8');
  const h = read('public/index.html'), css = read('src/style.css').replace(/url\(\/font\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(`${__dirname}/static/font/${f}`).toString('base64')})`), shelf = h.match(/<ul class="shelf"[\s\S]*?<\/ul>/)[0];
  const info = Object.fromEntries(JSON.parse(read('data/braille.json')).products.map((p) => [p.id, p]));
  const NAME = { can: '캔', cup: '컵라면', pet: '생수' }, WORD = { beer: '맥주', soda: '탄산', energy: '음료' };
  const draw = (kind, word) => (kind === 'can' ? lid(word) : pack(kind, word)), kindOf = (g) => (g === 'noodle' ? 'cup' : g === 'water' ? 'pet' : 'can');
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 630 } });
  const shot = async (file, body, more = '') => { await p.setContent(`<style>${css} body{background:#0e1617;color:#dfe8e6;padding:56px 64px}h1{font-size:68px;font-weight:800;margin-bottom:44px}${more}</style>${body}`); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${__dirname}/static/${file}` }); };
  if (!some) await shot('og.png', `<h1>AI가 추천한 음료,<br>점자만으로 고를 수 있을까요?</h1>${shelf}`, '.shelf{grid-template-columns:repeat(4,1fr);gap:28px}.shelf .lid{max-width:240px}.take,.read{display:none}');
  const two = 'body{height:630px;display:grid;grid-template-columns:1fr 400px;gap:56px;align-items:center}h1{font-size:62px;margin:0 0 24px}p{font-size:30px;margin:0;color:#b4c2c0}svg{width:400px;display:block}';
  for (const [k, id] of some ? missing : jobs) {
    const t = read(`public/${k}/${id}/index.html`).match(/<h1>([\s\S]*?)<\/h1>/)[1], x = info[id], g = k === 'c' ? id : groupOf(id);
    const sub = k === 'p' ? `음료: AI가 추천한 ${NAME[x.kind]}, 손끝으로 고를 수 있을까` : k === 'q' ? '이 질문에 AI가 부른 것 중 손끝으로 고를 수 있는 것' : '음료: AI가 추천한 제품의 점자';
    await shot(`og-${k}-${id}.png`, `<div><h1>${t}</h1><p>${sub}</p></div><div>${k === 'p' ? draw(x.kind, x.word ?? '') : draw(kindOf(g), WORD[g] ?? '')}</div>`, two);
  }
  await b.close();
})();
