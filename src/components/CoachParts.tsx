import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Headphones, Pause } from 'lucide-react';
import { FAMILY_COLOR, RULES } from '../coach/rules';
import type { Stat } from '../coach/feedback';
import { playVerses } from '../coach/player';
import { useReciter } from '../coach/reciters';
import { Hold } from '../design/hold';
import { usePrefs } from '../services/prefs';
import { SheikhMenu } from './Menus';

/** Les cours restent dans Tajwīd Mastery. */
const COURSE = 'https://mohamedchnafy-ds.github.io/tajweed/';

export const RuleCard: React.FC<{ id: string; beginner: boolean; /** Le nom et la définition sont déjà à l'écran. */ bare?: boolean; openDrill?: (id: string) => void }> = ({ id, beginner, bare, openDrill }) => {
  const r = RULES[id];
  return (
    <div className="space-y-2 text-[15px] leading-relaxed">
      {!bare && <h3 className="font-display text-xl" style={{ color: FAMILY_COLOR[r.fam] }}>
        {r.n} <span className="font-ui-ar" lang="ar" dir="rtl">{r.ar}</span>
        <span className="font-sans text-sm font-normal tracking-normal text-muted ml-2">{r.t}</span>
      </h3>}
      {beginner && !bare && <p>{r.simple}</p>}
      <p>{r.how}</p>
      <p className="text-muted">À éviter : {r.err[0].toLowerCase() + r.err.slice(1)}</p>
      <div className="flex flex-wrap gap-2 pt-1">
        {r.d && openDrill && <button className="btn btn-secondary" onClick={() => openDrill(r.d!)}>S'exercer</button>}
        <a className="btn btn-secondary" href={COURSE} target="_blank" rel="noreferrer"><BookOpen className="w-4 h-4" />Cours, chapitre {r.ch}</a>
      </div>
    </div>
  );
};

/** Un seul verset, par le cheikh choisi. */
export const SheikhVerse: React.FC<{ s: number; v: number; short?: boolean }> = ({ s, v, short }) => {
  const sheikh = useReciter(), { prefs } = usePrefs(), speed = useRef(1), halt = useRef<() => void>(undefined);
  const [playing, setPlaying] = useState(false), [failed, setFailed] = useState(false);
  useEffect(() => () => { halt.current?.(); setFailed(false); }, [sheikh, s, v]);
  speed.current = prefs.speed;
  const toggle = () => {
    if (playing) { halt.current?.(); return; }
    setFailed(false);
    halt.current = playVerses(n => sheikh.clip(s, n), v, v, n => setPlaying(n !== null), () => setFailed(true), undefined, () => ({ speed: speed.current, repeat: 1, gap: false }));
  };
  return (
    <Hold title="Cheikh à écouter" menu={<SheikhMenu />}><button className={`btn btn-secondary ${short ? '!px-3' : ''}`} onClick={toggle}>
      {playing ? <Pause className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}{failed ? 'Écoute indisponible' : playing ? 'Pause' : short ? sheikh.short : `${sheikh.short}, verset ${v}`}
    </button></Hold>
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
