// Feedback pipeline, shared helpers: load form responses, strip personal data, and replay searches.
// Personal data rule: names, emails and phone numbers are removed here, before anything else sees the text.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parseCSV } = require('../js/csv.js');

const root = path.join(__dirname, '..');

// ---------- Loading ----------
// Sources: the Apps Script JSON ({ sheets: { name: [[header...], [row...]] } }), a CSV export, or a JSON file of that shape.
async function load(src) {
  let text;
  if (/^https:\/\//.test(src)) {
    const r = await fetch(src, { redirect: 'follow' });
    if (!r.ok) throw new Error(`Could not read the feedback sheet (HTTP ${r.status}). Check the FEEDBACK_URL secret.`);
    text = await r.text();
  } else text = fs.readFileSync(src, 'utf8');
  text = text.replace(/^﻿/, '');
  if (text.trim().startsWith('{')) {
    const j = JSON.parse(text);
    if (j.error) throw new Error('Feedback sheet said: ' + j.error);
    return Object.entries(j.sheets || {}).map(([name, rows]) => ({ name, rows: rows.map(r => r.map(v => (v == null ? '' : String(v)))) }));
  }
  const objs = parseCSV(text);
  const header = objs.length ? Object.keys(objs[0]) : [];
  return [{ name: path.basename(src), rows: [header, ...objs.map(o => header.map(h => o[h] || ''))] }];
}

// ---------- Privacy ----------
const PRIVATE_COL = /e-?mail|name|student id|phone|address/i;
function scrub(s) {
  return String(s || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email removed]')
    .replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, '[phone removed]')
    .replace(/(^|\s)@\w{2,}/g, '$1[handle removed]')
    .replace(/\s+/g, ' ')
    .trim();
}
// Stable, non-reversible reference for a response, used to skip responses already screened.
const ref = (...parts) => crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 12);

// ---------- Normalizing ----------
// Turns each sheet into items. Works for:
//  - the student test form: column groups "Assigned Search 1: ...", "Personal Search 2: ...", "Overall Feedback: ..."
//  - the missed-search form: a search column plus optional comment columns
// Each item: { ref, date, source, kind: 'search'|'overall', search, found, useful, comment, rating }
function normalize(sheets) {
  const items = [];
  for (const { name, rows } of sheets) {
    if (rows.length < 2) continue;
    const head = rows[0];
    const keep = head.map((h, i) => (PRIVATE_COL.test(h) ? -1 : i)).filter(i => i >= 0);
    const tsCol = head.findIndex(h => /timestamp/i.test(h));
    // Group columns by the text before the first colon ("Assigned Search 1", "Overall Feedback").
    const groups = new Map();
    for (const i of keep) {
      if (i === tsCol) continue;
      const m = head[i].match(/^([^:]{3,40}):\s*(.*)$/);
      const g = m ? m[1].trim() : 'Form';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push({ i, q: m ? m[2] : head[i] });
    }
    rows.slice(1).forEach((row, n) => {
      const ts = tsCol >= 0 ? row[tsCol] : '';
      const d = new Date(ts);
      const date = (ts.match(/\d{4}-\d{2}-\d{2}/) || [])[0] || (isNaN(d) ? '' : d.toISOString().slice(0, 10));
      for (const [g, cols] of groups) {
        const find = re => cols.find(c => re.test(c.q));
        const val = c => (c ? scrub(row[c.i]) : '');
        const sCol = find(/exactly did you type/i) || find(/what did you search|what (were you|are you) (searching|looking) for|your search|search words|searched for/i);
        const fCol = find(/did you find|what happened/i), uCol = find(/most useful/i), rCol = find(/how likely|use (this|the) (web)?site ag(ai|ia)n/i);
        const search = val(sCol), found = val(fCol), useful = val(uCol), rating = val(rCol);
        // Every other answer in the group is context ("what were you trying to do", "what was missing"), labeled with its question.
        const comment = cols.filter(c => ![sCol, fCol, uCol, rCol].includes(c) && !/^(search for something|find out )/i.test(c.q))
          .map(c => { const v = scrub(row[c.i]); if (!v) return ''; const label = c.q.replace(/\s*\(.*?\)\s*/g, ' ').replace(/[?:]+\s*$/, '').trim(); return /missing or unclear/i.test(label) ? v : `${label}: ${v}`; })
          .filter(Boolean).join(' | ');
        // Unlabeled answers, used only by the rule check (labels would hide filler and insults).
        const answers = cols.filter(c => c !== rCol && c !== fCol && !/^(search for something|find out )/i.test(c.q)).map(val).filter(Boolean);
        if (search) items.push({ ref: ref(name, ts, g, search), date, source: `${name} / ${g}`, kind: 'search', search, found, useful, comment, rating, answers });
        else if (comment || rating || useful) items.push({ ref: ref(name, ts, g, comment + useful), date, source: `${name} / ${g}`, kind: 'overall', search: '', found: '', useful, comment, rating, answers });
      }
    });
  }
  return items;
}

// ---------- Replaying a search on the current site ----------
let site;
function siteNow() {
  if (site) return site;
  const S = require('../js/search.js');
  const read = f => parseCSV(fs.readFileSync(path.join(root, f), 'utf8'));
  const entries = read('data/entries.csv');
  const index = S.buildIndex(entries, read('data/synonyms.csv'), read('data/field_details.csv'));
  require('../js/finder-guides.js');
  const K = require('../js/finder-engine.js');
  site = { S, index, K, entries, guides: globalThis.KHDATA.GUIDES };
  return site;
}
function replay(q) {
  const { S, index, K } = siteNow();
  const r = S.search(index, q);
  let f = { kind: 'none' };
  try { f = K.search(q) || f; } catch (_) {}
  const finder = f.kind === 'guide' ? `shortcut ${f.guide.id} "${f.guide.title}"`
    : f.kind === 'choose' ? 'asks "Which do you mean?": ' + f.options.map(g => g.id).join(', ') : 'no shortcut';
  const top = r.results.slice(0, 3).map(x => `${x.id} "${index.byId.get(x.id).title}"`);
  return { mode: r.mode, finder, top, summary: `${finder}; search ${r.mode}${top.length ? ': ' + top.join(', ') : ''}` };
}

module.exports = { load, normalize, scrub, ref, replay, siteNow, root };
