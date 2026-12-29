/* Ce que l'accueil montre : tout vient des récitations déjà gardées sur l'appareil. */
import type { CoachTake } from '../types/tajweed';
import { dayTime, surahOf, track, versesOf } from './history';
import { DRILLS, Drill, RULES } from './rules';
import { info } from './text';
import { KIND_RULES } from './words/remarks';

export interface Resume { surah: number; from: number; to: number; when: string; todo: number; recited: number; count: number; state: 'review' | 'doing' | 'done' }
export interface Summary { streak: number; fixed: number; tracked: number; breath: number | null; resume: Resume | null; drill: Drill; drillWhy: string | null }

const DAY = 864e5, dayOf = (t: number) => Math.round(new Date(t).setHours(12, 0, 0, 0) / DAY);

/** Jours de suite avec au moins une prise. Aujourd'hui peut encore manquer sans rompre la série. */
export function streak(takes: CoachTake[], now = Date.now()): number {
  const days = new Set(takes.map(t => dayOf(t.t))), today = dayOf(now);
  let d = days.has(today) ? today : today - 1, n = 0;
  while (days.has(d)) { n++; d--; }
  return n;
}

export function summarise(takes: CoachTake[]): Summary {
  const passages = takes.filter(surahOf).sort((a, b) => a.t - b.t), retries = takes.filter(t => t.kind === 'mot');
  const errors = [...new Set(passages.map(t => surahOf(t)!))].flatMap(n => track(passages, n, retries).map(x => ({ ...x, n })));
  const todo = errors.filter(x => !x.fixed), breaths = passages.flatMap(t => (t.breath ? [t.breath] : []));

  const last = passages[passages.length - 1];
  let resume: Resume | null = null;
  if (last) {
    const surah = surahOf(last)!, [from, to] = versesOf(last), count = info(surah).count, seen = new Set<number>();
    passages.filter(t => surahOf(t) === surah).forEach(t => { const [a, b] = versesOf(t); for (let v = a; v <= b; v++) seen.add(v); });
    const left = todo.filter(x => x.n === surah).length;
    resume = { surah, from, to, when: dayTime(last.t).split(' à ')[0], todo: left, recited: Math.min(count, seen.size), count, state: left ? 'review' : seen.size >= count ? 'done' : 'doing' };
  }

  // L'exercice conseillé : celui de la règle qui manque le plus souvent.
  const tally = new Map<string, number>();
  todo.forEach(x => { const d = KIND_RULES[x.kind]?.map(r => RULES[r].d).find(Boolean); if (d) tally.set(d, (tally.get(d) ?? 0) + 1); });
  const [id, times] = [...tally].sort((a, b) => b[1] - a[1])[0] ?? ['lazim', 0];
  return {
    streak: streak(takes), fixed: errors.length - todo.length, tracked: errors.length, breath: breaths.length ? Math.max(...breaths) : null,
    resume, drill: DRILLS.find(d => d.id === id) ?? DRILLS[0], drillWhy: times ? `${times} mot${times > 1 ? 's' : ''} à reprendre` : null,
  };
}
