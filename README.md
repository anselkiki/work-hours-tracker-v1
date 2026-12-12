# Work Hours Tracker

Track working hours and weekly salary. Paste your periods as text (`12:33pm to 9:09pm`), and the app calculates duration, daily earnings, weekly and monthly totals. Works offline, no account, no server. All data stays on your computer.

**Open `index.html` to try it right now.** Then install it using one of the two options below.

---

## Install on Windows

You have two ways to get an app icon on your desktop. Pick one.

### Option A: Shortcut script (simplest, no internet, no hosting)

1. Copy the whole `work-hours-tracker` folder somewhere permanent, for example `C:\Apps\work-hours-tracker`. Do not keep it in Downloads or a temporary location.
2. Double-click **`Create-Desktop-Shortcut.bat`**.
3. A **Work Hours** icon appears on your Desktop and in the Start menu.
4. Double-click it. The app opens in its own window (no tabs, no address bar) using Microsoft Edge or Chrome.

It works after restarting the computer and without internet. Keep the folder where it is. If Windows SmartScreen warns about the script, choose *More info → Run anyway* (it only creates two shortcuts; you can open the `.ps1` file in Notepad to read it).

### Option B: Install as a real PWA (requires hosting the files once)

Browsers only offer "Install" for sites served over `https://`. Hosting the files for free is a one-time step, and only the app's code is hosted. **Your hours and salary are never uploaded**; they stay in your browser.

1. Put the folder on any free static host, for example **GitHub Pages**:
   - Create a free GitHub account and a new public repository.
   - Upload all files from this folder (drag and drop in the web page).
   - Repository *Settings → Pages → Deploy from branch → main / (root)*.
   - After a minute you get a link like `https://yourname.github.io/work-hours/`.
   (Netlify, Cloudflare Pages, or any other static host also works.)
2. Open that link in **Microsoft Edge** or **Chrome**.
3. Install it:
   - **Edge:** menu `⋯` → *Apps* → *Install this site as an app* → *Install*.
   - **Chrome:** the install icon in the address bar (or `⋮` → *Cast, save, and share* → *Install page as app*).
   - Or use the **Install app** button inside the app header.
4. On the prompt that follows, tick **Pin to taskbar / Create Desktop shortcut** and **Start the app on device login** (optional).
5. If you skipped the shortcut: press the Windows key, search *Work Hours*, right-click → *Open file location* (or *Pin to taskbar*), then right-click the app → *Send to → Desktop (create shortcut)*.

After installing, the app opens in its own window, works offline, and starts correctly after a restart (the files are cached on your computer).

> **Important:** your data is stored per web address. Always open the app through the same installed icon / same link. If you switch between Option A and Option B, or change the host address, the other copy will look empty. Use **Settings → Download backup** and **Restore backup** to move your data between them.

---

## Using the app

- **Add periods:** paste or type one period per line in the big box. A live preview shows each duration and amount. Click **Add** (or press `Ctrl+Enter`).
  - Formats understood: `12:33pm to 9:09pm`, `9am-5pm`, `09:00 - 17:30`, `10pm to 2am` (overnight shift is detected), Arabic `٩:٠٠ ص إلى ٥:٣٠ م`.
  - Dates: lines are placed on consecutive days starting from the **First line's date** (default: first empty day of the viewed week). Choose *All on the same day* for several shifts in one day, or put a date at the start of a line (`2026-12-05 9am to 5pm`, `5/12 9am to 5pm`, `5/12/2026 ...`).
  - Days off (Settings) are skipped when auto-dating.
- **Duplicates** (same date, start and end) are detected and skipped, both when pasting and when editing.
- **Edit / delete** with the icons on each row. Deleting offers **Undo**. **+ Add manually** opens a form with start, end, break, and a rate for that record.
- **Weeks:** use the arrows to move between weeks. **Month** panel shows total hours, earnings, working days and average per day, with its own arrows.
- **Settings:** hourly wage (default 30), currency, week start day, default break (minutes, deducted from each period), language (English / العربية with full RTL), theme (auto / light / dark), 12/24-hour display, days off, backup/restore.
- **Export:** *Export week (CSV)* or *Export all*. CSVs open directly in Excel (including Arabic text).

### Work timer (Start work / End work)

At the top of the app:

1. Press **Start work**. The exact start time is recorded and a live timer starts.
2. Press **End work** when you finish. The session is saved into your history automatically, using your current **hourly rate** and **break** settings, and all totals, charts, CSV and backups include it. Timer sessions show a small clock icon in the history.

Details:
- Only one session can run at a time (also across several open windows).
- The running session is saved on the device. You can refresh, close the app or restart the computer or phone; when you reopen it, the timer shows the correct time, because it is calculated from the saved start time and the current clock, not from a running counter.
- Shifts that cross midnight are saved on the day they started (for example 10:00 PM to 2:15 AM = 4h 15m on the start date).
- Times are saved to the minute (seconds are dropped, not rounded up). Sessions shorter than one minute are discarded.
- If a session reaches 24 hours or more (for example you forgot to press End), pressing End opens the edit window so you can set the real end time; the timer keeps running until you save.
- Timer sessions can be edited and deleted like any other record. Manual entry and pasted periods work exactly as before.

### How salary is calculated

`Salary = total working minutes ÷ 60 × hourly rate`. Durations are kept in exact minutes; nothing is rounded before the salary is computed. Only the final amount is displayed to two decimals, and only when needed (`1,207` vs `1,207.50`). Each record remembers the rate it was entered with, so changing your wage later does not rewrite past weeks (tick *Also apply to all existing records* in Settings if you want that).

Example: your five sample periods = 40h 14m → 1,207 EGP at 30 EGP/h.

---

## الخلاصة بالعربية

1. انسخ المجلد كاملًا إلى مكان دائم (مثل `C:\Apps\work-hours-tracker`).
2. اضغط مرتين على **`Create-Desktop-Shortcut.bat`**.
3. ستظهر أيقونة **Work Hours** على سطح المكتب وفي قائمة ابدأ؛ افتحها ليعمل التطبيق في نافذته الخاصة بدون إنترنت، وبعد إعادة تشغيل الجهاز أيضًا.
4. لا تنقل المجلد بعد ذلك. ومن **الإعدادات** يمكنك تغيير اللغة إلى العربية، وتنزيل نسخة احتياطية من بياناتك.

---

## Files

| File | Purpose |
|---|---|
| `index.html`, `styles.css`, `app.js` | The interface |
| `core.js` | Parsing, durations, salary, weeks/months (pure logic, tested) |
| `manifest.webmanifest`, `sw.js` | PWA install + offline cache |
| `icons/` | App icon (`app.ico`, PNGs, maskable, SVG); regenerate with `python3 tools/make_icons.py` |
| `Create-Desktop-Shortcut.bat/.ps1` | Windows desktop shortcut (Option A) |
| `tests/` | `node tests/core.test.js` and `node tests/timer.test.js` (logic); `node tests/ui.test.js` and `node tests/ui-timer.test.js` (browser, need Playwright) |

### Updating an existing GitHub Pages copy

Replace the changed files in your repository with the new ones (same names, same folders), keeping everything else. The cache name in `sw.js` is now `work-hours-v2`; bump it again (`v3`, ...) whenever you change app files so installed copies update. After the update, open the app once while online and close and reopen it (an installed app updates on the next launch). Your saved data is not touched by updates.
