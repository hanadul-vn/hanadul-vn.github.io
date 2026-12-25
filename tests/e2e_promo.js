// Test gợi ý sản phẩm (promos trong assets/config.js) ở màn kết quả. Dịch vụ ngoài được giả lập, không mở trang bán thật.
// Chạy: python3 -m http.server 8765 (ở thư mục gốc repo), rồi node tests/e2e_promo.js
'use strict';
const { chromium } = require('playwright');
const assert = require('assert');
const stub = require('./stub_third_party');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS;

async function tc(id, name, fn) {
  try { await fn(); console.log('PASS', id, name); }
  catch (e) { console.log('FAIL', id, name, '\n  ', e.stack.split('\n').slice(0, 3).join('\n   ')); process.exitCode = 1; }
}
// links: điền thử url cho mục đang trống, vd { italki: 'https://…' }.
async function device(browser, links, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 375, height: 800 } }, opts));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await stub(ctx);
  await ctx.route('**/assets/app.js', async (route) => {
    const r = await route.fetch();
    route.fulfill({ response: r, body: (await r.text()).replace('\n      state = null;\n', '\n      state = null; window.__curIdx = q.options.indexOf(q.answer);\n') });
  });
  if (links) await ctx.route('**/assets/config.js', async (route) => {
    const r = await route.fetch();
    route.fulfill({ response: r, body: (await r.text()) + '\n;(' + ((l) => { window.HANADUL_CONFIG.promos.forEach((p) => { if (p.id in l) p.url = l[p.id]; }); }) + ')(' + JSON.stringify(links) + ');' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { ctx, page, errors };
}
async function lesson(page, id) {
  await page.goto(BASE + '#/bai/' + id + '/lam-bai');
  await page.click('.mode[data-mode=quick]');
  assert.strictEqual(await page.locator('.promo').count(), 0, 'hiện khi đang làm bài');
  for (let i = 0; i < 400; i++) {
    await page.waitForSelector('.opt, .result-grid');
    if (await page.locator('.result-grid').count()) return;
    await page.click('.opt[data-o="' + await page.evaluate(() => window.__curIdx) + '"]');
    await page.click('#next');
  }
  throw new Error('không làm xong bài');
}
async function exam(page, id) {
  await page.goto(BASE + '#/thi-thu');
  await page.evaluate(async (id) => {
    const ex = await (await fetch('data/exams/' + id + '.json')).json();
    const n = ex.sets.reduce((a, s) => a + s.questions.length, 0);
    const s = JSON.parse(localStorage.getItem('hanadul:v2') || '{}');
    s.exams = s.exams || {};
    s.exams[id] = ex.part === 'viet' ? { best: 0, last: 0, n: 1, secs: 60, texts: {}, self: {}, at: Date.now() } : { best: 0, last: 0, n: 1, secs: 60, ans: '-'.repeat(n), at: Date.now() };
    localStorage.setItem('hanadul:v2', JSON.stringify(s));
  }, id);
  await page.goto(BASE + '?x=' + id + '#/thi-thu/' + id + '/ket-qua');
  await page.waitForSelector('.exam-score');
}
const ids = (page) => page.$$eval('.promo [data-promo]', (a) => a.map((x) => x.getAttribute('data-promo')));
const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

(async () => {
  const browser = await chromium.launch();
  const ALL = { italki: 'https://example.com/italki', shopee: 'https://example.com/shopee' };

  await tc('P1', 'Cấu hình thật: bài Sơ cấp hiện bộ Anki (không ghi tiếp thị liên kết) và italki (ghi Quảng cáo)', async () => {
    const d = await device(browser);
    await lesson(d.page, 'sc1-01');
    assert.deepStrictEqual(await ids(d.page), ['anki', 'italki']);
    const t = await d.page.locator('.promo').first().innerText();
    assert.ok(t.includes('Sản phẩm của Hana Dul') && !/liên kết|Quảng cáo/.test(t), t);
    const it = await d.page.locator('.promo').nth(1).innerText();
    assert.ok(it.includes('Quảng cáo') && it.includes('có thể nhận hoa hồng'), it);
    assert.strictEqual(await d.page.getAttribute('[data-promo=italki]', 'href'), 'https://www.italki.com/affshare?ref=af34879467');
    assert.ok(/^https:\/\/script\.google\.com\/.+\?p=anki$/.test(await d.page.getAttribute('.promo a', 'href')));
    assert.ok(await noOverflow(d.page), 'tràn ngang');
    if (SHOTS) await d.page.locator('.promos').screenshot({ path: SHOTS + '/bai.png' });
    if (SHOTS) { await d.page.locator('.promos').scrollIntoViewIfNeeded(); await d.page.screenshot({ path: SHOTS + '/bai-man-hinh.png' }); }
    await d.page.route(/./, (r) => r.abort());
    await d.ctx.route(/script\.google\.com/, (r) => r.fulfill({ status: 200, body: 'ok' }));
    await d.page.click('.promo a');
    const ev = await d.page.evaluate(() => (window.dataLayer || []).filter((a) => a[1] === 'promo_click').map((a) => a[2]));
    assert.deepStrictEqual(ev, [{ promo: 'anki', source: 'ket-qua-bai' }]);
    assert.deepStrictEqual(d.errors, []);
    await d.ctx.close();
  });
  await tc('P2', 'Cấu hình thật: bài Trung cấp chỉ hiện italki', async () => {
    const d = await device(browser);
    await lesson(d.page, 'tc3-01');
    assert.deepStrictEqual(await ids(d.page), ['italki']);
    await d.ctx.close();
  });
  await tc('P3', 'Điền link: hiện đủ 3 mục, mục liên kết ghi Quảng cáo + hoa hồng, rel sponsored', async () => {
    const d = await device(browser, ALL);
    await lesson(d.page, 'sc1-01');
    assert.deepStrictEqual(await ids(d.page), ['anki', 'italki', 'shopee']);
    for (const i of [1, 2]) {
      const t = await d.page.locator('.promo').nth(i).innerText();
      assert.ok(t.includes('Quảng cáo') && t.includes('có thể nhận hoa hồng'), t);
      assert.ok((await d.page.locator('.promo a').nth(i).getAttribute('rel')).includes('sponsored'));
    }
    assert.ok(await noOverflow(d.page), 'tràn ngang');
    if (SHOTS) await d.page.locator('.promos').screenshot({ path: SHOTS + '/du-3.png' });
    await d.ctx.close();
  });
  await tc('P4', 'Link không phải https thì không hiện', async () => {
    const d = await device(browser, { italki: 'javascript:alert(1)', shopee: 'http://example.com' });
    await lesson(d.page, 'tc3-01');
    assert.strictEqual(await d.page.locator('.promos').count(), 0);
    await d.ctx.close();
  });
  await tc('P5', 'Kết quả đề thi thử: TOPIK I hiện Anki và italki; TOPIK II (Đọc, Viết) chỉ hiện mục liên kết có link', async () => {
    const d = await device(browser);
    await exam(d.page, 't1-doc-01');
    assert.deepStrictEqual(await ids(d.page), ['anki', 'italki']);
    if (SHOTS) await d.page.screenshot({ path: SHOTS + '/thi-thu.png' });
    await exam(d.page, 'doc-01');
    assert.deepStrictEqual(await ids(d.page), ['italki']);
    await d.ctx.close();
    const e = await device(browser, ALL, { colorScheme: 'dark' });
    for (const id of ['doc-01', 'viet-01']) { await exam(e.page, id); assert.deepStrictEqual(await ids(e.page), ['italki', 'shopee'], id); }
    assert.ok(await noOverflow(e.page), 'tràn ngang');
    if (SHOTS) await e.page.locator('.promos').screenshot({ path: SHOTS + '/toi.png' });
    assert.deepStrictEqual(d.errors.concat(e.errors), []);
    await e.ctx.close();
  });
  await browser.close();
})();
