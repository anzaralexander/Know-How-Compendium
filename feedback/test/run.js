// Checks the free parts of the feedback pipeline (no AI): loading, privacy scrubbing, rule screening and replay.
// Usage: node feedback/test/run.js   (exits 1 on any failure)
const path = require('path');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const L = require('../lib');

let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail++; console.log('FAIL', msg); } };

(async () => {
  const items = L.normalize(await L.load(path.join(__dirname, 'sample.csv')));
  const all = JSON.stringify(items);
  ok(items.length === 7, `7 items from the sample, got ${items.length}`);
  ok(!/student\d@example\.com/.test(all), 'email column is never read');
  ok(!/jo\.doe@example\.com|480-555-0199|@jodoe/.test(all), 'emails, phone numbers and handles are removed from text');
  ok(items[0].search === 'how to change brake pads' && /which pads/.test(items[0].comment), 'search and comment columns are found');

  const one = L.normalize(await L.load(path.join(__dirname, 'sample_one_form.csv')));
  ok(one[0].search === 'brake pads' && /trying to do: change them myself/.test(one[0].comment) && /which pads/.test(one[0].comment), 'a single short form with extra questions is read');

  const pf = L.normalize(await L.load(path.join(__dirname, 'sample_personal_form.csv')));
  ok(pf[0].search === 'how to rotate tires' && pf[0].found === 'Missing steps or a link' && pf[0].rating === '4' && /trying to get done: rotate my tires at home/.test(pf[0].comment) && /order to move each tire/.test(pf[0].comment), 'the current site form (What happened?, rating) is read');
  ok(!pf[1].answers.includes('No result'), 'multiple-choice answers do not count as real words in the rule check');

  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'fb-'));
  const log = execFileSync('node', [path.join(__dirname, '..', 'screen.js'), '--src', path.join(__dirname, 'sample.csv'), '--out', out, '--all'], { env: { ...process.env, ANTHROPIC_API_KEY: '' } }).toString();
  const { kept, dropped } = JSON.parse(fs.readFileSync(path.join(out, 'screened.json'), 'utf8'));
  const why = Object.fromEntries(dropped.map(d => [d.search, d.rule]));
  ok(why['asdfasdf'] === 'random input', 'keyboard mashing is dropped');
  ok(why['kkkkkkkk'] === 'random input', 'repeated characters are dropped');
  ok(why['this site sucks'] === 'insult only', 'insult-only is dropped');
  ok(why['none'] === 'empty', 'filler-only is dropped');
  ok(kept.length === 3, `3 real responses kept, got ${kept.length}`);
  ok(kept.every(k => k.siteNow), 'every kept search is replayed on the current site');
  ok(/no shortcut; search none/.test(kept.find(k => /detectives/.test(k.search)).siteNow), 'a missed search replays as no result');
  console.log(fail ? `${fail} feedback check(s) failed` : 'Feedback pipeline checks: all pass');
  process.exit(fail ? 1 : 0);
})();
