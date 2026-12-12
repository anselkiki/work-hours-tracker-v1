// Run with:  node tests/core.test.js
const assert = require('assert');
const C = require('../core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  - ' + name); }
  catch (e) { console.error('FAIL  - ' + name + '\n        ' + e.message); process.exitCode = 1; }
}
const mins = (t) => { const r = C.parseRange(t); return C.netMinutes(r.start, r.end, 0); };

console.log('Parsing & duration');
test('the five sample periods', () => {
  assert.strictEqual(mins('12:33pm to 9:09pm'), 8 * 60 + 36);
  assert.strictEqual(mins('12:12pm to 8:12pm'), 480);
  assert.strictEqual(mins('12:09pm to 8:09pm'), 480);
  assert.strictEqual(mins('12:37pm to 9:02pm'), 8 * 60 + 25);
  assert.strictEqual(mins('12:47pm to 8:00pm'), 7 * 60 + 13);
});
test('spacing / case / separators', () => {
  assert.strictEqual(mins('12:33 PM - 9:09 PM'), 516);
  assert.strictEqual(mins('12:33PM–9:09PM'), 516);
  assert.strictEqual(mins('12:33 p.m. until 9:09 p.m.'), 516);
  assert.strictEqual(mins('9am to 5pm'), 480);
});
test('24-hour format', () => {
  assert.strictEqual(mins('09:00 to 17:30'), 510);
  assert.strictEqual(mins('13:05-21:50'), 525);
});
test('12am / 12pm edge cases', () => {
  assert.strictEqual(mins('12:00am to 8:00am'), 480);
  assert.strictEqual(mins('12:00pm to 1:00pm'), 60);
  assert.strictEqual(mins('11:30am to 12:30pm'), 60);
});
test('shifts crossing midnight', () => {
  assert.strictEqual(mins('10:00pm to 2:00am'), 240);
  assert.strictEqual(mins('22:00 to 06:30'), 510);
  assert.strictEqual(mins('11:59pm to 12:01am'), 2);
});
test('Arabic digits and ص / م', () => {
  assert.strictEqual(mins('٩:٠٠ ص إلى ٥:٣٠ م'), 510);
  assert.strictEqual(mins('12:33م الى 9:09م'), 516);
});
test('rejects nonsense', () => {
  assert.strictEqual(C.parseRange('hello'), null);
  assert.strictEqual(C.parseRange('13:00pm to 5pm'), null);
  assert.strictEqual(C.parseRange('9:75am to 5pm'), null);
  assert.strictEqual(C.parseRange('25:00 to 5:00'), null);
});
test('break is deducted and never goes negative', () => {
  assert.strictEqual(C.netMinutes(540, 1020, 30), 450);
  assert.strictEqual(C.netMinutes(540, 560, 60), 0);
});

console.log('Money');
test('salary from exact minutes (no rounding of time)', () => {
  const recs = ['12:33pm to 9:09pm', '12:12pm to 8:12pm', '12:09pm to 8:09pm', '12:37pm to 9:02pm', '12:47pm to 8:00pm']
    .map((t, i) => { const r = C.parseRange(t); return { date: C.addDays('2026-12-05', i), start: r.start, end: r.end, breakMin: 0, rate: 30 }; });
  const s = C.summarize(recs);
  assert.strictEqual(s.minutes, 2414);               // 40h 14m
  assert.strictEqual(s.days, 5);
  assert.strictEqual(C.fmtMoney(s.earnings), '1,207'); // 2414/60*30 = 1207 exactly
  assert.strictEqual(C.fmtDuration(s.minutes), '40h 14m');
  assert.strictEqual(C.fmtHoursDecimal(s.minutes), '40.23');
  assert.ok(Math.abs(s.avgMinutes - 482.8) < 1e-9);
});
test('two decimals only when needed', () => {
  assert.strictEqual(C.fmtMoney(1207), '1,207');
  assert.strictEqual(C.fmtMoney(1207.5), '1,207.50');
  assert.strictEqual(C.fmtMoney(0), '0');
  assert.strictEqual(C.fmtMoney(1.005), '1.01');
  assert.strictEqual(C.fmtMoney(258.0 + 0.0049), '258');
  assert.strictEqual(C.fmtMoney(8 * 60 + 36 > 0 ? C.earnings(516, 30) : 0), '258');
  assert.strictEqual(C.fmtMoney(C.earnings(505, 30)), '252.50');
  assert.strictEqual(C.fmtMoney(C.earnings(433, 30)), '216.50');
  assert.strictEqual(C.fmtMoney(C.earnings(1, 30)), '0.50');
  assert.strictEqual(C.fmtMoney(C.earnings(7, 30)), '3.50');
  assert.strictEqual(C.fmtMoney(C.earnings(3, 31.5)), '1.58'); // 1.575 -> 1.58
});
test('per-record rate snapshot', () => {
  const a = { date: '2026-12-05', start: 540, end: 1020, breakMin: 0, rate: 30 };
  const b = { date: '2026-12-06', start: 540, end: 1020, breakMin: 0, rate: 40 };
  assert.strictEqual(C.fmtMoney(C.summarize([a, b]).earnings), '560'); // 8*30 + 8*40
});
test('multiple shifts on one day count as one working day', () => {
  const s = C.summarize([
    { date: '2026-12-05', start: 480, end: 720, breakMin: 0, rate: 30 },
    { date: '2026-12-05', start: 780, end: 1020, breakMin: 0, rate: 30 }
  ]);
  assert.strictEqual(s.days, 1);
  assert.strictEqual(s.minutes, 480);
});

console.log('Dates, weeks, months');
test('2026-12-09 is a Wednesday', () => assert.strictEqual(C.weekdayOf('2026-12-09'), 3));
test('week start options', () => {
  assert.strictEqual(C.weekStartOf('2026-12-09', 6), '2026-12-05'); // Saturday
  assert.strictEqual(C.weekStartOf('2026-12-09', 0), '2026-12-06'); // Sunday
  assert.strictEqual(C.weekStartOf('2026-12-09', 1), '2026-12-07'); // Monday
  assert.strictEqual(C.weekStartOf('2026-12-05', 6), '2026-12-05'); // already the start
  assert.strictEqual(C.weekStartOf('2026-12-04', 6), '2026-11-28');
});
test('addDays crosses months/years/leap day', () => {
  assert.strictEqual(C.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(C.addDays('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(C.addDays('2026-03-01', -1), '2026-02-28');
});
test('DST-safe stepping through Egypt DST dates', () => {
  let d = '2026-04-20';
  for (let i = 0; i < 20; i++) d = C.addDays(d, 1);
  assert.strictEqual(d, '2026-05-10');
});
test('weekly vs monthly totals', () => {
  const mk = (date, start, end) => ({ date, start, end, breakMin: 0, rate: 30 });
  const recs = [
    mk('2026-11-30', 540, 1020),  // 8h  (Nov)
    mk('2026-12-01', 540, 1020),  // 8h
    mk('2026-12-05', 540, 1080),  // 9h
    mk('2026-12-09', 540, 1020),  // 8h
    mk('2027-01-02', 540, 1020)   // 8h  (Jan)
  ];
  const wk = C.weekDays('2026-12-09', 6); // Sat Dec 5 .. Fri Dec 11
  const week = C.summarize(C.inRange(recs, wk[0], wk[6]));
  assert.strictEqual(week.minutes, 17 * 60);
  assert.strictEqual(C.fmtMoney(week.earnings), '510');
  const dec = C.summarize(C.inMonth(recs, '2026-12'));
  assert.strictEqual(dec.minutes, 25 * 60);
  assert.strictEqual(C.fmtMoney(dec.earnings), '750');
  assert.strictEqual(dec.days, 3);
  assert.strictEqual(C.addMonths('2026-12', 1), '2027-01');
  assert.strictEqual(C.addMonths('2026-01', -1), '2025-12');
});

console.log('Bulk parsing');
const SAMPLE = '12:33pm to 9:09pm\n12:12pm to 8:12pm\n12:09pm to 8:09pm\n12:37pm to 9:02pm\n12:47pm to 8:00pm';
test('consecutive days from base date', () => {
  const items = C.parseBulk(SAMPLE, { baseDate: '2026-12-05', mode: 'consecutive', daysOff: [], rate: 30, breakMin: 0 });
  assert.deepStrictEqual(items.map(i => i.rec.date), ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
  assert.strictEqual(items.reduce((s, i) => s + i.minutes, 0), 2414);
});
test('days off are skipped (Thu+Fri off)', () => {
  const items = C.parseBulk(SAMPLE, { baseDate: '2026-12-05', mode: 'consecutive', daysOff: [4, 5], rate: 30, breakMin: 0 });
  // Sat 5, Sun 6, Mon 7, Tue 8, Wed 9 - none off
  assert.strictEqual(items[4].rec.date, '2026-12-09');
  const items2 = C.parseBulk(SAMPLE, { baseDate: '2026-12-08', mode: 'consecutive', daysOff: [4, 5], rate: 30, breakMin: 0 });
  // Tue 8, Wed 9, (Thu/Fri off) Sat 12, Sun 13, Mon 14
  assert.deepStrictEqual(items2.map(i => i.rec.date), ['2026-12-08', '2026-12-09', '2026-12-12', '2026-12-13', '2026-12-14']);
});
test('"same day" mode', () => {
  const items = C.parseBulk('9am to 12pm\n1pm to 5pm', { baseDate: '2026-12-05', mode: 'same', daysOff: [], rate: 30, breakMin: 0 });
  assert.deepStrictEqual(items.map(i => i.rec.date), ['2026-12-05', '2026-12-05']);
});
test('explicit dates override auto dating', () => {
  const txt = '2026-12-01 9am to 5pm\n5/12 10am to 6pm\n8/12/2026: 11am to 7pm\n9am to 5pm';
  const items = C.parseBulk(txt, { baseDate: '2026-12-05', mode: 'consecutive', daysOff: [], rate: 30, breakMin: 0 });
  assert.deepStrictEqual(items.map(i => i.rec.date), ['2026-12-01', '2026-12-05', '2026-12-08', '2026-12-09']);
  assert.strictEqual(items[0].minutes, 480);
});
test('invalid lines are reported, blank lines ignored', () => {
  const items = C.parseBulk('9am to 5pm\n\nsick day\n5pm to 5pm\n31/02/2026 9am to 5pm', { baseDate: '2026-12-05', mode: 'consecutive', daysOff: [], rate: 30, breakMin: 0 });
  assert.strictEqual(items.length, 4);
  assert.deepStrictEqual(items.map(i => i.ok), [true, false, false, false]);
  assert.deepStrictEqual(items.slice(1).map(i => i.error), ['badLine', 'zero', 'badDate']);
  assert.strictEqual(items[1].lineNo, 3);
});
test('duplicates flagged (vs existing and within the paste)', () => {
  const existing = [{ date: '2026-12-05', start: 540, end: 1020, breakMin: 0, rate: 30 }];
  const items = C.parseBulk('9am to 5pm\n9am to 5pm', { baseDate: '2026-12-05', mode: 'same', daysOff: [], rate: 30, breakMin: 0, existing });
  assert.deepStrictEqual(items.map(i => !!i.dup), [true, true]);
  const items2 = C.parseBulk('9am to 5pm\n9am to 5pm\n10am to 6pm', { baseDate: '2026-12-05', mode: 'same', daysOff: [], rate: 30, breakMin: 0 });
  assert.deepStrictEqual(items2.map(i => !!i.dup), [false, true, false]);
});
test('midnight-crossing flag and break snapshot', () => {
  const [it] = C.parseBulk('10pm to 6am', { baseDate: '2026-12-05', mode: 'same', daysOff: [], rate: 35, breakMin: 30 });
  assert.strictEqual(it.crossesMidnight, true);
  assert.strictEqual(it.minutes, 450);
  assert.strictEqual(it.rec.rate, 35);
  assert.strictEqual(it.rec.breakMin, 30);
});

console.log('Formatting');
test('time display', () => {
  assert.strictEqual(C.fmtTime(12 * 60 + 33, false, 'en'), '12:33 PM');
  assert.strictEqual(C.fmtTime(0, false, 'en'), '12:00 AM');
  assert.strictEqual(C.fmtTime(21 * 60 + 9, true, 'en'), '21:09');
  assert.strictEqual(C.fmtTime(9 * 60, false, 'ar'), '9:00 ص');
  assert.strictEqual(C.minToHHMM(C.hhmmToMin('07:05')), '07:05');
});
test('CSV escaping', () => {
  assert.strictEqual(C.toCsv([['a', 'b,c', 'd"e']]), 'a,"b,c","d""e"');
});

console.log('\n' + passed + ' tests passed' + (process.exitCode ? ' (with failures)' : ''));
