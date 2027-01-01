/* Un verset dit par le cheikh, ou par l'élève : le son, puis la place de chaque mot. */
import { analyse, Analysis } from './dsp';
import { takeWords } from './history';
import { compare, Duo, Sung, sung } from './melody';
import type { Clip } from './player';
import { RECITERS } from './reciters';
import { Word, toWords, verses as textOf } from './text';
import { decodeSound } from './useTake';
import type { Reading } from './words/align';
import type { Job } from './words/worker';
import { isFault, Want, wanted } from './words/remarks';
import type { CoachTake } from '../types/tajweed';

export type Ask = (j: Omit<Job, 'id'>) => Promise<Reading>;
export type Reciter = typeof RECITERS[number];

export const wordsOf = (s: number, v: number): Word[] => toWords(textOf(s)[v - 1]);
const size = (v: { 1: string }) => v[1].split(' ').length;
/** Le verset, tel que l'écoute le demande. */
function passage(s: number, v: number) {
  const all = textOf(s), n = size(all[v - 1]);
  return { surah: s, first: all.slice(0, v - 1).reduce((t, x) => t + size(x), 0), verseEnd: Array.from({ length: n }, (_, i) => i === n - 1) };
}

/** Un fichier par sourate serait trop lourd à analyser pour un seul verset : dans ce cas, c'est Al-Husary qui sert de modèle. */
export const modelOf = (r: Reciter, s: number): Reciter => ((r.clip(s, 1) as Clip).to ? RECITERS[0] : r);

export interface SheikhVerse { clip: Clip; sung: Sung }
/** Les derniers versets du cheikh déjà écoutés ; une panne ne reste pas. */
const known = new Map<string, Promise<SheikhVerse>>(), KEEP = 24;
export function sheikhVerse(r: Reciter, s: number, v: number, ask: Ask): Promise<SheikhVerse> {
  const key = `${r.id}:${s}:${v}`, had = known.get(key);
  if (had) return had;
  const clip = r.clip(s, v), work = (async () => {
    const res = await fetch(clip.src);
    if (!res.ok) throw new Error('son');
    const samples = await decodeSound(await res.arrayBuffer()), a = analyse(samples), p = passage(s, v);
    const reading = await ask({ samples, phrases: a.phrases, ...p });
    if (!reading.recognised) throw new Error('mots');
    return { clip, sung: sung(a, reading.said, 0, p.verseEnd.length) };
  })();
  known.set(key, work);
  if (known.size > KEEP) known.delete(known.keys().next().value!);
  work.catch(() => { if (known.get(key) === work) known.delete(key); });
  return work;
}

/** Un essai de l'élève sur un verset. src : le son à réécouter ; errors : les fautes affirmées. */
export interface Try { sung: Sung; src: string; reading: Reading | null }
/** Écoute une prise d'un seul verset ; null si ce n'est pas lui que l'on entend. */
export async function hearTry(s: number, v: number, samples: Float32Array, r: Analysis, src: string, ask: Ask): Promise<Try | null> {
  const p = passage(s, v), reading = await ask({ samples, phrases: r.phrases, ...p });
  return reading.recognised ? { sung: sung(r, reading.said, 0, p.verseEnd.length), src, reading } : null;
}
export const faultsOf = (t: Try, want: Want) => (t.reading?.checks ?? []).filter(c => wanted(want)(c) && isFault(c)).sort((a, b) => a.t - b.t);
/** Ce que l'historique garde de cet essai : comme une récitation de ce seul verset. */
export const tryTake = (s: number, v: number, t: Try, r: Analysis, want: Want): CoachTake => ({
  t: Date.now(), kind: 'passage', passage: `${s}:${v}-${v}`, breath: Math.max(...r.phrases.map(p => p.dur)), range: r.range,
  words: takeWords(t.reading!, wordsOf(s, v).map((_, i) => `${v}.${i}`), want),
});
export const duoOf = (his: SheikhVerse, mine: Try): Duo | null => compare(his.sung, mine.sung);
