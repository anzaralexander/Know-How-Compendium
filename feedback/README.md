# Feedback screening

Turns student feedback from the Google Forms into a short list of vetted fixes, after throwing out noise.
Status: **proposed** (11 Dec 2026). Nothing here changes the site; fixes go live only when Alex merges a pull request.

## How it works

1. **Read:** once a week, GitHub reads new responses from both forms (the site's "Didn't find it?" form and the student test form) through a private link. Email and name columns are never sent, and emails, phone numbers and @handles are removed from the text.
2. **Rules (free):** blank, filler ("none", "n/a"), keyboard mashing and insult-only answers are dropped. Responses already screened are skipped.
3. **Replay:** every search a student reports is run again on today's site, so a problem that is already fixed isn't fixed twice.
4. **Claude scores** each response for how specific, fixable and in scope it is (`rubric.md`). The code, not Claude, decides: fix (5 or 6 of 6, or any safety point), watch (3 or 4; becomes a fix when 3 students say the same thing), or drop.
5. **Issue:** GitHub opens an issue called "Feedback: N proposed fixes" listing the fixes, most important first, each with a new search test. The issue holds Claude's one-line paraphrases and the search words, never names or emails.
6. **Build:** Claude builds the fixes in a pull request. The search tests and the simulated students run on it. Alex merges or not.

Cost: one Claude call a week, a few cents for 50 responses.

## Two ways to get the responses here

The site's "Didn't find what you needed?" form is on Alex's personal Google account. Either route works.

**Manual (1 minute a month, no API key needed):** in the form's response sheet, **File** > **Download** > **Comma-separated values (.csv)**, and upload the file in the project thread. Claude screens it there and builds the fixes in a pull request. The raw file stays in the private project folder; only paraphrased fixes reach GitHub.

**Automatic, no API key (weekly, current setup):** a scheduled Claude task in the Know-How project runs every Monday. It reads new responses from the private link (stored as the `FEEDBACK_URL` variable of the project's cloud environment), screens them with this rubric, builds the fixes, runs the tests, and opens a pull request labeled `feedback` for Alex to merge. Each pull request lists the screened responses as one-way refs (`<!-- refs: ... -->`), so nothing is screened twice. Steps 1 to 3 below make the private link.

**Automatic with GitHub and an API key (alternative):**
1. In the form's response sheet: **Extensions** > **Apps Script**. Delete what's there, paste all of `feedback/apps-script.gs`, and save.
2. Choose **makeKey** in the function menu and click **Run**. Approve the permissions. Copy the secret key from the log.
3. **Deploy** > **New deployment** > gear icon > **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and copy the web app URL.
4. On GitHub: **Settings** > **Secrets and variables** > **Actions** > **New repository secret**. Name `FEEDBACK_URL`, value: the web app URL + `?key=` + the secret key. Also add `ANTHROPIC_API_KEY` (see `simulator/README.md`).
5. **Actions** > **Feedback screening** > **Run workflow**. An issue appears within a few minutes.

The pipeline reads one form or several. Short optional questions such as "What were you trying to do?" and "What was wrong or missing?" are picked up automatically. Keep email collection off.

## Run it on a computer

```
node feedback/screen.js --src <private link or exported CSV/JSON>              # needs ANTHROPIC_API_KEY
node feedback/screen.js --src <file> --packet                                   # writes the screening prompt, no API call
node feedback/screen.js --src <file> --grades <claude-scores.json>              # use scores Claude returned in a project thread
node feedback/test/run.js                                                       # checks the free parts (runs on every pull request)
```

Output goes to `feedback/runs/latest/` (never committed): `report.md`, `fixes.json`, and `screened.json` (scrubbed student text; stays on that machine).

## Proposed extra signal (not built)

Ten form responses a month are too few to steer by. Two cheap additions would give far more signal:

- **"Did this help? 👍 👎" under each shortcut.** 👎 opens the existing anonymous form, pre-filled with the search and the shortcut shown, and asks one question: "What was missing?". It adds no tracking, because the student chooses to send it. It belongs in the finder page, so it waits for the current finder UI changes.
- **An anonymous count of searches that find nothing.** This would show which topics to add first. It records what students type without them pressing anything, so **check EVIT's student data policy first**, even if it stores no names, accounts or IP addresses.
