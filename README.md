# Know-How Shortcuts (website)

**What works. Where to start. How to do it.**

Know-How Shortcuts (formerly The Know-How Compendium) gives students the practical answers an expert would give.
This repository holds the student website. The master workbook stays the single source of content.

## How a release works

1. Alexander keeps the master workbook (`KnowHow_V4_ENTRIES`). It is **not** stored here,
   because this repository is public and the workbook has private columns.
2. Run `python3 tools/export_public.py path/to/KnowHow_V4_ENTRIES.xlsx`. It writes the files in
   `data/`, keeping only Published rows and leaving out the private columns
   (verified_by, source, internal_notes, legacy_title). Claude normally does this step.
3. Commit the new `data/` files. GitHub then checks the data and runs the search tests
   (the **Actions** tab shows a green check or a red X with the reason). The site updates
   only if both pass, usually within 2 minutes. The check also fails if a private column
   ever reaches `data/entries.csv`.

`tools/convert_v321.py` is the one-time converter from the V3.2.1 workbook and is kept for reference.

## What is where

| Path | What it is |
| --- | --- |
| `index.html`, `css/`, `js/app.js` | The website |
| `index.html` tagline | The line under the search title (`<p class="tagline">`); change it there |
| `js/config.js` | Settings you can change: homepage tiles, popular starting points, missed-search form link |
| `js/search.js` | Search rules, shared by the site and the tests |
| `data/` | The public content (exported from the master workbook; `lists.csv` holds the allowed values) |
| `data/choices.csv` | "Which do you mean?" buttons for searches with more than one goal (CHOICES sheet: `search` words separated by `;`, a `choice` label, and 1 to 3 entry `ids`; 2 to 4 choices per search) |
| `tests/search_tests.csv` | Search test set: each query with the entry IDs that are a full answer, a partial answer, or must not appear in the top 3 |
| `tests/run.js`, `tests/validate.js` | Search tests and data checks; run automatically on every change |
| `simulator/` | Simulated students: AI testers that use the site and grade it (see `simulator/README.md`) |
| `feedback/` | Feedback screening: turns form responses into vetted fixes (see `feedback/README.md`) |
| `tools/check_links.js` | Link checker used by the weekly link check |
| `vendor/minisearch.js` | Search library (MiniSearch 7.2.0, MIT license) |

## Automatic checks

| Check | When | Where to see it | Needs |
| --- | --- | --- | --- |
| Data check and search tests | Every pull request and every change to main | Green check or red X on the pull request / Actions tab | Nothing |
| Link check | Mondays, 5 AM Arizona time | An issue called "Broken links" (closes itself when all links work) | Nothing |
| Feedback screening | Mondays 5:30 AM Arizona time, or on demand | An issue called "Feedback: N proposed fixes" | `FEEDBACK_URL` and `ANTHROPIC_API_KEY` secrets (see `feedback/README.md`) |
| Simulated students | Mondays 6 AM, pull requests that change content or search, or on demand | Actions > Simulated students; a comment on the pull request | `ANTHROPIC_API_KEY` secret (see `simulator/README.md`) |

## Status

Schema revision 2 (with ChatGPT's changes of 2026-12-09) is in use. The founder gives final approval.
Current search test result: see the latest run in the Actions tab (baseline in `tests/baseline.json`).
