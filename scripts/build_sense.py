"""Construit le sens des mots et des versets, et les versets qui se ressemblent.

- src/coach/sense/N.json : [[traduction du verset, [sens de chaque mot]], ...]. Un mot sans sens à lui (null) est traduit avec celui qui le précède.
  Mots : « Traduction mot à mot du Coran », Dr Usama Nonnenmacher (github.com/DrUsamaN/CoranMot, words.db), reprise sans modification.
  Versets : Rachid Maach, QuranEnc.com (github.com/fawazahmed0/quran-api, fra-rashidmaash.json), reprise sans modification.
- src/coach/similar.json : d'après github.com/Waqar144/Quran_Mutashabihat_Data (CC0), mutashabiha_data.json.
- src/coach/sizes.json : le nombre de mots de chaque verset.
Usage : python3 scripts/build_sense.py words.db fra-rashidmaash.json mutashabiha_data.json
"""
import json, re, sqlite3, sys
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'src/coach'
db, maash, muts = sys.argv[1:]
dump = lambda p, x: p.write_text(json.dumps(x, ensure_ascii=False, separators=(',', ':')))

text = {n: [v[1].split(' ') for v in json.loads((ROOT / f'quran/{n}.json').read_text())] for n in range(1, 115)}
words = defaultdict(list)
for s, a, t in sqlite3.connect(db).execute('select sura, ayah, fr from allwords order by sura, ayah, word'): words[s, a].append(t)
verse = {(x['chapter'], x['verse']): x['text'] for x in json.loads(Path(maash).read_text())['quran']}
# Deux mots de notre texte que la traduction compte pour un seul : rang du second.
JOINED = {(2, 181): 3, (8, 6): 4, (13, 37): 8, (37, 130): 3}
(ROOT / 'sense').mkdir(exist_ok=True)
for s, vs in text.items():
    out = []
    for a, w in enumerate(vs, 1):
        t = list(words[s, a])
        if (s, a) in JOINED: t.insert(JOINED[s, a], None)
        assert len(t) == len(w) and verse[s, a], (s, a)
        out.append([verse[s, a], t])
    dump(ROOT / f'sense/{s}.json', out)
dump(ROOT / 'sizes.json', [[len(w) for w in text[s]] for s in range(1, 115)])

# Deux passages semblables, recadrés sur ce qu'ils ont en commun, avec les mots qui les distinguent.
place = [(s, a) for s in range(1, 115) for a in range(1, len(text[s]) + 1)]
bare = lambda w: re.sub(r'[^\u0621-\u064a]', '', w.replace('ٱ', 'ا').replace('ى', 'ي')).replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا')
def passage(x, ctx):
    """x : rangs des versets dans le Coran, comptés depuis 0. ctx : la ressemblance déborde sur le verset d'avant (1) ou d'après (2)."""
    ids = x if isinstance(x, list) else [x]
    ids = list(range(min(ids), max(ids) + 1))
    more = min(ids) - 1 if ctx == 1 else max(ids) + 1 if ctx == 2 else -1
    if 0 <= more < len(place) and place[more][0] == place[ids[0]][0]: ids = sorted([*ids, more])
    return [(*place[i], k, w) for i in ids for k, w in enumerate(text[place[i][0]][place[i][1] - 1])]
AROUND, CLOSE = 2, 3
def crop(p, hit):
    """Du premier au dernier mot commun, et un peu autour ; les mots propres à ce passage."""
    a, b = max(0, hit[0] - AROUND), min(len(p), hit[-1] + 1 + AROUND)
    return a, b, [i - a for i in range(a, b) if i not in set(hit)]
pairs, short, seen = defaultdict(list), defaultdict(int), set()
def add(x, y):
    bx, by = [bare(w[3]) for w in x], [bare(w[3]) for w in y]
    blocks = [m for m in SequenceMatcher(None, bx, by, autojunk=False).get_matching_blocks() if m.size]
    # Les morceaux communs qui se suivent de près, et la suite la plus longue ; un mot isolé au loin ne compte pas.
    runs = []
    for m in blocks:
        gap = runs and max(m.a - runs[-1][-1].a - runs[-1][-1].size, m.b - runs[-1][-1].b - runs[-1][-1].size)
        if runs and gap <= CLOSE: runs[-1].append(m)
        else: runs.append([m])
    keep = max(runs, key=lambda r: sum(m.size for m in r), default=[])
    full = [(m.a + k, m.b + k) for m in keep for k in range(m.size)]
    if len(full) < 3: short[len(full)] += 1; return
    (a, b, da), (c, d, dc) = crop(x, [i for i, _ in full]), crop(y, [j for _, j in full])
    if not da and not dc:  # mêmes lettres : ce sont les voyelles qui changent, sinon les deux passages sont identiques
        vow = [(i, j) for i, j in full if x[i][3] != y[j][3]]
        da, dc = [i - a for i, _ in vow], [j - c for _, j in vow]
    if b - a > 34 or d - c > 34: short['long'] += 1; return
    for (p, a, b, da), (q, c, d, dc) in (((x, a, b, da), (y, c, d, dc)), ((y, c, d, dc), (x, a, b, da))):
        row = [[p[a][0], p[a][1], p[a][2], b - a, da], [q[c][0], q[c][1], q[c][2], d - c, dc]]
        for v in sorted({(w[0], w[1]) for w in p[a:b]}):
            k = (v, json.dumps(row))
            if k not in seen: seen.add(k); pairs[f'{v[0]}:{v[1]}'].append(row)
for group in json.loads(Path(muts).read_text()).values():
    for g in group:
        src = passage(g['src']['ayah'], g.get('ctx'))
        for m in g['muts']: add(src, passage(m['ayah'], g.get('ctx')))
dump(ROOT / 'similar.json', pairs)
print(len(pairs), 'versets avec un semblable,', sum(map(len, pairs.values())), 'rapprochements,', 'écartés :', dict(short))
