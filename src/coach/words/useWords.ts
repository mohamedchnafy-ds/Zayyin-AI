import { useCallback, useEffect, useRef, useState } from 'react';
import type { Reading } from './align';
import type { Passage } from './find';
import type { LiveReading } from './live';
import type { Choice, Done, Job, LiveJob, Reply } from './worker';

export type WordsState =
  | { step: 'idle' }
  | { step: 'load' | 'listen'; progress: number }
  | Done
  | { step: 'error'; network: boolean };

/** Ce que l'écoute en direct sait : le modèle se prépare, ou les mots déjà entendus. */
export type LiveState = { step: 'load' | 'listen'; progress: number } | { step: 'live'; reading: LiveReading } | null;

/** Lance l'écoute mot à mot. Le modèle n'est téléchargé qu'à la première demande. */
export function useWords(precise: boolean) {
  const [state, setState] = useState<WordsState>({ step: 'idle' });
  const [live, setLive] = useState<LiveState>(null);
  const worker = useRef<Worker | null>(null), job = useRef(0), liveJob = useRef(0), ids = useRef(0);
  const choice = useRef(precise);
  choice.current = precise;
  const asked = useRef(new Map<number, { done: (r: Reading) => void; fail: (e: Error) => void }>());

  const failAll = () => { asked.current.forEach(a => a.fail(new Error('worker'))); asked.current.clear(); };
  // Changer de modèle, c'est repartir d'un worker neuf ; une écoute en cours s'arrête.
  useEffect(() => () => {
    worker.current?.terminate(); worker.current = null; failAll(); liveJob.current = 0; setLive(null);
    setState(s => (s.step === 'load' || s.step === 'listen' ? { step: 'idle' } : s));
  }, [precise]);

  const reset = useCallback(() => { job.current = ++ids.current; setState({ step: 'idle' }); }, []);
  const ready = () => {
    if (!worker.current) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }: MessageEvent<Reply>) => {
        const one = asked.current.get(data.id);
        if (one) {
          if (data.step === 'done') one.done(data.reading); else if (data.step === 'error') one.fail(new Error('listen')); else return;
          asked.current.delete(data.id);
        } else if (data.id === liveJob.current) setLive(data.step === 'done' || data.step === 'error' ? null : data);
        else if (data.id === job.current && data.step !== 'live') setState(data);
      };
      w.onerror = () => { w.terminate(); worker.current = null; failAll(); setLive(null); setState({ step: 'error', network: true }); };
      w.postMessage({ precise: choice.current } satisfies Choice);
      worker.current = w;
    }
    return worker.current;
  };
  const listen = useCallback((j: Omit<Job, 'id'>) => {
    const id = job.current = ++ids.current;
    setState({ step: 'load', progress: 0 });
    ready().postMessage({ ...j, id } satisfies Job);
  }, []);
  /** Une écoute à part, sans toucher au résultat affiché. */
  const ask = useCallback((j: Omit<Job, 'id'>) => new Promise<Reading>((done, fail) => {
    const id = ++ids.current;
    asked.current.set(id, { done, fail });
    ready().postMessage({ ...j, id } satisfies Job);
  }), []);
  /** Ouvre l'écoute en direct ; rend la fonction à qui donner le son. */
  const open = useCallback((passage: Passage) => {
    const id = liveJob.current = ++ids.current, w = ready();
    setLive({ step: 'load', progress: 0 });
    w.postMessage({ live: id, open: passage } satisfies LiveJob);
    return (sound: Float32Array) => { if (liveJob.current === id) w.postMessage({ live: id, sound } satisfies LiveJob, [sound.buffer]); };
  }, []);
  const close = useCallback(() => {
    if (liveJob.current) worker.current?.postMessage({ live: liveJob.current, close: true } satisfies LiveJob);
    liveJob.current = 0; setLive(null);
  }, []);
  return { state, listen, ask, reset, live, open, close };
}
