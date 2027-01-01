import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { glyphFont, glyphLines, paletteStyle, usePageFont } from '../coach/mushaf';
import { arabicNumber, pageOf, PageWord } from '../coach/text';
import type { PassageVerse } from '../coach/words/useReading';
import { Motion, still } from '../design/motion';
import { Look, MushafWord } from './MushafPage';

const GROW = 1.85, SMALL = 32, LARGE = 60; // agrandissement par rapport à la page ; pixels
const BEFORE = 2, AFTER = 6; // versets écrits autour de celui qu'on récite
const HIGHEST = 0.16, MIDDLE = 0.38, TALL = 0.66, LINE = 0.34; // parts de la hauteur : le début du premier verset, le milieu du verset, le plus haut verset montré entier, la ligne lue d'un verset plus long
const FLY = 520, BACK = 380; // millisecondes
const EASE = 'cubic-bezier(0.22, 0.8, 0.24, 1)';

type Place = 'past' | 'now' | 'next' | 'later';
/** Un verset, avec les signes de sa page. */
export const Verse: React.FC<{ s: number; v: PassageVerse; place: Place; plain: boolean; look: Look }> = ({ s, v, place, plain, look }) => {
  const page = pageOf(s, v.n), own = usePageFont(page, false);
  if (own === null) return null;
  const word = (i: number, glyph?: string) => {
    const w: PageWord = { s, n: v.n, i, word: v.words[i], end: i === v.words.length - 1 };
    return <MushafWord key={i} w={w} glyph={glyph} seen={look(w)} plain={plain} />;
  };
  return (
    <p data-verse={v.n} data-place={place} style={own ? { fontFamily: glyphFont(page) } : undefined}>
      {own ? glyphLines(page).flatMap(l => ('pieces' in l ? l.pieces : [])).filter(p => p.w?.s === s && p.w.n === v.n)
        .map((p, k) => (p.kind === 'word' ? word(p.w.i, p.t) : <span key={`e${k}`} style={paletteStyle('tajwid')}>{p.t}</span>))
        : <>{v.words.map((_, i) => <React.Fragment key={i}>{word(i)} </React.Fragment>)}<span className="text-gilt text-[0.62em]">﴿{arabicNumber(v.n)}﴾</span></>}
    </p>
  );
};

/**
 * Pendant la récitation, le verset en cours quitte la page et vient en grand, le suivant dessous, prêt à être lu.
 * Les mots partent de leur place dans le mushaf et y retournent à la fin. aim : le mot en cours, ou null pour rendre la page.
 */
export const VerseLens: React.FC<{ surah: number; verses: PassageVerse[]; aim: { n: number; i: number } | null; plain: boolean; look: Look }> = ({ surah, verses, aim, plain, look }) => {
  const here = aim && verses.some(v => v.n === aim.n) ? aim : null;
  const [last, setLast] = useState<{ surah: number; verses: PassageVerse[]; aim: { n: number; i: number } } | null>(null);
  // Ce qui était montré reste là le temps de regagner la page.
  const shown = here ? { surah, verses, aim: here } : last;
  useEffect(() => { if (here) setLast({ surah, verses, aim: here }); }, [surah, verses, here?.n, here?.i]);

  const box = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null), flights = useRef<Animation[]>([]);
  const spring = useRef<Motion<'y'>>(null!);
  spring.current ??= new Motion({ y: 0 }, ({ y }) => { if (sheet.current) sheet.current.style.transform = `translateY(${y}px)`; });
  useEffect(() => () => spring.current.stop(), []);
  const [font, setFont] = useState(0), was = useRef<{ n: number; top: number } | null>(null), open = !!shown;

  /** Met le verset en vue. move : en glissant depuis la vue actuelle. */
  const n = shown?.aim.n, i = shown?.aim.i;
  const frame = useCallback((move: boolean) => {
    const el = box.current, all = sheet.current, verse = all?.querySelector<HTMLElement>(`[data-verse="${n}"]`), m = spring.current;
    if (!el || !verse) return;
    // Un verset retiré au-dessus décale les autres : le repère suit, l'image ne saute pas.
    const old = was.current && all!.querySelector<HTMLElement>(`[data-verse="${was.current.n}"]`);
    if (old && old.offsetTop !== was.current!.top) m.shift('y', was.current!.top - old.offsetTop);
    const H = el.clientHeight, top = verse.offsetTop, h = verse.offsetHeight, w = verse.querySelector<HTMLElement>(`[data-id$=".${i}"]`);
    let y = Math.min(H * HIGHEST, H * MIDDLE - top - h / 2);
    if (h > H * TALL && w) y = Math.max(H * 0.94 - top - h, Math.min(H * 0.06 - top, H * LINE - w.offsetTop - w.offsetHeight / 2));
    if (move && old) m.go({ y }, { response: 0.75 }); else m.set({ y });
    was.current = { n: n!, top };
  }, [n, i]);

  useLayoutEffect(() => {
    if (!open) { was.current = null; setFont(0); return; }
    // La taille part de celle de la page, sur tous les écrans.
    const lines = box.current!.parentElement!.querySelector('[data-page] [data-lines]');
    setFont(Math.max(SMALL, Math.min(LARGE, (lines ? parseFloat(getComputedStyle(lines).fontSize) : SMALL) * GROW)));
  }, [open]);
  useLayoutEffect(() => { if (font) frame(true); });
  useEffect(() => {
    if (!open) return;
    const ro = new ResizeObserver(() => frame(false));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [open, frame]);

  /** Chaque mot du verset, entre sa place dans le mushaf et sa place en grand. */
  const fly = (back: boolean) => {
    const el = box.current!, view = el.getBoundingClientRect(), how: KeyframeAnimationOptions = { duration: still() ? 200 : back ? BACK : FLY, easing: EASE, fill: 'both' };
    flights.current.forEach(a => a.cancel());
    const run = (e: Element, frames: Keyframe[]) => e.animate(back ? [...frames].reverse() : frames, how);
    const all = [run(el, [{ opacity: 0 }, { opacity: 1 }])];
    if (!still()) for (const w of sheet.current!.querySelectorAll<HTMLElement>('[data-place="now"] [data-id]')) {
      const big = w.getBoundingClientRect(), small = el.parentElement!.querySelector(`[data-page] [data-id="${w.dataset.id}"]`)?.getBoundingClientRect();
      if (!small || !big.width || big.bottom < view.top || big.top > view.bottom) continue;
      const x = small.left + small.width / 2 - big.left - big.width / 2, y = small.top + small.height / 2 - big.top - big.height / 2;
      all.push(run(w, [{ transform: `translate(${x}px, ${y}px) scale(${small.width / big.width})` }, { transform: 'none' }]));
    }
    flights.current = all;
    return all[0];
  };
  const up = !!here && font > 0;
  useLayoutEffect(() => {
    if (!font) return;
    let alive = true;
    // Une fois arrivés, les mots rendent leur transform à la feuille de style.
    fly(!up).finished.then(() => { if (!alive) return; if (up) { flights.current.forEach(a => a.cancel()); flights.current = []; } else setLast(null); }, () => undefined);
    return () => { alive = false; };
  }, [up]);

  if (!shown) return null;
  const k = shown.verses.findIndex(v => v.n === n), ending = i === shown.verses[k].words.length - 1;
  return (
    <div ref={box} className="bk-lens zy-paper" aria-hidden="true">
      <div ref={sheet} className="ar" dir="rtl" lang="ar" inert style={{ fontSize: font || SMALL }}>
        {shown.verses.slice(Math.max(0, k - BEFORE), k + AFTER + 1).map(v => (
          // Au dernier mot, le verset suivant est déjà à lire : l'écoute a un temps de retard sur la voix.
          <Verse key={v.n} s={shown.surah} v={v} plain={plain} look={look} place={v.n === n ? 'now' : v.n < n! ? 'past' : v.n === n! + 1 && ending ? 'next' : 'later'} />
        ))}
      </div>
    </div>
  );
};
