"""Bornes de chaque verset d'Idriss Abkar, pour src/coach/abkar.json.

usage : python3 scripts/build_abkar.py DOSSIER
DOSSIER contient 1.json à 114.json, pris sur https://www.mp3quran.net/api/v3/ayat_timing?surah=N&read=12
Sortie : une liste par sourate, [début, fin, début, fin...] en centièmes de seconde.
"""
import json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / 'src/coach'
# Versets mal découpés par MP3Quran : (sourate, verset) : (fin du verset d'avant, début de celui-ci), en secondes,
# relevés en écoutant avec le modèle de l'app. Les autres débuts ont tous été écoutés de la même façon.
FIXES = {
    (5, 110): (3060.95, 3062.05), (9, 1): (None, 3.2), (15, 2): (15.5, 15.85), (15, 48): (547.3, 547.43),
    (23, 92): (1222.6, 1222.7), (25, 14): (203.3, 203.6), (25, 29): (564.8, 564.9), (25, 30): (578.3, 578.5),
    (25, 69): (1267.5, 1267.6), (25, 77): (1488.1, 1490.35), (26, 51): (465.9, 466.0), (26, 137): (1123.85, 1124.0),
    (33, 1): (None, 0.85), (33, 19): (451.9, 452.4), (33, 20): (502.7, 502.85), (33, 21): (544.0, 545.9),
    (33, 28): (711.9, 712.75), (33, 35): (885.9, 886.8), (33, 39): (1082.3, 1082.6), (33, 48): (1250.1, 1250.5),
    (33, 53): (1531.9, 1532.25), (33, 55): (1654.9, 1655.25), (33, 59): (1774.0, 1775.3), (33, 68): (1973.7, 1974.0),
    (33, 71): (2034.6, 2035.0),
}

out = []
for s in range(1, 115):
    times = {t['ayah']: (t['start_time'], t['end_time']) for t in json.loads((pathlib.Path(sys.argv[1]) / f'{s}.json').read_text())}
    row = []
    for v, *_ in json.loads((ROOT / f'quran/{s}.json').read_text()):
        a, b = (t / 1000 for t in times[v])
        if (s, v) in FIXES: a = FIXES[s, v][1]
        if (s, v + 1) in FIXES: b = FIXES[s, v + 1][0]
        assert a < b and (not row or row[-1] <= round(a * 100)), (s, v)
        row += [round(a * 100), round(b * 100)]
    out.append(row)
(ROOT / 'abkar.json').write_text(json.dumps(out, separators=(',', ':')) + '\n')
