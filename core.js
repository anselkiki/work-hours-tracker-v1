/* Work Hours Tracker - core logic (no DOM, fully testable in Node).
 * All times are minutes since midnight. All dates are 'YYYY-MM-DD' strings.
 * Date math uses UTC internally so daylight-saving changes can never shift a day.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- small helpers ---------- */
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };

  function normalizeDigits(s) {
    return String(s)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/：/g, ':');
  }

  /* ---------- dates ---------- */
  function isValidYmd(y, m, d) {
    if (m < 1 || m > 12 || d < 1 || y < 1970 || y > 2200) return false;
    var dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  function toYmd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    return isValidYmd(y, mo, d) ? { y: y, m: mo, d: d } : null;
  }
  function ymdToUtc(s) { var p = parseYmd(s); return Date.UTC(p.y, p.m - 1, p.d); }
  function utcToYmd(ms) {
    var dt = new Date(ms);
    return toYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  function addDays(s, n) { return utcToYmd(ymdToUtc(s) + n * 86400000); }
  /** 0 = Sunday ... 6 = Saturday */
  function weekdayOf(s) { return new Date(ymdToUtc(s)).getUTCDay(); }
  function todayYmd(now) {
    var d = now || new Date();
    return toYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()); // local date
  }
  function weekStartOf(s, weekStartDay) {
    var diff = (weekdayOf(s) - weekStartDay + 7) % 7;
    return addDays(s, -diff);
  }
  function weekDays(s, weekStartDay) {
    var start = weekStartOf(s, weekStartDay), out = [];
    for (var i = 0; i < 7; i++) out.push(addDays(start, i));
    return out;
  }
  function monthKey(s) { return s.slice(0, 7); } // 'YYYY-MM'
  function addMonths(key, n) {
    var y = +key.slice(0, 4), m = +key.slice(5, 7) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + pad(m + 1);
  }

  /* ---------- time parsing ---------- */
  var TIME = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?|\\u0635|\\u0645)?';
  var SEP = '(?:to|until|till|->|[-\\u2013\\u2014\\u2192]|\\u0625\\u0644\\u0649|\\u0627\\u0644\\u0649|\\u062D\\u062A\\u0649)';
  var RANGE_RE = new RegExp('^\\s*' + TIME + '\\s*' + SEP + '\\s*' + TIME + '\\s*$', 'i');

  function toMinutes(h, mi, mer) {
    h = +h; mi = mi === undefined || mi === '' ? 0 : +mi;
    if (mi > 59) return null;
    if (mer) {
      var isPm = /^(p|م)/i.test(mer);
      if (h < 1 || h > 12) return null;
      h = (h % 12) + (isPm ? 12 : 0);
    } else if (h > 23) {
      if (h === 24 && mi === 0) h = 0; else return null;
    }
    return h * 60 + mi;
  }

  /** Parse "12:33pm to 9:09pm" -> {start, end} in minutes, or null. */
  function parseRange(text) {
    var m = RANGE_RE.exec(normalizeDigits(text));
    if (!m) return null;
    var a = toMinutes(m[1], m[2], m[3]);
    var b = toMinutes(m[4], m[5], m[6]);
    if (a === null || b === null) return null;
    return { start: a, end: b };
  }

  /** Gross minutes between start and end; end <= start means the shift crosses midnight. */
  function grossMinutes(start, end) {
    if (start === end) return 0; // treated as invalid by callers
    var d = end - start;
    if (d < 0) d += 1440;
    return d;
  }
  function netMinutes(start, end, breakMin) {
    return Math.max(0, grossMinutes(start, end) - (breakMin || 0));
  }

  /* ---------- time <-> string ---------- */
  function minToHHMM(min) { return pad(Math.floor(min / 60) % 24) + ':' + pad(min % 60); }
  function hhmmToMin(s) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(s || '');
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    return +m[1] * 60 + +m[2];
  }
  function fmtTime(min, use24, lang) {
    var h = Math.floor(min / 60) % 24, m = min % 60;
    if (use24) return pad(h) + ':' + pad(m);
    var pm = h >= 12, h12 = h % 12 === 0 ? 12 : h % 12;
    var suffix = lang === 'ar' ? (pm ? 'م' : 'ص') : (pm ? 'PM' : 'AM');
    return h12 + ':' + pad(m) + ' ' + suffix;
  }
  function fmtDuration(min, lang) {
    var h = Math.floor(min / 60), m = Math.round(min - h * 60);
    var uh = lang === 'ar' ? 'س' : 'h', um = lang === 'ar' ? 'د' : 'm';
    return h + uh + ' ' + pad(m) + um;
  }
  function fmtHoursDecimal(min) {
    return (Math.round((min / 60 + 1e-9) * 100) / 100).toFixed(2);
  }

  /* ---------- money ---------- */
  function roundMoney(v) { return Math.round((v + (v < 0 ? -1e-9 : 1e-9)) * 100) / 100; }
  /** Two decimals only when needed: 1207 -> "1,207", 1207.5 -> "1,207.50". */
  function fmtMoney(v) {
    var r = roundMoney(v);
    var whole = Math.abs(r - Math.round(r)) < 0.005;
    return r.toLocaleString('en-US', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2
    });
  }
  function earnings(minutes, rate) { return minutes * rate / 60; }

  /* ---------- records ---------- */
  /** Net minutes of a record. Timer records carry exact timestamps, which keeps durations right across DST changes. */
  function recMinutes(r) {
    if (isFinite(r.startTs) && isFinite(r.endTs) && r.endTs > r.startTs) {
      return Math.max(0, Math.round((r.endTs - r.startTs) / 60000) - (r.breakMin || 0));
    }
    return netMinutes(r.start, r.end, r.breakMin);
  }
  function recEarnings(r) { return earnings(recMinutes(r), r.rate); }
  function dupKey(r) { return r.date + '|' + r.start + '|' + r.end; }

  function sortRecords(list) {
    return list.slice().sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start;
    });
  }

  /** Totals for any list of records. Salary is computed from exact minutes, never from rounded values. */
  function summarize(list) {
    var minutes = 0, money = 0, days = {};
    list.forEach(function (r) {
      var mn = recMinutes(r);
      minutes += mn;
      money += earnings(mn, r.rate);
      if (mn > 0) days[r.date] = true;
    });
    var n = Object.keys(days).length;
    return { minutes: minutes, earnings: money, days: n, avgMinutes: n ? minutes / n : 0, count: list.length };
  }
  function inRange(list, fromYmd, toYmdIncl) {
    return list.filter(function (r) { return r.date >= fromYmd && r.date <= toYmdIncl; });
  }
  function inMonth(list, key) {
    return list.filter(function (r) { return monthKey(r.date) === key; });
  }
  function groupByDate(list) {
    var g = {};
    sortRecords(list).forEach(function (r) { (g[r.date] = g[r.date] || []).push(r); });
    return g;
  }

  /* ---------- work timer ---------- */
  function floorMin(ts) { return Math.floor(ts / 60000) * 60000; }
  /** Local (device) calendar date + minutes-since-midnight for a timestamp. */
  function localParts(ts) {
    var d = new Date(ts);
    return { date: toYmd(d.getFullYear(), d.getMonth() + 1, d.getDate()), minutes: d.getHours() * 60 + d.getMinutes() };
  }
  /** Milliseconds worked so far; never negative (e.g. if the device clock was moved back). */
  function elapsedMs(startTs, nowTs) { return Math.max(0, nowTs - startTs); }
  function fmtClock(ms) {
    var t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return pad(h) + ':' + pad(m) + ':' + pad(s);
  }
  /**
   * Convert a finished timer session into a normal record.
   * Returns {rec} or {error, date, start, end}:
   *   'short' (< 1 minute), 'long' (24h or more - cannot be stored as one shift), 'ambiguous' (start/end show the same clock minute).
   * The record belongs to the date the session STARTED on (same rule as manual overnight shifts).
   */
  function sessionToRecord(startTs, endTs, opts) {
    if (endTs - startTs < 60000) return { error: 'short' };
    var s = floorMin(startTs), e = floorMin(endTs);
    if (e <= s) return { error: 'short' };
    var a = localParts(s), b = localParts(e);
    var info = { date: a.date, start: a.minutes, end: b.minutes };
    if ((e - s) / 60000 >= 1440) return Object.assign({ error: 'long' }, info);
    if (a.minutes === b.minutes) return Object.assign({ error: 'ambiguous' }, info);
    return { rec: { date: a.date, start: a.minutes, end: b.minutes, breakMin: (opts && opts.breakMin) || 0,
      rate: opts.rate, source: 'timer', startTs: s, endTs: e } };
  }

  /* ---------- bulk text parsing ---------- */
  var DATE_PREFIXES = [
    { re: /^\s*(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})\s*[,:;\-–—]?\s*/, order: 'ymd' },
    { re: /^\s*(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})\s*[,:;\-–—]?\s*/, order: 'dmy' },
    { re: /^\s*(\d{1,2})-(\d{1,2})-(\d{4})\s*[,:;–—]?\s*/, order: 'dmy' },
    { re: /^\s*(\d{1,2})\/(\d{1,2})\s*[,:;\-–—]?\s*/, order: 'dm' }
  ];

  function extractDate(line, refYear) {
    for (var i = 0; i < DATE_PREFIXES.length; i++) {
      var m = DATE_PREFIXES[i].re.exec(line);
      if (!m) continue;
      var y, mo, d, o = DATE_PREFIXES[i].order;
      if (o === 'ymd') { y = +m[1]; mo = +m[2]; d = +m[3]; }
      else if (o === 'dmy') { d = +m[1]; mo = +m[2]; y = +m[3]; }
      else { d = +m[1]; mo = +m[2]; y = refYear; }
      if (!isValidYmd(y, mo, d)) return { error: 'badDate', rest: line };
      return { date: toYmd(y, mo, d), rest: line.slice(m[0].length) };
    }
    return { date: null, rest: line };
  }

  function nextWorkDay(from, daysOff) {
    var d = addDays(from, 1), guard = 0;
    while (daysOff && daysOff.indexOf(weekdayOf(d)) !== -1 && guard++ < 7) d = addDays(d, 1);
    return d;
  }

  /**
   * Turn pasted text into candidate records.
   * opts: baseDate, mode ('consecutive' | 'same'), daysOff [0-6], breakMin, rate, existing [records]
   * Each line may start with its own date (2026-12-05, 5/12/2026, 5/12) which overrides auto-dating.
   */
  function parseBulk(text, opts) {
    var items = [], seen = {};
    (opts.existing || []).forEach(function (r) { seen[dupKey(r)] = true; });
    var refYear = +opts.baseDate.slice(0, 4);
    var cursor = null; // last date used
    var lines = String(text || '').split(/\r?\n/);
    lines.forEach(function (raw, idx) {
      var line = raw.trim();
      if (!line) return;
      var item = { lineNo: idx + 1, text: line, ok: false };
      var ex = extractDate(normalizeDigits(line), refYear);
      if (ex.error) { item.error = ex.error; items.push(item); return; }
      var range = parseRange(ex.rest);
      if (!range) { item.error = 'badLine'; items.push(item); return; }
      if (range.start === range.end) { item.error = 'zero'; items.push(item); return; }
      var date;
      if (ex.date) { date = ex.date; item.explicitDate = true; }
      else if (opts.mode === 'same') date = opts.baseDate;
      else date = cursor === null ? opts.baseDate : nextWorkDay(cursor, opts.daysOff);
      cursor = date;
      var rec = { date: date, start: range.start, end: range.end, breakMin: opts.breakMin || 0, rate: opts.rate };
      item.rec = rec;
      item.minutes = recMinutes(rec);
      item.crossesMidnight = range.end < range.start;
      var k = dupKey(rec);
      if (seen[k]) item.dup = true; else seen[k] = true;
      item.ok = true;
      items.push(item);
    });
    return items;
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = String(v === undefined || v === null ? '' : v);
    return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(rows) {
    return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  }

  return {
    pad: pad, normalizeDigits: normalizeDigits,
    isValidYmd: isValidYmd, toYmd: toYmd, parseYmd: parseYmd, addDays: addDays, weekdayOf: weekdayOf,
    todayYmd: todayYmd, weekStartOf: weekStartOf, weekDays: weekDays, monthKey: monthKey, addMonths: addMonths,
    parseRange: parseRange, grossMinutes: grossMinutes, netMinutes: netMinutes,
    minToHHMM: minToHHMM, hhmmToMin: hhmmToMin, fmtTime: fmtTime, fmtDuration: fmtDuration, fmtHoursDecimal: fmtHoursDecimal,
    roundMoney: roundMoney, fmtMoney: fmtMoney, earnings: earnings,
    recMinutes: recMinutes, recEarnings: recEarnings, dupKey: dupKey, sortRecords: sortRecords,
    summarize: summarize, inRange: inRange, inMonth: inMonth, groupByDate: groupByDate,
    parseBulk: parseBulk, nextWorkDay: nextWorkDay, toCsv: toCsv,
    localParts: localParts, elapsedMs: elapsedMs, fmtClock: fmtClock, sessionToRecord: sessionToRecord
  };
});
