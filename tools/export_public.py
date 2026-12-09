"""Export the public website data from the master ENTRIES workbook.

Usage: python3 tools/export_public.py path/to/KnowHow_V4_ENTRIES.xlsx

Writes data/entries.csv, data/field_details.csv, data/synonyms.csv, data/lists.csv
and, if the workbook has a CHOICES sheet, data/choices.csv.
Only rows with status Published are exported, and private columns
(verified_by, source, internal_notes, legacy_title) are left out.
The workbook is opened read-only and never changed.
"""
import csv, sys, os
from openpyxl import load_workbook

PRIVATE = {'verified_by', 'source', 'internal_notes', 'legacy_title'}
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
wb = load_workbook(sys.argv[1], read_only=True, data_only=True)

def rows(name):
    it = wb[name].iter_rows(values_only=True)
    head = [str(h).strip() if h is not None else '' for h in next(it)]
    out = []
    for r in it:
        d = {h: ('' if v is None else str(v).strip()) for h, v in zip(head, r) if h}
        if any(d.values()): out.append(d)
    return [h for h in head if h], out

def write(fname, cols, data):
    with open(os.path.join(here, fname), 'w', newline='', encoding='utf-8') as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction='ignore', lineterminator='\n')
        w.writeheader(); w.writerows(data)

cols, entries = rows('ENTRIES')
for e in entries:  # Excel may turn priority into 1.0 and dates into datetimes
    if e.get('priority', '').endswith('.0'): e['priority'] = e['priority'][:-2]
    if e.get('last_verified'): e['last_verified'] = e['last_verified'][:10]
public = [e for e in entries if e.get('status') == 'Published']
write('entries.csv', [c for c in cols if c not in PRIVATE], public)
ids = {e['id'] for e in public}
fcols, fd = rows('FIELD_DETAILS'); write('field_details.csv', fcols, [d for d in fd if d.get('id') in ids])
scols, sy = rows('SYNONYMS'); write('synonyms.csv', scols, sy)
lcols, ls = rows('LISTS'); write('lists.csv', lcols, ls)
if 'CHOICES' in wb.sheetnames:  # optional: curated "Which do you mean?" choices
    ccols, cs = rows('CHOICES'); write('choices.csv', ccols, cs)
print(f'Exported {len(public)} published entries of {len(entries)} (private columns removed).')
