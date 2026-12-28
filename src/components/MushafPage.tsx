import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FAMILY_COLOR } from '../coach/rules';
import { arabicNumber, BASMALA, info, PageLine, pageLines, PageWord, Word } from '../coach/text';

export const Arabic: React.FC<{ word: Word; plain?: boolean }> = ({ word, plain }) => (
  <>{word.parts.map((p, i) => (p.fam && !plain ? <span key={i} style={{ color: FAMILY_COLOR[p.fam] }}>{p.t}</span> : <React.Fragment key={i}>{p.t}</React.Fragment>))}</>
);

export const wordId = (s: number, n: number, i: number) => `${s}:${n}.${i}`;
const GAP = 0.16, LEADING = 1.72, LOOSE = 2.5; // en cadratins : blanc minimal entre deux mots, hauteurs de ligne extrêmes
const TRIAL = 20;

interface Fit { font: number; row: number; width: number; short: boolean[] }

/** Une page du mushaf de Médine, ligne pour ligne. Elle remplit la place donnée, sans jamais défiler. */
export const MushafPage: React.FC<{
  page: number; plain: boolean; onWord: (w: PageWord) => void;
  look: (w: PageWord) => { dim?: boolean; lit?: boolean; style?: React.CSSProperties };
}> = ({ page, plain, onWord, look }) => {
  const box = useRef<HTMLDivElement>(null), trial = useRef<HTMLDivElement>(null);
  const lines = useMemo<PageLine[]>(() => pageLines(page), [page]);
  const [fit, setFit] = useState<Fit | null>(null);

  useLayoutEffect(() => {
    const el = box.current, sample = trial.current;
    if (!el || !sample) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      const natural = [...sample.children].map(c => c.getBoundingClientRect().width), widest = Math.max(...natural);
      const font = Math.min((TRIAL * w) / widest, h / lines.length / LEADING);
      setFit({ font, row: Math.min(h / lines.length, font * LOOSE), width: Math.min(w, (widest * font) / TRIAL + 1), short: natural.map(x => page < 3 || x < widest * 0.7) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // Les largeurs changent quand la police du Coran arrive.
    document.fonts.addEventListener('loadingdone', measure);
    return () => { ro.disconnect(); document.fonts.removeEventListener('loadingdone', measure); };
  }, [lines, page]);

  const number = (w: PageWord, dim?: boolean) => w.end && <span className={`text-[0.62em] text-gilt shrink-0 transition-opacity ${dim ? 'opacity-40' : ''}`}>﴿{arabicNumber(w.n)}﴾</span>;
  return (
    <div ref={box} className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center" data-page={page}>
      <div ref={trial} aria-hidden="true" dir="rtl" className="ar absolute top-0 right-0 invisible pointer-events-none" style={{ fontSize: TRIAL }}>
        {lines.map((l, k) => (
          <div key={k} className="flex w-max whitespace-nowrap" style={{ gap: `${GAP}em` }}>
            {'words' in l && l.words.map(w => <React.Fragment key={wordId(w.s, w.n, w.i)}><span><Arabic word={w.word} plain />{w.word.stop}</span>{number(w)}</React.Fragment>)}
          </div>
        ))}
      </div>
      {fit && (
        <div className="ar" dir="rtl" lang="ar" style={{ fontSize: fit.font, width: fit.width, lineHeight: `${fit.row}px` }}>
          {lines.map((l, k) => {
            const row = { height: fit.row };
            if ('title' in l) return (
              <h2 key={k} className="flex items-center" style={row}>
                <span className="w-full text-center font-ui-ar border-y border-gilt bg-gilt-soft text-gilt" style={{ height: fit.row * 0.82, lineHeight: `${fit.row * 0.76}px`, fontSize: fit.font * 0.95 }}>سورة {info(l.title).ar}</span>
              </h2>
            );
            if ('basmala' in l) return <p key={k} className="text-center text-muted whitespace-nowrap" style={row}>{BASMALA}</p>;
            return (
              <div key={k} className={`flex whitespace-nowrap ${fit.short[k] ? 'justify-center' : 'justify-between'}`} style={{ ...row, gap: fit.short[k] ? `${page < 3 ? GAP : 0.3}em` : undefined }}>
                {l.words.map(w => {
                  const id = wordId(w.s, w.n, w.i), { dim, lit, style } = look(w);
                  return (
                    <React.Fragment key={id}>
                      <span role="button" tabIndex={0} data-id={id} style={style} onClick={() => onWord(w)}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWord(w); } }}
                        className={`cursor-pointer rounded-md transition-opacity ${lit ? 'bg-lapis-bg' : ''} ${dim ? 'opacity-40' : ''}`}>
                        <Arabic word={w.word} plain={plain} />{w.word.stop && <span className="text-muted">{w.word.stop}</span>}
                      </span>
                      {number(w, dim)}
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
