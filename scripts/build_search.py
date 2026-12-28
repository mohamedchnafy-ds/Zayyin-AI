"""Construit src/coach/words/search.txt, qui sert à retrouver l'endroit récité dans tout le Coran.

Un verset par ligne, une ligne vide entre deux sourates, les mots séparés par des espaces. On ne garde que les
consonnes telles qu'elles se prononcent en enchaînant (en s'arrêtant, à la fin du verset), depuis src/coach/words/refs/.
Usage : python3 scripts/build_search.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'src/coach'
NOT_CORE = set('اۥۦَُِںڇ۾ـٲؙ۪ۜ')  # comme NOT_CORE dans align.ts

surahs = []
for n in range(1, 115):
    verses = json.loads((ROOT / f'quran/{n}.json').read_text())
    refs = json.loads((ROOT / f'words/refs/{n}.json').read_text())
    at, lines = 0, []
    for v in verses:
        size = len(v[1].split(' '))
        words = []
        for k, forms in enumerate(refs[at:at + size]):
            alone = forms[3]
            form = (forms[1] if k == size - 1 else forms[0]) or forms[2] or alone
            words.append(''.join(c for c in form[0] if c not in NOT_CORE) or '-')
        assert len(words) == size, (n, v[0])
        lines.append(' '.join(words)); at += size
    assert at == len(refs), n
    surahs.append('\n'.join(lines))
(ROOT / 'words/search.txt').write_text('\n\n'.join(surahs) + '\n')
