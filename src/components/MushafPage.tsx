import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Drill, FAMILY_COLOR } from '../coach/rules';
import { BASMALA_GLYPHS, glyphFont, GlyphLine, glyphLines, glyphsOf, Palette, paletteStyle, Piece, titleGlyph, usePageFont, useTitleFont } from '../coach/mushaf';
import type { Veil } from '../services/prefs';
import { Burst } from '../design/alive';
import { Motion, project, rubber, Trail } from '../design/motion';
import { arabicNumber, BASMALA, fragment, hasText, info, verses, loadPage, PAGE_COUNT, PageLine, pageLines, pageParts, pageOf, PageWord, Word } from '../coach/text';

export const Arabic: React.FC<{ word: Word; plain?: boolean }> = ({ word, plain }) => (
  <>{word.parts.map((p, i) => (p.fam && !plain ? <span key={i} style={{ color: FAMILY_COLOR[p.fam] }}>{p.t}</span> : <React.Fragment key={i}>{p.t}</React.Fragment>))}</>
);

/** Des signes à l'encre d'une palette ; aux couleurs du tajwid, les lettres d'une règle sont repassées pour être plus grasses. */
const Ink: React.FC<{ palette: Palette; children: string }> = ({ palette, children }) => (
  <span aria-hidden="true" className={palette === 'tajwid' ? 'zy-vif' : undefined} data-g={palette === 'tajwid' ? children : undefined} style={paletteStyle(palette)}>{children}</span>
);
/** Un ou plusieurs mots d'un verset, écrits comme dans le mushaf ; en attendant sa police, dans celle de l'app. */
export const Written: React.FC<{ s: number; n: number; from: number; to?: number; palette?: Palette; children: React.ReactNode }> = ({ s, n, from, to = from, palette = 'tajwid', children }) => {
  const page = pageOf(s, n), ok = usePageFont(page, false);
  return ok ? <span className="zy-written" role="img" aria-label={verses(s)[n - 1][1].split(' ').slice(from, to + 1).join(' ')} style={{ fontFamily: glyphFont(page) }}><Ink palette={palette}>{glyphsOf(s, n).slice(from, to + 1).join('')}</Ink></span> : <>{children}</>;
};
/** Les mots d'un exercice. */
export const Fragment: React.FC<{ drill: Drill }> = ({ drill: { w } }) => (
  <Written s={w![0]} n={w![1]} from={w![2]} to={w![3]}>{fragment(w!).map((x, i) => <React.Fragment key={i}>{i > 0 && ' '}<Arabic word={x} /></React.Fragment>)}</Written>
);
/** Le nom d'une sourate, de la main du calligraphe. */
export const SurahTitle: React.FC<{ n: number }> = ({ n }) => (useTitleFont()
  ? <span className="zy-title-ar" role="img" aria-label={`سورة ${info(n).ar}`}>{titleGlyph(n)}</span> : <>سورة {info(n).ar}</>);

/** Une remarque a sa couleur de feuille de style ; l'encre des signes est dans une palette. */
const PALETTE: Record<string, Palette> = { 'var(--bad)': 'bad', 'var(--good)': 'good', 'var(--gold)': 'gold' };

export const wordId = (s: number, n: number, i: number) => `${s}:${n}.${i}`;
const GAP = 0.12, LEADING = 1.66, LOOSE = 2.5; // en cadratins : blanc minimal entre deux mots, hauteurs de ligne extrêmes
const SQUEEZE = 0.9; // les lignes les plus longues sont resserrées jusque-là, pour que toute la page soit écrite plus grand
const GLYPH = { leading: 1.52, loose: 1.9, squeeze: 0.985 }; // l'écriture du mushaf : ses lignes ont déjà toutes la même longueur
const TRIAL = 20;
const TAIL = 8; // pixels sous la dernière ligne, pour ses voyelles basses
const MAX_ZOOM = 3; // au plus, à deux doigts
const SLOP = 8; // pixels avant qu'un appui devienne un geste

/** ink : souligné à la plume, comme par un professeur. now : le mot qu'on récite ; said : déjà dit, dans ce verset. */
export interface Seen { ink?: boolean; dim?: boolean; lit?: boolean; now?: boolean; said?: boolean; out?: boolean; /** Caché : il n'a pas encore été dit. */ hid?: boolean; /** Ce qu'on en souffle. */ hint?: string; /** La façon dont il est caché, quand il ne l'est pas tout à fait. */ veil?: Veil; /** Le mot que l'on reprend, et le nombre d'essais manqués. */ held?: number; /** Repris et réussi à l'instant. */ found?: boolean; label?: string; style?: React.CSSProperties }
export type Look = (w: PageWord) => Seen;
interface Fit { own: boolean; font: number; row: number; width: number; short: boolean[]; squeeze: number[] }
const NEIGHBOUR: Look = () => ({});
const nothing = () => undefined;

/** Un mot du mushaf, avec ce qu'on en dit. glyph : son signe ; sans lui, il est écrit dans la police de l'app. */
export const MushafWord: React.FC<{ w: PageWord; glyph?: string; seen: Seen; plain: boolean; onWord?: (w: PageWord) => void }> = ({ w, glyph, seen, plain, onWord = nothing }) => (
  <span role="button" tabIndex={0} data-id={wordId(w.s, w.n, w.i)} data-tries={seen.held ? seen.held % 2 : undefined} data-veil={seen.hid ? seen.veil : undefined} aria-label={seen.hid ? 'Mot caché' : seen.label ?? (glyph ? w.word.parts.map(p => p.t).join('') : undefined)} style={seen.style} onClick={() => onWord(w)}
    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWord(w); } }}
    className={`zy-word rounded-md ${seen.lit ? 'zy-lit' : ''} ${seen.now ? 'zy-now' : seen.said ? 'zy-said' : ''} ${seen.dim ? 'opacity-40' : ''} ${seen.ink ? 'zy-inked' : ''} ${seen.hid ? 'bk-hid' : ''} ${seen.held ? 'bk-held' : ''}`}>
    {glyph ? <Ink palette={PALETTE[seen.style?.color ?? ''] ?? (plain ? 'ink' : 'tajwid')}>{glyph}</Ink>
      : <span><Arabic word={w.word} plain={plain} />{w.word.stop && <span className="text-muted">{w.word.stop}</span>}</span>}
    {seen.hid && seen.hint && <b key={seen.hint} className="ar bk-hint" aria-hidden="true">{seen.hint}</b>}
    {seen.found && <Burst />}
  </span>
);

/** Une page du mushaf de Médine, ligne pour ligne, toujours entière. */
const Face: React.FC<{ page: number; plain: boolean; look: Look; onWord: (w: PageWord) => void }> = ({ page, plain, look, onWord }) => {
  const box = useRef<HTMLDivElement>(null), trial = useRef<HTMLDivElement>(null);
  const lines = useMemo<PageLine[]>(() => pageLines(page), [page]);
  const own = usePageFont(page, lines.some(l => 'basmala' in l)); // null : on attend l'écriture du mushaf, la page reste blanche
  const rows = useMemo<GlyphLine[] | null>(() => (own ? glyphLines(page, lines) : null), [own, page, lines]);
  const [fit, setFit] = useState<Fit | null>(null);

  useLayoutEffect(() => {
    const el = box.current, sample = trial.current;
    if (!el || !sample || own === null) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight - TAIL;
      if (!w || !h) return;
      const scale = el.getBoundingClientRect().width / w; // la page est peut-être agrandie
      const natural = [...sample.children].map(c => c.getBoundingClientRect().width / scale), widest = Math.max(...natural);
      const { leading, loose, squeeze } = own ? GLYPH : { leading: LEADING, loose: LOOSE, squeeze: SQUEEZE };
      const font = Math.min((TRIAL * w) / (widest * squeeze), h / Math.max(lines.length, page < 3 ? 9 : 15) / leading), width = Math.min(w, (widest * font) / TRIAL + 1);
      setFit({ own, font, row: Math.min(h / lines.length, font * loose), width, short: natural.map(x => page < 3 || x < widest * 0.7), squeeze: natural.map(x => Math.min(1, width / ((x * font) / TRIAL + 1))) });
    };
    measure();
    // La ligne d'essai change de taille quand la police du Coran arrive : Safari ne l'annonce pas toujours autrement.
    const ro = new ResizeObserver(measure);
    ro.observe(el); ro.observe(sample);
    [...sample.children].forEach(c => ro.observe(c));
    let alive = true;
    if (!own) document.fonts.load(`${TRIAL}px "Amiri Quran"`, BASMALA).then(() => { if (alive) measure(); }, () => undefined);
    return () => { alive = false; ro.disconnect(); };
  }, [lines, page, own]);

  const number = (w: PageWord, { dim, out }: { dim?: boolean; out?: boolean } = {}) => w.end && <span className={`text-[0.62em] shrink-0 transition-opacity ${out ? 'text-muted' : 'text-gilt'} ${dim ? 'opacity-40' : ''}`}>﴿{arabicNumber(w.n)}﴾</span>;
  const drawn = (w: PageWord, glyph?: string) => {
    const seen = look(w);
    return <React.Fragment key={wordId(w.s, w.n, w.i)}><MushafWord w={w} glyph={glyph} seen={seen} plain={plain} onWord={onWord} />{!glyph && number(w, seen)}</React.Fragment>;
  };

  /** Un signe de la page : un mot qu'on touche, ou un ornement. */
  const piece = (p: Piece, k: number) => {
    if (p.kind === 'word') return drawn(p.w, p.t);
    const seen = p.w && look(p.w);
    return <span key={k} role={p.kind === 'end' ? 'img' : undefined} aria-label={p.kind === 'end' ? `verset ${p.w!.n}` : undefined} aria-hidden={p.kind !== 'end' || undefined}
      className={`shrink-0 transition-opacity ${seen?.dim ? 'opacity-40' : seen?.out ? 'opacity-50' : ''}`} style={paletteStyle('tajwid')}>{p.t}</span>;
  };

  return (
    <div className="relative w-full h-full">
      <div ref={box} className="relative w-full h-full flex flex-col items-center justify-center">
        <div className="absolute inset-0 overflow-hidden invisible pointer-events-none" aria-hidden="true">
          <div ref={trial} dir="rtl" className="ar absolute top-0 right-0" style={{ fontSize: TRIAL }}>
            {rows ? rows.map((l, k) => <div key={k} className="w-max whitespace-nowrap" style={{ fontFamily: glyphFont(page) }}>{'pieces' in l && l.pieces.map(p => p.t).join('')}</div>) : lines.map((l, k) => (
              <div key={k} className="flex w-max whitespace-nowrap" style={{ gap: `${GAP}em` }}>
                {'words' in l && l.words.map(w => <React.Fragment key={wordId(w.s, w.n, w.i)}><span><Arabic word={w.word} plain />{w.word.stop}</span>{number(w)}</React.Fragment>)}
              </div>
            ))}
          </div>
        </div>
        {fit && fit.own === own && (
          <div data-lines className="ar pb-2" dir="rtl" lang="ar" style={{ fontSize: fit.font, width: fit.width, lineHeight: `${fit.row}px` }}>
            {lines.map((l, k) => ('title' in l ? (
              <h2 key={k} className="flex items-center" style={{ height: fit.row }}>
                <span className="zy-cartouche" style={{ height: fit.row * 0.88, lineHeight: `${fit.row * 0.8}px`, fontSize: fit.font * 0.92 }}><SurahTitle n={l.title} /></span>
              </h2>
            ) : 'basmala' in l ? <p key={k} className="text-center text-muted whitespace-nowrap" style={{ height: fit.row, ...(rows ? { fontFamily: glyphFont(1), ...paletteStyle('ink') } : {}) }}>{rows ? <span role="img" aria-label={BASMALA}>{BASMALA_GLYPHS}</span> : BASMALA}</p> : (
              <div key={k} className={`relative z-[1] flex whitespace-nowrap ${fit.short[k] ? 'justify-center' : 'justify-between'}`}
                style={{ height: fit.row, gap: fit.short[k] && !rows ? `${page < 3 ? GAP : 0.3}em` : undefined, fontFamily: rows ? glyphFont(page) : undefined,
                  ...(fit.squeeze[k] < 1 ? { width: fit.width / fit.squeeze[k], transform: `scaleX(${fit.squeeze[k]})`, transformOrigin: 'right' } : {}) }}>
                {rows ? (rows[k] as { pieces: Piece[] }).pieces.map(piece) : l.words.map(w => drawn(w))}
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

const TURN = 0.55; // secondes : la réponse du ressort d'une feuille, plus lourde qu'un bouton
/** La place dans le livre : une page sur téléphone, une double page sur grand écran. */
const unitOf = (page: number, wide: boolean) => (wide ? (page - 1) >> 1 : page - 1), lastUnit = (wide: boolean) => unitOf(PAGE_COUNT, wide);

/** Pose les feuilles. t : de 0 à 1 vers la page suivante, de 0 à -1 vers la précédente. */
export function leaf(strip: HTMLElement, t: number, w: number, wide: boolean) {
  const under = strip.querySelector<HTMLElement>('.bk-under')!, flap = strip.querySelector<HTMLElement>('.bk-flap')!;
  const next = t >= 0, k = Math.abs(t);
  for (const el of strip.querySelectorAll<HTMLElement>('.zy-face')) {
    const at = Number(el.dataset.leaf), css: Partial<CSSStyleDeclaration> = { visibility: 'visible', clipPath: '', transform: '', zIndex: '1' };
    let shade = 0;
    if (!wide) {
      // at : 0 la page ouverte, -1 la suivante, 1 la précédente. Celle du dessus est coupée au pli.
      const top = next ? 0 : 1, below = next ? -1 : 0, cut = next ? k : 1 - k;
      css.zIndex = String(at + 2);
      if (at === top && t) css.clipPath = `inset(0 0 0 ${cut * w}px)`;
      else if (at !== top && at !== below || (at === below && !t && at !== 0)) css.visibility = 'hidden';
    } else {
      // at : 0 la page de droite, 1 celle de gauche. La feuille qui tourne porte la page 1 et, au dos, la 2 ; ou la 0 et, au dos, la -1.
      const front = next ? 1 : 0, back = next ? 2 : -1, below = next ? 3 : -2, turn = 180 * k;
      if (at === front && t) { css.zIndex = '3'; css.transform = `perspective(2600px) rotateY(${next ? turn : -turn}deg)`; if (k > 0.5) css.visibility = 'hidden'; shade = k * 0.5; }
      else if (at === back && t) { css.zIndex = '3'; css.transform = `perspective(2600px) rotateY(${next ? turn - 180 : 180 - turn}deg)`; if (k <= 0.5) css.visibility = 'hidden'; shade = (1 - k) * 0.5; }
      else if (at === below && t) shade = (1 - k) * 0.4;
      else if (at !== 0 && at !== 1) css.visibility = 'hidden';
    }
    Object.assign(el.style, css);
    (el.lastElementChild as HTMLElement).style.setProperty('--dark', String(shade));
  }
  const curling = !wide && t !== 0 && k < 1;
  under.style.display = flap.style.display = curling ? 'block' : 'none';
  if (!curling) return;
  const f = (next ? k : 1 - k) * w, roll = Math.min(f, (w - f) * 1.1 + w * 0.1, w * 0.38);
  flap.style.transform = `translateX(${f}px)`; flap.style.width = `${roll}px`;
  under.style.transform = `translateX(${f - 44}px)`;
}

const WIDE = '(min-width: 900px) and (min-height: 560px)';
/** Assez large pour deux pages : les impaires sont à droite, comme dans un mushaf ouvert. */
export const useSpread = () => useMedia(WIDE);
/** L'appareil est en mode sombre ; suit le réglage même s'il change pendant que l'app est ouverte. */
export const useDark = () => useMedia('(prefers-color-scheme: dark)');
function useMedia(query: string) {
  const [yes, setYes] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query), on = () => setYes(m.matches); on(); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, [query]);
  return yes;
}
/** Une page dans son cadre, avec son numéro en bas. */
const Leaf: React.FC<{ page: number; children: React.ReactNode }> = ({ page, children }) => (
  <><div className="bk-frame"><div className="bk-text">{children}</div></div><span className="bk-folio" aria-hidden="true">{arabicNumber(page)}</span></>
);

/**
 * Le livre ouvert, relié à droite : la page suivante est dessous, et la feuille passe de gauche à droite.
 * Sur téléphone une seule page, dont le bord se courbe sous le doigt ; sur grand écran deux pages, et la feuille tourne autour de la reliure.
 * Un doigt tourne la page, deux doigts l'agrandissent ; agrandie, un doigt la déplace. Rien ne défile.
 */
export const MushafPage: React.FC<{
  page: number; plain: boolean; setZoomed: (z: boolean) => void; onWord: (w: PageWord) => void;
  /** Tourne la page, 1 pour la suivante, 2 pour la feuille suivante d'une double page ; null quand on ne peut pas. Répond faux si la page n'a pas pu s'ouvrir. */
  onTurn: ((step: number) => Promise<boolean>) | null;
  /** Part de la hauteur qui reste visible, quand un panneau couvre le bas. */
  room?: number;
  /** Le mot à garder à l'écran. */
  follow: string | null;
  look: Look;
}> = ({ page, plain, setZoomed, onWord, onTurn, follow, room = 0.7, look }) => {
  const box = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null);
  const now = useRef<{ unit: number; wide: boolean; onTurn: typeof onTurn; setZoomed: typeof setZoomed }>(null!);
  // La vue change à chaque image d'un geste : elle vit hors de React, portée par un ressort qu'on peut rattraper.
  const spring = useRef<Motion<'x' | 'y' | 'z'>>(null!);
  spring.current ??= new Motion({ x: 0, y: 0, z: 1 }, ({ x, y, z }) => {
    if (!strip.current || !box.current) return;
    // Page entière, x est le chemin parcouru par la feuille ; il ne déplace le livre qu'au premier et au dernier feuillet.
    const { unit, wide: two } = now.current, w = box.current.clientWidth, turning = Math.abs(z - 1) < 0.001 && (x > 0 ? unit < lastUnit(two) : unit > 0);
    strip.current.style.transform = (x && !turning) || y || z !== 1 ? `translate(${x}px, ${y}px) scale(${z})` : '';
    leaf(strip.current, turning ? Math.max(-1, Math.min(1, x / w)) : 0, w, two);
    box.current.dataset.zoom = z.toFixed(2);
  }, ['z']);
  useEffect(() => () => spring.current.stop(), []);
  /** Le doigt posé sur la page, et la vue au moment où il s'est posé. */
  const held = useRef<{ x: number; y: number; view: { x: number; y: number; z: number } } | null>(null);
  const wide = useSpread(), unit = unitOf(page, wide);
  now.current = { unit, wide, onTurn, setZoomed };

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
  const right = unit * 2 + 1; // la page de droite de la double page
  const near = (wide ? [right + 3, right + 2, right + 1, right, right - 1, right - 2] : [page + 1, page, page - 1]).filter(p => p >= 1 && p <= PAGE_COUNT);
  useEffect(() => {
    let alive = true;
    near.filter(p => !ready(p)).forEach(p => { loadPage(p).then(() => { if (alive) refresh(n => n + 1); }, () => undefined); });
    return () => { alive = false; };
  }, [page]);

  // La feuille finit de tourner depuis l'endroit où le doigt l'a laissée.
  const shown = useRef({ unit, wide });
  useLayoutEffect(() => {
    const step = shown.current.wide === wide ? unit - shown.current.unit : NaN;
    shown.current = { unit, wide };
    if (!step) { show(0, 0, 1, false); return; }
    const m = spring.current, across = box.current!.clientWidth;
    if (m.to.z > 1) now.current.setZoomed(false);
    if (Math.abs(step) > 1) { show(0, 0, 1, false); return; }
    if (m.to.z > 1) { show(-step * across, 0, 1, false); show(0, 0, 1, true); return; }
    // Le repère change de page, le mouvement continue à la même vitesse
    m.shift('x', -step * across);
    if (held.current) held.current.view.x -= step * across; else m.go({ x: 0, y: 0, z: 1 }, { response: TURN });
  }, [unit, wide, show]);

  // Après chaque rendu, les feuilles venues d'arriver prennent leur place.
  useLayoutEffect(() => { const m = spring.current; if (!m.moving) m.set({}); });

  // En layout : les écouteurs partent avant que la page soit retirée de l'écran.
  useLayoutEffect(() => {
    const el = box.current!;
    const fingers = new Map<number, { x: number; y: number }>();
    let pair: { gap: number; px: number; py: number; view: { x: number; y: number; z: number } } | null = null;
    let moved = false, swallow = false, caught = false;
    const m = spring.current, trail = new Trail();
    const at = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const can = (over: number) => !!now.current.onTurn && (over > 0 ? now.current.unit < lastUnit(now.current.wide) : now.current.unit > 0);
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
      if (whole) m.go({ x: step * w }, { velocity: { x: v.x }, response: TURN });
      void turn(now.current.wide ? step * 2 : step).then(ok => { if (!ok && !held.current) settle(); });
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
          const here = wide ? unitOf(p, true) === unit : p === page;
          return (
            <div key={p} data-page={here ? p : undefined} data-leaf={wide ? p - right : page - p} inert={!here} className={`zy-face zy-paper ${wide ? (p % 2 ? 'bk-right' : 'bk-left') : ''}`}>
              <Leaf page={p}>{ready(p) && <StillFace page={p} plain={plain} look={here ? look : NEIGHBOUR} onWord={here ? onWord : nothing} />}</Leaf>
              <i className="bk-shade" aria-hidden="true" />
            </div>
          );
        })}
        <i className="bk-under" aria-hidden="true" /><i className="bk-flap" aria-hidden="true" />
      </div>
    </div>
  );
};
