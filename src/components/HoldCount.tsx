import React, { RefObject, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Aim, HoldGoals } from '../coach/goal';
import type { HoldEar } from '../coach/hold';
import type { Held } from '../coach/text';
import type { Check } from '../coach/words/align';

const LENGTH = 7, SHOW = 1.3, STAY = 900; // temps sur le trait ; temps à partir duquel on montre ; millisecondes où la longueur reste lisible
const WIDE = 104, NARROW = 46; // pixels : la barre sous un mot court reste lisible ; sur la page, elle cache le moins possible la ligne d'après

/** Combien de temps dure un son tenu, en secondes, à l'endroit où l'écoute a reconnu la règle. */
function lengthAt(ear: HoldEar, t: number): number | null {
  // La règle commence dans le son tenu, ou juste avant lui.
  const near = ear.past.filter(h => h.a < t + 0.6 && h.a + h.s > t + 0.05);
  return near.length ? Math.max(...near.map(h => h.s)) : null;
}

/** Les durées à atteindre, marquées sur la barre : 4 et 5, ou 2, 4 et 6 au madd de l'arrêt. */
const steps = ({ lo, hi }: Held) => (hi - lo > 1 ? [lo, 4, hi] : lo === hi ? [lo] : [lo, hi]);
const asked = (g: Held) => `${steps(g).join(', ').replace(/, (\d)$/, ' ou $1')} temps`;
/** La barre dépasse un peu le but : on voit aussi qu'on tient trop longtemps. */
const room = (g: Held) => g.hi + 1;

/** Le mot tel qu'il est montré : en grand s'il l'est, sinon sur la page. */
const shownWord = (id: string) => document.querySelector<HTMLElement>(`.bk-lens [data-id="${id}"]`) ?? document.querySelector<HTMLElement>(`.zy-stage [data-page] [data-id="${id}"]`);

/**
 * Pendant la récitation, combien de temps tenir, et où on en est.
 * Dès que la voix arrive au mot, une barre vide montre la durée à atteindre, sous le mot et dans la marge ; elle se remplit tant que le son est tenu.
 * Si le mot n'est pas suivi, le trait d'or s'allonge seul, et le nom de la règle suit quand l'écoute l'a reconnue.
 */
export const HoldCount: React.FC<{
  ear: RefObject<HoldEar | null>; on: boolean; beat: number; held: Check[]; nameOf: (c: Check) => string;
  /** Le mot en cours, ou -1, ce qui se tient dans un mot, son identifiant sur la page, et le nom d'une règle. */
  at: number; holds: (word: number) => Held[]; idOf: (word: number) => string; ruleName: (rule: string) => string;
  /** Posé sur la page, il s'écrit à l'encre. */ paper?: boolean;
}> = ({ ear, on, beat, held, nameOf, at, holds, idOf, ruleName, paper }) => {
  const told = useRef<Check | null>(null), line = useRef<HTMLElement>(null), count = useRef<HTMLOutputElement>(null), under = useRef<HTMLDivElement>(null);
  const [last, setLast] = useState<{ key: string; name: string; beats: number } | null>(null);
  const [aim, setAim] = useState<Pick<Aim, 'goal' | 'state'> | null>(null);
  const now = useRef({ at, holds, idOf });
  now.current = { at, holds, idOf };
  useEffect(() => {
    if (!on) return;
    setLast(null); setAim(null); told.current = null;
    const goals = new HoldGoals();
    let frame = 0, top = 0, until = 0, ended: HoldEar['past'][number] | undefined, shown = '', word: HTMLElement | null = null;
    const loop = (t: number) => {
      frame = requestAnimationFrame(loop);
      const e = ear.current, i = line.current, o = count.current, u = under.current, w = now.current;
      if (!e || !i || !o || !u) return;
      const a = goals.step(w.at, w.holds, e, beat, t / 1000), key = a ? `${a.goal.word}.${a.goal.k}.${a.state}` : '';
      if (key !== shown) { shown = key; setAim(a && { goal: a.goal, state: a.state }); word = a && shownWord(w.idOf(a.goal.word)); }
      let fill = 0, n = 0, show = false;
      if (w.at >= 0 || a) {
        top = 0; until = 0;
        if (a) { n = a.beats; fill = Math.min(1, n / room(a.goal)); show = n >= 1; }
      } else {
        const done = e.past[e.past.length - 1], fresh = done !== ended;
        ended = done;
        // Le son arrive par morceaux : la fin exacte d'un son tenu n'est connue qu'une fois qu'il est fini.
        const held = ((fresh && done ? done.s : 0) || e.now || 0) / beat;
        if (held >= SHOW) { top = held; until = t + STAY; }
        if (t < until) { n = top; fill = Math.min(1, top / LENGTH); show = true; } else top = 0;
      }
      const reached = !!a && n >= a.goal.lo - 0.25;
      for (const bar of [i, u.querySelector<HTMLElement>('i')!]) {
        // Elle se remplit en douceur et se vide d'un coup.
        bar.style.transition = fill ? '' : 'none'; bar.style.transform = `scaleX(${fill})`; bar.toggleAttribute('data-reached', reached);
      }
      if (show) o.textContent = String(Math.round(n));
      o.toggleAttribute('data-off', !show); o.toggleAttribute('data-reached', reached);

      // Sous le mot : il glisse avec le verset, la barre le suit.
      if (a && !word?.isConnected) word = shownWord(w.idOf(a.goal.word));
      const r = a && word?.getBoundingClientRect(), stage = r && word!.closest('.zy-stage')?.getBoundingClientRect();
      const seen = !!r && !!stage && r.width > 0 && r.top > stage.top + 8 && r.bottom < stage.bottom - 4 && r.left >= stage.left - 4 && r.right <= stage.right + 4;
      u.toggleAttribute('data-off', !seen);
      if (seen) {
        const big = !!word!.closest('.bk-lens'), wide = Math.max(r.width, big ? WIDE : NARROW), x = Math.max(stage.left + 8, Math.min(stage.right - 8 - wide, r.left + r.width / 2 - wide / 2));
        u.toggleAttribute('data-big', big);
        u.style.width = `${wide}px`; u.style.transform = `translate(${x}px, ${r.bottom}px)`;
      }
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
  const goal = aim?.goal, size = goal ? room(goal) : LENGTH, marks = goal ? steps(goal) : [1, 2, 3, 4, 5, 6];
  const ticks = (
    <>
      {goal && <u style={{ right: `${(goal.lo / size) * 100}%`, left: `${100 - (Math.max(goal.hi, goal.lo + 0.35) / size) * 100}%` }} />}
      {marks.map(k => <span key={k} style={{ right: `${(k / size) * 100}%` }}>{goal && <b>{k}</b>}</span>)}
    </>
  );
  return (
    <div className={`bk-count ${on ? 'bk-on' : ''} ${paper ? 'zy-paper' : ''}`} data-aim={aim?.state} aria-hidden="true">
      <p>{goal ? <span key={`${goal.word}.${goal.k}`} className="zy-soft">{ruleName(goal.rule)} <b>{asked(goal)}</b></span>
        : at < 0 && last && <span key={last.key} className="zy-soft">{last.name} <b>{last.beats}</b></span>}</p>
      <div>{ticks}<i ref={line} /></div>
      <output ref={count} data-off="" />
      {on && createPortal(<div ref={under} className="bk-hold zy-paper" data-aim={aim?.state} data-off="" aria-hidden="true">{ticks}<i /></div>, document.body)}
    </div>
  );
};
