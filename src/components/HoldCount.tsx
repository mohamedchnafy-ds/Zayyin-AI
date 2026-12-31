import React, { RefObject, useEffect, useRef, useState } from 'react';
import type { HoldEar } from '../coach/hold';
import type { Check } from '../coach/words/align';

const LENGTH = 7, SHOW = 1.3, STAY = 900; // temps sur le trait ; temps à partir duquel on montre ; millisecondes où la longueur reste lisible

/** Combien de temps dure un son tenu, en secondes, à l'endroit où l'écoute a reconnu la règle. */
function lengthAt(ear: HoldEar, t: number): number | null {
  // La règle commence dans le son tenu, ou juste avant lui.
  const near = ear.past.filter(h => h.a < t + 0.6 && h.a + h.s > t + 0.05);
  return near.length ? Math.max(...near.map(h => h.s)) : null;
}

/**
 * Pendant la récitation, dans la marge au-dessus de la page : le trait d'or s'allonge tant que la voix tient un son, avec le nombre de temps.
 * La durée est montrée tout de suite ; le nom de la règle suit, quand l'écoute a reconnu le mot.
 */
export const HoldCount: React.FC<{ ear: RefObject<HoldEar | null>; on: boolean; beat: number; held: Check[]; nameOf: (c: Check) => string; /** Posé sur la page, il s'écrit à l'encre. */ paper?: boolean }> = ({ ear, on, beat, held, nameOf, paper }) => {
  const told = useRef<Check | null>(null), line = useRef<HTMLElement>(null), count = useRef<HTMLOutputElement>(null);
  const [last, setLast] = useState<{ key: string; name: string; beats: number } | null>(null);
  useEffect(() => {
    if (!on) return;
    setLast(null); told.current = null;
    let frame = 0, top = 0, until = 0, ended: HoldEar['past'][number] | undefined;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const e = ear.current, done = e?.past[e.past.length - 1], fresh = done !== ended; ended = done;
      // Le son arrive par morceaux : la fin exacte d'un son tenu n'est connue qu'une fois qu'il est fini.
      const n = ((fresh && done ? done.s : 0) || e?.now || 0) / beat, i = line.current, o = count.current;
      if (!i || !o) return;
      if (n >= SHOW) { if (n < top) i.style.transition = 'none'; else i.style.transition = ''; top = n; until = now + STAY; }
      const show = now < until;
      if (show) { i.style.transform = `scaleX(${Math.min(1, top / LENGTH)})`; o.textContent = String(Math.round(top)); } else top = 0;
      i.toggleAttribute('data-off', !show); o.toggleAttribute('data-off', !show);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [on, beat, ear]);
  const c = held[held.length - 1], key = c && `${c.kind}${c.word}`;
  useEffect(() => {
    if (!on || !c || !ear.current) return;
    // L'écoute revient parfois sur ce qu'elle a entendu : on n'affiche jamais une règle déjà passée.
    const was = told.current;
    if (was && (c.t < was.t + 0.2 || (c.kind === was.kind && c.word === was.word && c.t < was.t + 2))) return;
    const s = lengthAt(ear.current, c.t);
    if (!s) return;
    told.current = c; setLast({ key, name: nameOf(c), beats: Math.max(1, Math.round(s / beat)) });
  }, [key, on]);
  return (
    <div className={`bk-count ${on ? 'bk-on' : ''} ${paper ? 'zy-paper' : ''}`} aria-hidden="true">
      <p>{last && <span key={last.key} className="zy-soft">{last.name} <b>{last.beats}</b></span>}</p>
      <div>{[1, 2, 3, 4, 5, 6].map(k => <span key={k} style={{ right: `${(k / LENGTH) * 100}%` }} />)}<i ref={line} data-off="" /></div>
      <output ref={count} data-off="" />
    </div>
  );
};
