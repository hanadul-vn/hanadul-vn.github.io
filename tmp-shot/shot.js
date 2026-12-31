const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [n, port] of [['truoc', 8765], ['sau', 8766]]) for (const w of [1440, 1280, 768, 600, 375]) {
    const c = await b.newContext({ viewport: { width: w, height: 700 } });
    await c.route(/googletagmanager|google-analytics|formspree|supabase/, (r) => r.abort());
    const p = await c.newPage(); await p.goto(`http://127.0.0.1:${port}/#lo-trinh-cc5`);
    await p.waitForSelector('.level-jump'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => { const j = document.querySelector('.level-jump'), a = [...j.children], R = (e) => e.getBoundingClientRect();
      return { font: document.fonts.check('700 15px "Be Vietnam Pro"') && [...document.fonts].filter((f) => f.status === 'loaded' && /Vietnam/.test(f.family)).length, khung: Math.round(R(j).right), nutCuoi: Math.round(R(a[a.length - 1]).right), dong: new Set(a.map((x) => Math.round(R(x).top))).size, soNut: a.length, chuCat: a.filter((x) => x.scrollWidth > x.clientWidth + 1).length, tranNgang: document.documentElement.scrollWidth > innerWidth }; });
    const cut = r.nutCuoi > r.khung; if (n === 'sau' && (cut || r.chuCat || r.tranNgang)) bad++;
    console.log(n, w, cut ? 'BI CAT' : 'ok', JSON.stringify(r));
    await p.evaluate(() => document.querySelector('.level-jump').scrollIntoView({ block: 'start', behavior: 'instant' })); await p.waitForTimeout(300);
    await p.screenshot({ path: `/tmp/out/${n}-${w}.png`, clip: { x: 0, y: 0, width: w, height: 330 } }); await c.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
