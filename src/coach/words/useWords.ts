import { useCallback, useEffect, useRef, useState } from 'react';
import type { Reading } from './align';
import type { Passage } from './find';
import { Lead } from './lead';
import type { LiveReading } from './live';
import type { Choice, Done, Job, LiveJob, Reply, TrackJob, Warm } from './worker';

export type WordsState =
  | { step: 'idle' }
  | { step: 'load' | 'listen'; progress: number }
  | Done
  | { step: 'error'; network: boolean };

/** Ce que l'écoute en direct sait : le modèle se prépare, ou les mots déjà entendus. */
export type LiveState = { step: 'load' | 'listen'; progress: number } | { step: 'live'; reading: LiveReading } | null;

/** Le modèle chargé d'avance : sa part déjà reçue, prêt, ou resté en route. */
export type WarmState = number | 'ready' | 'failed' | null;

/** Le service worker garde le modèle pour les fois suivantes : au tout premier passage, on l'attend un peu avant de télécharger. */
const kept = () => {
  const sw = navigator.serviceWorker;
  if (!import.meta.env.PROD || !sw || sw.controller) return Promise.resolve();
  return new Promise<void>(go => { sw.addEventListener('controllerchange', () => go(), { once: true }); setTimeout(go, 15000); });
};

/** Le mot à éclairer en ce moment, ou -1 : regardé plusieurs fois par mot, il ne redessine l'écran que lorsqu'il change. */
export function useLeadWord(lead: React.RefObject<Lead | null>, on: boolean) {
  const [word, setWord] = useState(-1);
  useEffect(() => {
    if (!on) { setWord(-1); return; }
    const t = setInterval(() => { const l = lead.current; setWord(l ? l.word(l.clock(performance.now())) : -1); }, 40);
    return () => clearInterval(t);
  }, [on, lead]);
  return word;
}

/** Lance l'écoute mot à mot. early : charger le modèle dès l'ouverture, sans attendre la première prise. */
export function useWords(precise: boolean, early: boolean) {
  const [state, setState] = useState<WordsState>({ step: 'idle' });
  const [live, setLive] = useState<LiveState>(null);
  const worker = useRef<Worker | null>(null), job = useRef(0), liveJob = useRef(0), ids = useRef(0);
  const ahead = early && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData; // l'économie de données reste respectée
  const [warm, setWarm] = useState<WarmState>(ahead ? 0 : null), warmJob = useRef(0);
  const choice = useRef(precise);
  choice.current = precise;
  const asked = useRef(new Map<number, { done: (r: Reading) => void; fail: (e: Error) => void }>());
  // Le mot en cours a son propre worker, avec le modèle léger : il ne doit jamais attendre l'écoute qui juge.
  const tracker = useRef<Worker | null>(null), trackJob = useRef(0), tracked = useRef(''), lead = useRef<Lead | null>(null);
  // Le modèle léger ne doit pas être téléchargé deux fois : le suivi attend que l'écoute qui juge l'ait reçu.
  const have = useRef(false), awaited = useRef<Passage | null>(null);
  const saving = !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const quick = !(precise && saving); // avec Muaalem, le modèle léger est un téléchargement de plus
  const chaser = () => {
    if (!tracker.current) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }: MessageEvent<Reply>) => { if (data.id === trackJob.current && data.step === 'track') lead.current?.heard(data.tracking); };
      // Sans lui, l'écoute qui juge suit le mot, avec son retard.
      w.onerror = () => { w.terminate(); if (tracker.current === w) tracker.current = null; };
      w.postMessage({ precise: false } satisfies Choice);
      tracker.current = w;
    }
    return tracker.current;
  };
  const place = (p: Passage) => `${p.surah}:${p.first}:${p.verseEnd.length}`;
  const here = useRef<Passage | null>(null);
  const chase = (p: Passage, resume?: number) => {
    here.current = p;
    if (!quick) { tracked.current = place(p); return; }
    const id = trackJob.current = ++ids.current;
    tracked.current = place(p); lead.current?.moved();
    chaser().postMessage({ track: id, open: p, origin: lead.current?.seconds ?? 0 } satisfies TrackJob);
    if (resume !== undefined) chaser().postMessage({ track: id, resync: resume } satisfies TrackJob);
  };
  useEffect(() => () => { tracker.current?.terminate(); tracker.current = null; }, []);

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
        } else if (data.id === warmJob.current) {
          setWarm(data.step === 'load' ? data.progress : data.step === 'ready' ? 'ready' : 'failed');
          // Le modèle est sur l'appareil : le suivi du mot le charge à son tour, sans rien télécharger de plus.
          if (data.step === 'ready' && !choice.current) { have.current = true; chaser().postMessage({ warm: ++ids.current, bare: true } satisfies Warm); }
        } else if (data.id === liveJob.current) {
          if (data.step === 'live') {
            const r = data.reading;
            have.current = true;
            if (r.place ? place(r.place) !== tracked.current : !trackJob.current && awaited.current) chase(r.place ?? awaited.current!);
            lead.current?.judged(r.at, r.end ?? 0, !!r.lost);
          }
          setLive(data.step === 'load' || data.step === 'listen' || data.step === 'live' ? data : null);
        } else if (data.id === job.current && data.step !== 'live' && data.step !== 'ready' && data.step !== 'track') setState(data);
      };
      w.onerror = () => { w.terminate(); worker.current = null; failAll(); setLive(null); setWarm(w => (w === null ? w : 'failed')); setState(s => (s.step === 'load' || s.step === 'listen' ? { step: 'error', network: true } : s)); };
      w.postMessage({ precise: choice.current } satisfies Choice);
      worker.current = w;
    }
    return worker.current;
  };
  // Après l'effet qui arrête l'ancien worker : le nouveau modèle se charge aussitôt choisi.
  useEffect(() => {
    if (!ahead) return;
    setWarm(0);
    let on = true;
    const go = () => { if (!on) return; const id = warmJob.current = ++ids.current; setWarm(0); ready().postMessage({ warm: id } satisfies Warm); };
    void kept().then(go);
    // Le réseau revient : on reprend. Si le modèle est déjà là, il répond aussitôt qu'il est prêt.
    window.addEventListener('online', go);
    return () => { on = false; window.removeEventListener('online', go); warmJob.current = 0; setWarm(null); };
  }, [precise, ahead]);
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
  const open = useCallback((passage: Passage, recall = false) => {
    const id = liveJob.current = ++ids.current, w = ready();
    setLive({ step: 'load', progress: 0 });
    w.postMessage({ live: id, open: passage, recall } satisfies LiveJob);
    const l = lead.current = new Lead(word => tracker.current?.postMessage({ track: trackJob.current, resync: word } satisfies TrackJob));
    awaited.current = here.current = passage; tracked.current = '';
    if (have.current || choice.current) chase(passage);
    return (sound: Float32Array) => {
      if (liveJob.current !== id) return;
      l.push(sound, performance.now());
      if (trackJob.current) { const copy = sound.slice(); tracker.current?.postMessage({ track: trackJob.current, sound: copy } satisfies TrackJob, [copy.buffer]); }
      w.postMessage({ live: id, sound } satisfies LiveJob, [sound.buffer]);
    };
  }, []);
  /** Une erreur a arrêté la récitation : les deux écoutes attendent ce mot. */
  const resume = useCallback((word: number) => {
    if (!liveJob.current) return;
    worker.current?.postMessage({ live: liveJob.current, resume: word } satisfies LiveJob);
    if (trackJob.current && here.current) chase(here.current, word);
  }, []);
  const close = useCallback(() => {
    if (liveJob.current) worker.current?.postMessage({ live: liveJob.current, close: true } satisfies LiveJob);
    if (trackJob.current) tracker.current?.postMessage({ track: trackJob.current, close: true } satisfies TrackJob);
    liveJob.current = 0; trackJob.current = 0; lead.current = null; setLive(null);
  }, []);
  return { warm, state, listen, ask, reset, live, open, close, lead, resume };
}
