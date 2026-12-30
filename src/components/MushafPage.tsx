import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FAMILY_COLOR } from '../coach/rules';
import { Motion, project, rubber, Trail } from '../design/motion';
import { arabicNumber, BASMALA, hasText, info, loadPage, PAGE_COUNT, PageLine, pageLines, pageParts, PageWord, Word } from '../coach/text';

export const Arabic: React.FC<{ word: Word; plain?: boolean }> = ({ word, plain }) => (
  <>{word.parts.map((p, i) => (p.fam && !plain ? <span key={i} style={{ color: FAMILY_COLOR[p.fam] }}>{p.t}</span> : <React.Fragment key={i}>{p.t}</React.Fragment>))}</>
);

export const wordId = (s: number, n: number, i: number) => `${s}:${n}.${i}`;
const GAP = 0.12, LEADING = 1.66, LOOSE = 2.5; // en cadratins : blanc minimal entre deux mots, hauteurs de ligne extrêmes
const SQUEEZE = 0.9; // les lignes les plus longues sont resserrées jusque-là, pour que toute la page soit écrite plus grand
const TRIAL = 20;
const TAIL = 8; // pixels sous la dernière ligne, pour ses voyelles basses
const MAX_ZOOM = 3, ZOOM = 1.7; // au plus, à deux doigts ; et d'un coup, avec la loupe
const GUTTER = 20; // pixels entre deux pages pendant qu'on tourne
const SLOP = 8; // pixels avant qu'un appui devienne un geste

type Look = (w: PageWord) => { dim?: boolean; lit?: boolean; out?: boolean; label?: string; style?: React.CSSProperties };
interface Fit { font: number; row: number; width: number; short: boolean[]; squeeze: number[] }
const NEIGHBOUR: Look = () => ({});
const nothing = () => undefined;

const Star = () => <svg viewBox="0 0 100 100" aria-hidden="true"><rect x="20" y="20" width="60" height="60" /><rect x="20" y="20" width="60" height="60" transform="rotate(45 50 50)" /><circle cx="50" cy="50" r="9" /></svg>;

/** Une page du mushaf de Médine, ligne pour ligne, toujours entière. */
const Face: React.FC<{ page: number; plain: boolean; look: Look; onWord: (w: PageWord) => void }> = ({ page, plain, look, onWord }) => {
  const box = useRef<HTMLDivElement>(null), trial = useRef<HTMLDivElement>(null);
  const lines = useMemo<PageLine[]>(() => pageLines(page), [page]);
  const [fit, setFit] = useState<Fit | null>(null);

  useLayoutEffect(() => {
    const el = box.current, sample = trial.current;
    if (!el || !sample) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight - TAIL;
      if (!w || !h) return;
      const scale = el.getBoundingClientRect().width / w; // la page est peut-être agrandie
      const natural = [...sample.children].map(c => c.getBoundingClientRect().width / scale), widest = Math.max(...natural);
      const font = Math.min((TRIAL * w) / (widest * SQUEEZE), h / lines.length / LEADING), width = Math.min(w, (widest * font) / TRIAL + 1);
      setFit({ font, row: Math.min(h / lines.length, font * LOOSE), width, short: natural.map(x => page < 3 || x < widest * 0.7), squeeze: natural.map(x => Math.min(1, width / ((x * font) / TRIAL + 1))) });
    };
    measure();
    // La ligne d'essai change de taille quand la police du Coran arrive : Safari ne l'annonce pas toujours autrement.
    const ro = new ResizeObserver(measure);
    ro.observe(el); ro.observe(sample);
    [...sample.children].forEach(c => ro.observe(c));
    let alive = true;
    document.fonts.load(`${TRIAL}px "Amiri Quran"`, BASMALA).then(() => { if (alive) measure(); }, () => undefined);
    return () => { alive = false; ro.disconnect(); };
  }, [lines, page]);

  const number = (w: PageWord, { dim, out }: { dim?: boolean; out?: boolean } = {}) => w.end && <span className={`text-[0.62em] shrink-0 transition-opacity ${out ? 'text-muted' : 'text-gilt'} ${dim ? 'opacity-40' : ''}`}>﴿{arabicNumber(w.n)}﴾</span>;
  const drawn = (w: PageWord) => {
    const id = wordId(w.s, w.n, w.i), seen = look(w);
    return (
      <React.Fragment key={id}>
        <span role="button" tabIndex={0} data-id={id} aria-label={seen.label} style={seen.style} onClick={() => onWord(w)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWord(w); } }}
          className={`cursor-pointer rounded-md transition-opacity ${seen.lit ? 'bg-gilt-soft' : ''} ${seen.dim ? 'opacity-40' : ''}`}>
          <Arabic word={w.word} plain={plain} />{w.word.stop && <span className="text-muted">{w.word.stop}</span>}
        </span>{number(w, seen)}
      </React.Fragment>
    );
  };

  return (
    <div className="relative w-full h-full">
      {fit && <div className="zy-sheetbg" style={{ width: fit.width + 40, maxWidth: 'calc(100% + 16px)' }} aria-hidden="true" />}
      <div ref={box} className="relative w-full h-full flex flex-col items-center justify-center">
        <div className="absolute inset-0 overflow-hidden invisible pointer-events-none" aria-hidden="true">
          <div ref={trial} dir="rtl" className="ar absolute top-0 right-0" style={{ fontSize: TRIAL }}>
            {lines.map((l, k) => (
              <div key={k} className="flex w-max whitespace-nowrap" style={{ gap: `${GAP}em` }}>
                {'words' in l && l.words.map(w => <React.Fragment key={wordId(w.s, w.n, w.i)}><span><Arabic word={w.word} plain />{w.word.stop}</span>{number(w)}</React.Fragment>)}
              </div>
            ))}
          </div>
        </div>
        {fit && (
          <div data-lines className="ar pb-2" dir="rtl" lang="ar" style={{ fontSize: fit.font, width: fit.width, lineHeight: `${fit.row}px` }}>
            {lines.map((l, k) => ('title' in l ? (
              <h2 key={k} className="flex items-center" style={{ height: fit.row }}>
                <span className="zy-cartouche" style={{ height: fit.row * 0.84, lineHeight: `${fit.row * 0.76}px`, fontSize: fit.font * 0.95 }}><Star />سورة {info(l.title).ar}<Star /></span>
              </h2>
            ) : 'basmala' in l ? <p key={k} className="text-center text-muted whitespace-nowrap" style={{ height: fit.row }}>{BASMALA}</p> : (
              <div key={k} className={`relative z-[1] flex whitespace-nowrap ${fit.short[k] ? 'justify-center' : 'justify-between'}`}
                style={{ height: fit.row, gap: fit.short[k] ? `${page < 3 ? GAP : 0.3}em` : undefined,
                  ...(fit.squeeze[k] < 1 ? { width: fit.width / fit.squeeze[k], transform: `scaleX(${fit.squeeze[k]})`, transformOrigin: 'right' } : {}) }}>
                {l.words.map(drawn)}
              </div>
            )))}
          </div>
        )}
      </div>
    </div>
  );
};
/** Les pages voisines ne changent pas pendant la récitation : elles ne sont pas redessinées. */
const StillFace = memo(Face);

/**
 * Le livre ouvert : la page courante et ses deux voisines, posées côte à côte de droite à gauche.
 * Un doigt tourne la page, deux doigts l'agrandissent ; agrandie, un doigt la déplace. Rien ne défile.
 */
export const MushafPage: React.FC<{
  page: number; plain: boolean; zoomed: boolean; setZoomed: (z: boolean) => void; onWord: (w: PageWord) => void;
  /** Tourne la page, 1 pour la suivante ; null quand on ne peut pas. Répond faux si la page n'a pas pu s'ouvrir. */
  onTurn: ((step: 1 | -1) => Promise<boolean>) | null;
  /** Part de la hauteur qui reste visible, quand un panneau couvre le bas. */
  room?: number;
  /** Le mot à garder à l'écran. */
  follow: string | null;
  look: Look;
}> = ({ page, plain, zoomed, setZoomed, onWord, onTurn, follow, room = 0.7, look }) => {
  const box = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null);
  // La vue change à chaque image d'un geste : elle vit hors de React, portée par un ressort qu'on peut rattraper.
  const spring = useRef<Motion<'x' | 'y' | 'z'>>(null!);
  spring.current ??= new Motion({ x: 0, y: 0, z: 1 }, ({ x, y, z }) => {
    if (!strip.current || !box.current) return;
    strip.current.style.transform = x || y || z !== 1 ? `translate(${x}px, ${y}px) scale(${z})` : '';
    box.current.dataset.zoom = z.toFixed(2);
  }, ['z']);
  useEffect(() => () => spring.current.stop(), []);
  /** Le doigt posé sur la page, et la vue au moment où il s'est posé. */
  const held = useRef<{ x: number; y: number; view: { x: number; y: number; z: number } } | null>(null);
  const now = useRef({ page, onTurn, setZoomed });
  now.current = { page, onTurn, setZoomed };

  const show = useCallback((x: number, y: number, z: number, move: boolean) => {
    if (move) spring.current.go({ x, y, z }, { response: 0.4 }); else spring.current.set({ x, y, z });
  }, []);
  /** La vue la plus proche où la page remplit l'écran. */
  const inside = useCallback((x: number, y: number, z: number) => {
    const { clientWidth: w, clientHeight: h } = box.current!, k = Math.max(1, Math.min(MAX_ZOOM, z));
    return [Math.min(0, Math.max(w * (1 - k), x)), Math.min(0, Math.max(h * (1 - k), y)), k] as const;
  }, []);

  // Les voisines s'affichent dès que leur texte est là.
  const [, refresh] = useState(0), ready = (p: number) => pageParts(p).every(x => hasText(x.s));
  const near = [page + 1, page, page - 1].filter(p => p >= 1 && p <= PAGE_COUNT);
  useEffect(() => {
    let alive = true;
    near.filter(p => !ready(p)).forEach(p => { loadPage(p).then(() => { if (alive) refresh(n => n + 1); }, () => undefined); });
    return () => { alive = false; };
  }, [page]);

  // La nouvelle page prend la place de l'ancienne en glissant, depuis l'endroit où le doigt l'a laissée.
  const shown = useRef(page);
  useLayoutEffect(() => {
    const step = page - shown.current;
    shown.current = page;
    if (!step) return;
    const m = spring.current, wide = box.current!.clientWidth + GUTTER;
    if (m.to.z > 1) now.current.setZoomed(false);
    if (Math.abs(step) > 1) { show(0, 0, 1, false); return; }
    if (m.to.z > 1) { show(-step * wide, 0, 1, false); show(0, 0, 1, true); return; }
    // Le repère change de page, le mouvement continue à la même vitesse
    m.shift('x', -step * wide);
    if (held.current) held.current.view.x -= step * wide; else m.go({ x: 0, y: 0, z: 1 }, { response: 0.4 });
  }, [page, show]);

  // La loupe : on agrandit le début de la page, en haut à droite.
  useEffect(() => {
    if (zoomed === spring.current.to.z > 1) return;
    show(...(zoomed ? inside(-Infinity, 0, ZOOM) : [0, 0, 1] as const), true);
  }, [zoomed, show, inside]);

  // En layout : les écouteurs partent avant que la page soit retirée de l'écran.
  useLayoutEffect(() => {
    const el = box.current!;
    const fingers = new Map<number, { x: number; y: number }>();
    let pair: { gap: number; px: number; py: number; view: { x: number; y: number; z: number } } | null = null;
    let moved = false, swallow = false, caught = false;
    const m = spring.current, trail = new Trail();
    const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const can = (over: number) => !!now.current.onTurn && (over > 0 ? now.current.page < PAGE_COUNT : now.current.page > 1);
    /** La page se pose : là où l'élan l'emporte si elle est agrandie, entière sinon. */
    const settle = (v = { x: 0, y: 0 }) => {
      if (!box.current) return;
      const { x, y, z } = m.at, k = z < 1.08 ? 1 : z, fast = k > 1 && Math.hypot(v.x, v.y) > 50, [tx, ty, tz] = inside(x + (k > 1 ? project(v.x) : 0), y + (k > 1 ? project(v.y) : 0), k);
      m.go({ x: tx, y: ty, z: tz }, { velocity: { x: v.x, y: k > 1 ? v.y : 0 }, response: fast ? 0.7 : 0.4 });
      now.current.setZoomed(tz > 1);
    };
    const anchor = () => {
      const [a, b] = [...fingers.values()];
      m.stop();
      pair = b ? { gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, view: { ...m.at } } : null;
      held.current = a && !b ? { ...a, view: { ...m.at } } : null;
      trail.clear();
      if (held.current) trail.add(a.x, a.y);
    };
    const down = (e: PointerEvent) => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || fingers.size >= 2) return;
      if (!fingers.size) {
        moved = false;
        // Un doigt posé sur une page en mouvement l'arrête : il n'ouvre pas de mot.
        caught = m.moving;
        swallow = caught && Math.hypot(m.at.x - m.to.x, m.at.y - m.to.y) > 10;
        if (caught && m.to.z === 1 && m.at.z < 1.02) m.at.z = 1;
      }
      fingers.set(e.pointerId, at(e));
      if (fingers.size === 2) moved = swallow = true;
      anchor();
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      const p = at(e), from = held.current;
      fingers.set(e.pointerId, p);
      if (pair) {
        const [a, b] = [...fingers.values()], want = (pair.view.z * Math.hypot(a.x - b.x, a.y - b.y)) / pair.gap;
        const z = want > MAX_ZOOM ? MAX_ZOOM + rubber(want - MAX_ZOOM, 1) : want < 1 ? 1 + rubber(want - 1, 0.4) : want;
        // Le mot sous les doigts reste sous les doigts.
        show((a.x + b.x) / 2 - ((pair.px - pair.view.x) * z) / pair.view.z, (a.y + b.y) / 2 - ((pair.py - pair.view.y) * z) / pair.view.z, z, false);
      } else if (from) {
        const dx = p.x - from.x, dy = p.y - from.y;
        if (!moved) {
          if (Math.hypot(dx, dy) < SLOP) return;
          moved = swallow = true;
          held.current = { ...p, view: from.view }; // la page part sans saut
          return;
        }
        trail.add(p.x, p.y);
        const z = from.view.z, x = from.view.x + dx, y = from.view.y + dy, [ix, iy] = inside(x, y, z), over = x - ix;
        show(ix + (can(over) ? over : rubber(over, el.clientWidth)), z > 1 ? iy + rubber(y - iy, el.clientHeight) : 0, z, false);
      }
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size) { anchor(); return; }
      const one = !!held.current;
      held.current = pair = null;
      if (!moved) { if (caught) settle(); return; }
      const lifted = e.type === 'pointerup', v = one && lifted ? trail.speed() : { x: 0, y: 0 }, { x, z } = m.at, [ix] = inside(x, 0, z), over = x - ix, whole = z === 1, w = el.clientWidth;
      // La page choisie est la plus proche du point où l'élan mènerait, pas de celui où le doigt s'est levé.
      const end = over + project(v.x), far = whole ? Math.abs(end) > w / 2 && end * over > 0 : Math.abs(over) > w * 0.18, turn = now.current.onTurn;
      if (!one || !lifted || !far || !turn || !can(over)) { settle(v); return; }
      const step = over > 0 ? 1 : -1;
      if (whole) m.go({ x: step * (w + GUTTER) }, { velocity: { x: v.x }, response: 0.4 });
      void turn(step).then(ok => { if (!ok && !held.current) settle(); });
    };
    // Après un geste, le navigateur envoie parfois encore un clic : il n'ouvre pas de mot.
    const click = (e: MouseEvent) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } };
    // Pavé tactile et molette, sur ordinateur.
    let rest: number | undefined;
    const wheel = (e: WheelEvent) => {
      const { x, y, z } = m.at;
      if (!e.ctrlKey && z === 1) return;
      e.preventDefault();
      if (e.ctrlKey) {
        const p = at(e), k = Math.max(1, Math.min(MAX_ZOOM, z * Math.exp(-e.deltaY / 200)));
        show(...inside(p.x - ((p.x - x) * k) / z, p.y - ((p.y - y) * k) / z, k), false);
      } else show(...inside(x - e.deltaX, y - e.deltaY, z), false);
      window.clearTimeout(rest);
      rest = window.setTimeout(() => settle(), 200);
    };
    const stop = (e: Event) => e.preventDefault(); // Safari zoomerait toute la page, boutons compris
    const home = () => { el.scrollTop = el.scrollLeft = 0; }; // le clavier peut faire défiler une boîte masquée
    const ro = new ResizeObserver(() => { if (!fingers.size && !m.moving) show(...inside(m.at.x, m.at.y, m.at.z), false); });
    ro.observe(el);
    el.addEventListener('pointerdown', down); el.addEventListener('click', click, true); el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', stop); el.addEventListener('scroll', home); el.addEventListener('dragstart', stop);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return () => {
      ro.disconnect(); window.clearTimeout(rest);
      el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true); el.removeEventListener('wheel', wheel);
      el.removeEventListener('gesturestart', stop); el.removeEventListener('scroll', home); el.removeEventListener('dragstart', stop);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    };
  }, [show, inside]);

  // Page agrandie : elle accompagne la récitation, de mot en mot.
  useEffect(() => {
    const { x, y, z } = spring.current.at, el = box.current!, w = follow && strip.current!.querySelector<HTMLElement>(`[data-page] [data-id="${follow}"]`);
    if (z === 1 || !w) return;
    const b = el.getBoundingClientRect(), r = w.getBoundingClientRect(), left = r.left - b.left, top = r.top - b.top;
    const wide = left < 12 || left + r.width > b.width - 12, high = top < 12 || top + r.height > b.height * room;
    if (wide || high) show(...inside(wide ? x + b.width * 0.8 - left - r.width : x, high ? y + b.height * 0.25 - top : y, z), true);
  }, [follow, page, room, show, inside]);

  return (
    <div ref={box} className="zy-viewer">
      <div ref={strip} className="zy-strip">
        {near.map(p => {
          const here = p === page, away = page - p; // la page suivante est à gauche
          return (
            <div key={p} data-page={here ? p : undefined} inert={!here} className={`zy-face ${p % 2 ? '' : 'zy-left'}`} style={here ? undefined : { transform: `translateX(calc(${away * 100}% + ${away * GUTTER}px))` }}>
              {ready(p) && <StillFace page={p} plain={plain} look={here ? look : NEIGHBOUR} onWord={here ? onWord : nothing} />}
            </div>
          );
        })}
      </div>
    </div>
  );
};
