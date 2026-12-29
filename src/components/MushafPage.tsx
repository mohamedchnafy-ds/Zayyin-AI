import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FAMILY_COLOR } from '../coach/rules';
import { arabicNumber, BASMALA, info, PageLine, pageLines, PageWord, Word } from '../coach/text';

export const Arabic: React.FC<{ word: Word; plain?: boolean }> = ({ word, plain }) => (
  <>{word.parts.map((p, i) => (p.fam && !plain ? <span key={i} style={{ color: FAMILY_COLOR[p.fam] }}>{p.t}</span> : <React.Fragment key={i}>{p.t}</React.Fragment>))}</>
);

export const wordId = (s: number, n: number, i: number) => `${s}:${n}.${i}`;
const GAP = 0.12, LEADING = 1.66, LOOSE = 2.5; // en cadratins : blanc minimal entre deux mots, hauteurs de ligne extrêmes
const SQUEEZE = 0.9; // les lignes les plus longues sont resserrées jusque-là, pour que toute la page soit écrite plus grand
const TRIAL = 20;
const TAIL = 8; // pixels sous la dernière ligne, pour ses voyelles basses
export const MAX_ZOOM = 3;
const SNAP = 1.1; // en dessous, on retrouve la page entière
export const cleanZoom = (z: number) => (z < SNAP ? 1 : Math.min(MAX_ZOOM, Math.round(z * 100) / 100));

interface Fit { font: number; row: number; width: number; short: boolean[]; squeeze: number[] }

/**
 * Une page du mushaf de Médine. Sans zoom : ligne pour ligne, entière, sans défiler.
 * Avec zoom : le texte grandit, les lignes se recomposent à la largeur de l'écran et la page défile de haut en bas.
 */
export const MushafPage: React.FC<{
  page: number; plain: boolean; zoom: number; setZoom: (z: number) => void; onWord: (w: PageWord) => void;
  /** Le mot à garder à l'écran. */
  follow: string | null;
  look: (w: PageWord) => { dim?: boolean; lit?: boolean; out?: boolean; style?: React.CSSProperties };
}> = ({ page, plain, zoom: saved, setZoom, onWord, follow, look }) => {
  const box = useRef<HTMLDivElement>(null), trial = useRef<HTMLDivElement>(null);
  const lines = useMemo<PageLine[]>(() => pageLines(page), [page]);
  const [fit, setFit] = useState<Fit | null>(null);
  const [pinched, setPinched] = useState<number | null>(null), zoom = pinched ?? saved, large = zoom >= SNAP;

  useLayoutEffect(() => {
    const el = box.current, sample = trial.current;
    if (!el || !sample) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight - TAIL;
      if (!w || !h) return;
      const natural = [...sample.children].map(c => c.getBoundingClientRect().width), widest = Math.max(...natural);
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

  // Le mot sous les doigts reste sous les doigts pendant que le texte grandit.
  const anchor = useRef<{ id: string; y: number } | null>(null);
  const wordAt = (id: string) => box.current?.querySelector<HTMLElement>(`[data-id="${id}"]`);
  const hold = (y?: number) => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect(), at = y ?? r.top + r.height / 3;
    let best: HTMLElement | null = null, far = Infinity;
    el.querySelectorAll<HTMLElement>('[data-id]').forEach(w => { const b = w.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - at); if (d < far) { far = d; best = w; } });
    if (best) anchor.current = { id: (best as HTMLElement).dataset.id!, y: (best as HTMLElement).getBoundingClientRect().top };
  };
  useLayoutEffect(() => {
    const a = anchor.current, el = a && wordAt(a.id);
    if (el && box.current) box.current.scrollTop += el.getBoundingClientRect().top - a.y;
  }, [zoom, fit]);
  useLayoutEffect(() => { anchor.current = null; box.current?.scrollTo({ top: 0 }); }, [page]);

  const now = useRef({ zoom, setZoom, hold });
  now.current = { zoom, setZoom, hold };
  const commit = useRef<number | undefined>(undefined);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let start: { gap: number; zoom: number } | null = null, last = 1, held: EventTarget[] = [];
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const change = (z: number) => { last = Math.max(1, Math.min(MAX_ZOOM, z)); setPinched(last); };
    const finish = () => { now.current.setZoom(cleanZoom(last)); setPinched(null); };
    const down = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      release();
      start = { gap: gap(e), zoom: now.current.zoom }; last = start.zoom;
      // Le texte est redessiné pendant le geste : on écoute les mots touchés eux-mêmes, qui gardent le toucher même retirés de la page.
      held = [...new Set([...e.touches].map(t => t.target))];
      held.forEach(t => { t.addEventListener('touchmove', move as EventListener, { passive: false }); t.addEventListener('touchend', up as EventListener); t.addEventListener('touchcancel', up as EventListener); });
      now.current.hold((e.touches[0].clientY + e.touches[1].clientY) / 2);
    };
    const move = (e: TouchEvent) => { if (start && e.touches.length === 2) { e.preventDefault(); change((start.zoom * gap(e)) / start.gap); } };
    const up = (e: TouchEvent) => { if (start && e.touches.length < 2) { start = null; release(); finish(); } };
    const release = () => {
      held.forEach(t => { t.removeEventListener('touchmove', move as EventListener); t.removeEventListener('touchend', up as EventListener); t.removeEventListener('touchcancel', up as EventListener); });
      held = [];
    };
    // Pavé tactile et molette avec Ctrl, sur ordinateur.
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (commit.current === undefined) { last = now.current.zoom; now.current.hold(e.clientY); }
      change(last * Math.exp(-e.deltaY / 200));
      window.clearTimeout(commit.current);
      commit.current = window.setTimeout(() => { commit.current = undefined; finish(); }, 250);
    };
    const stop = (e: Event) => e.preventDefault(); // Safari zoomerait toute la page, boutons compris
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('gesturestart', stop);
    return () => {
      release(); el.removeEventListener('touchstart', down);
      el.removeEventListener('wheel', wheel); el.removeEventListener('gesturestart', stop);
      window.clearTimeout(commit.current); commit.current = undefined;
    };
  }, []);

  // Page agrandie : elle descend toute seule avec la récitation.
  useEffect(() => {
    const el = box.current, w = follow && wordAt(follow);
    if (!large || !el || !w) return;
    const b = el.getBoundingClientRect(), r = w.getBoundingClientRect();
    if (r.top < b.top + 8 || r.bottom > b.top + b.height * 0.62) { anchor.current = null; el.scrollTo({ top: el.scrollTop + r.top - b.top - b.height * 0.2, behavior: 'smooth' }); }
  }, [follow, large, page, !fit]);

  const number = (w: PageWord, { dim, out }: { dim?: boolean; out?: boolean } = {}) => w.end && <span className={`text-[0.62em] shrink-0 transition-opacity ${out ? 'text-muted' : 'text-gilt'} ${dim ? 'opacity-40' : ''}`}>﴿{arabicNumber(w.n)}﴾</span>;
  const drawn = (w: PageWord) => {
    const id = wordId(w.s, w.n, w.i), seen = look(w);
    return (
      <React.Fragment key={id}>
        <span role="button" tabIndex={0} data-id={id} style={seen.style} onClick={() => onWord(w)}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWord(w); } }}
          className={`cursor-pointer rounded-md transition-opacity ${large ? 'inline-block' : ''} ${seen.lit ? 'bg-gilt-soft' : ''} ${seen.dim ? 'opacity-40' : ''}`}>
          <Arabic word={w.word} plain={plain} />{w.word.stop && <span className="text-muted">{w.word.stop}</span>}
        </span>{large && w.end && ' '}{number(w, seen)}{large && ' '}
      </React.Fragment>
    );
  };

  const font = fit ? fit.font * (large ? zoom : 1) : 0, row = !fit ? 0 : large ? font * 2.1 : fit.row;
  const title = (s: number, key: number) => (
    <h2 key={key} className="flex items-center" style={{ height: row }}>
      <span className="w-full text-center font-ui-ar rounded-xl bg-gilt-soft text-gilt" style={{ height: row * 0.82, lineHeight: `${row * 0.76}px`, fontSize: font * 0.95 }}>سورة {info(s).ar}</span>
    </h2>
  );
  const opening = (key: number) => <p key={key} className="text-center text-muted whitespace-nowrap" style={{ height: row }}>{BASMALA}</p>;
  // Agrandi, les lignes de mots qui se suivent forment un seul paragraphe.
  const blocks = lines.reduce<PageLine[]>((all, l) => {
    const last = all[all.length - 1];
    if ('words' in l && last && 'words' in last) all[all.length - 1] = { words: [...last.words, ...l.words] }; else all.push(l);
    return all;
  }, []);

  return (
    <div ref={box} data-page={page} data-zoom={zoom} tabIndex={large ? 0 : undefined}
      className={`relative w-full h-full overscroll-contain touch-pan-y no-scrollbar ${large ? 'overflow-y-auto overflow-x-hidden' : 'overflow-hidden flex flex-col items-center justify-center'}`}>
      <div className="absolute inset-0 overflow-hidden invisible pointer-events-none" aria-hidden="true">
        <div ref={trial} dir="rtl" className="ar absolute top-0 right-0" style={{ fontSize: TRIAL }}>
          {lines.map((l, k) => (
            <div key={k} className="flex w-max whitespace-nowrap" style={{ gap: `${GAP}em` }}>
              {'words' in l && l.words.map(w => <React.Fragment key={wordId(w.s, w.n, w.i)}><span><Arabic word={w.word} plain />{w.word.stop}</span>{number(w)}</React.Fragment>)}
            </div>
          ))}
        </div>
      </div>
      {fit && (large ? (
        <div key={page} data-lines className="ar animate-page px-1.5 pb-6" dir="rtl" lang="ar" style={{ fontSize: font, lineHeight: `${row}px` }}>
          {blocks.map((l, k) => ('title' in l ? title(l.title, k) : 'basmala' in l ? opening(k)
            : <p key={k} className="relative z-[1] text-justify">{l.words.map(drawn)}</p>))}
        </div>
      ) : (
        <div key={page} data-lines className="ar animate-page pb-2" dir="rtl" lang="ar" style={{ fontSize: font, width: fit.width, lineHeight: `${row}px` }}>
          {lines.map((l, k) => ('title' in l ? title(l.title, k) : 'basmala' in l ? opening(k) : (
            <div key={k} className={`relative z-[1] flex whitespace-nowrap ${fit.short[k] ? 'justify-center' : 'justify-between'}`}
              style={{ height: row, gap: fit.short[k] ? `${page < 3 ? GAP : 0.3}em` : undefined,
                ...(fit.squeeze[k] < 1 ? { width: fit.width / fit.squeeze[k], transform: `scaleX(${fit.squeeze[k]})`, transformOrigin: 'right' } : {}) }}>
              {l.words.map(drawn)}
            </div>
          )))}
        </div>
      ))}
    </div>
  );
};
