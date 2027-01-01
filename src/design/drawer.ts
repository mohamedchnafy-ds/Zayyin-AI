import { RefObject, useLayoutEffect, useRef } from 'react';
import { touched } from './lively';
import { Motion, project, rubber, still, Trail } from './motion';

const SLOP = 8;
let glassLeft = -1e9; // quand une plaque en remplace une autre, elle ne rentre pas une seconde fois

type Kind = 'sheet' | 'glass';
/** p : de 0, ouvert, à 1, sorti par le bas ; m : la matière, de 0, absente, à 1, formée. */
type At = Record<'p' | 'm', number>;

function painter(kind: Kind, root: HTMLElement, panel: HTMLElement) {
  const centred = kind === 'sheet' && matchMedia('(min-width: 760px)').matches;
  const behind = kind === 'sheet' && !centred ? document.querySelector<HTMLElement>('.zy-read') : null;
  return ({ p, m }: At) => {
    if (kind === 'sheet') {
      root.style.setProperty('--zy-dim', String(Math.max(0, Math.min(1, 1 - p))));
      if (centred) { panel.style.opacity = String(Math.max(0, 1 - p)); panel.style.transform = `translateY(${p * 18}px) scale(${1 - 0.05 * p})`; }
      else panel.style.transform = p ? `translateY(${p * 100}%)` : '';
      // L'écran d'où vient la feuille recule d'un pas
      if (behind) behind.style.transform = p < 1 ? `scale(${1 - 0.05 * Math.min(1, 1 - p)})` : '';
      return;
    }
    panel.style.transform = p || m !== 1 ? `translateY(calc(${p} * (100% + 24px))) scale(${0.8 + 0.2 * m})` : '';
    panel.style.opacity = m === 1 ? '' : String(Math.max(0, Math.min(1, m)));
    panel.style.setProperty('--zy-form', String(Math.max(0, Math.min(1, m))));
  };
}

/**
 * Une feuille ou une plaque de verre : elle monte du bas, suit le doigt qui la tire et se jette d'un geste.
 * La sortie se joue sur une copie, après que React a retiré l'original : on peut déjà toucher ce qu'il y a derrière.
 * root : ce qui disparaît ; panel : ce qui bouge.
 */
export function useDrawer(kind: Kind, root: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const el = panel.current!, all = root.current!, parent = all.parentElement!, body = el.querySelector<HTMLElement>('[data-scroll]');
    const paint = painter(kind, all, el), sheet = kind === 'sheet';
    const move = new Motion<'p' | 'm'>({ p: 0, m: 1 }, paint, ['p', 'm']);
    // Une plaque sort de l'endroit touché, et y retourne.
    const spot = !sheet && touched();
    if (spot) { const r = el.getBoundingClientRect(); el.style.transformOrigin = `${Math.max(0, Math.min(r.width, spot.x - r.left))}px ${Math.max(-r.height, Math.min(r.height, spot.y - r.top))}px`; }
    if (still()) { paint(move.at); all.animate([{ opacity: 0 }, { opacity: 1 }], 200); }
    else if (sheet || performance.now() - glassLeft > 60) { move.set(sheet ? { p: 1 } : { p: 0.1, m: 0 }); move.go({ p: 0, m: 1 }, { response: sheet ? 0.42 : 0.38 }); }

    // Un contenu qui tient en entier se tire lui aussi ; un contenu long défile.
    const fits = () => { if (body) body.style.touchAction = body.scrollHeight > body.clientHeight + 1 ? 'pan-y' : 'none'; };
    const ro = new ResizeObserver(fits);
    if (body) { ro.observe(body); [...body.children].forEach(c => ro.observe(c)); }

    const trail = new Trail();
    let from: { id: number; x: number; y: number; p: number } | null = null, dragging = false, swallow = false, thrown: number | null = null;
    const reach = () => el.offsetHeight + (sheet ? 0 : 24);
    const down = (e: PointerEvent) => {
      const on = e.target as HTMLElement;
      if (from || (e.pointerType === 'mouse' && (e.button !== 0 || !on.closest('header'))) || on.closest('input, select, textarea, canvas')) return;
      if (sheet && matchMedia('(min-width: 760px)').matches) return;
      if (body?.contains(on) && body.scrollHeight > body.clientHeight + 1) return;
      swallow = false; dragging = false;
      from = { id: e.pointerId, x: e.clientX, y: e.clientY, p: move.at.p };
      trail.clear(); trail.add(e.clientX, e.clientY);
    };
    const drag = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const dy = e.clientY - from.y;
      if (!dragging) {
        if (Math.hypot(dy, e.clientX - from.x) < SLOP) return;
        if (Math.abs(dy) < Math.abs(e.clientX - from.x)) { from = null; return; }
        // On reprend l'élément là où il est, même en plein mouvement
        dragging = swallow = true;
        from.p = move.at.p; from.y = e.clientY;
        try { el.setPointerCapture(e.pointerId); } catch { /* le doigt est déjà levé */ }
        return;
      }
      trail.add(e.clientX, e.clientY);
      const h = reach(), y = from.p * h + dy;
      move.set({ p: (y < 0 ? rubber(y, h * 0.3) : y) / h, m: 1 });
    };
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      from = null;
      if (!dragging) return;
      dragging = false;
      const h = reach(), v = e.type === 'pointerup' ? trail.speed().y : 0;
      if (move.at.p * h + project(v) > h / 2 && move.at.p > 0) { thrown = v / h; close.current(); }
      else move.go({ p: 0 }, { velocity: { p: v / h }, damping: 0.8, response: 0.34 });
    };
    const click = (e: MouseEvent) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener('pointerdown', down); el.addEventListener('click', click, true);
    window.addEventListener('pointermove', drag); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);

    return () => {
      ro.disconnect();
      el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true);
      window.removeEventListener('pointermove', drag); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      const at = { ...move.at }, v = { ...move.v }, top = body?.scrollTop ?? 0;
      move.stop();
      if (!sheet) glassLeft = performance.now();
      queueMicrotask(() => {
        // Toujours là (mode strict), écran quitté, ou remplacée par une autre plaque : pas de sortie à jouer.
        const gone = !all.isConnected && parent.isConnected && (sheet || !parent.querySelector('.zy-glass:not(.zy-leaving)'));
        if (!gone) { if (sheet && !all.isConnected) paint({ p: 1, m: 1 }); return; }
        const ghost = all.cloneNode(true) as HTMLElement;
        ghost.classList.add('zy-leaving'); ghost.inert = true;
        for (const x of [ghost, ...ghost.querySelectorAll<HTMLElement>('[role], [aria-modal], [aria-live]')]) for (const a of ['role', 'aria-modal', 'aria-live']) x.removeAttribute(a);
        ghost.setAttribute('aria-hidden', 'true');
        parent.append(ghost);
        const part = sheet ? ghost.querySelector<HTMLElement>('.zy-sheet')! : ghost, inner = ghost.querySelector('[data-scroll]');
        if (inner) inner.scrollTop = top;
        if (still()) { if (sheet) painter(kind, ghost, part)({ p: 1, m: 1 }), part.style.transform = part.style.opacity = ''; ghost.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.finally(() => ghost.remove()); return; }
        const out = new Motion<'p' | 'm'>(at, painter(kind, ghost, part), ['p', 'm']);
        // Jetée, elle continue à la vitesse du doigt ; fermée par un bouton, elle repart par où elle est venue.
        out.go(sheet || thrown !== null ? { p: 1 } : { p: 0.1, m: 0 }, { response: sheet ? 0.36 : 0.32, velocity: thrown !== null ? { p: thrown } : v, onRest: () => ghost.remove() });
      });
    };
  }, []);
}
