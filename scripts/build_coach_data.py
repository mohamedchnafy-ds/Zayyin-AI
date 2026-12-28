"""Construit src/coach/quran/ : une sourate par fichier (texte Tanzil, règles, signes d'arrêt) et index.json, la liste des 114.

Usage : build_coach_data.py quran-tajweed quran-tajweed-embedded quran_fr.json src/coach/quran
  1. github.com/cpfair/quran-tajweed (CC BY 4.0) : arbres de décision des règles, rejoués ici sur notre texte
  2. github.com/tarekeldeeb/quran-tajweed-embedded : texte Tanzil uthmani, avec des lettres de règle (retirées, sauf pour vérifier)
  3. npm quran-json, dist/quran_fr.json : seconde édition, pour vérifier les lettres et prendre les signes d'arrêt et les noms français
S'arrête en erreur si une règle, une lettre ou un signe ne concorde pas entre les sources.
"""
import collections, glob, json, os, re, sys, unicodedata as u
from multiprocessing import Pool

trees, embedded, qj, out = sys.argv[1:5]
sys.path.insert(0, trees)
import tajweed_classifier as K
from tree import json2tree

LETTER = {'g': 'ghunnah', 'h': 'hamzat_wasl', 'd': 'idghaam_ghunnah', 'j': 'idghaam_mutajanisayn', 'b': 'idghaam_mutaqaribayn', 'n': 'idghaam_no_ghunnah', 'f': 'idghaam_shafawi', 'k': 'ikhfa', 'w': 'ikhfa_shafawi', 'i': 'iqlab', 'l': 'lam_shamsiyyah', 'o': 'madd_2', 'm': 'madd_246', 'x': 'madd_6', 's': 'madd_munfasil', 't': 'madd_muttasil', 'q': 'qalqalah', 'e': 'silent'}
STOPS = 'ۖۗۘۚۛ'
FIRST = 7, 45  # passage proposé à l'ouverture d'une sourate : versets et mots au plus
TREE = {}
for f in glob.glob(f'{trees}/rule_trees/*.start.json'):
    TREE[os.path.basename(f).split('.')[0]] = {'start': json2tree(json.load(open(f))), 'end': json2tree(json.load(open(f.replace('.start.', '.end.'))))}
if len(TREE) != 18: sys.exit('arbres de décision introuvables')

# Lettres seules : les hamzas, les alifs et les yâ' s'écrivent autrement d'une édition à l'autre.
rasm = lambda t: ''.join('ى' if c in 'يى' else c for c in u.normalize('NFC', re.sub('[يو]\u0650?\u0655', '', t)) if u.category(c) == 'Lo' and c not in 'ـءئؤۥۦٱآأإا')


def classify(x):
    # sourate 1 : le texte d'ici ne commence jamais par la basmala, il n'y a rien à couper
    s, n, t = x
    notes = [[a['start'], a['end'], a['rule']] for a in K.label_ayah((1, n, t, TREE))['annotations']]
    # ۧ, le petit yâ' de إِبْرَٰهِۧمَ, est arrivé dans le texte après les arbres : c'est une voyelle longue.
    # Dans نُحْـِۧىَ, il porte lui-même une voyelle : ce n'est pas un madd.
    for m in re.finditer('ۧ(?![\u0650\u0651])', t):
        rest = t[m.end():]
        long_stop = len([c for c in rest if u.category(c) == 'Lo']) == 1 and ' ' not in rest
        if not any(a <= m.start() < b for a, b, _ in notes): notes.append([m.start(), m.end(), 'madd_246' if long_stop else 'madd_2'])
    if (s, n) == (17, 7):
        # لِيَسُـۥٓـُٔوا۟ : la hamza suit dans le même mot, portée par un signe que les arbres ne lisent pas.
        i = t.index('ۥٓ'); notes = [x for x in notes if not i <= x[0] < i + 2] + [[i, i + 2, 'madd_muttasil']]
    return sorted(notes)


def stops(text, words):
    """Signes d'arrêt de la seconde édition, rattachés au rang du mot dans notre texte (quelques mots y sont collés)."""
    res, i = [], 0
    for w in filter(None, text.replace('۞', '').replace('۩', '').split(' ')):
        got = rasm(words[i])
        while got != rasm(w) and len(got) < len(rasm(w)) and i + 1 < len(words): i += 1; got += rasm(words[i])
        if got != rasm(w): return None
        res += [[i, c] for c in w if c in STOPS]; i += 1
    return res if i == len(words) else None


def main():
    T, marks = {}, {}
    for l in open(f'{embedded}/output/tajweed.hafs.embeded.txt', encoding='utf-8'):
        p = l.rstrip('\n').split('|')
        if len(p) != 3: continue
        t, at = '', []
        for c in p[2]:
            if c in LETTER: at.append((LETTER[c], len(t) - 1))
            else: t += c
        T[int(p[0]), int(p[1])] = t; marks[int(p[0]), int(p[1])] = at
    J = json.load(open(qj, encoding='utf-8')); bad = 0
    old = {(x['surah'], x['ayah']): [a['rule'] for a in sorted(x['annotations'], key=lambda a: a['start'])] for x in json.load(open(f'{trees}/output/tajweed.hafs.uthmani-pause-sajdah.json'))}
    if len(T) != 6236 or set(T) != {(s['id'], v['id']) for s in J for v in s['verses']}: sys.exit('versets manquants')
    keys = sorted(T)
    with Pool() as pool: notes = dict(zip(keys, pool.map(classify, [(*k, T[k]) for k in keys], 64)))
    # Mêmes règles que celles publiées, verset par verset. Le verset 1, publié avec la basmala, est contrôlé à part.
    index = []
    os.makedirs(out, exist_ok=True)
    for s in J:
        n, ay = s['id'], []
        for v in s['verses']:
            k = n, v['id']; t, words = T[k], T[k].split(' ')
            want, got = collections.Counter(old[k]), collections.Counter(r for _, _, r in notes[k])
            if want != got and k != (17, 7) and not (k[1] == 1 and n not in (1, 9)): bad += 1; print('RÈGLES', k, want - got, got - want)
            if k[1] > 1 and k != (17, 7) and sorted(marks[k]) != sorted((r, a) for a, _, r in notes[k] if t[a] != 'ۧ'): print('PLACES', k); bad += 1
            st = stops(v['text'], words)
            if st is None: bad += 1; print('LETTRES', k, t, v['text']); st = []
            ay.append([k[1], t, notes[k], st] if st else [k[1], t, notes[k]])
        last = total = 0
        for v in ay:
            total += len(v[1].split(' '))
            if last and (last >= FIRST[0] or total > FIRST[1]): break
            last = v[0]
        index.append({'n': n, 'ar': s['name'], 'tr': s['transliteration'], 'fr': {3: "La famille d'Imran"}.get(n, s['translation']), 'count': len(ay), 'first': last})
        with open(f'{out}/{n}.json', 'w', encoding='utf-8') as f: f.write(json.dumps(ay, ensure_ascii=False, separators=(',', ':')) + '\n')
    print('versets', len(T), 'règles', sum(map(len, notes.values())), 'anomalies', bad)
    with open(f'{out}/index.json', 'w', encoding='utf-8') as f: f.write(json.dumps(index, ensure_ascii=False, separators=(',', ':')).replace('},{', '},\n{') + '\n')
    if bad: sys.exit(1)


if __name__ == '__main__': main()
