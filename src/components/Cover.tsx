import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { coverOf } from '../design/covers';
import { still } from '../design/motion';
import { loadPrefs } from '../services/prefs';

/** La couverture commence à tourner : la page dessous peut s'écrire. */
export const OPENING = 'zayyin-ouverture';
const OPEN = 850; // millisecondes : la couverture tourne, puis s'efface
const REST: [number, number] = [0.28, 0.12]; // la lampe des images : en haut à gauche
const chosen = () => { const p = loadPrefs(); return coverOf(p.cover, p.tint); };

/**
 * La couverture : cuir et or en relief, au choix dans les réglages. Au lancement elle s'ouvre seule, ou dès qu'on la touche.
 * shut : on a refermé le livre ; il reste alors fermé jusqu'à ce qu'on le touche, et l'or suit le doigt.
 */
export const Cover: React.FC<{ shut: boolean; onOpened: () => void }> = ({ shut, onOpened }) => {
  const [state, setState] = useState<'shut' | 'opening' | 'gone' | 'closing'>('shut');
  const [cover, setCover] = useState(chosen), [ready, setReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), aim = useRef<((x: number, y: number) => void) | null>(null), from = useRef<[number, number] | null>(null), dragged = useRef(false);
  // L'image d'abord : on n'ouvre pas un livre dont la couverture n'est pas encore là. Mais jamais plus de 1,5 s d'attente.
  useEffect(() => { const t = setTimeout(() => setReady(true), 1500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (state === 'gone' || (state === 'shut' && (shut || !ready))) return;
    const wait = state === 'closing' ? 30 : state === 'shut' ? (still() ? 300 : 900) : still() ? 250 : OPEN;
    const t = setTimeout(() => { if (state === 'opening') { setState('gone'); onOpened(); } else { if (state === 'shut') dispatchEvent(new Event(OPENING)); setState(state === 'closing' ? 'shut' : 'opening'); } }, wait);
    return () => clearTimeout(t);
  }, [state, shut, ready]);
  // Refermer : la couverture part ouverte, puis se rabat.
  useLayoutEffect(() => { if (shut) { setCover(chosen()); setState('closing'); } }, [shut]);

  // Le livre refermé prend vraiment la lumière. Sans WebGL 2, l'image suffit.
  useEffect(() => {
    if (!shut || state !== 'shut') return;
    let off = false, raf = 0, drop = () => {};
    const start = setTimeout(async () => {
      try {
        const { setup, render, release } = await import('../design/cover/light');
        const ctx = canvas.current?.getContext('2d');
        if (off || !ctx || !setup()) return;
        drop = release; ctx.imageSmoothingQuality = 'high';
        let touched = false;
        const paint = (x: number, y: number) => { if (!off && render(cover.style, cover.tint, [x, y], ctx)) ctx.canvas.style.opacity = '1'; };
        paint(...REST);
        aim.current = (x, y) => { touched = true; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => paint(x, y)); };
        if (still()) return;
        // Un seul reflet traverse l'or quand le livre se pose.
        const t0 = performance.now();
        const glide = (t: number) => { if (touched || off) return; const k = Math.min(1, Math.max(0, (t - t0) / 1900)), e = Math.sin(k * Math.PI); paint(REST[0] + e * 0.85, REST[1] + e * 0.4); if (k < 1) raf = requestAnimationFrame(glide); };
        raf = requestAnimationFrame(glide);
      } catch { /* l'image reste */ }
    }, still() ? 0 : OPEN);
    return () => { off = true; aim.current = null; clearTimeout(start); cancelAnimationFrame(raf); setTimeout(drop, OPEN + 100); };
  }, [shut, state === 'shut', cover]);

  if (state === 'gone') return null;
  const open = () => { if (state === 'shut' && !dragged.current) { dispatchEvent(new Event(OPENING)); setState('opening'); } };
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (from.current && Math.hypot(e.clientX - from.current[0], e.clientY - from.current[1]) > 10) dragged.current = true;
    aim.current?.((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  };
  return (
    <div className={`bk-cover ${state === 'opening' ? 'bk-opening' : state === 'closing' ? 'bk-opening bk-closing' : ''}`} aria-hidden={!shut} onClick={open}
      onPointerDown={e => { from.current = [e.clientX, e.clientY]; dragged.current = false; }} onPointerUp={() => { from.current = null; }}>
      <div className="bk-vol" style={{ '--bk-skin': cover.tint[1] } as React.CSSProperties} onPointerMove={move}>
        <span className="bk-in" /><span className="bk-ribbon" />
        <div className="bk-front"><img src={cover.url} alt="" draggable={false} onLoad={() => setReady(true)} onError={() => setReady(true)} /><canvas ref={canvas} width={850} height={1250} /></div>
      </div>
      {shut && <button autoFocus className="bk-open" onClick={() => { dragged.current = false; }}>Touchez le livre pour l’ouvrir</button>}
    </div>
  );
};
