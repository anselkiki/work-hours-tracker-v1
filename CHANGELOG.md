# Changelog

## 2.0 - Work timer

Added: Start work / End work timer with persistent active session. Nothing was removed; existing records, settings and the default rate (30) are untouched.

### Data format (backward compatible)
- localStorage key is still `wht.v1`.
- New optional top-level field `active`: `{ "startTs": <epoch ms> }` or `null`. Old data without it loads fine.
- Records written by the timer have extra optional fields: `source: "timer"`, `startTs`, `endTs`. Old records and manual records are unchanged.
- Backups/restore carry the new fields. Old backups restore fine.

### Files modified
- `core.js`: `sessionToRecord`, `localParts`, `elapsedMs`, `fmtClock`; `recMinutes` uses exact timestamps for timer records (DST-safe).
- `app.js`: timer panel, start/end logic, persistence, cross-window sync, edit/backup handling of timer records, English/Arabic texts.
- `index.html`: timer panel container.
- `styles.css`: timer styles (appended; nothing else changed).
- `sw.js`: cache name `work-hours-v2` so installed apps pick up the update.
- `README.md`: timer documentation, update instructions.

### Files added
- `tests/timer.test.js`, `tests/ui-timer.test.js`, `CHANGELOG.md`.

### Not changed
- `manifest.webmanifest`, `icons/`, `Create-Desktop-Shortcut.*`, `tools/`, `tests/core.test.js`, `tests/ui.test.js`.
