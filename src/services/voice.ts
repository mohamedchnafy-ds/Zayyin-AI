/* La voix de l'utilisateur, sur les mots qu'il a manqués : de courts extraits, gardés sur l'appareil et jamais envoyés. */
import { SR } from '../coach/dsp';
import { loadPrefs } from './prefs';

/** word : "sourate:verset.mot". t : la date de la prise, la même que dans l'historique. */
export interface Clip { id: string; word: string; t: number; pcm: ArrayBuffer }
const NAME = 'zayyin-voix', STORE = 'extraits', CHANGED = 'zayyin-voix';
/** Un extrait dure 2 à 3 secondes, soit moins de 100 Ko : 1500 extraits tiennent dans 150 Mo. */
const MAX_CLIPS = 1500, LONGEST = 12, PAD = 0.4; // secondes : durée maximale d'un extrait, et marge avant et après le mot

let opening: Promise<IDBDatabase> | null = null;
const open = () => (opening ??= new Promise<IDBDatabase>((done, fail) => {
  const r = indexedDB.open(NAME, 1);
  r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: 'id' }); s.createIndex('word', 'word'); s.createIndex('t', 't'); };
  r.onsuccess = () => { const db = r.result; db.onversionchange = () => db.close(); db.onclose = () => { opening = null; }; done(db); };
  r.onerror = () => fail(r.error);
}).catch(e => { opening = null; throw e; }));

/** Une opération, finie seulement quand elle est écrite pour de bon. */
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((done, fail) => {
    const tx = db.transaction(STORE, mode), r = work(tx.objectStore(STORE));
    tx.oncomplete = () => done(r ? r.result : (undefined as T));
    tx.onabort = tx.onerror = () => fail(tx.error);
  });
}
const changed = () => window.dispatchEvent(new Event(CHANGED));
export const onVoice = (f: () => void) => { window.addEventListener(CHANGED, f); return () => window.removeEventListener(CHANGED, f); };

/** Enlève les n extraits les plus anciens. */
const dropOldest = (n: number) => run('readwrite', s => {
  s.index('t').openCursor().onsuccess = e => { const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result; if (c && n-- > 0) { c.delete(); c.continue(); } };
});

/** Garde un extrait de la prise pour chaque mot donné ; span : le moment du mot, en secondes. Sans place ou sans stockage, l'historique reste, sans le son. */
export async function keepVoice(sound: Float32Array, t: number, words: { word: string; span: [number, number] }[]) {
  if (!words.length || !loadPrefs().voice) return;
  const clips: Clip[] = words.map(({ word, span: [a, b] }) => {
    const from = Math.max(0, Math.floor((a - PAD) * SR)), cut = sound.subarray(from, Math.min(sound.length, Math.ceil((b + PAD) * SR), from + LONGEST * SR));
    return { id: `${t}|${word}`, word, t, pcm: Int16Array.from(cut, x => Math.max(-1, Math.min(1, x)) * 32767).buffer };
  });
  const put = () => run('readwrite', s => { clips.forEach(c => s.put(c)); });
  try {
    try { await put(); } catch { await dropOldest(clips.length + 100); await put(); } // plus de place : les plus anciens la laissent
    const n = await run('readonly', s => s.count());
    if (n > MAX_CLIPS) await dropOldest(n - MAX_CLIPS);
    changed();
  } catch { /* stockage indisponible, en navigation privée par exemple */ }
}

export const voiceOf = (word: string) => run<Clip[]>('readonly', s => s.index('word').getAll(word)).catch(() => [] as Clip[]);
export const clearVoice = async () => { await run('readwrite', s => { s.clear(); }); changed(); };
/** Combien d'extraits, et leur poids en octets. */
export async function voiceSize(): Promise<{ clips: number; bytes: number }> {
  let clips = 0, bytes = 0;
  await run('readonly', s => { s.openCursor().onsuccess = e => { const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result; if (c) { clips++; bytes += (c.value as Clip).pcm.byteLength; c.continue(); } }; }).catch(() => undefined);
  return { clips, bytes };
}

/** Un extrait en fichier WAV, que tout navigateur sait lire. */
export function wavOf(pcm: ArrayBuffer): Blob {
  const h = new DataView(new ArrayBuffer(44)), text = (at: number, s: string) => [...s].forEach((c, i) => h.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); h.setUint32(4, 36 + pcm.byteLength, true); text(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, SR, true); h.setUint32(28, SR * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); text(36, 'data'); h.setUint32(40, pcm.byteLength, true);
  return new Blob([h.buffer as ArrayBuffer, pcm], { type: 'audio/wav' });
}
