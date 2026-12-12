// Run with:  node tests/timer.test.js     (forces Cairo time so DST cases are real)
process.env.TZ = 'Africa/Cairo';
const assert = require('assert');
const C = require('../core.js');

let passed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok  - ' + name); } catch (e) { console.error('FAIL  - ' + name + '\n        ' + e.message); process.exitCode = 1; } }
const at = (s) => new Date(s).getTime();          // local time strings, e.g. '2026-12-12T09:00'
const OPT = { breakMin: 0, rate: 30 };

console.log('Timer logic');
test('simple session -> record on the start date, exact minutes', () => {
  const { rec } = C.sessionToRecord(at('2026-12-12T12:33:41'), at('2026-12-12T21:09:12'), OPT);
  assert.strictEqual(rec.date, '2026-12-12');
  assert.strictEqual(C.minToHHMM(rec.start), '12:33');
  assert.strictEqual(C.minToHHMM(rec.end), '21:09');
  assert.strictEqual(rec.source, 'timer');
  assert.strictEqual(C.recMinutes(rec), 8 * 60 + 36);
  assert.strictEqual(C.fmtMoney(C.recEarnings(rec)), '258');
});
test('seconds are floored to the minute (never rounded up)', () => {
  const { rec } = C.sessionToRecord(at('2026-12-12T09:00:59'), at('2026-12-12T09:02:01'), OPT);
  assert.strictEqual(C.recMinutes(rec), 2);
});
test('break and rate are applied', () => {
  const { rec } = C.sessionToRecord(at('2026-12-12T09:00'), at('2026-12-12T17:30'), { breakMin: 30, rate: 40 });
  assert.strictEqual(C.recMinutes(rec), 480);
  assert.strictEqual(C.fmtMoney(C.recEarnings(rec)), '320');
});
test('session crossing midnight belongs to the start date', () => {
  const { rec } = C.sessionToRecord(at('2026-12-12T22:00'), at('2026-12-13T02:15'), OPT);
  assert.strictEqual(rec.date, '2026-12-12');
  assert.strictEqual(C.minToHHMM(rec.start), '22:00');
  assert.strictEqual(C.minToHHMM(rec.end), '02:15');
  assert.strictEqual(C.recMinutes(rec), 4 * 60 + 15);
});
test('session crossing month and year end', () => {
  const { rec } = C.sessionToRecord(at('2026-12-31T23:00'), at('2027-01-01T07:00'), OPT);
  assert.strictEqual(rec.date, '2026-12-31');
  assert.strictEqual(C.recMinutes(rec), 480);
});
test('under one minute is rejected', () => {
  assert.strictEqual(C.sessionToRecord(at('2026-12-12T09:00:00'), at('2026-12-12T09:00:45'), OPT).error, 'short');
  assert.strictEqual(C.sessionToRecord(at('2026-12-12T09:00:00'), at('2026-12-12T08:00:00'), OPT).error, 'short'); // clock moved back
});
test('24 hours or more needs manual handling', () => {
  const r = C.sessionToRecord(at('2026-12-12T09:00'), at('2026-12-13T09:00'), OPT);
  assert.strictEqual(r.error, 'long');
  assert.strictEqual(r.date, '2026-12-12');
  assert.strictEqual(C.sessionToRecord(at('2026-12-12T09:00'), at('2026-12-13T08:59'), OPT).error, undefined);
});
test('elapsed time comes from timestamps (closed for 3h => +3h)', () => {
  const start = at('2026-12-12T09:00:00');
  assert.strictEqual(C.fmtClock(C.elapsedMs(start, at('2026-12-12T09:00:07'))), '00:00:07');
  assert.strictEqual(C.fmtClock(C.elapsedMs(start, at('2026-12-12T12:05:09'))), '03:05:09');
  assert.strictEqual(C.fmtClock(C.elapsedMs(start, start - 5000)), '00:00:00'); // never negative
  assert.strictEqual(C.fmtClock(C.elapsedMs(start, at('2026-12-13T12:00:00'))), '27:00:00');
});
test('DST: night shift over the spring clock change uses real elapsed time', () => {
  // Cairo jumps 00:00 -> 01:00 on 2026-04-24. 22:00 -> 06:00 is 7 real hours, not 8.
  const { rec } = C.sessionToRecord(at('2026-04-23T22:00'), at('2026-04-24T06:00'), OPT);
  assert.strictEqual(C.recMinutes(rec), 7 * 60);
  assert.strictEqual(C.minToHHMM(rec.start), '22:00');
  assert.strictEqual(C.minToHHMM(rec.end), '06:00');
  // a manual record with the same clock times has no timestamps and uses the clock difference
  const manual = { date: '2026-04-23', start: 22 * 60, end: 6 * 60, breakMin: 0, rate: 30 };
  assert.strictEqual(C.recMinutes(manual), 8 * 60);
});
test('DST: same clock minute after the autumn change is flagged, not stored wrongly', () => {
  // 2026-10-30 00:00 -> 2026-10-29 23:00 (clocks go back). 23:30 (+03) to 23:30 (+02) is 60 real minutes.
  const r = C.sessionToRecord(Date.parse('2026-10-29T20:30:00Z'), Date.parse('2026-10-29T21:30:00Z'), OPT);
  assert.strictEqual(r.error, 'ambiguous');
});
test('editing away the timestamps falls back to clock times', () => {
  const { rec } = C.sessionToRecord(at('2026-12-12T09:00'), at('2026-12-12T17:00'), OPT);
  const edited = Object.assign({}, rec, { end: 18 * 60 }); delete edited.startTs; delete edited.endTs;
  assert.strictEqual(C.recMinutes(edited), 9 * 60);
});
test('timer records feed weekly and monthly totals like any other', () => {
  const a = C.sessionToRecord(at('2026-12-12T09:00'), at('2026-12-12T17:00'), OPT).rec;
  const b = C.sessionToRecord(at('2026-12-13T22:00'), at('2026-12-14T02:00'), OPT).rec;
  const manual = { date: '2026-12-15', start: 540, end: 1020, breakMin: 0, rate: 30 };
  const all = [a, b, manual];
  const wk = C.weekDays('2026-12-13', 6);
  const week = C.summarize(C.inRange(all, wk[0], wk[6]));
  assert.strictEqual(week.minutes, (8 + 4 + 8) * 60);
  assert.strictEqual(week.days, 3);
  assert.strictEqual(C.fmtMoney(week.earnings), '600');
  assert.strictEqual(C.summarize(C.inMonth(all, '2026-12')).minutes, 20 * 60);
});

console.log('\n' + passed + ' timer tests passed' + (process.exitCode ? ' (with failures)' : ''));
