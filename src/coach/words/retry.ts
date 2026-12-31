/* Reprendre un seul mot : on le redit avec ses voisins, et le coach ne juge que l'erreur choisie. */
import type { Check, Kind, Reading } from './align';
import { isFault, isMisread } from './remarks';

export type Verdict = 'ok' | 'miss' | 'unclear';

/** Les mots à redire. Beaucoup de règles se jouent avec le mot suivant, et il faut un élan pour entendre le premier son. */
export function around(verseEnd: boolean[], word: number): [number, number] {
  const from = word > 0 && !verseEnd[word - 1] ? word - 1 : word;
  const to = word + 1 < verseEnd.length && !verseEnd[word] ? word + 1 : word;
  return [from, to];
}

/** Ce que vaut la reprise pour cette règle. word : place du mot dans les mots redits. Dans le doute, le coach ne tranche pas. */
export function judge(r: Reading, word: number, kind: Kind): { verdict: Verdict; check?: Check } {
  const here = r.checks.filter(c => c.word === word && c.kind === kind), bad = here.find(isFault);
  if (bad) return { verdict: 'miss', check: bad };
  if (isMisread({ kind })) {
    // Un mot bien lu ne laisse aucune trace : il suffit qu'il soit reconnu, sans autre écart.
    const other = r.checks.filter(c => c.word === word && isMisread(c)), wrong = other.find(isFault);
    return wrong ? { verdict: 'miss', check: wrong } : { verdict: r.heardWords.includes(word) && !other.length ? 'ok' : 'unclear' };
  }
  return { verdict: here.length > 0 && here.every(c => c.ok === true) ? 'ok' : 'unclear' };
}
