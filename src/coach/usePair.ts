import { useCallback, useEffect, useRef, useState } from 'react';
import { Clip, playVerses } from './player';

/** Fait entendre plusieurs sons l'un après l'autre, avec un seul lecteur : Safari refuserait d'en ouvrir un second hors d'un geste. */
export function usePair() {
  const halt = useRef<() => void>(undefined), time = useRef(0), [on, setOn] = useState<{ id: string; at: number } | null>(null), [failed, setFailed] = useState(false);
  const stop = useCallback(() => halt.current?.(), []);
  useEffect(() => () => halt.current?.(), []);
  /** id : le bouton touché, pour l'allumer ; at : le rang du son que l'on entend. */
  const play = useCallback((id: string, clips: Clip[]) => {
    halt.current?.(); setFailed(false);
    halt.current = playVerses(i => clips[i], 0, clips.length - 1, i => { time.current = i === null ? NaN : clips[i].from ?? 0; setOn(i === null ? null : { id, at: i }); }, () => setFailed(true), t => { time.current = t; });
  }, []);
  return { on, failed, time, play, stop };
}
export type Pair = ReturnType<typeof usePair>;
