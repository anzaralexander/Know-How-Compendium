# Simulated students

AI testers that use Know-How Shortcuts the way Alex's students do, in a real browser, and grade what they get.
Status: **proposed** (first version, 11 Dec 2026). This folder in the website repository is the one current copy.

## What it does

1. `personas.json`: 32 students. 26 are built from the Dec 2026 feedback form (their exact searches, including the ones that failed). 6 add typos, one-word searches and safety-heavy tasks. No names or emails.
2. `run.js`: serves the site locally, opens it in headless Chrome at phone size, and for each student types the search, sets the four controls if the site has them, and follows the path a student would (picks under "Which do you mean?", opens the top result or "Start here"). Saves what each page showed, plus a screenshot.
3. `grade.js`: Claude plays each student and grades the pages against `rubric.md` (the six-question checklist from "How Know-How Shortcuts works").
4. `report.js`: writes `report.md` with the two numbers (useful-answer share and would-use-again), checklist results, a fix list with safety first, and every student's verdict.

## When it runs

GitHub runs it automatically (`.github/workflows/students.yml`):
- every Monday at 6 AM Arizona time,
- on every pull request that changes content or search (the result is posted on the pull request),
- whenever you press **Run workflow** under Actions > Simulated students.

The report is on the run's summary page; screenshots are under **Artifacts** (kept 30 days).
Grading costs about $2 a run with Claude Opus 5.5. Set `SIM_MODEL=claude-sonnet-5-5` in the workflow for about half that.

### Turning on grading (one time)

Grading needs an Anthropic API key, stored as a GitHub secret. Until then the students still browse the site, but nothing is graded.
The API is billed separately from a Claude.ai plan (pay as you go).

1. Go to console.anthropic.com and sign in (or create an account).
2. Under **Billing**, add a payment method and some credit (for example $10). Optionally set a monthly spend limit.
3. Under **API keys**, click **Create key**, name it "Know-How simulator", and copy it.
4. On GitHub, open this repository > **Settings** > **Secrets and variables** > **Actions** > **New repository secret**.
   Name: `ANTHROPIC_API_KEY`. Secret: paste the key. Click **Add secret**.
5. Test it: **Actions** > **Simulated students** > **Run workflow**.

Never paste the key anywhere else (chat, email, files). GitHub hides it after you save it.

## Run it on a computer

```
cd simulator
npm install
npm run sim          # browse + grade + report into runs/latest/
```

Grading needs an Anthropic credential (`ant auth login`, or set `ANTHROPIC_API_KEY`). Without one, `npm run browse` then `npm run packet` writes the grading prompts to a file so Claude in a project thread can grade them.
Options: `node run.js --site <folder> --only S01,S05`; `node report.js runs/<new> --compare runs/<old>`; `SIM_MODEL=claude-sonnet-5-5` for cheaper runs.

## Site contract (for any new version of the site)

The runner finds things by these hooks, so the prototype and the live site can both be tested:

| What | Hook |
|---|---|
| Search box | `input[type=search]` (or `#q`) |
| "Which do you mean?" options | `.choice` or `[data-sim="choice"]` |
| The recommended shortcut | `[data-sim="shortcut"]` (also `.best`, `.start-here`) |
| Controls | `[data-control="budget"][data-value="free\|25\|100\|any"]`, `time`: `hour\|day\|longer`, `skill`: `none\|some\|experienced`, `tools`: any value, matched by label |

## Limits

Simulated students catch dead ends, wrong matches, missing steps and safety gaps. They can't tell what real teenagers find boring or worth coming back for, and AI graders tend to like AI-written text. Real students stay the final check once a month or once a release.
