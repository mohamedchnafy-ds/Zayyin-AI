import React, { useEffect, useRef, useState } from 'react';
import { Mic, Minus, Pause, Play, Plus, Snail, Square } from 'lucide-react';
import type { Drill } from '../coach/rules';
import { drillFeedback, Feedback, fr, soundWarning } from '../coach/feedback';
import { useTake } from '../coach/useTake';
import type { Prefs } from '../services/prefs';
import type { CoachTake } from '../types/tajweed';
import { RuleCard, SelfCheck, Stats } from './CoachParts';
import { Stroke } from './DrillEntry';
import { Glass, GlassTop, Panel } from './Glass';
import { Fragment } from './MushafPage';
import { endOf, Recorder, Sheikh } from './Recorder';
import { Chapter } from '../design/components';

const FragmentLine: React.FC<{ drill: Drill; className?: string }> = ({ drill, className = '' }) => (
  <span className={`ar block ${className}`} dir="rtl" lang="ar"><Fragment drill={drill} /></span>
);

/** Un exercice : une page du livre, ou, avec panel, une note posée sur le mushaf, d'où l'on revient sans rien perdre. */
export const DrillView: React.FC<{
  drill: Drill; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; save: (t: CoachTake) => void;
  onBack: () => void; panel?: Panel; onClose?: () => void;
}> = ({ drill: d, prefs, setPrefs, save, onBack, panel, onClose }) => {
  const [current, setCurrent] = useState<CoachTake | null>(null);
  const taps = useRef<number[]>([]);
  const take = useTake(r => {
    const f = drillFeedback(r, d, prefs.beat);
    if (f.value === undefined && !d.ear) { setCurrent(null); return; }
    const t: CoachTake = { t: Date.now(), kind: d.id, value: f.value };
    setCurrent(t); save(t);
  });
  const feedback: Feedback | null = take.result ? drillFeedback(take.result, d, prefs.beat) : null;
  const warning = take.result && soundWarning(take.result);
  const setBeat = (v: number) => setPrefs({ beat: Math.min(0.9, Math.max(0.25, Math.round(v * 100) / 100)) });
  const tap = () => {
    const now = performance.now(), l = taps.current;
    if (l.length && now - l[l.length - 1] > 1500) l.length = 0;
    l.push(now);
    if (l.length > 2) setBeat((now - l[0]) / (l.length - 1) / 1000);
  };

  const recording = take.state === 'recording', sound = useRef<HTMLDivElement>(null);
  // Dans la note, la ligne de la voix puis le résultat viennent sous les yeux.
  useEffect(() => { const el = sound.current, box = el?.closest('.zy-glass-body'); if (el && box && (recording || take.state === 'done')) box.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' }); }, [take.state]);

  const main = (
    <>
      <section className="space-y-3 !mt-3">
        {d.w ? (
          <>
            <FragmentLine drill={d} className="text-[44px] !leading-[1.9] text-center" />
            <RuleCard id={d.r!} beginner={prefs.beginner} />
            <p className="text-sm text-muted">{d.ear ? 'Arrêtez-vous sur le dernier mot, puis réécoutez la fin au ralenti.' : 'Réglez le tempo, suivez le point qui bat, et ne récitez que ces mots.'}</p>
            <Sheikh s={d.w[0]} from={d.w[1]} to={d.w[1]} stopWhen={recording} />
          </>
        ) : (<><Stroke id={d.id} /><p className="leading-relaxed">{d.go}</p><p className="text-muted leading-relaxed">{d.tip}</p></>)}
      </section>
      {d.pick && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Un temps dure <b className="tabular-nums">{fr(prefs.beat, 2)} s</b></span>
          <button className="btn btn-secondary btn-icon" aria-label="Temps plus court" onClick={() => setBeat(prefs.beat - 0.03)}><Minus className="w-4 h-4" /></button>
          <button className="btn btn-secondary btn-icon" aria-label="Temps plus long" onClick={() => setBeat(prefs.beat + 0.03)}><Plus className="w-4 h-4" /></button>
          <button className="btn btn-secondary" onClick={tap}>Taper le tempo</button>
        </div>
      )}
      <div ref={sound}><Recorder bare={!!panel} take={take} beat={d.pick ? prefs.beat : undefined} slowTail={d.ear} startLabel="Commencer" /></div>
      {feedback && (
        <section className="space-y-4" aria-live="polite">
          {warning && <p className="well p-4 text-sm">{warning}</p>}
          <h3 className="font-display text-[26px] leading-tight">{feedback.title}</h3>
          <p className="leading-relaxed">{feedback.advice}</p>
          {d.ear && current && <SelfCheck label={d.n} value={current.self?.[d.r!]} onChange={ok => { const t = { ...current, self: { [d.r!]: ok } }; setCurrent(t); save(t); }} />}
          <Stats stats={feedback.stats} />
          {feedback.note && <p className="text-sm text-muted">{feedback.note}</p>}
        </section>
      )}
    </>
  );
  if (!panel) return <div className="space-y-5"><Chapter title={d.n} back={{ to: 'Exercices', label: 'Tous les exercices', onClick: onBack }} />{main}</div>;
  return (
    <Glass label={`Exercice : ${d.n}`} onClose={onClose!} panel={panel} content={take.state}>
      <GlassTop title={d.n} text="Exercice" back="Revenir à l'écran précédent" onBack={onBack} onClose={onClose!} />
      <div className="zy-glass-body" data-scroll><div className="zy-glass-text bk-drill">{main}</div></div>
      <div className="zy-glass-acts">
        <button className="btn btn-stage" disabled={take.state === 'analysing'} onClick={recording ? take.stop : () => void take.start()}>{recording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}{recording ? 'Terminer' : take.result ? 'Recommencer' : 'Commencer'}</button>
        {take.result && !recording && <>
          <button className="btn btn-secondary" onClick={() => take.play()}>{take.isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}{take.isPlaying ? 'Pause' : 'Réécouter'}</button>
          <button className="btn btn-secondary" onClick={() => take.play(d.ear ? endOf(take) : 0, 0.5)}><Snail className="w-5 h-5" />Au ralenti</button>
        </>}
      </div>
    </Glass>
  );
};
