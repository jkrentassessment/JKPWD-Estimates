#!/usr/bin/env python3
"""
Build the website's master-database files from JKPWD_SOR_NonSOR_2022_combined.csv

  python3 build/master.py /path/to/JKPWD_SOR_NonSOR_2022_combined.csv

The CSV is the master database. It is a flat list (code, description, unit, rate), so it can
provide item rates but not the carriage table, the Binder rate-analysis recipes or the market
quotation workings; those stay in docs/data as supporting files.

What this script does
 1. SOR items already on the site: where the CSV has the same code and similar wording but a
    different rate, the CSV rate is applied to docs/data/sor.json (listed in build/master_changes.txt).
 2. docs/data/extra.json: every non-SOR item that appears at least twice (grouped by wording and
    unit; median rate and 10th-90th percentile range), plus SOR / basic-rate rows of the CSV that
    the site does not have yet. User ids and portal ids in the CSV are never copied.
"""
import sys, re, json, collections
import numpy as np, pandas as pd

csv = sys.argv[1] if len(sys.argv) > 1 else 'JKPWD_SOR_NonSOR_2022_combined.csv'
DATA = __file__.rsplit('/build/', 1)[0] + '/docs/data/'

df = pd.read_csv(csv, encoding='utf-8-sig', low_memory=False)
tok = lambda t: set(w for w in re.findall(r'[a-z0-9]+', str(t).lower()) if len(w) > 2)
jac = lambda a, b: len(a & b) / (len(a | b) + 1e-9)
clean = lambda s: re.sub(r'\s+', ' ', str(s).replace('"', '')).strip()

# ---------- 1. SOR rows against the items already on the site ----------
sor_csv = df[(df.source == 'SOR 2022') & df.rate.notna() & (df.rate > 0)].copy()
sor_csv['code'] = sor_csv.item_code.astype(str).str.strip()
by = collections.defaultdict(list)
for _, r in sor_csv.iterrows():
    by[r.code].append(r)

sor = json.load(open(DATA + 'sor.json'))
basic = json.load(open(DATA + 'basic.json'))
changes, known = [], set()          # known = (code, rate) pairs of the CSV rows the site already covers
for it in sor['items']:
    code = str(it[0]).strip()
    if not isinstance(it[3], (int, float)) or code not in by:
        continue
    best = max(by[code], key=lambda r: jac(tok(it[1]), tok(r.description)))
    if jac(tok(it[1]), tok(best.description)) < 0.45:
        continue
    known.add((code, round(float(best.rate), 2)))
    if abs(best.rate - it[3]) > 0.011:
        changes.append((code, it[3], float(best.rate), it[1][:70]))
        it[3] = float(best.rate)
for b in basic:
    code = str(b[0]).strip()
    for r in by.get(code, []) + by.get(code.lstrip('0'), []):
        known.add((str(r.code), round(float(r.rate), 2)))
json.dump(sor, open(DATA + 'sor.json', 'w'), separators=(',', ':'), ensure_ascii=False)
open(__file__.rsplit('/', 1)[0] + '/master_changes.txt', 'w').write(
    'SOR rates changed to the CSV (master) value\ncode, was, now, item\n' +
    '\n'.join(f'{c}, {a}, {n}, {d}' for c, a, n, d in changes) + '\n')
print('SOR rates changed to the CSV value:', len(changes))

# ---------- 2. extra.json ----------
out = []
# SOR / basic rows the site does not have yet
new_sor = 0
for _, r in sor_csv.iterrows():
    d = clean(r.description)
    short_ok = len(d) >= (8 if r.chapter_or_dept == 'BASIC RATES' else 25)
    if (r.code, round(float(r.rate), 2)) in known or not short_ok:
        continue
    out.append([d[:300], str(r.unit).lower().strip() if r.unit == r.unit else '', 1, round(float(r.rate), 2), round(float(r.rate), 2), round(float(r.rate), 2), 'SOR ' + r.code])
    new_sor += 1
print('SOR / basic rows added that the site did not have:', new_sor)

# non-SOR rows, grouped by wording and unit
n = df[(df.source == 'Non-SOR 2022') & df.rate.notna() & (df.rate > 0) & df.description.notna()].copy()
n['d'] = n.description.map(clean)
n['k'] = n.d.str.lower().map(lambda s: re.sub(r'\s+', ' ', re.sub(r'[^a-z0-9. ]+', ' ', s)).strip())
n['u'] = n.unit.fillna('').str.lower().str.strip().replace({'no': 'no.', 'nos': 'no.', 'each': 'no.', 'meter': 'm', 'metre': 'm', 'rm': 'm', 'rmt': 'm', 'job.': 'job', 'cu.m': 'cum'})
grp = []
for (k, u), g in n.groupby(['k', 'u']):
    if len(g) < 2:
        continue
    r = g.rate.values
    lo, hi = (np.percentile(r, 10), np.percentile(r, 90)) if len(r) >= 5 else (r.min(), r.max())
    grp.append([g.d.value_counts().index[0][:300], u, len(g), round(float(np.median(r)), 2), round(float(lo), 2), round(float(hi), 2), ''])
grp.sort(key=lambda x: -x[2])
out = grp + out
json.dump(out, open(DATA + 'extra.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('extra.json items:', len(out), '(non-SOR groups', len(grp), ')')
