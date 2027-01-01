import { useEffect, useMemo, useRef, useState } from 'react';
import { useReciter } from './reciters';
import type { Take } from './useTake';
import { useTake } from './useTake';
import { Ask, duoOf, hearTry, modelOf, SheikhVerse, sheikhVerse, Try, tryTake } from './verse';
import type { Want } from './words/remarks';
import type { CoachTake } from '../types/tajweed';

export type Model = { step: 'load' } | { step: 'ready'; verse: SheikhVerse } | { step: 'failed'; network: boolean };
/** Le verset du cheikh, écouté dès qu'on en a besoin. on : faux tant que l'écran n'en veut pas. */
export function useSheikhVerse(s: number, v: number, ask: Ask, on = true) {
  const chosen = useReciter(), sheikh = modelOf(chosen, s), [model, setModel] = useState<Model>({ step: 'load' }), [attempt, retry] = useState(0), latest = useRef(ask);
  latest.current = ask;
  useEffect(() => {
    if (!on) return;
    let alive = true;
    setModel({ step: 'load' });
    sheikhVerse(sheikh, s, v, j => latest.current(j)).then(verse => { if (alive) setModel({ step: 'ready', verse }); }, (e: Error) => { if (alive) setModel({ step: 'failed', network: e.message !== 'mots' }); });
    return () => { alive = false; };
  }, [sheikh, s, v, on, attempt]);
  return { sheikh, instead: sheikh !== chosen ? chosen : null, model, retry: () => retry(n => n + 1) };
}

/** Une prise d'un seul verset, écoutée aussitôt. */
export function useVerseTry(s: number, v: number, ask: Ask, save: (t: CoachTake) => void, want: Want): { take: Take; heard: Try | null; state: 'idle' | 'recording' | 'wait' | 'done' | 'other' | 'failed'; start: () => void; reset: () => void } {
  const [heard, setHeard] = useState<Try | null>(null), [bad, setBad] = useState<'other' | 'failed' | null>(null), turn = useRef(0);
  useEffect(() => () => { turn.current++; }, []);
  const take = useTake(async r => {
    const mine = ++turn.current, samples = take.samples.current, audio = take.audio.current;
    if (!samples || !audio) return;
    try {
      const t = await hearTry(s, v, samples, r, audio.src, ask);
      if (mine !== turn.current) return;
      if (!t) { setBad('other'); return; }
      setHeard(t); save(tryTake(s, v, t, r, want));
    } catch { if (mine === turn.current) setBad('failed'); }
  });
  const reset = () => { turn.current++; setHeard(null); setBad(null); take.reset(); };
  return {
    take, heard, reset, start: () => { turn.current++; setHeard(null); setBad(null); void take.start(); },
    state: take.state === 'recording' ? 'recording' : take.state === 'analysing' ? 'wait' : bad ?? (heard ? 'done' : take.state === 'done' ? 'wait' : 'idle'),
  };
}
export const useCompared = (model: Model, mine: Try | null) => useMemo(() => (model.step === 'ready' && mine ? duoOf(model.verse, mine) : null), [model, mine]);
