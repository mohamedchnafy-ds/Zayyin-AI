"""Construit src/coach/quran/glyphs.json : pour chaque page, à quel mot de notre texte correspond chaque signe de la police du mushaf.

Usage : build_glyphs.py quran-qcf4 mushaf-fonts-qpc-v4-tajweed src/coach/quran   (demande fonttools et brotli)
  1. npm quran-qcf4 : la suite des mots de chaque ligne, avec les polices du même tracé (QCF V4)
  2. npm @tlawat/mushaf-fonts-qpc-v4-tajweed : une police en couleurs par page, dont les signes se suivent dans l'ordre de lecture
Les deux polices portent le même tracé : la largeur de chaque signe sert de preuve que c'est bien le même mot.
Une page = une chaîne, une lettre par signe, « | » entre deux lignes, suivie du nombre de répétitions :
  w mot, m signe d'arrêt posé sur le mot d'avant, e fin de verset, s prosternation, q quart de hizb.
"""
import glob, json, os, re, sys, unicodedata as u
from fontTools.ttLib import TTFont

src, fonts, out = sys.argv[1:4]
rasm = lambda t: ''.join(c for c in u.normalize('NFD', t) if u.category(c) == 'Lo' and c not in 'ءٱاىيوـۥۦ')
T = {(s, v[0]): v[1].split(' ') for s in range(1, 115) for v in json.load(open(f'{out}/{s}.json', encoding='utf-8'))}
widths = {}
for f in glob.glob(f'{src}/fonts-woff2/*_W.woff2'):
    t = TTFont(f, lazy=True); widths[os.path.basename(f)[:-8]] = {c: t['hmtx'][n][0] / t['head'].unitsPerEm for c, n in t.getBestCmap().items()}

pages, words, gaps = [], {}, []
for p in range(1, 605):
    t = TTFont(glob.glob(f'{fonts}/fonts/p{p}.woff*')[0], lazy=True); cm = t.getBestCmap()
    # Les signes commencent à U+FC41 et reprennent à U+FB50 quand la page est longue.
    codes = sorted((c for c in cm if 0xFB50 <= c < 0xFE00), key=lambda c: (c < 0xFC41, c))
    if codes[0] != 0xFC41: sys.exit(f'page {p} : premier signe inattendu')
    a = [t['hmtx'][cm[c]][0] / t['head'].unitsPerEm for c in codes]
    ws = [(l['line'], w) for l in json.load(open(f'{src}/pages/{p:03}.json', encoding='utf-8'))['lines'] for w in l['words'] if w['type'] in ('word', 'end', 'quarter')]
    # Le meilleur partage des signes entre les mots : un mot, plus parfois un signe d'arrêt sans largeur.
    best = {0: (0, [])}
    for _, w in ws:
        b, nxt = widths[w['font']][w['code']], {}
        for j, (cost, ks) in best.items():
            for k in (1, 2, 3):
                if j + k > len(a): break
                if sum(x < 0.05 for x in a[j:j + k]) < k - 1: continue
                c = cost + abs(sum(a[j:j + k]) - b) + 0.02 * (k - 1)
                if j + k not in nxt or c < nxt[j + k][0]: nxt[j + k] = (c, [*ks, k])
        best = nxt
    if len(a) not in best: sys.exit(f'page {p} : signes sans mot')
    j = 0; seq = []
    for (line, w), k in zip(ws, best[len(a)][1]):
        gap = sum(a[j:j + k]) - widths[w['font']][w['code']]
        if abs(gap) > 0.02: gaps.append((abs(gap), p, w['text']))
        main = max(range(k), key=lambda i: a[j + i])
        for i in range(k):
            kind = {'end': 'e', 'quarter': 'q'}.get(w['type'], 'w') if i == main else 'm'
            # Un signe d'arrêt est toujours rangé après son mot, même si son mot finit la ligne d'avant.
            seq.append([seq[-1][0] if kind == 'm' else line, kind, codes[j + i]])
            if kind == 'w' and not any(u.category(c) == 'Lo' for c in w['text']): seq[-1][1] = 's'
            elif kind == 'w': words.setdefault(tuple(map(int, w['verse_key'].split(':'))), []).append((seq[-1], rasm(w['text'])))
        j += k
    pages.append((codes, seq))

if sorted(words) != sorted(T): sys.exit('versets manquants')
differ = []
for k, theirs in words.items():
    # Mêmes mots, dans le même ordre ; les lettres sont comparées sans les signes que les deux éditions écrivent autrement.
    if len(T[k]) != len(theirs): sys.exit(f'mots différents : {k}')
    if ''.join(map(rasm, T[k])) != ''.join(x[1] for x in theirs): differ.append(k)
res = []
for codes, seq in pages:
    if [c for c in codes] != [x[2] for x in seq] : sys.exit('ordre des signes')
    s = ''.join(('|' if i and seq[i - 1][0] != x[0] else '') + x[1] for i, x in enumerate(seq))
    res.append(re.sub(r'(.)\1+', lambda m: m[1] + str(len(m[0])), s))
total = sum(s.count(x) for s in (''.join(y[1] for y in q) for _, q in pages) for x in 'w')
if total != sum(map(len, T.values())): sys.exit(f'mots manquants {total}')
# Les signes qui ne se suivent pas dans la police : [page, rang du signe, code]
jumps = [[p + 1, i, c] for p, (codes, _) in enumerate(pages) for i, c in enumerate(codes) if i and c != codes[i - 1] + 1]
json.dump({'pages': res, 'jumps': jumps}, open(f'{out}/glyphs.json', 'w'), separators=(',', ':'))
print(len(gaps), 'signes de largeur un peu différente, au plus', max(gaps), ';', len(jumps), 'sauts ; versets aux lettres différentes :', differ)
