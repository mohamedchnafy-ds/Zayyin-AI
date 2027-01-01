/* Le sens des mots et des versets, et les versets qui se ressemblent : chargés à la demande, puis gardés. */
import { useEffect, useState } from 'react';
import { loadText, toWords, verses, Word } from './text';
import similarUrl from './similar.json?url&no-inline';

/** Par verset : sa traduction, puis le sens de chaque mot ; null : traduit avec le mot d'avant. */
export type Sense = [string, (string | null)[]][];
/** Un morceau du Coran : sourate, verset, rang du premier mot, nombre de mots, et rang de ceux qui lui sont propres. */
export type Piece = [number, number, number, number, number[]];
export type Pair = [Piece, Piece];

const files = import.meta.glob<string>('./sense/*.json', { query: '?url&no-inline', import: 'default', eager: true });
const kept = new Map<string, unknown>(), pending = new Map<string, Promise<unknown>>();
function load<T>(url: string): Promise<T> {
  let p = pending.get(url);
  if (!p) {
    p = fetch(url).then(async r => { if (!r.ok) throw new Error('sens'); const x = await r.json(); kept.set(url, x); return x; });
    p.catch(() => pending.delete(url));
    pending.set(url, p);
  }
  return p as Promise<T>;
}
/** undefined : pas encore là. null : n'a pas pu se charger. */
function useFile<T>(url: string): T | null | undefined {
  const [, refresh] = useState(0), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (kept.has(url)) return;
    let alive = true;
    load(url).then(() => { if (alive) refresh(n => n + 1); }, () => { if (alive) setFailed(url); });
    return () => { alive = false; };
  }, [url]);
  return kept.has(url) ? kept.get(url) as T : failed === url ? null : undefined;
}
export const useSense = (s: number) => useFile<Sense>(files[`./sense/${s}.json`]);
/** Le sens d'un mot ; celui d'avant quand les deux sont traduits ensemble. */
export const senseAt = (all: Sense, n: number, i: number) => all[n - 1][1][i] ?? all[n - 1][1][i - 1] ?? '';

export const useSimilar = (s: number, v: number): Pair[] => useFile<Record<string, Pair[]>>(similarUrl)?.[`${s}:${v}`] ?? NONE;
const NONE: Pair[] = [];

export interface PieceWord { s: number; n: number; i: number; word: Word; own: boolean }
/** Les mots d'un morceau, dont la sourate est chargée ; il peut déborder sur le verset suivant. */
export function pieceWords([s, v, from, count, own]: Piece): PieceWord[] {
  const out: PieceWord[] = [];
  for (let n = v, i = from; out.length < count && n <= verses(s).length; n++, i = 0)
    for (const word of toWords(verses(s)[n - 1]).slice(i)) { if (out.length < count) out.push({ s, n, i, word, own: own.includes(out.length) }); i++; }
  return out;
}
export const loadPair = ([a, b]: Pair) => Promise.all([loadText(a[0]), loadText(b[0])]);

export const bare = (t: string) => t.replace(/[ٱأإآ]/g, 'ا').replace(/[ىۦ]/g, 'ي').replace(/ة/g, 'ت').replace(/[^\u0621-\u064a]/g, '').replace(/(.)\1+/g, '$1');
/** Part des lettres communes, dans l'ordre. */
export function alike(a: string, b: string): number {
  let row = Array(b.length + 1).fill(0) as number[];
  for (const c of a) row = row.reduce<number[]>((r, _, j) => { if (j) r.push(b[j - 1] === c ? row[j - 1] + 1 : Math.max(row[j], r[j - 1])); return r; }, [0]);
  return (2 * row[b.length]) / Math.max(1, a.length + b.length);
}
/** Ce qu'on a entendu est-il le mot de l'autre verset ? Le mot entendu est écrit comme il se prononce : on ne compare que les lettres. */
export function slidInto([mine, other]: Pair, n: number, i: number, got: string): boolean {
  const at = pieceWords(mine), k = at.findIndex(w => w.n === n && w.i === i), said = bare(got), text = (w: PieceWord) => bare(w.word.parts.map(p => p.t).join(''));
  if (k < 0 || !at[k].own || said.length < 2) return false;
  const his = pieceWords(other), best = Math.max(0, ...his.map((w, j) => (w.own ? Math.max(alike(said, text(w)), j + 1 < his.length ? alike(said, text(w) + text(his[j + 1])) : 0) : 0)));
  return best >= 0.7 && best > alike(said, text(at[k])) + 0.1;
}
/** Les rapprochements qui concernent ce mot : d'abord ceux qu'il distingue. */
export const pairsAt = (pairs: Pair[], n: number, i: number) => {
  const rank = ([mine]: Pair) => { const w = pieceWords(mine).find(x => x.n === n && x.i === i); return !w ? 0 : w.own ? 2 : 1; };
  return pairs.filter(rank).sort((a, b) => rank(b) - rank(a));
};
