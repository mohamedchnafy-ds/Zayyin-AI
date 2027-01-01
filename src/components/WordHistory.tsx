import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Pause, Play } from 'lucide-react';
import { dayTime, pastOf, wordAt } from '../coach/history';
import { solo } from '../coach/player';
import { RULES } from '../coach/rules';
import { doubtName, remark, ruleFor } from '../coach/words/remarks';
import { onVoice, voiceOf, wavOf } from '../services/voice';
import type { CoachTake } from '../types/tajweed';

const FIRST = 3;

/** Les extraits d'un mot, prêts avant qu'on les touche : Safari exige que le son parte dans le geste même. */
function useClips(word: string) {
  const [clips, setClips] = useState<Map<number, HTMLAudioElement>>(new Map()), [playing, setPlaying] = useState<number | null>(null);
  useEffect(() => {
    let alive = true, made: HTMLAudioElement[] = [];
    const drop = () => { made.forEach(a => { a.pause(); URL.revokeObjectURL(a.src); }); made = []; };
    const load = async () => {
      const found = await voiceOf(word);
      if (!alive) return;
      drop();
      setClips(new Map(found.map(c => {
        const a = solo(new Audio(URL.createObjectURL(wavOf(c.pcm))));
        a.onplay = () => setPlaying(c.t);
        a.onpause = a.onended = () => setPlaying(p => (p === c.t ? null : p));
        made.push(a);
        return [c.t, a];
      })));
    };
    void load();
    const off = onVoice(() => void load());
    return () => { alive = false; off(); drop(); setClips(new Map()); setPlaying(null); };
  }, [word]);
  const toggle = (t: number) => {
    const a = clips.get(t);
    if (!a) return;
    if (!a.paused) { a.pause(); return; }
    a.currentTime = 0; a.play().catch(() => setPlaying(null));
  };
  return { clips, playing, toggle };
}

/** Le bouton pour se réécouter sur un mot, au jour t ou la dernière fois ; rien quand aucun son n'a été gardé. */
export const HearWord: React.FC<{ word: string; t?: number }> = ({ word, t }) => {
  const { clips, playing, toggle } = useClips(word), at = t ?? Math.max(...clips.keys());
  if (!clips.has(at)) return null;
  return <button className="bk-hear" aria-label={`${playing === at ? 'Arrêter' : 'Me réécouter'}, ${dayTime(at)}`} onClick={() => toggle(at)}>{playing === at ? <Pause /> : <Play />}</button>;
};

/** Ce mot, d'une récitation à l'autre : l'erreur entendue ou la réussite, et sa propre voix à ce moment-là. now : la prise déjà expliquée au-dessus. */
export const WordHistory: React.FC<{ takes: CoachTake[]; s: number; n: number; i: number; now?: number }> = ({ takes, s, n, i, now }) => {
  const at = `${n}.${i}`, { past, heard } = pastOf(takes, s, at), rows = past.filter(p => p.t !== now);
  const { clips, playing, toggle } = useClips(`${s}:${at}`), [all, setAll] = useState(false), box = useRef<HTMLElement>(null);
  const misses = past.filter(p => p.redone || p.notes.some(x => x.sure)).length, times = (k: number) => `${k} fois`;
  const sum = !heard ? "L'app n'a pas encore entendu ce mot. Récitez son verset pour commencer." : `Récité ${times(heard)}, ${misses ? `manqué ${times(misses)}` : 'aucune erreur'}.`;
  if (!rows.length) return <section className="bk-past" aria-label="Mon historique sur ce mot"><h3>Mon historique sur ce mot</h3><p className="bk-sum">{sum}</p></section>;
  const { word, next } = wordAt(s, at), hidden = rows.length - FIRST;
  return (
    <section ref={box} className="bk-past" aria-label="Mon historique sur ce mot">
      <h3>Mon historique sur ce mot</h3>
      <p className="bk-sum">{sum}</p>
      <ul>
        {rows.slice(0, all ? undefined : FIRST)
          .map(({ t, alone, notes: all, redone }) => {
          const sure = all.filter(x => x.sure), notes = sure.length ? sure : redone ? [redone] : all, doubt = notes.length > 0 && !notes[0].sure;
          const names = [...new Set(notes.map(x => RULES[ruleFor(x.kind, word, next) ?? '']?.n ?? doubtName(x)).filter(Boolean))].join(', '), day = dayTime(t);
          return (
            <li key={t}>
              <div>
                <b className={doubt || (redone && !sure.length) ? 'text-gilt' : notes.length ? 'text-bad' : 'text-good'}>{notes.length ? names : 'Réussi'}</b><small>{day}{alone ? ', mot repris seul' : doubt ? ', à vérifier' : ''}</small>
                {notes.length ? <p>{remark(notes[0]).heard}</p> : null}
                {redone && <p className="text-muted">De mémoire, manqué {redone.tries} fois{redone.found ? ', puis réussi.' : '.'}</p>}
              </div>
              {clips.has(t) ? <button className="bk-hear" aria-label={`${playing === t ? 'Arrêter' : 'Me réécouter'}, ${day}`} onClick={() => toggle(t)}>{playing === t ? <Pause /> : <Play />}</button> : <small className="bk-mute">Sans son</small>}
            </li>
          );
        })}
      </ul>
      {hidden > 0 && <button className="zy-glass-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Moins' : hidden > 1 ? `Voir les ${hidden} plus anciennes` : 'Voir la plus ancienne'}<ChevronDown className="w-4 h-4" /></button>}
    </section>
  );
};
