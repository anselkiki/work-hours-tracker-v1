// Browser test for the Work Timer.  Usage:  node tests/ui-timer.test.js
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
async function step(name, fn) { try { await fn(); n++; console.log('  ok  - ' + name); } catch (e) { console.error('FAIL  - ' + name + '\n        ' + e.message.split('\n').slice(0, 6).join('\n        ')); process.exitCode = 1; } }
const SHOTS = process.env.SHOTS || '/tmp';

// Version-1 data exactly as the previous app saved it (no "active", no "source").
const V1 = { records: [
  { id: 'a1', date: '2026-12-06', start: 12 * 60 + 33, end: 21 * 60 + 9, breakMin: 0, rate: 30 },
  { id: 'a2', date: '2026-12-07', start: 12 * 60 + 12, end: 20 * 60 + 12, breakMin: 0, rate: 30 }
], settings: { rate: 30, currency: 'EGP', weekStart: 6, breakMin: 0, lang: 'en', theme: 'light', use24: false, daysOff: [] } };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: 'Africa/Cairo', acceptDownloads: true });
  await ctx.addInitScript((v1) => { try { if (!localStorage.getItem('wht.v1')) localStorage.setItem('wht.v1', JSON.stringify(v1)); } catch (e) {} }, V1);
  const errors = [];

  async function open(iso) {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.clock.install({ time: new Date(iso) });
    await page.clock.setFixedTime(new Date(iso));
    await page.goto(url);
    return page;
  }
  const setNow = (page, iso) => page.clock.setFixedTime(new Date(iso));
  const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('wht.v1')));
  const cards = async (page) => (await page.locator('#cards .big').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim().replace(/\s*(EGP)/, ' $1'));
  const clockText = (page) => page.locator('#tClock').innerText();
  const waitClock = (page, re) => page.waitForFunction((src) => new RegExp(src).test((document.getElementById('tClock') || {}).textContent || ''), re.source, { timeout: 5000 });

  let page = await open('2026-12-12T08:00:00+02:00');

  await step('old (v1) data loads untouched; timer idle with Start button', async () => {
    assert.strictEqual(await page.locator('#startBtn').count(), 1);
    assert.strictEqual(await page.locator('#endBtn').count(), 0);
    const s = await stored(page);
    assert.strictEqual(s.records.length, 2); assert.strictEqual(s.settings.rate, 30);
    await page.click('#prevWeek'); // Dec 5-11 holds the two old records
    assert.strictEqual(await page.locator('#table .tr.rec').count(), 2);
    assert.strictEqual((await cards(page))[0], '16h 36m');
    await page.click('#todayBtn');
  });

  await step('Start work records exact start time and shows live timer', async () => {
    await setNow(page, '2026-12-12T09:00:00+02:00');
    await page.click('#startBtn');
    await page.waitForSelector('#endBtn');
    assert.strictEqual(await page.locator('#startBtn').count(), 0);
    const s = await stored(page);
    assert.strictEqual(s.active.startTs, Date.parse('2026-12-12T09:00:00+02:00'));
    assert.ok((await page.locator('#timerPanel').innerText()).includes('9:00 AM'));
    await setNow(page, '2026-12-12T11:05:09+02:00');
    await waitClock(page, /^02:05:(09|1\d)$/);
    assert.ok((await page.title()).startsWith('● 02:05'));
    assert.ok((await page.locator('#tEst').innerText()).includes('62.50')); // 2h05m * 30
  });

  await step('cannot start a second session (other window already started)', async () => {
    const second = await open('2026-12-12T11:06:00+02:00');   // opens with active session restored
    assert.strictEqual(await second.locator('#startBtn').count(), 0);
    assert.strictEqual(await second.locator('#endBtn').count(), 1);
    await second.close();
  });

  await step('stale idle window cannot overwrite an active session', async () => {
    // simulate: clear active only in memory of a stale page by loading before start
    const fresh = await ctx.newPage();
    await fresh.clock.install({ time: new Date('2026-12-12T11:07:00+02:00') });
    await fresh.goto(url);
    // pretend this window is stale: put it in the idle UI state without touching storage
    await fresh.evaluate(() => { document.getElementById('timerPanel').innerHTML = '<button class="btn start" id="startBtn">x</button>'; });
    const before = (await stored(page)).active.startTs;
    await fresh.click('#startBtn');
    assert.strictEqual((await stored(page)).active.startTs, before);   // unchanged
    await fresh.close();
  });

  await step('refresh during a session keeps it and the right elapsed time', async () => {
    await setNow(page, '2026-12-12T12:30:30+02:00');
    await page.reload();
    await setNow(page, '2026-12-12T12:30:30+02:00');
    await waitClock(page, /^03:30:3\d$/);
    assert.strictEqual(await page.locator('#endBtn').count(), 1);
  });

  await step('close and reopen the app hours later', async () => {
    await page.close();
    page = await open('2026-12-12T15:45:00+02:00');
    await waitClock(page, /^06:45:0\d$/);
    assert.ok((await page.locator('#timerPanel').innerText()).includes('9:00 AM'));
  });

  await step('End work saves the session into history with correct totals', async () => {
    await setNow(page, '2026-12-12T17:00:00+02:00');
    await page.click('#endBtn');
    await page.waitForSelector('#startBtn');
    assert.strictEqual((await stored(page)).active, null);
    const c = await cards(page);
    assert.strictEqual(c[0], '8h 00m'); assert.strictEqual(c[1], '240 EGP'); assert.strictEqual(c[2], '1');
    const row = await page.locator('#table .tr.rec').first().innerText();
    assert.ok(row.includes('9:00 AM') && row.includes('5:00 PM') && row.includes('8h 00m') && row.includes('240'));
    assert.strictEqual(await page.locator('#table .tbadge').count(), 1);
    assert.ok((await page.locator('#toast').innerText()).includes('8h 00m'));
  });

  await step('break + rate from settings are applied to the next session', async () => {
    await page.click('#settingsBtn'); await page.fill('#sBreak', '30'); await page.fill('#sRate', '40');
    await page.click('#setForm button[type=submit]');
    await setNow(page, '2026-12-13T09:00:00+02:00'); await page.click('#startBtn'); await page.waitForSelector('#endBtn');
    await setNow(page, '2026-12-13T17:30:00+02:00'); await page.click('#endBtn'); await page.waitForSelector('#startBtn');
    const rec = (await stored(page)).records.find((r) => r.date === '2026-12-13');
    assert.strictEqual(rec.breakMin, 30); assert.strictEqual(rec.rate, 40);
    // week: 8h*30 + (8.5h-0.5h)*40 = 240 + 320, previous Saturday record keeps rate 30
    const c = await cards(page);
    assert.strictEqual(c[0], '16h 00m'); assert.strictEqual(c[1], '560 EGP');
  });

  await step('session crossing midnight is stored on the start date', async () => {
    await page.click('#settingsBtn'); await page.fill('#sBreak', '0'); await page.fill('#sRate', '30');
    await page.click('#setForm button[type=submit]');
    await setNow(page, '2026-12-14T22:00:00+02:00'); await page.click('#startBtn'); await page.waitForSelector('#endBtn');
    await setNow(page, '2026-12-15T02:15:00+02:00');
    await page.reload(); await setNow(page, '2026-12-15T02:15:00+02:00'); await waitClock(page, /^04:15:0\d$/);
    await page.click('#endBtn'); await page.waitForSelector('#startBtn');
    const rec = (await stored(page)).records.find((r) => r.date === '2026-12-14');
    assert.ok(rec, 'record should be dated Dec 14');
    assert.ok(rec.end < rec.start);
    const row = page.locator('#table .tr.rec', { hasText: '10:00 PM' });
    assert.ok((await row.innerText()).includes('4h 15m') && (await row.innerText()).includes('+1'));
  });

  await step('month panel includes timer sessions', async () => {
    const m = await page.locator('#monthPanel .stats3').innerText();
    // old 16h36m + 8h + 8h + 4h15m = 36h 51m
    assert.ok(m.includes('36h 51m'), m);
  });

  await step('edit a timer session: recalculates, keeps timer badge, drops exact timestamps', async () => {
    await page.locator('#table .tr.rec', { hasText: '10:00 PM' }).locator('[data-edit]').click();
    await page.fill('#fEnd', '03:00');
    await page.click('#editForm button[type=submit]');
    const row = page.locator('#table .tr.rec', { hasText: '10:00 PM' });
    assert.ok((await row.innerText()).includes('5h 00m'));
    assert.strictEqual(await row.locator('.tbadge').count(), 1);
    const rec = (await stored(page)).records.find((r) => r.date === '2026-12-14');
    assert.strictEqual(rec.startTs, undefined); assert.strictEqual(rec.endTs, undefined); assert.strictEqual(rec.source, 'timer');
  });

  await step('delete a timer session, then undo', async () => {
    const before = await cards(page);
    await page.locator('#table .tr.rec', { hasText: '10:00 PM' }).locator('[data-del]').click();
    assert.notDeepStrictEqual(await cards(page), before);
    await page.click('#toastAct');
    assert.deepStrictEqual(await cards(page), before);
  });

  await step('session of 24h+ opens the fix dialog and keeps the timer until saved', async () => {
    await setNow(page, '2026-12-16T09:00:00+02:00'); await page.click('#startBtn'); await page.waitForSelector('#endBtn');
    await setNow(page, '2026-12-17T10:00:00+02:00');
    await page.click('#endBtn');
    await page.waitForSelector('#editDlg[open]');
    assert.ok((await page.locator('#fErr').innerText()).length > 5);
    await page.click('#fCancel');
    assert.ok((await stored(page)).active, 'timer must still be running after cancel');
    await page.click('#endBtn'); await page.waitForSelector('#editDlg[open]');
    await page.fill('#fEnd', '17:30');
    await page.click('#editForm button[type=submit]');
    assert.strictEqual((await stored(page)).active, null);
    const rec = (await stored(page)).records.find((r) => r.date === '2026-12-16');
    assert.strictEqual(rec.source, 'timer'); assert.strictEqual(rec.end, 17 * 60 + 30);
  });

  await step('under a minute is discarded, not saved', async () => {
    const count = (await stored(page)).records.length;
    await setNow(page, '2026-12-18T09:00:00+02:00'); await page.click('#startBtn'); await page.waitForSelector('#endBtn');
    await setNow(page, '2026-12-18T09:00:20+02:00'); await page.click('#endBtn'); await page.waitForSelector('#startBtn');
    assert.strictEqual((await stored(page)).records.length, count);
  });

  await step('CSV export includes timer sessions', async () => {
    if (await page.locator('#todayBtn').isVisible()) await page.click('#todayBtn');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    assert.ok(csv.includes('2026-12-12,Saturday,9:00 AM,5:00 PM,0,8.0000,8h 00m,30,240.00'), csv);
    assert.ok(csv.includes('2026-12-16'));
  });

  await step('backup then wipe then restore keeps timer sessions', async () => {
    await page.click('#settingsBtn');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#bkExport')]);
    const file = await dl.path(); const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(backup.records.some((r) => r.source === 'timer' && r.startTs));
    page.once('dialog', (d) => d.accept()); await page.click('#bkWipe');
    assert.strictEqual((await stored(page)).records.length, 0);
    await page.click('#settingsBtn');
    page.once('dialog', (d) => d.accept());
    await page.setInputFiles('#bkFile', file);
    await page.waitForFunction(() => window.__wht.state().records.length > 0);
    const s = await stored(page);
    assert.ok(s.records.some((r) => r.source === 'timer' && r.startTs && r.endTs));
    assert.strictEqual(s.records.length, backup.records.length);
    if (await page.locator('#setDlg[open]').count()) await page.click('#sCancel');
  });

  await step('Arabic RTL timer (idle and active) and English again', async () => {
    await page.click('#langBtn');
    assert.ok((await page.locator('#timerPanel').innerText()).includes('ابدأ العمل'));
    await setNow(page, '2026-12-19T09:00:00+02:00'); await page.click('#startBtn'); await page.waitForSelector('#endBtn');
    assert.ok((await page.locator('#timerPanel').innerText()).includes('أنهِ العمل'));
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.getElementById('tClock')).direction), 'ltr');
    assert.strictEqual(await page.evaluate(() => document.documentElement.dir), 'rtl');
    await setNow(page, '2026-12-19T10:20:00+02:00'); await waitClock(page, /^01:20:0\d$/);
    await page.screenshot({ path: path.join(SHOTS, 'timer-ar-active.png'), clip: { x: 0, y: 0, width: 1280, height: 420 } });
    await page.click('#langBtn');
    assert.ok((await page.locator('#timerPanel').innerText()).includes('End work'));
  });

  await step('dark theme + mobile layout of the active timer', async () => {
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    await page.screenshot({ path: path.join(SHOTS, 'timer-dark-active.png'), clip: { x: 0, y: 0, width: 1280, height: 420 } });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)));
    await page.screenshot({ path: path.join(SHOTS, 'timer-mobile-active.png'), clip: { x: 0, y: 0, width: 390, height: 640 } });
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  await step('works offline with an active session (service worker v2)', async () => {
    await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    await page.evaluate(() => navigator.serviceWorker.ready);
    const keys = await page.evaluate(() => caches.keys());
    assert.ok(keys.includes('work-hours-v2'), keys.join());
    await page.reload(); await page.evaluate(() => navigator.serviceWorker.ready);
    await ctx.setOffline(true);
    await page.reload(); await setNow(page, '2026-12-19T11:00:00+02:00');
    await waitClock(page, /^02:00:0\d$/);
    await ctx.setOffline(false);
  });

  await step('no console / page errors', async () => { assert.deepStrictEqual(errors, []); });

  await browser.close(); server.close();
  console.log('\n' + n + ' timer UI checks passed' + (process.exitCode ? ' (with failures)' : ''));
})();
