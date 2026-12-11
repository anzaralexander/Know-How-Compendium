# Feedback screening rubric

Status: proposed (11 Dec 2026). Used by `feedback/screen.js`. Claude scores; the code decides.

The goal is to act on feedback that is real, specific and fixable, and to ignore noise, without throwing away a real problem because it was written badly. Teenagers write short, misspelled and blunt answers. That is fine. "There were no steps" is useful; "this sucks" is not.

## Step 1: rules (no AI, free)

Dropped before any AI sees them:

- **Empty:** every answer is blank or a filler word (none, no, nothing, n/a, idk).
- **Random input:** keyboard mashing, repeated characters, no real words.
- **Insult or profanity only:** nothing left once the insults are removed.
- **Already seen:** the same response was screened in an earlier run.

Names, emails, phone numbers and @handles are removed from the text before step 1. Name and email columns are never read.

## Step 2: replay

Every search a student reports is run again on the current site, so the screener sees what the site shows today (the shortcut, "Which do you mean?", or nothing). A problem the site has already fixed is not fixed twice.

## Step 3: Claude scores each item (0 to 2 each)

| Score | 0 | 1 | 2 |
|---|---|---|---|
| **specific** | Vague mood ("bad", "boring") | Names a topic or a page but not what was wrong | Says what was missing or wrong ("no steps", "didn't say which cable goes first") |
| **fixable** | Nothing we could change | Could be fixed, but only with a big new feature | A guide, route, link, search word or wording change would fix it |
| **in_scope** | Off purpose (homework answers, gossip, harmful) | Borderline for a practical how-to site for students | Squarely a practical "how do I do this" need for our students |

Also: `personal_info` (the text names or identifies a person), and `safety` (it points to a missing or wrong safety warning).

## Step 4: the code decides

- **Fix:** specific + fixable + in_scope is 5 or 6, or any safety item with fixable of at least 1.
- **Watch:** 3 or 4. Kept in a tally; it becomes a fix when 3 or more students say the same thing.
- **Drop:** 2 or less.
- Items with `personal_info` keep their score but their text is never written to the repository or the issue.
- A student who found what they needed ("Yes", nothing missing) counts as a working search, not a fix.

## Step 5: grouped fixes

Fix items are grouped by topic. Each group becomes one proposed fix with: what to change (new guide, better steps, search words, link, wrong fact, safety), the entry or guide it touches, a new search test, and a priority (safety first, then the number of students, then how far the site is from the goal).

Nothing goes live from this step. Claude builds the fixes in a pull request, the tests and simulated students run on it, and Alex merges or not.
