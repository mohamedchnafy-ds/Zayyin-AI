import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, LucideIcon } from 'lucide-react';
import { middle, wave } from './lively';
import { still } from './motion';

/* L'appui long : chaque bouton garde ses réglages sous le doigt. On reste appuyé, une note s'ouvre ; on peut glisser jusqu'à un choix et lâcher, ou lâcher et toucher. */

const WAIT = 430, SHOW = 110, SLOP = 10, LEAVE = 170; // millisecondes et pixels ; WAIT : la durée d'iOS
/** Quelqu'un a découvert l'appui long : l'astuce n'a plus à être dite. */
export const HELD = 'zayyin-appui';

const PopClose = createContext<() => void>(() => undefined);
export const usePopClose = () => useContext(PopClose);

/** Après l'ouverture, le doigt est encore posé : il peut glisser sur un choix. */
function slide(id: number) {
  let over: HTMLElement | null = null;
  const light = (el: HTMLElement | null) => { if (el === over) return; if (over) delete over.dataset.over; if (el) { el.dataset.over = ''; navigator.vibrate?.(4); } over = el; };
  const move = (e: PointerEvent) => { if (e.pointerId === id) light((document.elementFromPoint(e.clientX, e.clientY)?.closest('.bk-pop [data-pick]') as HTMLElement | null) ?? null); };
  const calm = (e: TouchEvent) => { if (e.cancelable) e.preventDefault(); };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id || !e.isTrusted) return;
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); window.removeEventListener('touchmove', calm);
    const on = over;
    light(null);
    if (on && e.type === 'pointerup') on.click();
    // Le clic qui suit l'appui n'est pas un clic.
    setTimeout(() => window.removeEventListener('click', swallow, true), 350);
  };
  const swallow = (e: MouseEvent) => { if (e.isTrusted) { e.stopPropagation(); e.preventDefault(); } };
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  window.addEventListener('touchmove', calm, { passive: false });
}

/** pick : l'élément qui porte la note, d'après l'endroit touché. Rend de quoi écouter l'appui, et l'élément dont la note est ouverte. */
export function useHold(pick: (on: Element) => HTMLElement | null, off = false) {
  const [at, setAt] = useState<HTMLElement | null>(null), end = useRef<() => void>(undefined);
  useEffect(() => () => end.current?.(), []);
  const usable = (on: Element) => { const el = off ? null : pick(on); return el && !(el as HTMLButtonElement).disabled ? el : null; };
  const open = (el: HTMLElement) => { navigator.vibrate?.(12); dispatchEvent(new Event(HELD)); setAt(el); };
  return {
    at, close: () => setAt(null),
    on: {
      onPointerDown: (e: React.PointerEvent) => {
        end.current?.();
        const el = usable(e.target as Element);
        if (!el || e.button || !e.isPrimary) return;
        const { pointerId: id, clientX: x, clientY: y } = e;
        const show = setTimeout(() => { el.dataset.holding = ''; }, SHOW), fire = setTimeout(() => {
          end.current?.(); slide(id); open(el);
          // La page et les panneaux ne doivent plus suivre ce doigt.
          window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: id }));
        }, WAIT);
        const move = (ev: PointerEvent) => { if (ev.pointerId !== id || Math.hypot(ev.clientX - x, ev.clientY - y) > SLOP) end.current?.(); }, stop = () => end.current?.();
        end.current = () => {
          end.current = undefined; clearTimeout(show); clearTimeout(fire); delete el.dataset.holding;
          for (const t of ['pointerup', 'pointercancel', 'pointerdown', 'scroll', 'blur']) window.removeEventListener(t, stop, true);
          window.removeEventListener('pointermove', move);
        };
        window.addEventListener('pointermove', move);
        const now = end.current;
        for (const t of ['pointerup', 'pointercancel', 'scroll', 'blur']) window.addEventListener(t, stop, true);
        // Après ce même appui : un second doigt, lui, annule.
        setTimeout(() => { if (end.current === now) window.addEventListener('pointerdown', stop, true); });
      },
      // Clic droit, ou touche Menu du clavier : la même note.
      onContextMenu: (e: React.MouseEvent) => { const el = usable(e.target as Element); if (!el) return; e.preventDefault(); if (!at) { end.current?.(); open(el); } },
    },
  };
}

/** La note : elle sort du bouton, et y retourne. */
export const Pop: React.FC<React.PropsWithChildren<{ anchor: HTMLElement; title: string; text?: React.ReactNode; onClose: () => void }>> = ({ anchor, title, text, onClose, children }) => {
  const box = useRef<HTMLDivElement>(null), [leaving, setLeaving] = useState(false), done = useRef(onClose);
  done.current = onClose;
  const close = () => setLeaving(true), keys = useRef(false);
  useEffect(() => { if (!leaving) return; const t = setTimeout(() => done.current(), still() ? 0 : LEAVE); return () => clearTimeout(t); }, [leaving]);
  useLayoutEffect(() => {
    const el = box.current!, r = anchor.getBoundingClientRect(), W = innerWidth, H = innerHeight, edge = 10, w = el.offsetWidth, cx = r.left + r.width / 2;
    const above = r.top > H - r.bottom, room = (above ? r.top : H - r.bottom) - 14 - edge, left = Math.max(edge, Math.min(W - w - edge, cx - w / 2));
    Object.assign(el.style, { left: `${left}px`, maxHeight: `${Math.max(180, room)}px`, [above ? 'bottom' : 'top']: `${above ? H - r.top + 12 : r.bottom + 12}px` });
    const tip = Math.max(18, Math.min(w - 18, cx - left));
    el.style.setProperty('--tip', `${tip}px`); el.dataset.side = above ? 'up' : 'down'; el.style.transformOrigin = `${tip}px ${above ? 'calc(100% + 12px)' : '-12px'}`;
    anchor.dataset.held = '';
    wave(...middle(anchor), { size: 210 });
    if (!still()) {
      el.animate([{ opacity: 0, transform: 'scale(0.35)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'scale(1)' }], { duration: 400, easing: 'cubic-bezier(0.25, 1.35, 0.45, 1)' });
      [...el.querySelector('[data-rows]')!.children].forEach((c, i) => c.animate([{ opacity: 0, transform: `translateY(${above ? 12 : -12}px)`, filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 300, delay: 70 + Math.min(i * 28, 260), easing: 'cubic-bezier(0.2, 0.75, 0.2, 1)', fill: 'backwards' }));
    }
    el.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      keys.current = true;
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Tab') return;
      // Le clavier reste dans la note.
      const all = [...el.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = all.indexOf(document.activeElement as HTMLElement), step = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1;
      e.preventDefault(); all[(i < 0 && step < 0 ? all.length - 1 : i + step + all.length) % all.length]?.focus();
    };
    window.addEventListener('keydown', key, true);
    // L'écran a changé de taille : la note n'est plus au bon endroit.
    const gone = () => done.current();
    window.addEventListener('resize', gone);
    return () => { delete anchor.dataset.held; window.removeEventListener('keydown', key, true); window.removeEventListener('resize', gone); if (keys.current) anchor.focus?.({ preventScroll: true }); };
  }, []);
  const quiet = (e: React.SyntheticEvent) => e.stopPropagation();
  return createPortal(
    <div className={`bk-pop-veil ${leaving ? 'bk-pop-out' : ''}`} onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }} onPointerDown={quiet} onContextMenu={e => e.preventDefault()}>
      <div ref={box} tabIndex={-1} className="zy zy-paper bk-pop" role="dialog" aria-modal="true" aria-label={title}>
        <div className="bk-pop-in" data-rows>
          <header><h2>{title}</h2>{text && <p>{text}</p>}</header>
          <PopClose value={close}>{children}</PopClose>
        </div>
        <i className="bk-pop-tip" aria-hidden="true" />
      </div>
    </div>, document.body);
};

/** Un bouton et sa note. Le bouton garde son geste habituel ; un losange d'or dit qu'il y a plus. */
export const Hold: React.FC<{ title: string; text?: React.ReactNode; menu: React.ReactNode; off?: boolean; /** Toucher ouvre aussi la note : le bouton n'a rien d'autre à faire. */ tap?: boolean; children: React.ReactNode }> = ({ title, text, menu, off, tap, children }) => {
  const wrap = useRef<HTMLElement>(null), hold = useHold(on => on.closest('button'), off);
  // Les lecteurs d'écran annoncent ce qu'un appui long ouvre.
  useEffect(() => { const b = wrap.current?.querySelector('button'); if (!off) b?.setAttribute('aria-description', `Restez appuyé : ${title.toLowerCase()}`); else b?.removeAttribute('aria-description'); });
  return (
    <>
      {React.createElement('x-hold', { ref: wrap, className: off ? 'contents' : 'bk-holds', ...hold.on, onClick: tap ? hold.on.onContextMenu : undefined }, children)}
      {hold.at && <Pop anchor={hold.at} title={title} text={text} onClose={hold.close}>{menu}</Pop>}
    </>
  );
};

/* ---------- Ce qu'une note contient ---------- */

export const PopPart: React.FC<React.PropsWithChildren<{ title: string }>> = ({ title, children }) => <section className="bk-pop-part"><h3>{title}</h3>{children}</section>;

/** Un choix parmi d'autres, avec ce qu'il donne. La note se referme une fois choisi. */
export function Choices<T extends string | number>({ label, options, value, onPick }: { label: string; options: { id: T; name: string; text?: string; show?: React.ReactNode }[]; value: T | null; onPick: (id: T) => void }) {
  const close = usePopClose();
  return (
    <div role="radiogroup" aria-label={label} className="bk-pop-list">
      {options.map(o => (
        <button key={o.id} data-pick role="radio" aria-checked={o.id === value} className="bk-pop-row" onClick={() => { onPick(o.id); setTimeout(close, 190); }}>
          <span className="bk-pop-tick">{o.id === value && <Check size={19} strokeWidth={2.4} aria-hidden="true" />}</span><span><b>{o.name}</b>{o.text && <small>{o.text}</small>}</span>{o.show}
        </button>
      ))}
    </div>
  );
}
/** Un réglage qu'on allume ou qu'on éteint ; la note reste ouverte. */
export const Flip: React.FC<{ name: string; text?: string; on: boolean; set: (on: boolean) => void }> = ({ name, text, on, set }) => (
  <button data-pick role="switch" aria-checked={on} className="bk-pop-row" onClick={() => set(!on)}><span><b>{name}</b>{text && <small>{text}</small>}</span><i className="bk-pop-switch" aria-hidden="true" /></button>
);
/** Une action ; elle referme la note. */
export const Act: React.FC<{ icon: LucideIcon; name: string; text?: string; onClick: () => void }> = ({ icon: Of, name, text, onClick }) => {
  const close = usePopClose();
  return <button data-pick className="bk-pop-row" onClick={() => { close(); onClick(); }}><span className="bk-pop-tick"><Of size={20} strokeWidth={1.8} aria-hidden="true" /></span><span><b>{name}</b>{text && <small>{text}</small>}</span></button>;
};
