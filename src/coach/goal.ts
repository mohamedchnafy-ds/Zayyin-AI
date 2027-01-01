/* Ce qu'il y a à tenir sur le mot en cours, et où en est la voix. Le texte dit la durée d'avance ; HoldEar mesure le son tenu. */
import type { HoldEar } from './hold';
import type { Held } from './text';

/** ahead : le mot d'après, à préparer. open : c'est maintenant. done : tenu, avec sa durée. */
export interface Goal extends Held { word: number; k: number }
export interface Aim { goal: Goal; beats: number; state: 'ahead' | 'open' | 'done' }

/** Temps à partir duquel un son tenu compte ; au-delà de SWELL, un son court en cache un long ; un long son lâché avant HALF n'était pas lui. */
const SHOW = 1.3, SWELL = 2.2, HALF = 0.45;
const AFTER = 1.3, STAY = 1.1; // secondes : le mot quitté peut encore être tenu ; la durée finale reste lisible

export class HoldGoals {
  private at = -1; private left = 0; private gone = new Set<string>();
  private held: Goal | null = null; private top = 0; private seen: HoldEar['past'][number] | undefined;
  private last: { aim: Aim; until: number } | null = null;

  /** word : le mot éclairé, ou -1. holds : ce qui se tient dans un mot. now : l'heure, en secondes. */
  step(word: number, holds: (word: number) => Held[], ear: Pick<HoldEar, 'now' | 'past'>, beat: number, now: number): Aim | null {
    // Un mot repris en arrière se tient de nouveau.
    if (word >= 0 && word !== this.at) { if (word < this.at) this.gone.clear(); this.left = now; this.at = word; }
    const list = (w: number): Goal[] => (w < 0 ? [] : holds(w).map((h, k) => ({ ...h, word: w, k })).filter(g => !this.gone.has(`${w}.${g.k}`)));
    const due = this.at < 0 ? [] : [...(now - this.left < AFTER || this.held?.word === this.at - 1 ? list(this.at - 1) : []), ...list(this.at)];

    const done = ear.past[ear.past.length - 1], fresh = done !== this.seen;
    this.seen = done;
    if (fresh && done) this.end(done.s / beat, now);
    const n = ear.now / beat;
    if (n >= SHOW) {
      this.held ??= due[0] ?? null;
      const h = this.held, longer = h && n > h.hi + SWELL && due.slice(due.findIndex(g => same(g, h)) + 1).find(g => g.lo > h.hi);
      if (h && longer) { this.gone.add(`${h.word}.${h.k}`); this.held = longer; }
      this.top = n;
      if (this.held) { this.last = null; return { goal: this.held, beats: n, state: 'open' }; }
    }
    if (this.last && now < this.last.until) return this.last.aim;
    this.last = null;
    const next = due[0];
    if (next) return { goal: next, beats: n > 0.5 ? n : 0, state: 'open' };
    const soon = this.at < 0 ? undefined : list(this.at + 1)[0];
    return soon ? { goal: soon, beats: 0, state: 'ahead' } : null;
  }

  private end(beats: number, now: number) {
    const h = this.held;
    this.held = null;
    if (!h || this.top < SHOW) { this.top = 0; return; }
    this.top = 0;
    // Une voyelle ordinaire un peu tenue, avant le madd : le but reste à atteindre.
    if (h.lo >= 4 && beats < h.lo * HALF) return;
    this.gone.add(`${h.word}.${h.k}`);
    this.last = { aim: { goal: h, beats, state: 'done' }, until: now + STAY };
  }
}
const same = (a: Goal, b: Goal) => a.word === b.word && a.k === b.k;
