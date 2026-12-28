/* Écoute mot à mot, hors du fil de l'interface. Le son ne quitte jamais l'appareil. */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { read, Reading, WordForms } from './align';
import { hear, Run } from './hear';
import { LiveEar, LiveReading } from './live';
import { refsUrl } from './refsUrl';

export interface Passage { surah: number; first: number; verseEnd: boolean[] }
/** unit : le madd naturel déjà mesuré, quand on reprend un mot seul. */
export interface Job extends Passage { id: number; unit?: number; samples: Float32Array; phrases: { a: number; b: number }[] }
/** Pendant la récitation : on ouvre l'écoute, on envoie le son au fil de la voix, on ferme. */
export type LiveJob = { live: number } & ({ open: Passage } | { sound: Float32Array } | { close: true });
export type Reply = { id: number } & (
  | { step: 'load' | 'listen'; progress: number }
  | { step: 'done'; reading: Reading }
  | { step: 'live'; reading: LiveReading }
  | { step: 'error'; network: boolean });

const MODEL = `${import.meta.env.BASE_URL}models/tajweed-v2-int8-tafkhim.onnx`, MODEL_BYTES = 23182361;
const send = (r: Reply) => postMessage(r);
ort.env.wasm.numThreads = 1; // plusieurs fils demandent des en-têtes que GitHub Pages n'envoie pas
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };

let ready: Promise<ort.InferenceSession> | null = null;

async function load(onProgress: (p: number) => void) {
  const res = await fetch(MODEL);
  if (!res.ok || !res.body) throw new Error('model');
  const bytes = new Uint8Array(MODEL_BYTES), reader = res.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > MODEL_BYTES) throw new Error('model');
    bytes.set(value, at); at += value.length; onProgress(at / MODEL_BYTES);
  }
  if (at !== MODEL_BYTES) throw new Error('model');
  return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
}

const run = (s: ort.InferenceSession): Run => async (mel, frames) => {
  const out = await s.run({ mel: new ort.Tensor('float32', mel, [1, 80, frames]), riwaya: new ort.Tensor('int64', BigInt64Array.from([0n]), [1]) });
  const l = out.logprobs, r = { data: Float32Array.from(l.data as Float32Array), steps: l.dims[1], size: l.dims[2], weight: Float32Array.from(out.tafkhim.data as Float32Array) };
  l.dispose(); out.tafkhim.dispose();
  return r;
};

/** La dernière sourate demandée reste en mémoire. */
let refs: { surah: number; words: Promise<WordForms[]> } | null = null;
async function wordsOf({ surah, first, verseEnd }: Passage) {
  if (refs?.surah !== surah) refs = { surah, words: fetch(new URL(refsUrl(surah), self.location.href)).then(r => { if (!r.ok) throw new Error('refs'); return r.json(); }) };
  const mine = refs;
  try { return (await mine.words).slice(first, first + verseEnd.length); } catch (e) { if (refs === mine) refs = null; throw e; }
}

/** Un seul téléchargement ; son avancée va à la dernière demande. */
let asking = 0;
function prepare(id: number) { asking = id; return ready ??= load(progress => send({ id: asking, step: 'load', progress })); }

async function handle({ id, samples, phrases, unit, ...passage }: Job) {
  let loaded = false;
  try {
    const words = await wordsOf(passage), session = await prepare(id); loaded = true;
    send({ id, step: 'listen', progress: 0 });
    const heard = await hear(samples, phrases, run(session), progress => send({ id, step: 'listen', progress }));
    send({ id, step: 'done', reading: read(words, passage.verseEnd, heard, unit) });
  } catch {
    if (!loaded && !(await ready?.then(() => true, () => false))) ready = null;
    send({ id, step: 'error', network: !loaded });
  }
}

// Une demande à la fois : le modèle ne traite qu'un son à la fois.
let queue = Promise.resolve();

let live: { id: number; ear: LiveEar } | null = null, following = false;

/** Suit la voix tant que l'écoute est ouverte, en laissant passer les messages entre deux écoutes. */
async function follow() {
  try {
    while (live) {
      const { id, ear } = live;
      if (!ear.waiting) break;
      const reading = await ear.step();
      if (live?.id === id) send({ id, step: 'live', reading });
      await new Promise(r => setTimeout(r));
    }
  } catch { live = null; } finally { following = false; }
}

function onLive(m: LiveJob) {
  if ('open' in m) {
    const id = m.live;
    const session = prepare(id), words = wordsOf(m.open);
    live = { id, ear: new LiveEar(words, m.open.verseEnd, async (mel, frames) => run(await session)(mel, frames)) };
    // Sans modèle, la prise continue ; l'écoute complète dira ce qui a manqué.
    session.catch(() => { ready = null; });
    Promise.all([session, words]).catch(() => { if (live?.id === id) live = null; send({ id, step: 'error', network: true }); });
  } else if (live?.id === m.live) {
    if ('close' in m) { live = null; return; }
    live.ear.push(m.sound);
    if (!following && live.ear.waiting) { following = true; queue = queue.then(follow); }
  }
}

self.onmessage = (e: MessageEvent<Job | LiveJob>) => {
  const m = e.data;
  if ('live' in m) onLive(m); else queue = queue.then(() => handle(m));
};
