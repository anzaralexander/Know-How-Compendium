// Checks the public CSV files before the site is published.
// Usage: node tests/validate.js [--verbose]   (exits 1 if there are errors; warnings never block)
const fs = require('fs');
const path = require('path');
const { parseCSV } = require('../js/csv.js');
const root = path.join(__dirname, '..');
const read = f => parseCSV(fs.readFileSync(path.join(root, f), 'utf8'));

// Allowed values come from the LISTS sheet of the master workbook (exported to data/lists.csv).
const LISTS = {};
for (const row of read('data/lists.csv'))
  for (const [k, v] of Object.entries(row)) if (v) (LISTS[k] = LISTS[k] || []).push(v);
const PRIVATE = ['verified_by', 'source', 'internal_notes', 'legacy_title'];
const GENERIC = ['Explore the site and try one relevant example.', 'Search for a topic or chapter related to your task.',
  'Choose a beginner lesson and try it.', 'Search for a specific item; compare specifications and cost.',
  'Search for your specific task; check required tools and safety.'];

const raw = fs.readFileSync(path.join(root, 'data/entries.csv'), 'utf8');
const header = raw.replace(/^﻿/, '').split(/\r?\n/)[0].split(',');
const entries = read('data/entries.csv');
const errors = [], warnings = [];
for (const c of PRIVATE) if (header.includes(c)) errors.push(`entries.csv contains the private column "${c}". Export with tools/export_public.py.`);
const inList = (k, v, blankOk = true) => (blankOk && !v) || (LISTS[k] || []).includes(v);
const today = new Date().toLocaleDateString('en-CA');
const ids = new Set(), urls = new Map();
entries.forEach((e, i) => {
  const where = `row ${i + 2} (${e.id || 'no id'} ${e.title || ''})`;
  if (!/^[GPFRD]-\d{4}$/.test(e.id)) errors.push(`${where}: id must look like G-0001`);
  if (ids.has(e.id)) errors.push(`${where}: duplicate id`);
  ids.add(e.id);
  // IDs are permanent, so the letter may no longer match the type after a type change. Not an error.
  if (!inList('type', e.type, false)) errors.push(`${where}: type "${e.type}" is not allowed`);
  if (e.status !== 'Published') errors.push(`${where}: only Published rows belong in the public export (found "${e.status}")`);
  if (!e.title) errors.push(`${where}: title is empty`);
  if (!inList('level', e.level)) errors.push(`${where}: level "${e.level}" is not allowed`);
  if (!inList('cost', e.cost)) errors.push(`${where}: cost "${e.cost}" is not allowed (put detail in cost_note)`);
  if (!inList('region', e.region)) errors.push(`${where}: region "${e.region}" is not allowed`);
  if (!inList('priority', e.priority, false)) errors.push(`${where}: priority must be 1, 2 or 3`);
  if (!inList('risk', e.risk)) errors.push(`${where}: risk "${e.risk}" is not allowed`);
  for (const it of (e.intent || '').split(';').map(x => x.trim()).filter(Boolean))
    if (!inList('intent', it, false)) errors.push(`${where}: intent "${it}" is not allowed`);
  if (e.url && !/^https:\/\//.test(e.url)) errors.push(`${where}: url must start with https://`);
  for (const u of (e.reference_urls || '').split(';').map(x => x.trim()).filter(Boolean))
    if (!/^https:\/\//.test(u)) errors.push(`${where}: reference url "${u}" must start with https://`);
  if ((e.risk === 'Caution' || e.risk === 'High') && !e.safety) errors.push(`${where}: risky entry needs a safety note`);
  if (e.last_verified && (!/^\d{4}-\d{2}-\d{2}$/.test(e.last_verified) || e.last_verified > today))
    errors.push(`${where}: last_verified must be a real past date like 2026-12-09`);
  if (!e.first_step && e.type !== 'Learning Path') warnings.push(`${where}: no first step`);
  if (GENERIC.includes(e.first_step)) warnings.push(`${where}: generic first step`);
  if (!e.aliases) warnings.push(`${where}: no aliases`);
  if (!e.last_verified) warnings.push(`${where}: no verification date`);
  if (!e.cost && e.type === 'Resource') warnings.push(`${where}: no cost`);
  if (e.type === 'Resource' && !e.url && !e.related) warnings.push(`${where}: no url and no related entries`);
  if (e.url) {
    const u = e.url.replace(/\/+$/, '').toLowerCase();
    if (urls.has(u) && e.type === 'Resource' && urls.get(u).type === 'Resource')
      warnings.push(`${where}: same URL as ${urls.get(u).id}`);
    else urls.set(u, e);
  }
});
for (const e of entries) for (const r of (e.related || '').split(';').map(x => x.trim()).filter(Boolean))
  if (!ids.has(r)) errors.push(`${e.id}: related id ${r} does not exist`);
for (const d of read('data/field_details.csv'))
  if (!ids.has(d.id)) errors.push(`field_details: ${d.id} has no matching entry`);

// Curated "Which do you mean?" choices (data/choices.csv, optional).
if (fs.existsSync(path.join(root, 'data/choices.csv'))) {
  const { normalize } = require('../js/search.js');
  const groups = new Map(), owner = new Map();
  read('data/choices.csv').forEach((c, i) => {
    const where = `choices row ${i + 2} ("${c.choice || ''}")`;
    const words = (c.search || '').split(';').map(x => normalize(x).trim()).filter(Boolean);
    const cids = (c.ids || '').split(';').map(x => x.trim()).filter(Boolean);
    if (!words.length) errors.push(`${where}: search is empty`);
    if (!c.choice) errors.push(`${where}: choice label is empty`);
    else if (c.choice.length > 40) errors.push(`${where}: choice label is longer than 40 characters`);
    if (!cids.length || cids.length > 3) errors.push(`${where}: list 1 to 3 entry ids`);
    for (const id of cids) if (!ids.has(id)) errors.push(`${where}: entry ${id} does not exist`);
    const key = words.join('; ');
    for (const w of words) {
      if (owner.has(w) && owner.get(w) !== key) errors.push(`${where}: "${w}" is already listed with different search words`);
      owner.set(w, key);
    }
    groups.set(key, (groups.get(key) || 0) + 1);
  });
  for (const [k, n] of groups) if (n < 2 || n > 4) errors.push(`choices "${k}": needs 2 to 4 choices (found ${n})`);
}

const byKind = {};
for (const w of warnings) { const k = w.split(': ').pop().replace(/[GPFRD]-\d{4}/, 'another resource'); byKind[k] = (byKind[k] || 0) + 1; }
console.log(`Checked ${entries.length} entries: ${errors.length} errors, ${warnings.length} warnings.`);
for (const [k, n] of Object.entries(byKind)) console.log(`  warning x${n}: ${k}`);
if (process.argv.includes('--verbose')) warnings.forEach(w => console.log('  ' + w));
if (errors.length) { errors.slice(0, 50).forEach(e => console.error('  ERROR ' + e)); process.exit(1); }
