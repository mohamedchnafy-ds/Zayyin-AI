import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Headphones, Pause } from 'lucide-react';
import { FAMILY_COLOR, RULES } from '../coach/rules';
import type { Stat } from '../coach/feedback';
import { useReciter } from '../coach/reciters';

/** Les cours restent dans Tajwīd Mastery. */
const COURSE = 'https://mohamedchnafy-ds.github.io/tajweed/';

export const RuleCard: React.FC<{ id: string; beginner: boolean; openDrill?: (id: string) => void }> = ({ id, beginner, openDrill }) => {
  const r = RULES[id];
  return (
    <div className="space-y-2 text-[15px] leading-relaxed">
      <h3 className="font-display text-xl" style={{ color: FAMILY_COLOR[r.fam] }}>
        {r.n} <span className="font-ui-ar" lang="ar" dir="rtl">{r.ar}</span>
        <span className="font-sans text-sm font-normal tracking-normal text-muted ml-2">{r.t}</span>
      </h3>
      {beginner && <p>{r.simple}</p>}
      <p>{r.how}</p>
      <p className="text-muted">À éviter : {r.err[0].toLowerCase() + r.err.slice(1)}</p>
      <div className="flex flex-wrap gap-2 pt-1">
        {r.d && openDrill && <button className="btn btn-primary" onClick={() => openDrill(r.d!)}>S'exercer</button>}
        <a className="btn btn-secondary" href={COURSE} target="_blank" rel="noreferrer"><BookOpen className="w-4 h-4" />Cours, chapitre {r.ch}</a>
      </div>
    </div>
  );
};

/** Un seul verset, par le cheikh choisi. */
export const SheikhVerse: React.FC<{ s: number; v: number; short?: boolean }> = ({ s, v, short }) => {
  const sheikh = useReciter(), src = sheikh.url(s, v);
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => () => { audio.current?.pause(); audio.current = null; setPlaying(false); setFailed(false); }, [src]);
  const toggle = () => {
    if (playing) { audio.current?.pause(); return; }
    const a = audio.current ?? new Audio(src);
    audio.current = a; a.currentTime = 0; setFailed(false);
    a.onplay = () => setPlaying(true);
    a.onpause = a.onended = () => { if (audio.current === a) setPlaying(false); };
    a.play().catch(() => { if (audio.current === a) { setPlaying(false); setFailed(true); } });
  };
  return (
    <button className={`btn btn-secondary ${short ? '!px-3' : ''}`} onClick={toggle}>
      {playing ? <Pause className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}{failed ? 'Écoute indisponible' : playing ? 'Pause' : short ? sheikh.short : `${sheikh.short}, verset ${v}`}
    </button>
  );
};

export const Stats: React.FC<{ stats: Stat[] }> = ({ stats }) => (
  <dl className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-6">
    {stats.map(s => (
      <div key={s.label} className="min-w-0">
        <dt className="text-sm text-muted">{s.label}</dt>
        <dd><span className="block font-display text-2xl tabular-nums mt-0.5">{s.value}</span><span className="block text-[13px] leading-snug mt-0.5 text-muted">{s.note}</span></dd>
      </div>
    ))}
  </dl>
);

export const SelfCheck: React.FC<{ value?: boolean; onChange: (v: boolean) => void; label: string }> = ({ value, onChange, label }) => (
  <div className="segmented" role="group" aria-label={label}>
    <button aria-pressed={value === true} onClick={() => onChange(true)}>Réussi</button>
    <button aria-pressed={value === false} onClick={() => onChange(false)}>À revoir</button>
  </div>
);
