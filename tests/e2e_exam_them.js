// Test đợt thêm đề thi thử (30/11/2026): đề TOPIK I (Nghe 01, Đọc 01), TOPIK II Đọc 03, Nghe 02 (50 câu), Viết 02–03,
// đợt 27/12/2026: TOPIK I Nghe 02, Đọc 02 (N12–N15); danh sách đề chia nhóm TOPIK I / TOPIK II, mục link đề thật chính thức, điểm TOPIK I quy đổi thang 100.
// Chạy: python3 -m http.server 8765 (ở thư mục gốc repo), rồi SHOTS=/tmp node tests/e2e_exam_them.js   (ONLY=N1,N2 chạy riêng)
'use strict';
const { chromium } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS || '/tmp';
const ROOT = path.resolve(__dirname, '..');
const IDX = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exams/index.json'), 'utf8'));
const EX = {};
IDX.exams.forEach((e) => { EX[e.id] = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exams', e.id + '.json'), 'utf8')); });
const qs = (id) => EX[id].sets.flatMap((st) => st.questions);
const EX_LINE = EX['t1-nghe-01'].sets[0].lines[0][1];
const T0 = new Date('2026-11-30T08:00:00+07:00');

const results = [];
async function tc(id, name, fn) {
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(id)) return;
  try { await fn(); results.push([id, name, 'PASS']); console.log('PASS', id, name); }
  catch (e) { results.push([id, name, 'FAIL: ' + e.message.split('\n')[0]]); console.log('FAIL', id, name, '\n  ', e.stack.split('\n').slice(0, 3).join('\n   ')); process.exitCode = 1; }
}
async function device(browser, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1100, height: 900 }, colorScheme: opts.dark ? 'dark' : 'light' });
  await require('./stub_third_party')(ctx);
  await ctx.route(/supabase\.co\//, (r) => r.abort());
  await ctx.route('**/assets/config.js', async (route) => {
    const r = await route.fetch();
    const body = (await r.text()).replace(/supabaseUrl: '[^']*'/, "supabaseUrl: ''").replace(/supabaseKey: '[^']*'/, "supabaseKey: ''");
    route.fulfill({ response: r, body });
  });
  // Đề Nghe mới chưa có file âm thanh (hoặc chặn file) → phải đọc bằng giọng trình duyệt; ghi lại câu được đọc.
  await ctx.route('**/data/audio/**', (r) => r.abort());
  await ctx.addInitScript(() => {
    window.__spoken = [];
    if (window.speechSynthesis) window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text); };
  });
  const page = await ctx.newPage();
  await page.clock.install({ time: T0 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/data\/audio|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  return { ctx, page, errors };
}
const store = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hanadul:v2') || '{}'));
async function startExam(page, id) {
  await page.goto(BASE + '#/thi-thu/' + id);
  await page.click('#startBtn');
  await page.waitForSelector('#examTimer');
}
async function choose(page, n, o) {
  if (await page.locator('.ex-opt[data-n="' + n + '"][data-o="' + o + '"].on').count()) return;
  await page.click('.ex-opt[data-n="' + n + '"][data-o="' + o + '"]');
}
// Làm đề: `right` câu đầu chọn đúng, các câu còn lại chọn sai, rồi nộp.
async function doExam(page, id, right) {
  await startExam(page, id);
  for (const [i, q] of qs(id).entries()) await choose(page, q.n, i < right ? q.answer : (q.answer + 1) % 4);
  await page.click('#submitBtn2');
  await page.click('#confirmYes');
  await page.waitForSelector('#scoreRight');
}
async function noOverflow(page, label) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(over <= 0, label + ': tràn ngang ' + over + 'px');
}

(async () => {
  const browser = await chromium.launch();
  const d = await device(browser);
  const p = d.page;

  await tc('N1', 'Danh sách đề chia 2 nhóm: TOPIK I (Nghe 01–02, Đọc 01–02) và TOPIK II (8 đề, gồm Đọc 03, Nghe 02, Viết 02–03); mục đề thật có link topik.go.kr mở tab mới', async () => {
    await p.goto(BASE + '#/thi-thu');
    await p.waitForSelector('.exam-group');
    const g1 = await p.locator('.exam-group[data-topik="1"] .exam-item').evaluateAll((a) => a.map((x) => x.getAttribute('data-exam')));
    const g2 = await p.locator('.exam-group[data-topik="2"] .exam-item').evaluateAll((a) => a.map((x) => x.getAttribute('data-exam')));
    assert.deepStrictEqual(g1, ['t1-nghe-01', 't1-nghe-02', 't1-doc-01', 't1-doc-02']);
    assert.deepStrictEqual(g2, ['doc-01', 'doc-02', 'doc-03', 'nghe-01', 'nghe-02', 'viet-01', 'viet-02', 'viet-03']);
    assert.ok((await p.textContent('.exam-group[data-topik="1"] h2')).includes('TOPIK I'));
    assert.ok((await p.textContent('.exam-item[data-exam="nghe-02"]')).includes('50 câu · 60 phút'));
    assert.ok((await p.textContent('.exam-item[data-exam="t1-doc-01"]')).includes('40 câu · 60 phút'));
    const a = p.locator('#officialLink');
    assert.strictEqual(await a.getAttribute('href'), 'https://www.topik.go.kr/');
    assert.strictEqual(await a.getAttribute('target'), '_blank');
    assert.ok(/noopener/.test(await a.getAttribute('rel')));
    assert.ok((await p.textContent('#examOfficial')).includes('không đăng lại'));
    assert.strictEqual(await p.title(), 'Đề thi thử TOPIK – Hana Dul');
  });

  await tc('N2', 'Trang chủ: thẻ đề thi thử ghi "TOPIK I, II", bấm vào ra danh sách đề', async () => {
    await p.goto(BASE);
    await p.waitForSelector('.continue.exam-card');
    assert.ok((await p.textContent('.continue.exam-card')).includes('Đề thi thử TOPIK I, II có tính giờ'));
    await p.click('.continue.exam-card');
    await p.waitForSelector('.exam-group');
  });

  await tc('N3', 'Đọc TOPIK I: giới thiệu nêu điểm thang 100; làm bài 60:00, đánh số câu 31–70, lời dẫn [31~33], câu chèn câu có hộp 보기', async () => {
    await p.goto(BASE + '#/thi-thu/t1-doc-01');
    await p.waitForSelector('#startBtn');
    assert.ok((await p.textContent('.exam-rules')).includes('thang 100'));
    await p.click('#startBtn');
    await p.waitForSelector('#examTimer');
    assert.ok((await p.textContent('#examTimer')).includes('60:00'));
    assert.strictEqual(await p.locator('.ex-q').count(), 40);
    const jumps = await p.locator('[data-jump]').evaluateAll((a) => a.map((x) => +x.getAttribute('data-jump')));
    assert.deepStrictEqual(jumps, Array.from({ length: 40 }, (_, i) => 31 + i));
    const inst = await p.locator('.ex-inst').allTextContents();
    assert.ok(inst.some((t) => t.startsWith('[31~33]')), inst[0]);
    assert.ok(inst.some((t) => t.startsWith('[34~39]')));
    assert.ok((await p.textContent('#q-59')) !== null);
    assert.ok(await p.locator('.ex-box .ko', { hasText: '그렇지만 지금은 잘 탑니다' }).count());
    // dọn: bỏ đề đang làm
    await p.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
  });

  await tc('N4', 'Đọc TOPIK I: 30/40 câu đúng → điểm quy đổi 75/100, +60 XP, lưu tiến độ; danh sách hiện Cao nhất 30/40', async () => {
    const before = (await store(p)).xp || 0;
    await doExam(p, 't1-doc-01', 30);
    assert.strictEqual(await p.textContent('#scoreRight'), '30');
    assert.strictEqual(await p.textContent('#scorePts'), '75/100');
    const s = await store(p);
    assert.strictEqual(s.exams['t1-doc-01'].best, 30);
    assert.strictEqual(s.xp - before, 60);
    await p.goto(BASE + '#/thi-thu');
    await p.waitForSelector('.exam-item[data-exam="t1-doc-01"] .tag.ok');
    assert.ok((await p.textContent('.exam-item[data-exam="t1-doc-01"]')).includes('Cao nhất 30/40'));
  });

  await tc('N5', 'Nghe TOPIK I: 30 câu, 40:00; chưa có file âm thanh thì đọc lời thoại bằng giọng trình duyệt, mỗi đoạn 2 lượt rồi khóa', async () => {
    await startExam(p, 't1-nghe-01');
    assert.ok((await p.textContent('#examTimer')).includes('40:00'));
    assert.strictEqual(await p.locator('.ex-q').count(), 30);
    assert.strictEqual(await p.locator('[data-play]').count(), EX['t1-nghe-01'].sets.length);
    await p.evaluate(() => { window.__spoken = []; });
    const b = p.locator('[data-play="0"]');
    await b.click();
    await p.waitForFunction(() => window.__spoken.length > 0);
    assert.ok((await p.evaluate(() => window.__spoken.join(' '))).includes(EX_LINE), 'không đọc lời thoại');
    assert.ok((await p.textContent('[data-left="0"]')).includes('Còn 1'));
    await b.click();
    assert.ok((await p.textContent('[data-left="0"]')).includes('Đã hết'));
    assert.ok(await b.isDisabled());
    await p.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
  });

  await tc('N6', 'Nghe 02 (TOPIK II): đủ 50 câu, 60:00, có lời dẫn [21~22]; nộp đúng hết → 50/50 câu, điểm 100/100; xem lại có lời thoại và bản dịch', async () => {
    await doExam(p, 'nghe-02', 50);
    assert.strictEqual(await p.textContent('#scoreRight'), '50');
    assert.strictEqual(await p.textContent('#scorePts'), '100/100');
    assert.strictEqual(await p.locator('.ex-script').count(), EX['nghe-02'].sets.length);
    assert.ok((await p.locator('.ex-inst').allTextContents()).some((t) => t.startsWith('[21~22]')));
  });

  await tc('N7', 'Đọc 03 (TOPIK II): 70:00, 50 câu; tiêu đề báo và đoạn văn có bản dịch; 3 câu chèn câu có hộp 보기; 40 đúng → 80/100 (2 điểm/câu như cũ)', async () => {
    await startExam(p, 'doc-03');
    assert.ok((await p.textContent('#examTimer')).includes('70:00'));
    assert.strictEqual(await p.locator('.ex-q').count(), 50);
    assert.strictEqual(await p.locator('.ex-box').count(), 3);
    await p.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
    await doExam(p, 'doc-03', 40);
    assert.strictEqual(await p.textContent('#scorePts'), '80/100');
    const withPassage = EX['doc-03'].sets.filter((st) => st.passage).length;
    assert.ok(await p.locator('.ex-vi').count() >= withPassage);
  });

  await tc('N8', 'Đề cũ không đổi cách chấm: Đọc 01 40/50 → 80/100, Nghe 01 (30 câu) 30/30 → 60/60', async () => {
    await doExam(p, 'doc-01', 40);
    assert.strictEqual(await p.textContent('#scorePts'), '80/100');
    await doExam(p, 'nghe-01', 30);
    assert.strictEqual(await p.textContent('#scorePts'), '60/60');
  });

  for (const vid of ['viet-02', 'viet-03']) {
    await tc('N9-' + vid, 'Viết ' + vid.slice(-2) + ': 4 câu 51–54, 50:00; điền đáp án mẫu 4 ô → 20/20 tự động; bài mẫu 53–54 đúng độ dài; tự chấm Tốt hết → 100', async () => {
      await startExam(p, vid);
      assert.ok((await p.textContent('#examTimer')).includes('50:00'));
      const VQ = qs(vid);
      for (const q of VQ.filter((x) => x.kind === 'fill')) for (const b of q.blanks) await p.fill('[data-key="' + q.n + '-' + b.mark + '"]', b.answers[0]);
      for (const q of VQ.filter((x) => x.kind !== 'fill')) await p.fill('[data-key="' + q.n + '"]', q.sample);
      await p.click('#submitBtn2'); await p.click('#confirmYes');
      await p.waitForSelector('#scoreTotal');
      assert.strictEqual(await p.textContent('#scoreTotal'), '20');
      for (const q of VQ.filter((x) => x.kind !== 'fill')) {
        const c = q.sample.replace(/[\r\n]/g, '').length;
        assert.ok(c >= q.minChars && c <= q.maxChars, q.n + ': ' + c);
        assert.ok((await p.textContent('#r-' + q.n + ' .wr-sample summary')).includes(c + ' ký tự'));
        for (const it of await p.locator('#r-' + q.n + ' .wr-item').all()) await it.locator('button', { hasText: 'Tốt' }).click();
      }
      assert.strictEqual(await p.textContent('#scoreTotal'), '100');
    });
  }

  await tc('N12', 'Đọc TOPIK I số 2: 60:00, câu 31–70, câu chèn câu có hộp 보기; 30/40 đúng → 75/100, xem lại có bản dịch từng đoạn văn', async () => {
    await startExam(p, 't1-doc-02');
    assert.ok((await p.textContent('#examTimer')).includes('60:00'));
    const jumps = await p.locator('[data-jump]').evaluateAll((a) => a.map((x) => +x.getAttribute('data-jump')));
    assert.deepStrictEqual(jumps, Array.from({ length: 40 }, (_, i) => 31 + i));
    assert.ok(await p.locator('.ex-box .ko', { hasText: '그 편지에는 저를 걱정하는 말이 많았습니다' }).count());
    await p.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
    await doExam(p, 't1-doc-02', 30);
    assert.strictEqual(await p.textContent('#scoreRight'), '30');
    assert.strictEqual(await p.textContent('#scorePts'), '75/100');
    assert.ok(await p.locator('.ex-vi').count() >= EX['t1-doc-02'].sets.filter((st) => st.passage).length);
    assert.strictEqual((await store(p)).exams['t1-doc-02'].best, 30);
  });

  await tc('N13', 'Nghe TOPIK I số 2: 30 câu, 40:00; đọc đúng lời thoại từng đoạn, 2 lượt rồi khóa', async () => {
    const sets = EX['t1-nghe-02'].sets;
    await startExam(p, 't1-nghe-02');
    assert.ok((await p.textContent('#examTimer')).includes('40:00'));
    assert.strictEqual(await p.locator('.ex-q').count(), 30);
    assert.strictEqual(await p.locator('[data-play]').count(), sets.length);
    await p.evaluate(() => { window.__spoken = []; });
    const b = p.locator('[data-play="0"]');
    await b.click();
    await p.waitForFunction(() => window.__spoken.length > 0);
    assert.ok((await p.evaluate(() => window.__spoken.join(' '))).includes(sets[0].lines[0][1]), 'không đọc lời thoại');
    await b.click();
    assert.ok((await p.textContent('[data-left="0"]')).includes('Đã hết'));
    assert.ok(await b.isDisabled());
    await p.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
  });

  await tc('N14', 'Nghe TOPIK I số 2: đúng hết → 30/30, 100/100; xem lại đủ lời thoại; danh sách hiện Cao nhất của 2 đề mới', async () => {
    await doExam(p, 't1-nghe-02', 30);
    assert.strictEqual(await p.textContent('#scorePts'), '100/100');
    assert.strictEqual(await p.locator('.ex-script').count(), EX['t1-nghe-02'].sets.length);
    await p.goto(BASE + '#/thi-thu');
    await p.waitForSelector('.exam-item[data-exam="t1-nghe-02"] .tag.ok');
    assert.ok((await p.textContent('.exam-item[data-exam="t1-nghe-02"]')).includes('Cao nhất 30/30'));
    assert.ok((await p.textContent('.exam-item[data-exam="t1-doc-02"]')).includes('Cao nhất 30/40'));
  });

  await tc('N15', 'Đề TOPIK I số 2 không trùng lời thoại, đoạn văn hay câu dẫn với đề số 1', async () => {
    const texts = (id) => EX[id].sets.flatMap((st) => [st.passage, st.lines && st.lines.map((l) => l[1]).join(' ')]
      .concat(st.passage || st.lines ? [] : st.questions.map((q) => q.q))).filter(Boolean);
    for (const k of ['doc', 'nghe']) {
      const old = new Set(texts('t1-' + k + '-01'));
      const now = texts('t1-' + k + '-02');
      assert.strictEqual(new Set(now).size, now.length);
      assert.deepStrictEqual(now.filter((t) => old.has(t)), []);
    }
  });

  await tc('N10', 'Không lỗi console / JS trong cả lượt làm các đề mới', async () => {
    assert.deepStrictEqual(d.errors, []);
  });
  await d.ctx.close();

  await tc('N11', 'Điện thoại 375px (sáng + tối): danh sách 2 nhóm + mục đề thật, làm bài Đọc TOPIK I, kết quả không tràn ngang', async () => {
    for (const dark of [false, true]) {
      const m = await device(browser, { viewport: { width: 375, height: 760 }, dark });
      const mp = m.page;
      await mp.goto(BASE + '#/thi-thu');
      await mp.waitForSelector('#examOfficial');
      await noOverflow(mp, 'danh sách');
      if (!dark) await mp.screenshot({ path: SHOTS + '/thi-thu-danh-sach-dien-thoai.png', fullPage: true });
      await startExam(mp, 't1-doc-02');
      await noOverflow(mp, 'làm bài Đọc 02');
      if (!dark) await mp.screenshot({ path: SHOTS + '/thi-thu-topik1-doc-02-dien-thoai.png' });
      await mp.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
      await startExam(mp, 't1-nghe-02');
      await noOverflow(mp, 'làm bài Nghe 02');
      await mp.evaluate(() => localStorage.removeItem('hanadul:exam-run'));
      await doExam(mp, 't1-doc-01', 36);
      await noOverflow(mp, 'kết quả');
      assert.strictEqual(await mp.textContent('#scorePts'), '90/100');
      if (!dark) await mp.screenshot({ path: SHOTS + '/thi-thu-topik1-ket-qua-dien-thoai.png' });
      assert.deepStrictEqual(m.errors, []);
      await m.ctx.close();
    }
  });

  await browser.close();
  console.log('\n' + results.filter((r) => r[2] === 'PASS').length + '/' + results.length + ' PASS');
  fs.writeFileSync(SHOTS + '/e2e_exam_them.json', JSON.stringify(results, null, 1));
})();
