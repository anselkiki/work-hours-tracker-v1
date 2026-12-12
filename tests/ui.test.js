// End-to-end UI test.  Usage:  node tests/ui.test.js   (starts its own static server)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});

let n = 0;
async function step(name, fn) { try { await fn(); n++; console.log('  ok  - ' + name); } catch (e) { console.error('FAIL  - ' + name + '\n        ' + e.message); process.exitCode = 1; } }

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Africa/Cairo', acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.install({ time: new Date('2026-12-09T12:00:00+02:00') }); // fixed 'today' so the test is repeatable
  await page.goto(url);

  const txt = (sel) => page.locator(sel).first().innerText();
  const cards = async () => (await page.locator('#cards .big').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim().replace(/\s*(EGP)/, ' $1'));
  const SAMPLE = '12:33pm to 9:09pm\n12:12pm to 8:12pm\n12:09pm to 8:09pm\n12:37pm to 9:02pm\n12:47pm to 8:00pm';

  await step('starts empty with default wage 30 EGP', async () => {
    const c = await cards();
    assert.strictEqual(c[0], '0h 00m'); assert.strictEqual(c[1], '0 EGP'); assert.strictEqual(c[3], '30 EGP/h');
  });

  await step('live preview of pasted periods', async () => {
    await page.fill('#baseDate', '2026-12-05');
    await page.fill('#bulk', SAMPLE);
    assert.strictEqual(await page.locator('#preview li').count(), 5);
    assert.ok((await txt('#preview li')).includes('8h 36m'));
    assert.ok((await txt('#addBulk')).includes('5'));
  });

  await step('add 5 periods -> weekly cards update', async () => {
    await page.click('#addBulk');
    const c = await cards();
    assert.strictEqual(c[0], '40h 14m'); assert.strictEqual(c[1], '1,207 EGP'); assert.strictEqual(c[2], '5');
    assert.ok((await page.locator('#cards .sub').nth(2).innerText()).includes('8h 03m'));
    assert.strictEqual(await page.locator('#table .tr.rec').count(), 5);
    assert.ok((await txt('#table .tr.total')).includes('1,207'));
  });

  await step('daily earnings per row', async () => {
    const first = await page.locator('#table .tr.rec').first().innerText();
    assert.ok(first.includes('12:33 PM') && first.includes('9:09 PM') && first.includes('8h 36m') && first.includes('258'));
  });

  await step('monthly panel (December)', async () => {
    const m = await txt('#monthPanel .stats3');
    assert.ok(m.includes('40h 14m') && m.includes('1,207'));
  });

  await step('duplicates are blocked', async () => {
    await page.fill('#bulk', '12:33pm to 9:09pm');
    await page.fill('#baseDate', '2026-12-05');
    assert.ok(await page.locator('#addBulk').isDisabled());
    await page.fill('#bulk', '');
    assert.strictEqual(await page.locator('#table .tr.rec').count(), 5);
  });

  await step('invalid lines flagged, valid ones still added', async () => {
    await page.fill('#baseDate', '2026-12-10');
    await page.fill('#bulk', 'sick\n10pm to 2am');
    assert.strictEqual(await page.locator('#preview .tag.err').count(), 1);
    await page.click('#addBulk');
    const c = await cards();
    assert.strictEqual(c[0], '44h 14m'); // +4h overnight shift
    assert.strictEqual(c[1], '1,327 EGP');
    assert.ok((await page.locator('#table .xmid', { hasText: '+1' }).count()) === 1);
  });

  await step('edit a record (manual form) and recalc', async () => {
    await page.locator('#table [data-edit]').first().click();
    await page.fill('#fStart', '12:00'); await page.fill('#fEnd', '20:00');
    assert.ok((await txt('#fCalc')).includes('8h 00m'));
    await page.click('#editForm button[type=submit]');
    const first = await page.locator('#table .tr.rec').first().innerText();
    assert.ok(first.includes('12:00 PM') && first.includes('8:00 PM') && first.includes('240'));
    assert.strictEqual((await cards())[0], '43h 38m');
  });

  await step('editing into a duplicate is rejected', async () => {
    await page.locator('#table [data-edit]').nth(1).click();
    await page.fill('#fStart', '12:00'); await page.fill('#fEnd', '20:00'); // same date? row 2 is a different date
    await page.fill('#fDate', '2026-12-05');
    await page.click('#editForm button[type=submit]');
    assert.ok((await txt('#fErr')).length > 0);
    await page.click('#fCancel');
  });

  await step('manual add with break and custom rate', async () => {
    await page.click('#manualBtn');
    await page.fill('#fDate', '2026-12-11'); await page.fill('#fStart', '09:00'); await page.fill('#fEnd', '17:30');
    await page.fill('#fBreak', '30'); await page.fill('#fRate', '40');
    assert.ok((await txt('#fCalc')).includes('8h 00m') && (await txt('#fCalc')).includes('320'));
    await page.click('#editForm button[type=submit]');
    assert.strictEqual((await cards())[0], '51h 38m');
    assert.strictEqual((await cards())[1], '1,629 EGP'); // 720+252.5+216.5+120 + 8h*40
  });

  await step('delete + undo', async () => {
    const before = await cards();
    await page.locator('#table [data-del]').last().click();
    assert.notDeepStrictEqual(await cards(), before);
    await page.click('#toastAct');
    assert.deepStrictEqual(await cards(), before);
    await page.locator('#table [data-del]').last().click(); // delete for real
    assert.strictEqual(await page.locator('#table .tr.rec').count(), 6);
  });

  await step('previous / next week navigation', async () => {
    await page.click('#prevWeek');
    assert.strictEqual((await cards())[0], '0h 00m');
    await page.click('#nextWeek');
    assert.strictEqual((await cards())[2] !== '0', true);
  });

  await step('data persists after reload', async () => {
    const before = await cards();
    await page.reload();
    assert.deepStrictEqual(await cards(), before);
  });

  await step('CSV export has BOM, rows and total', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportWeek')]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    assert.ok(csv.startsWith('﻿Date,Day,Start,End'));
    assert.ok(csv.includes('2026-12-05,Saturday,12:00 PM,8:00 PM,0,8.0000,8h 00m,30,240.00'));
    assert.ok(/TOTAL/.test(csv));
    assert.ok(dl.suggestedFilename().startsWith('work-hours_2026-12-05_to_2026-12-11'));
  });

  await step('settings: wage 35 + apply to all, 24-hour, currency', async () => {
    await page.click('#settingsBtn');
    await page.fill('#sRate', '35'); await page.fill('#sCur', 'EGP');
    await page.check('#sApply'); await page.selectOption('#sFmt', '24');
    await page.click('#setForm button[type=submit]');
    const c = await cards();
    assert.strictEqual(c[3], '35 EGP/h');
    const hrs = (await page.locator('#cards .big').first().innerText());
    assert.ok((await txt('#table .tr.rec')).includes('12:00'));
    // earnings = hours * 35 exactly
    const m = /(\d+)h (\d+)m/.exec(hrs); const exp = (+m[1] + +m[2] / 60) * 35;
    const got = parseFloat(c[1].replace(/[^\d.]/g, ''));
    assert.ok(Math.abs(got - exp) < 0.01, got + ' vs ' + exp);
  });

  await step('week start Sunday regroups the week', async () => {
    await page.click('#settingsBtn'); await page.selectOption('#sWeek', '0');
    await page.click('#setForm button[type=submit]');
    assert.ok((await txt('#weekRange')).includes('Dec'));
    await page.click('#settingsBtn'); await page.selectOption('#sWeek', '6');
    await page.click('#setForm button[type=submit]');
  });

  await step('Arabic + RTL', async () => {
    await page.click('#langBtn');
    assert.strictEqual(await page.evaluate(() => document.documentElement.dir), 'rtl');
    assert.strictEqual(await page.evaluate(() => document.documentElement.lang), 'ar');
    assert.ok((await txt('#cards')).includes('ج.م'));
    await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'ar.png'), fullPage: true });
    await page.click('#langBtn');
    assert.strictEqual(await page.evaluate(() => document.documentElement.dir), 'ltr');
  });

  await step('dark / light theme toggle', async () => {
    const a = await page.evaluate(() => document.documentElement.dataset.theme);
    await page.click('#themeBtn');
    const b = await page.evaluate(() => document.documentElement.dataset.theme);
    assert.notStrictEqual(a, b);
  });

  await step('mobile layout has no horizontal scroll', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    assert.ok(!over);
    await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  await step('PWA: manifest, icons, service worker, offline reload', async () => {
    const mf = await (await page.request.get(url + 'manifest.webmanifest')).json();
    assert.strictEqual(mf.display, 'standalone');
    for (const i of mf.icons) assert.strictEqual((await page.request.get(url + i.src)).status(), 200);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by SW
    await page.evaluate(() => navigator.serviceWorker.ready);
    const before = await cards();
    await ctx.setOffline(true);
    await page.reload();
    assert.deepStrictEqual(await cards(), before);
    await ctx.setOffline(false);
  });

  await step('no console / page errors', async () => { assert.deepStrictEqual(errors, []); });

  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'light.png'), fullPage: true });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'dark.png'), fullPage: true });

  await browser.close(); server.close();
  console.log('\n' + n + ' UI checks passed' + (process.exitCode ? ' (with failures)' : ''));
})();
