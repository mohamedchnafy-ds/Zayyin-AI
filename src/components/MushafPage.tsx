import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FAMILY_COLOR } from '../coach/rules';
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
  // La vue change à chaque image d'un geste : elle vit hors de React.
  const view = useRef({ x: 0, y: 0, z: 1 });
  const now = useRef({ page, onTurn, setZoomed });
  now.current = { page, onTurn, setZoomed };

  const show = useCallback((x: number, y: number, z: number, move: boolean) => {
    view.current = { x, y, z };
    const el = strip.current!;
    el.classList.toggle('zy-strip-move', move);
    el.style.transform = x || y || z !== 1 ? `translate(${x}px, ${y}px) scale(${z})` : '';
    box.current!.dataset.zoom = z.toFixed(2);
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
    const { x, z } = view.current;
    if (z > 1) now.current.setZoomed(false);
    if (Math.abs(step) > 1) { show(0, 0, 1, false); return; }
    show((z > 1 ? 0 : x) - step * (box.current!.clientWidth + GUTTER), 0, 1, false);
    void strip.current!.offsetWidth; // le départ est posé avant que le mouvement commence
    show(0, 0, 1, true);
  }, [page, show]);

  // La loupe : on agrandit le début de la page, en haut à droite.
  useEffect(() => {
    if (zoomed === view.current.z > 1) return;
    show(...(zoomed ? inside(-Infinity, 0, ZOOM) : [0, 0, 1] as const), true);
  }, [zoomed, show, inside]);

  // En layout : les écouteurs partent avant que la page soit retirée de l'écran.
  useLayoutEffect(() => {
    const el = box.current!;
    const fingers = new Map<number, { x: number; y: number }>();
    let from: { x: number; y: number; t: number; view: { x: number; y: number; z: number } } | null = null;
    let pair: { gap: number; px: number; py: number; view: { x: number; y: number; z: number } } | null = null;
    let moved = false, swallow = false;
    const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const settle = () => { if (!box.current) return; const v = inside(view.current.x, view.current.y, view.current.z); show(...(v[2] < 1.08 ? [0, 0, 1] as const : v), true); now.current.setZoomed(view.current.z > 1); };
    const anchor = () => {
      const [a, b] = [...fingers.values()];
      pair = b ? { gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, view: { ...view.current } } : null;
      from = a && !b ? { ...a, t: performance.now(), view: { ...view.current } } : null;
    };
    const down = (e: PointerEvent) => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || fingers.size >= 2) return;
      if (!fingers.size) { moved = false; swallow = false; }
      fingers.set(e.pointerId, at(e));
      if (fingers.size === 2) moved = swallow = true;
      anchor();
    };
    const move = (e: PointerEvent) => {
      if (!fingers.has(e.pointerId)) return;
      const p = at(e);
      fingers.set(e.pointerId, p);
      if (pair) {
        const [a, b] = [...fingers.values()], z = Math.max(0.85, Math.min(MAX_ZOOM * 1.1, (pair.view.z * Math.hypot(a.x - b.x, a.y - b.y)) / pair.gap));
        // Le mot sous les doigts reste sous les doigts.
        show((a.x + b.x) / 2 - ((pair.px - pair.view.x) * z) / pair.view.z, (a.y + b.y) / 2 - ((pair.py - pair.view.y) * z) / pair.view.z, z, false);
      } else if (from) {
        const dx = p.x - from.x, dy = p.y - from.y;
        if (!moved && Math.hypot(dx, dy) < SLOP) return;
        moved = swallow = true;
        const z = from.view.z, x = from.view.x + dx, [ix, iy] = inside(x, from.view.y + dy, z), over = x - ix, can = now.current.onTurn && (over > 0 ? now.current.page < PAGE_COUNT : now.current.page > 1);
        show(ix + over * (can ? 1 : 0.2), z > 1 ? iy : 0, z, false);
      }
    };
    const up = (e: PointerEvent) => {
      if (!fingers.delete(e.pointerId)) return;
      if (fingers.size) { anchor(); return; }
      const start = from;
      from = pair = null;
      if (!moved) return;
      const [ix] = inside(view.current.x, 0, view.current.z), over = view.current.x - ix, whole = view.current.z === 1;
      const speed = start && whole ? Math.abs(over) / Math.max(1, performance.now() - start.t) : 0;
      const far = Math.abs(over) > el.clientWidth * (whole ? 0.25 : 0.18) || (speed > 0.35 && Math.abs(over) > 24), turn = now.current.onTurn;
      if (start && e.type === 'pointerup' && far && turn) void turn(over > 0 ? 1 : -1).then(ok => { if (!ok) settle(); }); else settle();
    };
    // Après un geste, le navigateur envoie parfois encore un clic : il n'ouvre pas de mot.
    const click = (e: MouseEvent) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } };
    // Pavé tactile et molette, sur ordinateur.
    let rest: number | undefined;
    const wheel = (e: WheelEvent) => {
      const { x, y, z } = view.current;
      if (!e.ctrlKey && z === 1) return;
      e.preventDefault();
      if (e.ctrlKey) {
        const p = at(e), k = Math.max(1, Math.min(MAX_ZOOM, z * Math.exp(-e.deltaY / 200)));
        show(...inside(p.x - ((p.x - x) * k) / z, p.y - ((p.y - y) * k) / z, k), false);
      } else show(...inside(x - e.deltaX, y - e.deltaY, z), false);
      window.clearTimeout(rest);
      rest = window.setTimeout(settle, 200);
    };
    const stop = (e: Event) => e.preventDefault(); // Safari zoomerait toute la page, boutons compris
    const home = () => { el.scrollTop = el.scrollLeft = 0; }; // le clavier peut faire défiler une boîte masquée
    const ro = new ResizeObserver(() => { if (!fingers.size) show(...inside(view.current.x, view.current.y, view.current.z), false); });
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
    const { x, y, z } = view.current, el = box.current!, w = follow && strip.current!.querySelector<HTMLElement>(`[data-page] [data-id="${follow}"]`);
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
