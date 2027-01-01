/* La révision du jour : quels versets redire, d'après ses propres erreurs. Un verset su revient de moins en moins souvent, un verset manqué revient le lendemain. */
import type { CoachTake } from '../types/tajweed';
import { surahOf, versesOf } from './history';
import sizes from './sizes.json';
import { isMisread, Want, wanted } from './words/remarks';

/** Jours avant de revoir un verset, à chaque réussite de plus. */
const STEPS = [1, 2, 4, 8, 16, 30, 60];
const MISREAD = 0, UNSURE = 1, KNOWN = 3; // l'étape de départ : lecture manquée, tajwid manqué, récité sans faute
const WHOLE = 0.6;              // part du verset à entendre pour qu'il compte comme récité
const MOST = 6, WORDS = 90;     // ce qui tient en cinq minutes environ
const DAY = 864e5;
/** Le numéro du jour, dans le fuseau de l'appareil. */
export const dayOf = (t: number) => Math.round(new Date(t).setHours(12, 0, 0, 0) / DAY);
export const sizeOf = (s: number, v: number) => (sizes as number[][])[s - 1][v - 1];

/** due : le jour où le revoir. missed : les mots manqués la dernière fois. reading : c'est la lecture qui a manqué, pas seulement le tajwid. */
export interface Due { s: number; v: number; step: number; due: number; last: number; missed: number; reading: boolean }

/** Où en est chaque verset déjà récité en entier. */
export function planOf(takes: CoachTake[], want: Want): Map<string, Due> {
  const plan = new Map<string, Due>(), keep = wanted(want);
  for (const t of takes.filter(t => surahOf(t) && t.words).sort((a, b) => a.t - b.t)) {
    const s = surahOf(t)!, [from, to] = versesOf(t), w = t.words!, day = dayOf(t.t);
    const heard = new Map<number, Set<string>>(), wrong = new Map<number, Set<string>>(), read = new Set<number>();
    const put = (m: typeof heard, at: string) => { const v = Math.floor(Number(at)); m.set(v, (m.get(v) ?? new Set()).add(at)); return v; };
    Object.keys(w.ok).forEach(at => put(heard, at));
    for (const n of [...w.notes, ...(w.redone ?? [])]) {
      put(heard, n.at);
      if (n.sure && keep(n)) { const v = put(wrong, n.at); if (isMisread(n)) read.add(v); }
    }
    for (let v = from; v <= to; v++) {
      const size = sizeOf(s, v), key = `${s}:${v}`, was = plan.get(key), missed = wrong.get(v)?.size ?? 0, reading = read.has(v);
      // Une erreur compte même si le verset n'a pas été fini.
      if (!size || (!reading && (heard.get(v)?.size ?? 0) < size * WHOLE)) continue;
      const step = reading ? MISREAD
        : missed ? Math.min(was?.step ?? UNSURE, KNOWN)
        : !was ? KNOWN
        // Le redire aussitôt ne prouve pas qu'il est retenu : il ne monte que s'il était attendu.
        : day >= was.due ? Math.min(was.step + 1, STEPS.length - 1) : was.step;
      plan.set(key, { s, v, step, due: day + STEPS[step], last: t.t, missed, reading });
    }
  }
  return plan;
}

/** today : les versets du jour, le plus utile d'abord. more : ceux qui attendront demain. next : dans combien de jours vient le prochain, quand il n'y a rien aujourd'hui. early : les versets manqués qui reviennent demain, pour qui veut s'y remettre tout de suite. */
export interface Agenda { today: Due[]; more: number; next: number | null; early: Due[] }
export function agendaOf(takes: CoachTake[], want: Want, now = Date.now()): Agenda {
  const all = [...planOf(takes, want).values()], day = dayOf(now);
  const due = all.filter(d => d.due <= day).sort((a, b) => Number(b.reading) - Number(a.reading) || a.step - b.step || a.due - b.due || a.s - b.s || a.v - b.v);
  // Dans l'ordre du mushaf : deux versets qui se suivent se redisent à la suite.
  const pick = (from: Due[]) => { let words = 0; return from.filter((d, i) => i < MOST && ((words += sizeOf(d.s, d.v)) <= WORDS || i === 0)).sort((a, b) => a.s - b.s || a.v - b.v); };
  const today = pick(due);
  return { today, early: due.length ? [] : pick(all.filter(d => d.step === MISREAD && d.reading).sort((a, b) => b.last - a.last)), more: due.length - today.length, next: due.length || !all.length ? null : Math.min(...all.map(d => d.due)) - day };
}

export const inDays = (n: number) => (n <= 1 ? 'demain' : `dans ${n} jours`);
