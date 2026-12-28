"""Construit src/coach/quran/pages.json : les 604 pages du mushaf de Médine, ligne par ligne.

Usage : build_pages.py quran-qcf4/pages quran-text/data/hafs.json src/coach/quran
  1. npm quran-qcf4 (données sous licence MIT) : page et ligne de chaque mot, titres et basmalas
  2. npm @quran.ws/text (CC BY 4.0) : seconde source, pour vérifier les pages
Une page = [sourate, verset, lignes]. Une ligne est un nombre de mots de notre texte, ou -1 pour le titre d'une sourate, 0 pour la basmala.
S'arrête en erreur si une page ne commence pas par un verset entier, ou si un mot manque.
"""
import json, re, sys, unicodedata as u

pages, second, out = sys.argv[1:4]
T = {(s, v[0]): v[1].split(' ') for s in range(1, 115) for v in json.load(open(f'{out}/{s}.json', encoding='utf-8'))}
order = sorted(T)
# Squelette des lettres : les deux éditions n'écrivent pas les hamzas et les voyelles longues de la même façon.
rasm = lambda t: ''.join(c for c in u.normalize('NFD', t) if u.category(c) == 'Lo' and c not in 'ءٱاىيوـۥۦ')

place = {}   # (sourate, verset) -> [(page, ligne, lettres)]
special = {} # (page, ligne) -> -1 ou 0
for p in range(1, 605):
    for l in json.load(open(f'{pages}/{p:03}.json', encoding='utf-8'))['lines']:
        for w in l['words']:
            if w['type'] == 'surah_header': special[p, l['line']] = -1
            elif w['type'] == 'bismillah': special[p, l['line']] = 0
            elif w['type'] == 'word': place.setdefault(tuple(map(int, w['verse_key'].split(':'))), []).append((p, l['line'], rasm(w['text'])))
if sorted(place) != order: sys.exit('versets manquants')

lines, split = {}, 0
for k in order:
    ours, theirs = T[k], place[k]
    if len(ours) == len(theirs): at = [x[:2] for x in theirs]
    else:
        # Un mot collé chez l'un et séparé chez l'autre : on avance lettre par lettre.
        split += 1; stream = [x[:2] for x in theirs for _ in x[2]]; i = 0; at = []
        if len(stream) != sum(len(rasm(w)) for w in ours): sys.exit(f'lettres différentes : {k}')
        for w in ours:
            at.append(stream[min(i, len(stream) - 1)]); i += len(rasm(w))
            if at[-1] != stream[max(0, i - 1)]: sys.exit(f'mot coupé entre deux lignes : {k}')
    if at != sorted(at) or len({a[0] for a in at}) > 1: sys.exit(f'verset sur deux pages : {k}')
    for a in at: lines[a] = lines.get(a, 0) + 1

first = {}
for k in order: first.setdefault(place[k][0][0], k)
res = [[*first[p], [n for _, n in sorted([(l, n) for (q, l), n in [*lines.items(), *special.items()] if q == p])]] for p in range(1, 605)]

if sum(n for _, _, l in res for n in l if n > 0) != sum(map(len, T.values())): sys.exit('mots manquants')
if sum(l.count(-1) for *_, l in res) != 114 or sum(l.count(0) for *_, l in res) != 112: sys.exit('titres ou basmalas manquants')
if any(len(l) != (8 if p < 2 else 15) for p, (*_, l) in enumerate(res)): print('pages sans 15 lignes :', [(p + 1, len(l)) for p, (*_, l) in enumerate(res) if len(l) != 15])

h = json.load(open(second, encoding='utf-8'))
starts = [h['ayah_starts'].index(x) for x in h['page_starts']]
diff = [p + 1 for p in range(604) if order[starts[p]] != tuple(res[p][:2])]
print(split, 'versets découpés autrement ; pages qui commencent ailleurs dans la seconde source :', diff)
json.dump(res, open(f'{out}/pages.json', 'w'), separators=(',', ':'))
words = {}
i = 0
for p, (*_, l) in enumerate(res): words[p + 1] = sum(n for n in l if n > 0)
print('mots par page, les plus longues :', sorted(words.items(), key=lambda x: -x[1])[:8])
mine, theirs, n = set(), set(h['line_starts']), 0
for *_, l in res:
    for c in l:
        if c > 0: mine.add(n); n += c
print('lignes', len(mine), 'seconde source', len(theirs))
