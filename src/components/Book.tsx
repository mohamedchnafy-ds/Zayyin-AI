import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ink } from '../design/lively';
import { Motion, project, rubber, Trail } from '../design/motion';
import { leaf, useSpread } from './MushafPage';

/** Une page du livre hors du mushaf. folio : son numéro, en chiffres romains comme les pages d'avant le texte. */
export interface BookPage { id: string; folio?: string; body: React.ReactNode }

const TURN = 0.42, SLOP = 9;

/**
 * Les pages écrites du livre : sommaire, exercices, carnet. Même reliure et même geste que le mushaf.
 * Un doigt en travers tourne la page, un doigt vers le haut fait défiler celles qui sont longues.
 * Revenir avant la première page referme le livre.
 */
export const Book: React.FC<{ pages: BookPage[]; at: string; onTurn: (id: string) => void; onShut: () => void }> = ({ pages, at, onTurn, onShut }) => {
  const wide = useSpread(), index = Math.max(0, pages.findIndex(p => p.id === at)), unit = wide ? index >> 1 : index;
  const last = wide ? (pages.length - 1) >> 1 : pages.length - 1;
  const box = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null);
  /** Pendant un saut de plusieurs pages, la feuille qui tourne reste celle que l'on quitte. */
  const [ghost, setGhost] = useState<{ unit: number; side: number } | null>(null);
  const turn = (step: number) => { const i = (unit + step) * (wide ? 2 : 1); if (unit + step < 0) onShut(); else if (pages[i]) onTurn(pages[i].id); };
  const next = (step: number) => pages[(unit + step) * (wide ? 2 : 1)]?.id ?? '';
  const now = useRef({ unit, last, wide, turn, next });
  now.current = { unit, last, wide, turn, next };

  const spring = useRef<Motion<'x'>>(null!);
  spring.current ??= new Motion({ x: 0 }, ({ x }) => {
    if (!strip.current || !box.current) return;
    const { unit: u, last: l, wide: two } = now.current, w = box.current.clientWidth, turning = x > 0 ? u < l : u > 0;
    strip.current.style.transform = x && !turning ? `translateX(${x}px)` : '';
    leaf(strip.current, turning ? Math.max(-1, Math.min(1, x / w)) : 0, w, two);
  });
  useEffect(() => () => spring.current.stop(), []);
  const held = useRef<{ x: number; y: number; from: number } | null>(null);

  // Une page ouverte d'une touche vient à l'encre ; tournée au doigt, elle était déjà sous les yeux.
  const byHand = useRef('');
  useLayoutEffect(() => {
    const hand = byHand.current === at;
    byHand.current = '';
    if (hand) return;
    const stop = [...box.current!.querySelectorAll('[data-written] .bk-prose')].map(p => ink(p, { delay: 160 }));
    return () => stop.forEach(f => f());
  }, [wide ? unit : at]);

  const shown = useRef({ id: pages[index].id, unit, wide });
  useLayoutEffect(() => {
    const was = shown.current, m = spring.current, old = pages.findIndex(p => p.id === was.id), before = old < 0 ? was.unit : wide ? old >> 1 : old;
    shown.current = { id: pages[index].id, unit, wide };
    const step = was.wide === wide ? unit - before : 0;
    if (!step) return;
    const side = Math.sign(step);
    if (Math.abs(step) > 1) { setGhost({ unit: before, side }); m.set({ x: 0 }); }
    m.shift('x', -side * box.current!.clientWidth);
    if (held.current) held.current.from -= side * box.current!.clientWidth;
    else m.go({ x: 0 }, { response: TURN, onRest: () => setGhost(null) });
  }, [at, unit, wide]);
  useLayoutEffect(() => { spring.current.shift('x', 0); });

  useLayoutEffect(() => {
    const el = box.current!, m = spring.current, trail = new Trail();
    let id: number | null = null, moved = false, swallow = false;
    const can = (x: number) => (x > 0 ? now.current.unit < now.current.last : now.current.unit > 0);
    const down = (e: PointerEvent) => {
      if (id !== null || (e.pointerType === 'mouse' && e.button !== 0) || (e.target as Element).closest('input, select, textarea, [data-own]')) return;
      id = e.pointerId; moved = swallow = false; trail.clear();
      held.current = { x: e.clientX, y: e.clientY, from: m.at.x };
    };
    const move = (e: PointerEvent) => {
      const h = held.current;
      if (e.pointerId !== id || !h) return;
      const dx = e.clientX - h.x, dy = e.clientY - h.y;
      if (!moved) {
        if (Math.hypot(dx, dy) < SLOP) return;
        if (Math.abs(dy) > Math.abs(dx)) { id = null; held.current = null; return; }
        moved = swallow = true; m.stop();
        held.current = { x: e.clientX, y: e.clientY, from: m.at.x };
        return;
      }
      trail.add(e.clientX, e.clientY);
      const x = h.from + dx;
      m.set({ x: can(x) ? x : rubber(x, el.clientWidth) });
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = null; held.current = null;
      if (!moved) return;
      const w = el.clientWidth, x = m.at.x, v = e.type === 'pointerup' ? trail.speed().x : 0, end = x + project(v), rest = { response: TURN, velocity: { x: v }, onRest: () => setGhost(null) };
      const far = e.type === 'pointerup' && Math.abs(end) > w / 2 && end * x > 0, side = Math.sign(x);
      if (far && can(x)) { m.go({ x: side * w }, rest); byHand.current = now.current.next(side); now.current.turn(side); return; }
      m.go({ x: 0 }, rest);
      if (far && x < 0 && now.current.unit === 0) now.current.turn(-1);
    };
    const click = (e: MouseEvent) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } };
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"], .bk-cover') || (e.target as Element).closest?.('input, select, textarea, [role="radiogroup"], [data-own]')) return;
      const side = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
      if (side) now.current.turn(side);
    };
    const ro = new ResizeObserver(() => { if (!m.moving && !held.current) m.set({ x: 0 }); });
    ro.observe(el);
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down); el.addEventListener('click', click, true); el.addEventListener('dragstart', stop);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); window.addEventListener('keydown', key);
    return () => {
      ro.disconnect();
      el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true); el.removeEventListener('dragstart', stop);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('keydown', key);
    };
  }, []);

  // Les feuilles posées : l'ouverte et ses deux voisines ; l'ordre est celui de leaf().
  const size = wide ? 2 : 1, slots = [1, 0, -1].flatMap(side => {
    const from = ghost && side === -ghost.side ? ghost.unit : unit + side;
    return Array.from({ length: size }, (_, k) => ({ page: pages[from * size + k], here: side === 0, at: wide ? side * 2 + k : -side, k }));
  });
  return (
    <div className="zy-read zy-desk bk-room">
      <main className="zy-stage">
        <div ref={box} className="zy-viewer bk-written">
          <div ref={strip} className="zy-strip">
            {slots.map(s => s.page && (
              <div key={s.page.id} data-leaf={s.at} data-written={s.here ? s.page.id : undefined} inert={!s.here} className={`zy-face zy-paper ${wide ? (s.k ? 'bk-left' : 'bk-right') : ''}`}>
                <div className="bk-frame"><div className="bk-text bk-prose">{s.page.body}</div></div>
                {s.page.folio && <span className="bk-folio bk-roman" aria-hidden="true">{s.page.folio}</span>}
                <i className="bk-shade" aria-hidden="true" />
              </div>
            ))}
            <i className="bk-under" aria-hidden="true" /><i className="bk-flap" aria-hidden="true" />
          </div>
        </div>
        <button className="zy-turn zy-turn-next" aria-label="Page suivante" disabled={unit >= last} onClick={() => turn(1)}><ChevronLeft className="w-6 h-6" /></button>
        <button className="zy-turn zy-turn-prev" aria-label={unit ? 'Page précédente' : 'Refermer le livre'} onClick={() => turn(-1)}><ChevronRight className="w-6 h-6" /></button>
      </main>
    </div>
  );
};
