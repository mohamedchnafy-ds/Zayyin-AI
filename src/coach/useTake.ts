import { useCallback, useEffect, useRef, useState } from 'react';
import { analyse, pitch, Analysis, SR } from './dsp';
import { solo } from './player';
import { tapMic } from './tap';

export type TakeState = 'idle' | 'recording' | 'analysing' | 'done';
const MAX_RECORD_SEC = 300;
const MAX_IMPORT_SEC = 300;
export const LIVE_STEP = 0.05;
/** Sans le moindre son dans ces premières secondes, le micro est coupé : une pièce calme donne toujours un peu de bruit. */
const DEAD_AFTER = 4;

/** Ouvre le micro, avec le son le plus brut possible. */
async function openMic(): Promise<MediaStream> {
  try {
    // Les traitements « appel téléphonique » écrasent les nuances que l'on mesure.
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    if (e instanceof Error && ['OverconstrainedError', 'NotReadableError', 'AbortError'].includes(e.name)) return navigator.mediaDevices.getUserMedia({ audio: true });
    throw e;
  }
}

/** Dit quoi faire, et garde le nom de la panne : c'est lui qui permet de la retrouver. */
function micError(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  if (!navigator.mediaDevices || typeof MediaRecorder === 'undefined') return "Le micro n'est pas accessible ici. Ouvrez cette page dans Safari ou Chrome, pas depuis une autre application.";
  if (name === 'NotFoundError') return 'Aucun micro trouvé sur cet appareil.';
  if (name === 'NotAllowedError') return "Le micro est refusé. Ouvrez cette page dans Safari et autorisez le micro pour ce site, puis rechargez la page.";
  return `Le micro ne démarre pas (${name || 'panne inconnue'}). Fermez les autres applications qui l'utilisent, puis rechargez la page.`;
}

/** Un fichier son ramené à 16 kHz, une seule voie. */
export async function decodeSound(bytes: ArrayBuffer, longest = MAX_IMPORT_SEC): Promise<Float32Array> {
  const ac = new AudioContext();
  const decoded = await ac.decodeAudioData(bytes).finally(() => ac.close());
  if (decoded.duration > longest) throw new Error('long');
  const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * SR), SR);
  const src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

/** Une prise : micro ou fichier, analyse sur l'appareil, réécoute. Le son ne quitte jamais l'appareil. */
export function useTake(onResult: (r: Analysis) => void) {
  const [state, setState] = useState<TakeState>('idle');
  const [result, setResult] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const live = useRef<number[]>([]);
  /** Force du son en ce moment, de 0 à 1 : le signe que le micro capte. */
  const level = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const samples = useRef<Float32Array | null>(null);
  const session = useRef<{ stop: (keep: boolean) => void } | null>(null);
  const job = useRef(0);
  /** Appelé au début d'une prise au micro ; rend la fonction qui recevra le son à 16 kHz au fil de la voix. */
  const listener = useRef<(() => (x: Float32Array) => void) | null>(null);
  /** Le contexte ouvert par le geste qui a lancé la prise : lui seul peut faire un son pendant qu'elle dure. */
  const context = useRef<AudioContext | null>(null);
  const until = useRef(Infinity);
  const cb = useRef(onResult);
  cb.current = onResult;

  const clearAudio = () => {
    const a = audio.current;
    if (a) { a.pause(); URL.revokeObjectURL(a.src); }
    audio.current = null;
    setIsPlaying(false);
  };

  const reset = useCallback(() => {
    job.current++;
    session.current?.stop(false);
    clearAudio();
    live.current = [];
    samples.current = null;
    setResult(null); setError(null); setSeconds(0); setState('idle');
  }, []);

  useEffect(() => () => { job.current++; session.current?.stop(false); clearAudio(); }, []);

  const load = async (blob: Blob) => {
    const id = ++job.current;
    setState('analysing'); setError(null);
    try {
      const sound = await decodeSound(await blob.arrayBuffer());
      const r = analyse(sound);
      if (id !== job.current) return;
      clearAudio();
      const a = solo(new Audio(URL.createObjectURL(blob)));
      a.onplay = () => setIsPlaying(true);
      a.onpause = a.onended = () => setIsPlaying(false);
      a.ontimeupdate = () => { if (a.currentTime >= until.current) { until.current = Infinity; a.pause(); } };
      audio.current = a;
      if (r.voicedSec < 0.4 || !r.phrases.length) {
        setError("Je n'entends pas assez de voix. Rapprochez le téléphone et recommencez."); setState('idle'); return;
      }
      samples.current = sound;
      setResult(r); setState('done'); cb.current(r);
    } catch (e) {
      if (id !== job.current) return;
      setState('idle');
      setError(e instanceof Error && e.message === 'long'
        ? 'Choisissez un enregistrement de moins de 5 minutes.'
        : 'Ce son ne peut pas être lu ici. Essayez un fichier m4a, mp3 ou wav.');
    }
  };

  const start = async () => {
    reset();
    const id = job.current;
    // Créé dans le geste de l'utilisateur, sinon Safari le laisse en pause.
    const ac = new AudioContext();
    void ac.resume();
    let stream: MediaStream;
    try { stream = await openMic(); } catch (e) {
      void ac.close();
      if (id === job.current) setError(micError(e));
      return;
    }
    if (id !== job.current) { stream.getTracks().forEach(t => t.stop()); void ac.close(); return; }
    // Safari met le son en pause pendant la demande d'autorisation, ou quand un appel ou une autre application le prend.
    const wake = () => { if (ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => undefined); };
    wake(); ac.onstatechange = wake;

    const an = ac.createAnalyser(), chunks: Blob[] = [];
    an.fftSize = 4096;
    let rec: MediaRecorder;
    try {
      const mic = ac.createMediaStreamSource(stream);
      mic.connect(an);
      rec = new MediaRecorder(stream);
      rec.start();
      if (listener.current) void tapMic(ac, mic, listener.current());
    } catch (e) {
      stream.getTracks().forEach(t => t.stop()); void ac.close();
      setError(micError(e));
      return;
    }
    context.current = ac;
    let keep = true, raf = 0, next = 0, mute = 0;
    const t0 = performance.now(), raw = new Float32Array(4096), y = new Float32Array(700), q = ac.sampleRate / 8000;

    rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      void ac.close();
      if (keep) void load(new Blob(chunks, { type: rec.mimeType || 'audio/mp4' }));
    };
    session.current = {
      stop: k => {
        keep = k; session.current = null; cancelAnimationFrame(raf);
        if (rec.state !== 'inactive') rec.stop();
      },
    };
    setState('recording');

    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      if (t > MAX_RECORD_SEC) { session.current?.stop(true); return; }
      if (t >= next) {
        next = t - next > 0.5 ? t : next + LIVE_STEP;
        an.getFloatTimeDomainData(raw);
        // Muet depuis le début, alors que l'écoute tourne. Une pause en cours de récitation ne compte pas.
        if (raw.some(v => v !== 0)) mute = NaN; else if (ac.state === 'running') mute += LIVE_STEP;
        if (mute > DEAD_AFTER) {
          session.current?.stop(false); live.current = []; setState('idle');
          setError("Le micro ne transmet aucun son. Fermez les autres applications qui l'utilisent, puis rechargez la page.");
          return;
        }
        let e = 0;
        for (let i = 0; i < y.length; i++) {
          const j = Math.floor(i * q); let z = 0, c = 0;
          for (let k = j; k < j + q && k < raw.length; k++) { z += raw[k]; c++; }
          y[i] = c ? z / c : 0; e += y[i] * y[i];
        }
        const [f, clear] = pitch(y, 0);
        level.current = Math.max(0, Math.min(1, 1 + Math.log10(e / y.length + 1e-9) / 5)); // de -50 à 0 dB
        live.current.push(e / y.length > 1e-5 && clear > 0.75 ? 12 * Math.log2(f / 110) : NaN);
        setSeconds(t);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  };

  /** to : s'arrête là, pour réécouter un seul mot. */
  const play = (from?: number, rate = 1, to = Infinity) => {
    const a = audio.current;
    if (!a) return;
    if (from === undefined && !a.paused) { a.pause(); return; }
    if (from !== undefined) a.currentTime = from; else if (a.ended) a.currentTime = 0;
    a.playbackRate = rate; until.current = to;
    a.play().catch(() => setError('La lecture a été refusée. Touchez encore Écouter.'));
  };

  return {
    state, result, error, seconds, isPlaying, live, level, audio, samples, listener, context, start, reset, play,
    stop: () => session.current?.stop(true),
    importFile: (f: File) => { reset(); void load(f); },
  };
}
export type Take = ReturnType<typeof useTake>;
