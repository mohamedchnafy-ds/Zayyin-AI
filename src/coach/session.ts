/* La séance du jour : quel verset travailler. */
import type { CoachTake } from '../types/tajweed';
import { surahOf, track, versesOf } from './history';
import { Want, wanted } from './words/remarks';
import { info, verses as textOf } from './text';

export interface Goal { s: number; v: number; /** Mots encore ratés dans ce verset. */ todo: number }
/** Assez long pour porter une mélodie, assez court pour se redire plusieurs fois en cinq minutes. */
const SHORT = 3, LONG = 14;

/** La dernière sourate récitée, ou la Fatiha. */
export const surahForToday = (takes: CoachTake[]) => {
  const last = takes.filter(surahOf).sort((a, b) => a.t - b.t).pop();
  return last ? surahOf(last)! : 1;
};
/** Les versets à proposer, le plus utile d'abord : là où il reste le plus d'erreurs, puis ceux déjà récités, puis la suite. Le texte de la sourate doit être chargé. */
export function goals(takes: CoachTake[], s: number, want: Want): Goal[] {
  const mine = takes.filter(t => surahOf(t) === s), todo = new Map<number, number>();
  track(mine, s, takes.filter(t => t.kind === 'mot')).filter(x => wanted(want)(x) && !x.fixed && x.alone !== 'ok').forEach(x => { const v = Math.floor(Number(x.at)); todo.set(v, (todo.get(v) ?? 0) + 1); });
  const seen = new Set(mine.flatMap(t => { const [a, b] = versesOf(t); return Array.from({ length: b - a + 1 }, (_, i) => a + i); }));
  const all = Array.from({ length: info(s).count }, (_, i) => i + 1), size = (v: number) => textOf(s)[v - 1][1].split(' ').length;
  const fit = all.filter(v => size(v) >= SHORT && size(v) <= LONG), from = fit.length ? fit : [...all].sort((a, b) => Math.abs(size(a) - 8) - Math.abs(size(b) - 8)).slice(0, 5);
  return from.map(v => ({ s, v, todo: todo.get(v) ?? 0 })).sort((a, b) => b.todo - a.todo || Number(seen.has(b.v)) - Number(seen.has(a.v)) || a.v - b.v);
}
