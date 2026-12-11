// Shortcut finder tests: route recommendations and real student searches, run against the current entries.csv.
// Usage: node tests/finder.js   (exits 1 if any test fails)
const fs = require('fs');
const path = require('path');
const { parseCSV } = require('../js/csv.js');
require('../js/finder-guides.js');
require('../js/finder-engine.js');
require('../js/finder.js');
const root = path.join(__dirname, '..');
const entries = parseCSV(fs.readFileSync(path.join(root, 'data/entries.csv'), 'utf8')).filter(e => (e.status || 'Published') === 'Published');
globalThis.KHFinder.init(entries);
const K = globalThis.KH.create(globalThis.KHDATA);
let fail = 0;
for (const t of K.SEARCH_TESTS) { const r = K.runSearchTest(t); if (!r.pass) { fail++; console.log('FAIL search:', t[0], '| expected', t[1], '| got', r.got); } }
// Route tests apply to guides with routes; r17 entries without routes open their entry page instead.
const TESTS = K.TESTS.filter(t => !globalThis.KHDATA.GUIDES.find(g => g.id === t.g).converted);
for (const t of TESTS) { const r = K.runTest(t); if (!r.pass) { fail++; console.log('FAIL route:', t.g, t.name, '| got', r.got); } }
// Links: every known tool, site or resource named in a step, requirement or route must come out as a link.
const F = globalThis.KHFinder, known = F.links();
let linkChecks = 0;
for (const g of globalThis.KHDATA.GUIDES.filter(g => !g.converted)) for (const r of g.routes) for (const text of r.steps.concat(r.requires || [])) {
  const out = F.linkify(text);
  for (const [name, url] of known) {
    // Acronyms and names that are also everyday words ("TRUST" vs "trusted", "Scratch" vs "from scratch") must match exactly.
    const exact = name === name.toUpperCase() || ['Scratch', 'Indeed', 'Arena', 'Claude', 'Gemini'].includes(name);
    if (exact ? !new RegExp('(^|[^A-Za-z])' + name + '(?![A-Za-z])').test(text) : !text.toLowerCase().includes(name.toLowerCase())) continue;
    linkChecks++;
    if (!/^https:\/\//.test(url) || !out.includes(`>${name}</a>`) && !new RegExp('>[^<]*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^<]*</a>', 'i').test(out)) {
      // Case-insensitive mention that wasn't linked (for example "wokwi"), or a bad URL.
      if (!new RegExp('>' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '</a>', 'i').test(out)) { fail++; console.log('FAIL link:', g.id, r.key, '|', name, 'named but not linked in:', text); }
    }
  }
}
console.log(`Link checks: ${linkChecks} names in steps, all linked unless listed above`);
// Homepage starters must each open a full shortcut, not a fallback page.
const win = {}; new Function('window', fs.readFileSync(path.join(root, 'js/config.js'), 'utf8'))(win);
for (const t of win.KNOWHOW_CONFIG.starters || []) {
  const r = K.search(t.q);
  if (r.kind !== 'guide' || r.guide.converted || r.closest) { fail++; console.log('FAIL starter:', t.label, '| search', t.q, 'does not open a full shortcut'); }
}
const total = K.SEARCH_TESTS.length + TESTS.length;
console.log(`Finder tests: ${total - fail} of ${total} pass`);
process.exit(fail ? 1 : 0);
