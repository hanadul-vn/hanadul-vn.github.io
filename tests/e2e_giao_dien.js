// Test giao diện sau đợt soát 01/2027: đầu trang, khung kết quả, hỏi trước khi thoát, khung đầu bài gọn, tab cấp, tương phản...
// Chạy: python3 -m http.server 8765 (ở thư mục gốc repo), rồi node tests/e2e_giao_dien.js   (ONLY=G01,G02 chạy riêng; SHOTS=/thư-mục để lưu ảnh)
// Dùng font thật của web (không chặn Google Fonts) vì bề rộng chữ quyết định đầu trang có bị vỡ dòng hay không.
'use strict';
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '';
const ROOT = path.resolve(__dirname, '..');
const KEY = 'hanadul:v2';
const LES = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/lessons', id + '.json'), 'utf8'));

async function tc(id, name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) return;
  try { await fn(); console.log('PASS', id, name); }
  catch (e) { console.log('FAIL', id, name, '\n  ', e.stack.split('\n').slice(0, 4).join('\n   ')); process.exitCode = 1; }
}
async function device(browser, w, h, dark) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light' });
  await require('./stub_third_party')(ctx);
  await ctx.route(/supabase\.co\//, (r) => r.abort());
  await ctx.addInitScript(() => { if (window.speechSynthesis) window.speechSynthesis.speak = () => {}; });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  return page;
}
async function open(page, url, store) {
  await page.goto(BASE + 'robots.txt');
  await page.evaluate(([k, s]) => { localStorage.clear(); if (s) localStorage.setItem(k, JSON.stringify(s)); }, [KEY, store || null]);
  await page.goto(BASE + url);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
}
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) }); };
const noHScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const wrongItem = (i, item) => ({ item: Object.assign({ lid: 'sc1-01', kind: 'grammar', q: 'Câu thử ' + i + '?', options: ['A', 'B'], answer: 'A' }, item || {}), n: 1, ok: 0, t: today(), ts: 1 });
function busyStore(nWrong, xp) {
  const wrong = {};
  for (let i = 0; i < nWrong; i++) wrong['w' + i] = wrongItem(i);
  return { xp, days: [today()], lessons: { 'cc5-02': { best: 90, stars: 3, last: today() } }, last: 'cc5-02', wrong };
}
// Câu nghe hội thoại dài nhất (cc5-13), đưa vào qua Sổ câu sai để tới thẳng câu đó.
function dialogStore() {
  const q = LES('cc5-13').topik.filter((x) => x.type === 'dialog').sort((a, b) => JSON.stringify(b.lines).length - JSON.stringify(a.lines).length)[0];
  return { xp: 0, days: [], wrong: { a: wrongItem(0, { lid: 'cc5-13', kind: 'topik', ttype: 'dialog', q: q.q, options: q.options, answer: q.options[0], explain: q.explain, lines: q.lines, linesVi: q.linesVi, listen: q.lines.map((l) => l[1]).join(' ') }) } };
}
// Tương phản thấp nhất giữa màu chữ và các màu nền (kể cả gradient) của một phần tử.
const contrast = (page, sel) => page.$eval(sel, (el) => {
  const st = getComputedStyle(el);
  const rgb = (s) => (s.match(/rgba?\([^)]+\)/g) || []).map((c) => c.match(/[\d.]+/g).map(Number)).filter((c) => c.length < 4 || c[3] > 0);
  const lum = (c) => { const a = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  const fg = lum(rgb(st.color)[0]);
  const bgs = rgb(st.backgroundImage).length ? rgb(st.backgroundImage) : rgb(st.backgroundColor);
  return Math.min(...bgs.map((b) => { const l = lum(b); return (Math.max(l, fg) + 0.05) / (Math.min(l, fg) + 0.05); }));
});

(async () => {
  const browser = await chromium.launch();

  await tc('G01', 'Đầu trang luôn nằm trên 1 dòng (≤ 64px), không tràn ngang ở 320–1280px khi có 22 câu sai và 12.480 XP', async () => {
    for (const w of [320, 360, 375, 390, 412, 430, 480, 481, 500, 560, 561, 600, 601, 768, 1280]) {
      const p = await device(browser, w, 740);
      for (const [n, xp] of [[0, 0], [22, 12480]]) {
        await open(p, '#/bai/cc5-01', busyStore(n, xp));
        await p.waitForSelector('.wcard');
        const r = await p.evaluate(() => ({ h: document.querySelector('.topbar').offsetHeight, chips: [...document.querySelectorAll('.stat')].map((e) => e.offsetHeight), over: document.querySelector('.topbar-inner').scrollWidth - document.querySelector('.topbar-inner').clientWidth }));
        assert.ok(r.h <= 64 && r.chips.every((x) => x < 42) && r.over <= 0, w + 'px, ' + n + ' câu sai: ' + JSON.stringify(r));
        assert.ok(await noHScroll(p), w + 'px tràn ngang');
        if (n && [375, 430].includes(w)) await shot(p, 'dau-trang-' + w + '.png');
      }
      await p.context().close();
    }
  });

  await tc('G02', 'Điện thoại: câu nghe hội thoại dài, mở bản dịch thì khung kết quả cao tối đa 60% màn hình, cuộn được bên trong, nút Tiếp tục và ✕ không bị che, cuộn trang thấy được mọi đáp án', async () => {
    for (const [w, h] of [[375, 667], [390, 740]]) {
      const p = await device(browser, w, h);
      await open(p, '#/so-cau-sai', dialogStore());
      await p.click('#startReview');
      await p.waitForSelector('.opt');
      await p.keyboard.press('1');
      await p.waitForSelector('.feedback');
      await p.waitForTimeout(700);
      const ok = await p.evaluate(() => document.querySelector('.opt.correct').getBoundingClientRect().bottom <= document.querySelector('.feedback').getBoundingClientRect().top + 1);
      assert.ok(ok, w + 'px: đáp án đúng bị khung kết quả che');
      await shot(p, 'ket-qua-' + w + '.png');
      await p.click('.feedback .trans summary');
      await p.waitForTimeout(200);
      const r = await p.evaluate(() => {
        const f = document.querySelector('.feedback').getBoundingClientRect(), n = document.querySelector('#next').getBoundingClientRect(), b = document.querySelector('.feedback > div');
        return { h: f.height / innerHeight, next: n.bottom <= innerHeight && n.top >= f.top, scroll: b.scrollHeight > b.clientHeight + 4, can: getComputedStyle(b).overflowY };
      });
      assert.ok(r.h <= 0.61 && r.next && r.scroll && r.can === 'auto', w + 'px ' + JSON.stringify(r));
      await shot(p, 'ket-qua-mo-dich-' + w + '.png');
      await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(700);
      assert.ok(await p.evaluate(() => [...document.querySelectorAll('.opt')].pop().getBoundingClientRect().bottom <= document.querySelector('.feedback').getBoundingClientRect().top + 1), 'đáp án cuối vẫn bị che khi cuộn hết trang');
      await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(700);
      assert.ok(await p.evaluate(() => { const x = document.querySelector('.qclose').getBoundingClientRect(); return !!document.elementFromPoint(x.x + x.width / 2, x.y + x.height / 2).closest('.qclose'); }), 'nút ✕ bị che');
      assert.deepStrictEqual(p.errors, []);
      await p.context().close();
    }
  });

  await tc('G04', 'Trang chứng nhận và Quyền riêng tư: chữ cách mép màn hình điện thoại ≥ 16px', async () => {
    const p = await device(browser, 375, 667);
    for (const u of ['chung-nhan.html', 'chinh-sach-bao-mat.html']) {
      await open(p, u);
      const x = await p.$eval('main h1', (e) => e.getBoundingClientRect().left);
      assert.ok(x >= 16, u + ' lề ' + x);
      assert.ok(await noHScroll(p), u);
      if (/chung-nhan/.test(u)) await shot(p, 'chung-nhan-375.png');
    }
    await p.context().close();
  });

  await tc('G05', 'Trang giới thiệu không còn ghi đề Nghe đang soạn; có đủ Nghe, Đọc, Viết', async () => {
    const t = fs.readFileSync(path.join(ROOT, 'gioi-thieu.html'), 'utf8');
    assert.ok(!/Đề Nghe và thêm đề mới đang soạn/.test(t) && /đề thi thử Nghe, Đọc và Viết/.test(t));
  });

  await tc('G06', 'Điện thoại 375×667: mở Thẻ từ thấy trọn thẻ, mở Chính tả thấy trọn ô gõ mà không cần cuộn; máy tính giữ khung đầu bài đầy đủ', async () => {
    const p = await device(browser, 375, 667);
    for (const id of ['sc1-01', 'cc5-13']) {
      await open(p, '#/bai/' + id + '/the-tu');
      await p.waitForSelector('.fc-card');
      const b = await p.$eval('.fc-card', (e) => e.getBoundingClientRect().bottom);
      assert.ok(b <= 667, id + ' đáy thẻ ' + b);
      await shot(p, 'the-tu-' + id + '.png');
      await open(p, '#/bai/' + id + '/chinh-ta');
      await p.waitForSelector('.dt-form input');
      const c = await p.$eval('.dt-form input', (e) => e.getBoundingClientRect().bottom + window.scrollY);
      assert.ok(c <= 667, id + ' đáy ô gõ ' + c);
    }
    await p.context().close();
    const d = await device(browser, 1280, 800);
    await open(d, '#/bai/cc5-13/the-tu');
    assert.ok(await d.isVisible('.lesson-hero .meta-chips'));
    await d.context().close();
  });

  await tc('G07', '✕ khi đã trả lời: hỏi lại; Làm tiếp / Esc giữ nguyên câu, phím 1–4 không lọt xuống; Thoát về trang bài. Chưa trả lời câu nào thì thoát luôn', async () => {
    const p = await device(browser, 375, 667);
    await open(p, '#/bai/sc1-01/lam-bai');
    await p.click('.mode[data-mode="quick"]');
    await p.waitForSelector('.opt');
    await p.click('.qclose');
    await p.waitForSelector('.wcard');
    assert.ok(!(await p.$('.quit-modal')));
    await open(p, '#/bai/sc1-01/lam-bai');
    await p.click('.mode[data-mode="quick"]');
    await p.keyboard.press('1'); await p.click('#next');
    const q = await p.textContent('.qtext');
    await p.click('.qclose');
    await p.waitForSelector('.quit-modal');
    assert.match(await p.textContent('#quitText'), /Bạn đã làm 1\/\d+ câu/);
    await shot(p, 'hoi-thoat-375.png');
    await p.keyboard.press('2');
    assert.ok(!(await p.$('.feedback')), 'phím lọt xuống bài');
    await p.keyboard.press('Escape');
    assert.ok(!(await p.$('.quit-modal')) && (await p.textContent('.qtext')) === q);
    await p.click('.qclose'); await p.click('#quitStay');
    assert.ok(!(await p.$('.quit-modal')) && (await p.textContent('.qtext')) === q);
    await p.click('.qclose'); await p.click('#quitLeave');
    await p.waitForSelector('.wcard');
    assert.ok(!(await p.$('.quit-modal')));
    // Lượt ôn Sổ câu sai: link thoát trỏ đúng hash đang mở
    await open(p, '#/so-cau-sai', busyStore(3, 0));
    await p.click('#startReview'); await p.waitForSelector('.opt');
    await p.keyboard.press('1'); await p.waitForSelector('#next');
    await p.click('.qclose'); await p.click('#quitLeave');
    await p.waitForSelector('#startReview');
    assert.ok(!(await p.$('.quit-modal')));
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });

  await tc('G08', 'Trang chủ mở tab cấp đang học (bài gần nhất, hoặc cấp được xếp lớp); người mới mở Sơ cấp 1; link #lo-trinh-<cấp> vẫn được ưu tiên', async () => {
    const p = await device(browser, 1280, 800);
    const sel = () => p.$eval('.level-jump a[aria-selected="true"]', (e) => e.dataset.level);
    await open(p, '#/'); assert.strictEqual(await sel(), 'sc1');
    await open(p, '#/', busyStore(0, 100)); assert.strictEqual(await sel(), 'cc5');
    await open(p, '#/', { placement: { level: 'tc4', lesson: 'tc4-01', at: 1 } }); assert.strictEqual(await sel(), 'tc4');
    await open(p, '#lo-trinh-sc2', busyStore(0, 100)); assert.strictEqual(await sel(), 'sc2');
    await p.context().close();
  });

  await tc('G09', 'Thời gian mỗi bài thống nhất 15–20 phút ở trang bài và trang giới thiệu', async () => {
    const p = await device(browser, 1280, 800);
    await open(p, '#/bai/sc1-01');
    assert.match(await p.textContent('.meta-chips'), /15–20 phút/);
    assert.match(fs.readFileSync(path.join(ROOT, 'gioi-thieu.html'), 'utf8'), /Mỗi bài 15–20 phút/);
    await p.context().close();
  });

  await tc('G10', 'Chữ trắng trên nút, tab đang chọn, khung đầu bài đạt tương phản ≥ 4,5 ở cả nền sáng và tối', async () => {
    for (const dark of [false, true]) {
      const p = await device(browser, 1280, 800, dark);
      const need = async (sel) => { const c = await contrast(p, sel); assert.ok(c >= 4.5, (dark ? 'tối ' : 'sáng ') + sel + ' = ' + c.toFixed(2)); };
      await open(p, '#/');
      await need('.hero-actions .btn'); await need('.level-jump a.active'); await need('.level-badge');
      await shot(p, 'trang-chu' + (dark ? '-toi' : '') + '-1280.png');
      await open(p, '#/bai/sc1-01'); await need('.lesson-hero');
      await shot(p, 'bai' + (dark ? '-toi' : '') + '-1280.png');
      await open(p, '#/bai/sc1-01/lam-bai'); await p.click('.mode[data-mode="quick"]');
      const seen = {};
      for (let i = 0; i < 12 && !(seen.green && seen.red); i++) {
        await p.keyboard.press('1'); await p.waitForSelector('#next');
        const k = (await p.getAttribute('#next', 'class')).includes('green') ? 'green' : 'red';
        seen[k] = 1; await need('#next'); await p.keyboard.press('Enter');
      }
      await p.context().close();
    }
  });

  await tc('G11', 'Trang chủ máy tính: 4 thẻ tính năng xếp 2+2; trang giới thiệu vẫn 3 cột', async () => {
    const p = await device(browser, 1280, 800);
    const cols = () => p.$eval('.features', (e) => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    await open(p, '#/'); assert.strictEqual(await cols(), 2);
    await p.$eval('.features', (e) => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await shot(p, 'tinh-nang-1280.png');
    await open(p, 'gioi-thieu.html'); assert.strictEqual(await cols(), 3);
    await p.context().close();
  });

  await tc('G12', 'Câu hỏi và đáp án tiếng Hàn không ngắt giữa từ ở 375px, không tràn khung', async () => {
    const p = await device(browser, 375, 667);
    const q = '몇 사람만 보고 “한국 사람은 다 그렇다”고 일반화하면 절대로 안 된다고 선생님께서 말씀하셨다.';
    await open(p, '#/so-cau-sai', { xp: 0, days: [], wrong: { a: wrongItem(0, { q, options: [q, 'B'], answer: 'B' }) } });
    await p.click('#startReview'); await p.waitForSelector('.opt');
    const broken = await p.evaluate(() => {
      const out = [];
      document.querySelectorAll('.qtext, .opt').forEach((box) => {
        const tw = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
        for (let n; (n = tw.nextNode());) for (const m of n.data.matchAll(/[가-힣]+/g)) {
          const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
          if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) out.push(m[0]);
        }
      });
      return out;
    });
    assert.deepStrictEqual(broken, []);
    assert.ok(await noHScroll(p));
    await p.context().close();
  });

  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
