import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { fr } from '../coach/feedback';
import { HoldEar } from '../coach/hold';
import { SR } from '../coach/dsp';
import { useTake } from '../coach/useTake';
import type { Prefs } from '../services/prefs';
import { Segmented } from '../design/components';

/** Les madds qu'on s'entraîne à tenir, et leurs temps. */
export const HOLD: Record<string, number[]> = { madd_muttasil: [4, 5], madd_munfasil: [4, 5], madd_6: [6] };
export const heldRule = (rules: string[]) => rules.find(r => HOLD[r]);
const LENGTH = 7, QUIET = 0.7, LONGEST = 14; // temps écrits sur le trait ; secondes de silence, puis de prise, qui terminent
export const BEATS = [{ id: '0.45', label: 'Lent' }, { id: '0.36', label: 'Moyen' }, { id: '0.28', label: 'Rapide' }];

export const nearBeat = (beat: number) => BEATS.reduce((a, b) => (Math.abs(+b.id - beat) < Math.abs(+a.id - beat) ? b : a)).id;

/** Tenir un madd : le trait d'or s'allonge tant que la voix tient. Le son reste sur l'appareil. */
export const HoldMadd: React.FC<{ rule: string; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }> = ({ rule, prefs, setPrefs }) => {
  const goal = HOLD[rule], beat = prefs.beat, [dur, setDur] = useState<number | null>(null);
  const line = useRef<HTMLElement>(null), ear = useRef<HoldEar>(null), pace = useRef(beat);
  pace.current = beat;
  const draw = (s: number) => { if (line.current) line.current.style.transform = `scaleX(${Math.min(1, s / pace.current / LENGTH)})`; };
  const take = useTake(() => undefined), recording = take.state === 'recording';
  const stop = useRef(take.stop);
  stop.current = () => { setDur(ear.current?.longest ?? 0); take.reset(); };
  take.listener.current = () => {
    const e = new HoldEar(); let quiet = 0, peak = -99, heard = 0;
    ear.current = e;
    return x => {
      if (ear.current !== e) return;
      const s = x.length / SR;
      e.push(x); heard += s; peak = Math.max(peak - s, e.db);
      quiet = e.db < peak - 25 || e.db < -55 ? quiet + s : 0;
      draw(e.now > 0.2 ? e.now : e.longest);
      if ((e.longest > 0.25 && quiet > QUIET && !e.now) || heard > LONGEST) { stop.current(); }
    };
  };
  useEffect(() => { if (dur !== null && !recording) draw(dur); }, [dur, beat, recording]);
  const start = () => { setDur(null); draw(0); void take.start(); };
  const n = (dur ?? 0) / beat, low = goal[0], high = goal[goal.length - 1];
  const verdict = n < low - 0.5 ? "C'est trop court, tenez un peu plus." : n > high + 0.75 ? "C'est un peu long pour ce rythme." : "C'est la bonne durée.";
  return (
    <section className="bk-hold" aria-label="M'entraîner à tenir ce madd">
      <div className={`bk-fil ${!prefs.line && recording ? 'bk-hid' : ''}`} aria-hidden="true">
        <i ref={line} />
        {[1, 2, 3, 4, 5, 6].map(k => <span key={k} className={goal.includes(k) ? 'bk-goal' : ''} style={{ right: `${(k / LENGTH) * 100}%` }}>{k}</span>)}
      </div>
      <p className="bk-say" role="status">{take.error ?? (recording ? 'Je vous écoute.' : dur === null ? "Dites le mot et tenez jusqu'aux repères rouges."
        : dur < 0.25 ? "Je n'ai pas entendu de son tenu. Rapprochez-vous du micro et recommencez." : <><b>Environ {Math.max(1, Math.round(n))} temps</b> ({fr(dur)} s). {verdict}</>)}</p>
      <button className="btn btn-primary" onClick={recording ? () => stop.current() : start}>{recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-5 h-5" />}{recording ? 'Terminer' : dur === null ? 'Tenir ce madd' : 'Recommencer'}</button>
      <Segmented label="Mon rythme" options={BEATS} value={nearBeat(beat)} onChange={b => setPrefs({ beat: +b })} />
      <label className="flex items-center justify-between gap-4 min-h-[44px] cursor-pointer">Voir le trait pendant que je tiens
        <input type="checkbox" role="switch" className="switch" checked={prefs.line} onChange={e => setPrefs({ line: e.target.checked })} /></label>
    </section>
  );
};
