import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { fr } from '../coach/feedback';
import type { Duo, Place, Remark, Sung } from '../coach/melody';
import type { Pair } from '../coach/usePair';
import type { Word } from '../coach/text';
import { Hold } from '../design/hold';
import { SheikhMenu } from './Menus';
import { spelled } from './ResultBoard';

const HEIGHT = 190, TOP = 14, FOOT = 34, ROOM = 40; // pixels ; ROOM : place minimale d'un mot
const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;

/** Où en est cette voix sur le dessin, mot par mot. */
function where(words: Place[], bounds: number[], t: number): number | null {
  for (let i = words.length - 1; i >= 0; i--) {
    const w = words[i];
    if (w && t >= w[0]) return bounds[i] + Math.min(1, (t - w[0]) / (w[1] - w[0])) * (bounds[i + 1] - bounds[i]);
  }
  return null;
}

/** Les deux mélodies l'une sur l'autre : la sienne en large trait d'or, la vôtre à l'encre. */
export const DuoChart: React.FC<{ duo: Duo; words: Word[]; his: Sung; mine: Sung; pair: Pair; who: ('his' | 'mine')[]; name: string; mark?: number; onWord: (i: number) => void }> = ({ duo, words, his, mine, pair, who, name, mark, onWord }) => {
  const box = useRef<HTMLDivElement>(null), head = useRef<SVGLineElement>(null), [room, setRoom] = useState(0);
  useEffect(() => {
    const el = box.current!, ro = new ResizeObserver(() => setRoom(el.clientWidth));
    setRoom(el.clientWidth); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const total = duo.bounds[duo.bounds.length - 1], w = Math.max(room, words.length * ROOM), X = (t: number) => (t / total) * w, area = HEIGHT - TOP - FOOT;
  const all = [...duo.his, ...duo.mine].filter(v => !Number.isNaN(v)).sort((a, b) => a - b), half = Math.max(5, -all[Math.floor(all.length * 0.02)], all[Math.floor(all.length * 0.98)]) + 1;
  const Y = (p: number) => TOP + area * (0.5 - Math.max(-half, Math.min(half, p)) / (2 * half));
  const line = (v: number[]) => {
    let d = '', prev = NaN;
    v.forEach((p, i) => { if (!Number.isNaN(p)) d += `${Number.isNaN(prev) || Math.abs(p - prev) > 4 ? 'M' : 'L'}${X(i * duo.step).toFixed(1)} ${Y(p).toFixed(1)}`; prev = p; });
    return d;
  };

  const playing = pair.on ? who[pair.on.at] : null;
  useEffect(() => {
    const el = head.current;
    if (!el || !playing) { if (el) el.style.opacity = '0'; return; }
    let raf = 0;
    const tick = () => {
      const t = where((playing === 'his' ? his : mine).words, duo.bounds, pair.time.current);
      if (t !== null) {
        const x = String(X(t)); el.setAttribute('x1', x); el.setAttribute('x2', x); el.style.opacity = '1';
        const b = box.current!;
        if (w > b.clientWidth && (X(t) < b.scrollLeft + 20 || X(t) > b.scrollLeft + b.clientWidth - 40)) b.scrollTo({ left: X(t) - 60, behavior: 'smooth' });
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [playing, duo, w]);

  return (
    <figure className="bk-duo">
      <figcaption><Hold tap title="Comparer ma voix à" menu={<SheikhMenu compare />}><button className="bk-his" aria-label={`${name}, changer de cheikh`}>{name}<ChevronDown className="w-4 h-4 inline" aria-hidden="true" /></button></Hold><span className="bk-mine">Vous</span></figcaption>
      <div ref={box} className="bk-duo-box" data-own style={{ height: HEIGHT }}>
        {room > 0 && (
          <svg width={w} height={HEIGHT} role="group" aria-label={`Votre mélodie posée sur celle d’${name}, du grave en bas à l'aigu en haut`}>
            {words.map((x, i) => {
              const a = X(duo.bounds[i]), b = X(duo.bounds[i + 1]);
              return b > a && (
                <g key={i} role="button" tabIndex={0} aria-label={`Écouter ${spelled(x)}, lui puis moi`} onClick={() => onWord(i)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onWord(i); } }}>
                  <rect x={a} width={b - a} height={HEIGHT} fill={i === mark ? 'var(--gilt-soft)' : 'transparent'} />
                  {i > 0 && <line x1={a} x2={a} y1={TOP} y2={HEIGHT - FOOT} stroke="var(--line)" />}
                  <text x={(a + b) / 2} y={HEIGHT - 9} textAnchor="middle" direction="rtl" className="font-ar" fontSize="17" fill="var(--ink)" {...(b - a < 34 ? { textLength: b - a - 2, lengthAdjust: 'spacingAndGlyphs' } : {})}>{spelled(x)}</text>
                </g>
              );
            })}
            <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={line(duo.his)} stroke="var(--gilt)" strokeWidth="8" opacity="0.5" />
              <path d={line(duo.mine)} stroke="var(--ink)" strokeWidth="2.4" />
              <line ref={head} y1={TOP - 8} y2={HEIGHT - FOOT} stroke="var(--zy-wax)" strokeWidth="2.5" style={{ opacity: 0 }} />
            </g>
          </svg>
        )}
      </div>
    </figure>
  );
};

const Ar: React.FC<{ w: Word }> = ({ w }) => <span className="ar bk-in-text" lang="ar" dir="rtl">{spelled(w)}</span>;
/** Ce que l'on entend de différent, puis quoi essayer. */
export function tell(r: Remark, words: Word[], name: string): { title: string; heard: React.ReactNode; fix: string } {
  switch (r.kind) {
    case 'breath': return { title: 'Le souffle', heard: <>{name} continue sans pause ici. Vous vous arrêtez après <Ar w={words[r.word]} />.</>, fix: "Prenez plus d'air avant de commencer, et partez un peu moins fort." };
    case 'hold': return { title: 'Le son tenu', heard: <>Sur <Ar w={words[r.word]} />, il tient le son {fr(r.his)} s. Vous, {r.mine < 0.2 ? 'presque pas' : `${fr(r.mine)} s`}.</>, fix: "Laissez ce son s'ouvrir et durer, sans vous presser vers la suite." };
    case 'flat': return { title: 'Le relief', heard: <>Sa mélodie parcourt {Math.round(r.his)} demi-tons, la vôtre {Math.round(r.mine)}.</>, fix: 'Osez monter et descendre plus franchement, même un peu trop, puis adoucissez.' };
    case 'low': return { title: 'La montée', heard: <>Sur <Ar w={words[r.word]} />, sa voix est plus haute que la vôtre.</>, fix: 'Écoutez ce mot, fredonnez-le bouche fermée, puis redites-le.' };
    case 'high': return { title: 'La descente', heard: <>Sur <Ar w={words[r.word]} />, sa voix est plus basse que la vôtre.</>, fix: 'Écoutez ce mot, relâchez la gorge et laissez la voix se poser.' };
  }
}
export const score = (d: Duo) => (d.remarks.some(r => r.kind === 'flat') ? null : `${d.follow} mot${d.follow > 1 ? 's' : ''} sur ${d.compared}`);

/** Une seule chose à travailler à la fois ; les autres restent à portée. */
export const DuoAdvice: React.FC<{ duo: Duo; words: Word[]; name: string }> = ({ duo, words, name }) => {
  const [first, ...rest] = duo.remarks.map(r => tell(r, words, name)), [more, setMore] = useState(false), s = score(duo);
  return (
    <div className="bk-say-duo" aria-live="polite">
      {first ? <><h3>{first.title}</h3><p>{first.heard}</p><p className="zy-glass-fix"><b>{first.fix}</b></p></>
        : duo.follow < duo.compared * 0.7 ? <><h3>Votre mélodie prend un autre chemin.</h3><p>Aucun mot ne s'écarte beaucoup, mais les montées ne tombent pas au même endroit. Écoutez les deux à la suite, puis choisissez ce que vous préférez.</p></>
        : <><h3>Votre mélodie suit la sienne.</h3><p>Rien ne s'écarte nettement sur ce verset. Réécoutez les deux pour les nuances.</p></>}
      {s && <p className="text-muted">À sa hauteur : {s}. Une autre mélodie n'est pas une faute.</p>}
      {rest.length > 0 && <button className="zy-glass-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Moins' : `Et ${plural(rest.length, 'autre')} différence${rest.length > 1 ? 's' : ''}`}</button>}
      {more && rest.map((r, i) => <div key={i}><p><b>{r.title}.</b> {r.heard} {r.fix}</p></div>)}
    </div>
  );
};
