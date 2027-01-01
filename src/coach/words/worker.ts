/* Écoute mot à mot, hors du fil de l'interface. Le son ne quitte jamais l'appareil. */
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { read, Reading, WordForms } from './align';
import { Finder, Passage, Place } from './find';
import { hear, Model } from './hear';
import { LiveEar, LiveReading, REDO } from './live';
import { Tracker, Tracking } from './track';
import { NEMO, WHISPER } from './mel';
import { refsUrl } from './refsUrl';
import searchUrl from './search.txt?url&no-inline';

/** unit : le madd naturel déjà mesuré, quand on reprend un mot seul. anywhere : chercher dans tout le Coran si ce n'est pas ce passage. */
export interface Job extends Passage { id: number; unit?: number; anywhere?: boolean; samples: Float32Array; phrases: { a: number; b: number }[]; /** Récité de mémoire, avec des reprises de plus loin. */ recall?: boolean }
/** Premier message : le modèle à charger. Pour en changer, on relance un worker neuf : un téléphone ne tient pas deux modèles en mémoire. */
export interface Choice { precise: boolean }
/** Charger le modèle d'avance, sans rien écouter. */
export interface Warm { warm: number; /** Le modèle seul, sans l'index du Coran. */ bare?: boolean }
/** Pendant la récitation : on ouvre l'écoute, on envoie le son au fil de la voix, on ferme. */
export type LiveJob = { live: number } & ({ open: Passage; recall: boolean } | { sound: Float32Array } | { resume: number } | { close: true });
/** Le mot en cours seulement, dans un worker à part : il ne doit jamais attendre l'écoute qui juge. resync : il s'est perdu, repartir de ce mot. */
export type TrackJob = { track: number } & ({ open: Passage; origin: number } | { sound: Float32Array } | { resync: number } | { close: true });
/** place : la récitation a été retrouvée ailleurs que dans le passage demandé. twin : un autre endroit du Coran dit la même chose. */
export interface Done { step: 'done'; reading: Reading; place?: Place; twin?: boolean }
export type Reply = { id: number } & (
  | { step: 'load' | 'listen'; progress: number }
  | Done
  | { step: 'live'; reading: LiveReading }
  | { step: 'track'; tracking: Tracking }
  | { step: 'ready' }
  | { step: 'error'; network: boolean });

/** Un modèle peut être coupé en morceaux : Cloudflare refuse les fichiers de plus de 25 Mio. */
interface Source { files: string[]; bytes: number }
const LIGHT: Source = { files: ['tajweed-v2-int8-tafkhim.onnx'], bytes: 23182361 };
const PRECISE: Source = { files: [0, 1, 2, 3, 4].map(i => `muaalem-leger-int8.${i}.onnx`), bytes: 117078764 };
const send = (r: Reply) => postMessage(r);
ort.env.wasm.numThreads = 1; // plusieurs fils demandent des en-têtes que GitHub Pages n'envoie pas
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };

let precise = false, ready: Promise<Model> | null = null;

async function load({ files, bytes: total }: Source, onProgress: (p: number) => void) {
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const file of files) {
    const res = await fetch(`${import.meta.env.BASE_URL}models/${file}`);
    if (!res.ok || !res.body) throw new Error('model');
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (at + value.length > total) throw new Error('model');
      bytes.set(value, at); at += value.length; onProgress(at / total);
    }
  }
  if (at !== total) throw new Error('model');
  return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
}

const modelOf = (s: ort.InferenceSession): Model => ({
  front: precise ? NEMO : WHISPER,
  run: async (mel, frames) => {
    const out = await s.run(precise ? { mel: new ort.Tensor('float32', mel, [1, frames, 80]) }
      : { mel: new ort.Tensor('float32', mel, [1, 80, frames]), riwaya: new ort.Tensor('int64', BigInt64Array.from([0n]), [1]) });
    const l = out.logprobs, r = { data: Float32Array.from(l.data as Float32Array), steps: l.dims[1], size: l.dims[2], weight: out.tafkhim ? Float32Array.from(out.tafkhim.data as Float32Array) : null };
    l.dispose(); out.tafkhim?.dispose();
    return r;
  },
});

/** La dernière sourate demandée reste en mémoire. */
let refs: { surah: number; words: Promise<WordForms[]> } | null = null;
async function wordsOf({ surah, first, verseEnd }: Passage) {
  if (refs?.surah !== surah) refs = { surah, words: fetch(new URL(refsUrl(surah), self.location.href)).then(r => { if (!r.ok) throw new Error('refs'); return r.json(); }) };
  const mine = refs;
  try { return (await mine.words).slice(first, first + verseEnd.length); } catch (e) { if (refs === mine) refs = null; throw e; }
}

/** Les consonnes de tout le Coran. Sans elles, on suit le passage choisi, comme si de rien n'était. */
let finder: Finder | null = null, finding: Promise<Finder | null> | null = null;
const getFinder = () => finding ??= fetch(new URL(searchUrl, self.location.href)).then(async r => {
  if (!r.ok) throw new Error('search');
  return finder = new Finder(await r.text());
}).catch(() => finding = null);

/** Un seul téléchargement ; son avancée va à la dernière demande, et à celle qui charge d'avance. */
let asking = 0, warming = 0;
function prepare(id: number) {
  asking = id;
  return ready ??= load(precise ? PRECISE : LIGHT, progress => { for (const to of new Set([asking, warming])) if (to) send({ id: to, step: 'load', progress }); }).then(modelOf);
}

/** Sans réseau, rien n'est perdu : la prochaine demande réessaie. */
async function warm(id: number, bare = false) {
  warming = id;
  if (!bare) void getFinder();
  const mine = ready ?? prepare(id);
  try { await mine; send({ id, step: 'ready' }); } catch { if (ready === mine) ready = null; send({ id, step: 'error', network: true }); }
}

async function handle({ id, samples, phrases, unit, anywhere, recall, ...passage }: Job) {
  const going = recall ? { back: REDO } : {};
  let loaded = false;
  try {
    const words = await wordsOf(passage), model = await prepare(id); loaded = true;
    send({ id, step: 'listen', progress: 0 });
    const heard = await hear(samples, phrases, model, progress => send({ id, step: 'listen', progress }));
    const { place, sure } = (anywhere && (await getFinder())?.find(heard.text, passage, true)) || { place: undefined, sure: true };
    if (place) {
      const reading = read(await wordsOf(place), place.verseEnd, heard, NaN, going);
      if (reading.recognised) { send({ id, step: 'done', reading, place, twin: !sure }); return; }
    }
    send({ id, step: 'done', reading: read(words, passage.verseEnd, heard, unit, going) });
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
    const model = prepare(id), words = wordsOf(m.open);
    void getFinder();
    live = { id, ear: new LiveEar(m.open, wordsOf, { front: precise ? NEMO : WHISPER, run: async (mel, frames) => (await model).run(mel, frames) }, () => finder, m.recall) };
    // Sans modèle, la prise continue ; l'écoute complète dira ce qui a manqué.
    model.catch(() => { ready = null; });
    Promise.all([model, words]).catch(() => { if (live?.id === id) live = null; send({ id, step: 'error', network: true }); });
  } else if (live?.id === m.live) {
    if ('close' in m) { live = null; return; }
    if ('resume' in m) { live.ear.resume(m.resume); return; }
    live.ear.push(m.sound);
    if (!following && live.ear.waiting) { following = true; queue = queue.then(follow); }
  }
}

let track: { id: number; ear: Tracker } | null = null, chasing = false;

async function chase() {
  try {
    while (track) {
      const { id, ear } = track;
      if (!ear.waiting) break;
      const tracking = await ear.step();
      if (track?.id === id) send({ id, step: 'track', tracking });
      await new Promise(r => setTimeout(r));
    }
  } catch { track = null; } finally { chasing = false; }
}

function onTrack(m: TrackJob) {
  if ('open' in m) {
    const id = m.track, model = prepare(id);
    track = { id, ear: new Tracker(m.open, wordsOf, { front: precise ? NEMO : WHISPER, run: async (mel, frames) => (await model).run(mel, frames) }, {}, m.origin) };
    // Sans lui, l'écoute qui juge suit le mot, avec son retard.
    model.catch(() => { ready = null; });
    Promise.all([model, wordsOf(m.open)]).catch(() => { if (track?.id === id) track = null; });
  } else if (track?.id === m.track) {
    if ('close' in m) { track = null; return; }
    if ('resync' in m) { track.ear.resync(m.resync); return; }
    track.ear.push(m.sound);
    if (!chasing && track.ear.waiting) { chasing = true; queue = queue.then(chase); }
  }
}

self.onmessage = (e: MessageEvent<Choice | Warm | Job | LiveJob | TrackJob>) => {
  const m = e.data;
  if ('precise' in m) precise = m.precise; else if ('warm' in m) void warm(m.warm, m.bare); else if ('live' in m) onLive(m); else if ('track' in m) onTrack(m); else queue = queue.then(() => handle(m));
};
