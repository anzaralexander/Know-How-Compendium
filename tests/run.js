// Runs the search test set against the current data, using the same search code as the site.
// Usage: node tests/run.js                    (prints a summary, exits 1 if worse than the baseline)
//        node tests/run.js --verbose          (also lists every test that is not a full pass)
//        node tests/run.js --update-baseline  (saves the current counts as the new baseline)
//
// Each test names entries by permanent ID:
//   Expected IDs  - a full answer; any one of them in the top 3 is a Pass
//   Partial IDs   - useful but not enough; one in the top 3 (and no full answer) is a Partial
//   Must not IDs  - none of these may appear in the top 3
// Category "Navigation" tests pass when the site shows the goal tiles.
// Content status "gap" means the full answer does not exist yet; those are counted separately.
const fs = require('fs');
const path = require('path');
const { parseCSV } = require('../js/csv.js');
const S = require('../js/search.js');

const root = path.join(__dirname, '..');
const read = f => parseCSV(fs.readFileSync(path.join(root, f), 'utf8'));
const index = S.buildIndex(read('data/entries.csv'), read('data/synonyms.csv'), read('data/field_details.csv'));
const tests = read('tests/search_tests.csv');
const ids = s => String(s || '').split(';').map(x => x.trim()).filter(Boolean);

const count = { main: { Pass: 0, Partial: 0, Fail: 0 }, gap: { Pass: 0, Partial: 0, Fail: 0 }, nav: { Pass: 0, Fail: 0 } };
const missing = new Set();
const lines = [];
for (const t of tests) {
  const res = S.search(index, t['Query']);
  const top3 = res.results.slice(0, 3).map(r => r.id);
  let result;
  if (t['Category'] === 'Navigation') {
    result = res.mode === 'navigate' ? 'Pass' : 'Fail';
    count.nav[result]++;
  } else {
    const full = ids(t['Expected IDs']), part = ids(t['Partial IDs']), not = ids(t['Must not IDs']);
    [...full, ...part, ...not].forEach(i => { if (!index.byId.has(i)) missing.add(`${t['Test ID']}: ${i}`); });
    const blocked = not.some(i => top3.includes(i));
    result = blocked ? 'Fail' : full.some(i => top3.includes(i)) ? 'Pass' : part.some(i => top3.includes(i)) ? 'Partial' : 'Fail';
    count[(t['Content status'] || '').toLowerCase() === 'gap' ? 'gap' : 'main'][result]++;
  }
  if (result !== 'Pass') lines.push(`  ${result.toUpperCase()} ${t['Test ID']} "${t['Query']}"${t['Content status'] === 'gap' ? ' (gap)' : ''}: got ${top3.map(i => `${i} ${index.byId.get(i).title}`).join(' / ') || '(' + res.mode + ')'}`);
}
const m = count.main, mTotal = m.Pass + m.Partial + m.Fail;
const pct = n => (mTotal ? Math.round((100 * n) / mTotal) : 0);
console.log(`Search tests: ${m.Pass} of ${mTotal} pass (${pct(m.Pass)}%), ${m.Partial} partial, ${m.Fail} fail.`);
console.log(`Content-gap tests: ${count.gap.Partial} of ${count.gap.Partial + count.gap.Fail + count.gap.Pass} find a partial answer, ${count.gap.Pass} now fully answered.`);
console.log(`Navigation tests: ${count.nav.Pass} of ${count.nav.Pass + count.nav.Fail} pass.`);
if (missing.size) { console.error('Tests name IDs that are not in the public data:\n  ' + [...missing].join('\n  ')); }
if (process.argv.includes('--verbose')) lines.forEach(l => console.log(l));

const now = { pass: m.Pass, passOrPartial: m.Pass + m.Partial, total: mTotal, navigation: count.nav.Pass };
const baselineFile = path.join(__dirname, 'baseline.json');
if (process.argv.includes('--update-baseline')) {
  fs.writeFileSync(baselineFile, JSON.stringify(now, null, 2) + '\n');
  console.log('Baseline updated.');
} else if (fs.existsSync(baselineFile)) {
  const base = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
  const worse = ['pass', 'passOrPartial', 'navigation'].filter(k => base[k] != null && now[k] < base[k]);
  if (worse.length) {
    console.error(`FAILED: search got worse than the baseline (${worse.map(k => `${k} ${now[k]} < ${base[k]}`).join(', ')}). The site was not updated.`);
    process.exit(1);
  }
}
