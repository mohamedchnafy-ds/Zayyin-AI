import React, { RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Motion, still } from './motion';

/* Les petites animations. Chacune dit quelque chose : ce qui vient de changer, ce que l'app entend, ce qui est réussi. */

/** Une icône qui en devient une autre, sans saut. Rien ne bouge à la première apparition. */
export const SwapIcon: React.FC<{ of: LucideIcon; size?: number }> = ({ of: Of, size = 21 }) => {
  const seen = useRef(Of), turn = useRef(0);
  if (seen.current !== Of) { seen.current = Of; turn.current++; }
  return <span key={turn.current} className={turn.current ? 'zy-swap' : 'zy-swap-first'}><Of size={size} strokeWidth={1.7} aria-hidden="true" /></span>;
};

/** Un nombre qui compte jusqu'à sa valeur, puis d'une valeur à l'autre. Les lecteurs d'écran n'entendent que la valeur. */
export const Count: React.FC<{ value: number; show?: (n: number) => string }> = ({ value, show = n => String(Math.round(n)) }) => {
  const el = useRef<HTMLSpanElement>(null), spring = useRef<Motion<'n'>>(null), fmt = useRef(show);
  fmt.current = show;
  useLayoutEffect(() => {
    spring.current ??= new Motion({ n: 0 }, ({ n }) => { if (el.current) el.current.textContent = fmt.current(n); }, ['n']);
    spring.current.set({});
    spring.current.go({ n: value }, { response: 0.7 });
    return () => spring.current?.stop();
  }, [value]);
  return <><span ref={el} aria-hidden="true" /><span className="sr-only">{show(value)}</span></>;
};

/** Suit la force de la voix, image par image, hors de React : attaque vive, retombée lente. */
function useVoice(level: RefObject<number>, draw: (v: number) => void) {
  useEffect(() => {
    let frame = 0, v = 0;
    const loop = () => {
      const x = Math.max(0, Math.min(1, (level.current - 0.25) * 1.7));
      v += (x - v) * (x > v ? 0.3 : 0.08);
      draw(v);
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [level]);
}
/** Deux anneaux d'or qui respirent avec la voix, derrière le bouton d'enregistrement. */
export const VoiceHalo: React.FC<{ level: RefObject<number> }> = ({ level }) => {
  const a = useRef<HTMLElement>(null), b = useRef<HTMLElement>(null), calm = still();
  useVoice(level, v => {
    if (!a.current || !b.current) return;
    a.current.style.opacity = String(0.2 + v * 0.45); b.current.style.opacity = String(v * 0.3);
    if (!calm) { a.current.style.transform = `scale(${1 + v * 0.22})`; b.current.style.transform = `scale(${1 + v * 0.5})`; }
  });
  return <span className="zy-halo" aria-hidden="true"><i ref={b} /><i ref={a} /></span>;
};
/** Une lueur au bas de l'écran : on voit du coin de l'oeil, sans quitter le verset, que l'app écoute. */
export const VoiceGlow: React.FC<{ level: RefObject<number> }> = ({ level }) => {
  const el = useRef<HTMLDivElement>(null), calm = still();
  useVoice(level, v => { if (!el.current) return; el.current.style.opacity = String(0.25 + v * 0.75); if (!calm) el.current.style.transform = `scaleY(${0.7 + v * 0.6})`; });
  return <div className="zy-glow" aria-hidden="true"><div ref={el} /></div>;
};

const RAYS = Array.from({ length: 10 }, (_, i) => i * 36);
/** Une réussite : des éclats d'or, une seule fois. */
export const Burst: React.FC = () => <span className="zy-burst" aria-hidden="true">{RAYS.map((a, i) => <i key={a} style={{ '--a': `${a}deg`, '--d': i % 2 ? '62px' : '46px' } as React.CSSProperties} />)}</span>;

/** La coche qui se dessine. */
export const DrawnCheck: React.FC = () => (
  <span className="zy-check"><Burst /><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" pathLength="1" /><path d="M13.5 22.5l6 6L31 17" pathLength="1" /></svg></span>
);

/** Une courbe qui se trace de gauche à droite, sur 48 px de haut. */
export const Spark: React.FC<{ values: number[] }> = ({ values }) => {
  const id = React.useId();
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const X = (i: number) => (i / (values.length - 1)) * 200, Y = (v: number) => 6 + (1 - (hi > lo ? (v - lo) / (hi - lo) : 0.5)) * 36;
  const line = values.map((v, i) => `${X(i)},${Y(v)}`).join(' ');
  return (
    <div className="zy-spark" aria-hidden="true">
      <svg viewBox="0 0 200 48" preserveAspectRatio="none">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity="0.26" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <polygon points={`0,48 ${line} 200,48`} fill={`url(#${id})`} />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span style={{ top: Y(values[values.length - 1]) }} />
    </div>
  );
};

/** Un panneau qui change de contenu change de hauteur sans à-coup. */
export function useSmoothHeight(el: RefObject<HTMLElement | null>, content: unknown) {
  const last = useRef(0), run = useRef<Animation>(null);
  useLayoutEffect(() => {
    const box = el.current;
    if (!box) return;
    const from = run.current?.playState === 'running' ? box.offsetHeight : last.current;
    run.current?.cancel();
    const to = last.current = box.offsetHeight;
    if (from && Math.abs(from - to) > 3 && !still()) run.current = box.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 340, easing: 'cubic-bezier(.22,.8,.24,1)' });
  }, [content]);
}

const DAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
/** Les jours récités, semaine par semaine, du lundi au dimanche ; la dernière ligne est la semaine en cours. */
export const Weeks: React.FC<{ times: number[]; weeks?: number }> = ({ times, weeks = 1 }) => {
  const noon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12), today = noon(new Date());
  const done = new Set(times.map(t => noon(new Date(t)).getTime()));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - (weeks - 1) * 7 + i, 12));
  const past = cells.filter(d => d <= today), n = past.filter(d => done.has(d.getTime())).length;
  return (
    <div className="zy-weeks" role="img" aria-label={`${n} jour${n > 1 ? 's' : ''} de récitation ${weeks > 1 ? `en ${weeks} semaines` : 'cette semaine'}`}>
      {DAYS.map((d, i) => <small key={i} data-now={i === (today.getDay() + 6) % 7 || undefined}>{d}</small>)}
      {cells.map((d, i) => (
        <span key={i} className={done.has(d.getTime()) ? 'zy-day-done' : d > today ? 'zy-day-next' : ''} data-now={d.getTime() === today.getTime() || undefined} style={{ '--i': cells.slice(0, i).filter(x => done.has(x.getTime())).length } as React.CSSProperties}>
          {done.has(d.getTime()) ? <svg viewBox="0 0 100 100"><rect x="17" y="17" width="66" height="66" rx="9" /><rect x="17" y="17" width="66" height="66" rx="9" transform="rotate(45 50 50)" /><path d="M34 51l11 11 22-23" /></svg> : d.getDate()}
        </span>
      ))}
    </div>
  );
};
