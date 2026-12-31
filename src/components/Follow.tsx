import React, { useEffect, useState } from 'react';
import { glyphFont, glyphsOf, usePageFont } from '../coach/mushaf';
import { toWords, verses } from '../coach/text';
import { still } from '../design/motion';
import type { Guide } from '../services/prefs';
import { MushafWord } from './MushafPage';

const GUIDES: { id: Guide; name: string; text: string }[] = [
  { id: 'trainee', name: "La traînée d'or", text: "Le verset se remplit d'or au fil de votre voix." },
  { id: 'bloc', name: 'Le surligneur', text: 'Un bloc doré franc sur le mot en cours.' },
  { id: 'fleche', name: 'La flèche', text: 'Un curseur glissé sous le mot, qui reste nu.' },
  { id: 'loupe', name: 'La loupe', text: 'Le mot en cours grossit et se détache.' },
  { id: 'ligne', name: 'La règle de lecture', text: 'Toute la ligne est éclairée, le mot est souligné.' },
];
const STEP = 850; // millisecondes par mot

/** Choisir l'indicateur du mot en cours : chacun est montré en mouvement, sur le même verset. */
export const Follow: React.FC<{ value: Guide; onChange: (g: Guide) => void }> = ({ value, onChange }) => {
  const words = toWords(verses(1)[1]), own = usePageFont(1, false), glyphs = own ? glyphsOf(1, 2) : [];
  const [at, setAt] = useState(1);
  useEffect(() => { if (still()) return; const t = setInterval(() => setAt(n => (n + 1) % words.length), STEP); return () => clearInterval(t); }, [words.length]);
  return (
    <div className="divide-y divide-line" role="radiogroup" aria-label="Indicateur du mot en cours">
      {GUIDES.map(g => (
        <label key={g.id} className="block px-[18px] py-3 cursor-pointer">
          <span className="flex items-center justify-between gap-4 leading-snug">
            <span>{g.name}<span className="block text-[13px] text-muted">{g.text}</span></span>
            <input type="radio" name="guide" className="w-5 h-5 shrink-0 accent-[var(--zy-gold)]" checked={value === g.id} onChange={() => onChange(g.id)} />
          </span>
          <span className="ar bk-guide" data-guide={g.id} dir="rtl" lang="ar" aria-hidden="true" inert style={own ? { fontFamily: glyphFont(1) } : undefined}>
            {words.map((word, i) => <MushafWord key={i} w={{ s: 1, n: 2, i, word, end: false }} glyph={glyphs[i]} plain={false} seen={{ now: i === at, said: i < at }} />)}
          </span>
        </label>
      ))}
    </div>
  );
};
