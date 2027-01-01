import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { still } from './motion';

/* Ce qui fait vivre le livre : l'encre qui vient, l'or qui circule. Rien n'attend la fin d'un mouvement : tout se touche tout de suite. */

const OUT = 'cubic-bezier(0.2, 0.75, 0.2, 1)', BLOCKS = 'ul, ol, section, .bk-toc, .bk-session, .surface, .divide-y, .zy-glass-text, .space-y-4, .space-y-5, .space-y-7';

/** Le dernier endroit touché : c'est de là que part ce qui s'ouvre. */
const touch = { x: 0, y: 0, t: -1e9, on: null as Element | null };
window.addEventListener('pointerdown', e => { Object.assign(touch, { x: e.clientX, y: e.clientY, t: performance.now(), on: e.target as Element }); }, { capture: true, passive: true });
export const touched = () => (performance.now() - touch.t < 900 ? touch : null);

/** Un calque au-dessus de l'app, qui s'en va avec son animation. */
function pass(el: HTMLElement, frames: Keyframe[], how: KeyframeAnimationOptions) {
  el.setAttribute('aria-hidden', 'true');
  (document.querySelector('.zy') ?? document.body).append(el);
  const done = () => el.remove();
  el.animate(frames, { fill: 'both', ...how }).finished.then(done, done);
}
/** Une onde d'or. inward : l'anneau se referme sur le point, au lieu de s'en éloigner. */
export function wave(x: number, y: number, { size = 300, delay = 0, inward = false } = {}) {
  if (still()) return;
  const el = document.createElement('i');
  el.className = 'lv-wave';
  Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
  const wide = { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 }, tight = { transform: `translate(-50%, -50%) scale(${inward ? 88 / size : 0.06})`, opacity: 0.95 };
  pass(el, inward ? [wide, { ...tight, offset: 0.8 }, { ...tight, opacity: 0 }] : [tight, wide], { duration: inward ? 620 : 850, delay, easing: OUT });
}
export const middle = (el: Element) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; };

/** Les lignes d'un bloc, à plat : une liste compte pour ses lignes, pas pour une. */
const lines = (el: Element, deep = 3): HTMLElement[] => ([...el.children] as HTMLElement[]).flatMap(c => (deep && c.matches(BLOCKS) ? lines(c, deep - 1) : c.matches('.sr-only, input') ? [] : [c]));

/**
 * Le contenu vient à l'encre : flou, puis net, ligne après ligne ; plus bas, chaque ligne attend qu'on y arrive.
 * skip : les premiers blocs, qui ne changent pas. Rien n'est masqué d'avance : sans animation, tout est déjà là. Rend de quoi tout arrêter.
 */
export function ink(root: Element | null, { delay = 0, below = true, skip = 0 } = {}): () => void {
  if (!root || still()) return () => {};
  const fixed = [...root.children].slice(0, skip), all = lines(root).filter(l => !fixed.some(f => f.contains(l))), limit = Math.min(innerHeight, root.getBoundingClientRect().bottom || innerHeight), runs: Animation[] = [];
  const come = (el: HTMLElement, wait: number) => {
    const head = el.matches('header, h1');
    runs.push(el.animate([{ opacity: 0, transform: `translateY(${head ? 10 : 18}px)`, filter: `blur(${head ? 9 : 5}px)` }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: head ? 620 : 480, delay: wait, easing: OUT, fill: 'backwards' }));
  };
  const later: HTMLElement[] = [];
  let i = 0;
  for (const el of all) { if (el.getBoundingClientRect().top < limit) come(el, delay + Math.min(i++ * 48, 620)); else later.push(el); }
  const eye = new IntersectionObserver(es => es.filter(e => e.isIntersecting).forEach((e, k) => { eye.unobserve(e.target); come(e.target as HTMLElement, k * 40); }));
  if (below) later.forEach(el => eye.observe(el));
  return () => { eye.disconnect(); runs.forEach(r => r.cancel()); };
}

/** La page du Coran s'écrit, de droite à gauche, ligne après ligne. */
export function write(page: Element | null) {
  if (!page || still()) return;
  const rows = page.querySelectorAll('[data-lines] > *');
  if (!rows.length) {
    // L'écriture de cette page se charge encore : on l'attend un peu.
    const eye = new MutationObserver(() => { if (page.querySelector('[data-lines] > *')) { eye.disconnect(); write(page); } });
    eye.observe(page, { childList: true, subtree: true });
    setTimeout(() => eye.disconnect(), 2500);
    return;
  }
  rows.forEach((l, i) => l.animate([{ clipPath: 'inset(-60% -6% -60% 106%)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { clipPath: 'inset(-60% -6% -60% -6%)', opacity: 1 }], { duration: 760, delay: i * 55, easing: 'cubic-bezier(0.35, 0.1, 0.3, 1)', fill: 'backwards' }));
}

/** L'encre elle-même, au plus profond : c'est elle que l'on fait coïncider, pas les marges autour. */
const core = (el: HTMLElement): HTMLElement => { const c = [...el.children].find(x => x instanceof HTMLElement && x.textContent) as HTMLElement | undefined; return c ? core(c) : el; };
/** Le mot touché quitte la page et va se poser dans le panneau. Faux s'il n'y a pas de mot à suivre. */
export function fly(panel: HTMLElement) {
  const from = touched()?.on?.closest<HTMLElement>('[data-page] [data-id]'), to = panel.querySelector<HTMLElement>('header .ar');
  if (!from || !to || still()) return;
  const a = from.getBoundingClientRect(), look = getComputedStyle(from), aim = getComputedStyle(to), whole = to.firstElementChild as HTMLElement ?? to, glyph = core(from).textContent === core(to).textContent ? core(to) : whole;
  // La place d'arrivée, celle du panneau une fois posé : les transformations en cours ne comptent pas.
  let x = glyph.offsetWidth / 2, y = glyph.offsetHeight / 2;
  for (let e: HTMLElement | null = glyph; e; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
  const el = document.createElement('span'), copy = from.cloneNode(true) as HTMLElement;
  copy.removeAttribute('data-id'); copy.removeAttribute('style'); copy.className = '';
  el.className = 'ar lv-fly'; el.lang = 'ar'; el.dir = 'rtl'; el.append(copy);
  Object.assign(el.style, { left: `${a.left + a.width / 2}px`, top: `${a.top + a.height / 2}px`, fontSize: look.fontSize, fontFamily: look.fontFamily, lineHeight: look.lineHeight });
  // La copie est mise en page à part : on mesure son encre avant de la faire partir.
  const k = parseFloat(aim.fontSize) / parseFloat(look.fontSize), same = glyph !== whole, [cx, cy] = [a.left + a.width / 2, a.top + a.height / 2];
  el.style.transform = 'translate(-50%, -50%)';
  (document.querySelector('.zy') ?? document.body).append(el);
  const [ix, iy] = middle(same ? core(copy) : copy), [fx, fy] = middle(same ? core(from) : from), ox = ix - cx, oy = iy - cy;
  const at = (px: number, py: number, s: number) => `translate(-50%, -50%) translate(${px - ox * s - cx}px, ${py - oy * s - cy}px) scale(${s})`;
  pass(el, [{ transform: at(fx, fy, 1) }, { transform: at(fx + (x - fx) * 0.45, fy + (y - fy) * 0.35, 1 + (k - 1) * 0.5 + 0.28), offset: 0.45 }, { transform: at(x, y, k) }], { duration: 520, easing: 'cubic-bezier(0.3, 0.1, 0.2, 1)' });
  to.animate([{ opacity: 0 }, { opacity: 0, offset: 0.97 }, { opacity: 1 }], { duration: 525 });
}

/** Une phrase qui vient mot après mot. Les lecteurs d'écran l'entendent d'une traite. */
export const Spoken: React.FC<{ text: string; delay?: number }> = ({ text, delay = 0 }) => (
  <><span className="sr-only">{text}</span><span aria-hidden="true">{text.split(' ').map((w, i) => <React.Fragment key={`${i}${text}`}>{i > 0 && ' '}<span className="lv-word" style={{ animationDelay: `${delay + Math.min(i * 26, 700)}ms` }}>{w}</span></React.Fragment>)}</span></>
);

/** Le filet d'or qui se trace autour d'un panneau qui s'ouvre. */
export const Trace: React.FC = () => <svg className="lv-trace" aria-hidden="true"><rect width="100%" height="100%" rx="4" pathLength="1" /></svg>;

const EVERY = 110, DOTS = 9;
/** Pendant que l'app réécoute : les mots récités s'allument, et leur lumière rejoint le sceau. À la fin, l'anneau se referme. words : les mots du passage, dans l'ordre. */
export const Gather: React.FC<{ words: string[] }> = ({ words }) => {
  const list = useRef(words);
  list.current = words;
  useEffect(() => {
    if (still()) return;
    let n = 0;
    const timer = setInterval(() => {
      const seal = document.querySelector('.zy-dock .zy-seal'), page = document.querySelector('[data-page]');
      if (!seal || !page || document.hidden || document.querySelectorAll('.lv-dot').length >= DOTS) return;
      const shown = list.current.slice(0, 60), id = shown[(n++ * 7) % (shown.length || 1)], word = id && page.querySelector(`[data-id="${id}"]`);
      if (!word) return;
      const [x, y] = middle(word), [sx, sy] = middle(seal);
      if (y < 0 || y > sy) return;
      word.animate([{ backgroundColor: 'transparent' }, { backgroundColor: 'rgba(240, 190, 70, 0.5)', offset: 0.25 }, { backgroundColor: 'transparent' }], 700);
      const el = document.createElement('i'), bend = (n % 2 ? 1 : -1) * 46, dx = sx - x, dy = sy - y;
      el.className = 'lv-dot';
      Object.assign(el.style, { left: `${x}px`, top: `${y}px` });
      pass(el, [{ transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0 }, { transform: `translate(-50%, -50%) translate(${dx * 0.12 + bend}px, ${dy * 0.25}px) scale(1.25)`, opacity: 1, offset: 0.35 },
        { transform: `translate(-50%, -50%) translate(${dx * 0.62 + bend * 0.7}px, ${dy * 0.68}px) scale(1)`, opacity: 1, offset: 0.72 }, { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0.2 }], { duration: 1050, easing: 'cubic-bezier(0.45, 0.05, 0.6, 1)' });
    }, EVERY);
    return () => {
      clearInterval(timer);
      const seal = document.querySelector('.zy-dock .zy-seal');
      if (seal) { const at = middle(seal); wave(...at, { size: 260, inward: true }); wave(...at, { size: 420, delay: 480 }); }
    };
  }, []);
  return null;
};

/** Ce qui s'ouvre depuis un endroit touché : une onde, le mot qui s'envole, puis le contenu. */
export function useArrival(el: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const panel = el.current!, at = touched();
    // Un panneau qui en remplace un autre change de contenu, sans refaire son entrée.
    if (document.querySelectorAll('.zy-glass').length > 1) return;
    if (at) wave(at.x, at.y, { size: 260 });
    fly(panel);
    return ink(panel.querySelector('.zy-glass-text'), { delay: 150, below: false });
  }, []);
}
