/* Réciter de mémoire en s'arrêtant sur ses erreurs : le mot manqué est attendu, l'aide vient peu à peu, et l'on n'est jamais bloqué. */
import type { Check } from './align';
import type { LiveReading } from './live';
import { isMisread } from './remarks';

/** L'aide sur un mot caché : rien, sa première lettre, son début, le mot entier. */
export type Help = 0 | 1 | 2 | 3;
export const more = (h: number) => Math.min(3, h + 1) as Help;
/** Le mot que l'on reprend. tries : combien de fois il a été manqué. */
export interface Hold { word: number; tries: number; help: Help; fault: Check }
/** found : le mot repris vient d'être réussi ; let : on continue sans lui. */
export type Turn = { step: 'miss'; hold: Hold } | { step: 'found'; word: number } | { step: 'let'; word: number } | null;

export class Recall {
  hold: Hold | null = null;
  /** Les mots repris pendant cette prise, et combien de fois. */
  readonly redone = new Map<number, number>();
  /** L'erreur qui a arrêté la récitation sur chacun, la première fois. */
  readonly first = new Map<number, Check>();
  /** Ceux qui n'ont pas encore été réussis. */
  readonly left = new Set<number>();
  private round = 0;
  private passed = -1; // on ne revient pas sur ce qui précède
  private end = 0;     // jusqu'où l'on a écouté
  private since = 0;   // ce qui a été dit avant, pendant qu'on attendait un mot passé depuis, n'est pas jugé

  /** after : essais manqués avant la première lettre. resume : prévenir l'écoute du mot attendu. */
  constructor(private after: number, private resume: (word: number) => void) {}

  private miss(word: number, fault: Check): Turn {
    const was = this.hold?.word === word ? this.hold : null, tries = (was?.tries ?? 0) + 1;
    if (!this.first.has(word)) this.first.set(word, fault);
    // Le mot entier est déjà écrit, et l'app ne l'entend toujours pas : elle peut se tromper, on n'insiste pas.
    if (was?.help === 3) { this.redone.set(word, tries); return this.release('let'); }
    const help = Math.max(was?.help ?? 0, tries < this.after ? 0 : Math.min(3, tries - this.after + 1)) as Help;
    this.hold = { word, tries, help, fault };
    this.left.add(word);
    this.redone.set(word, tries);
    this.round++;
    this.resume(word);
    return { step: 'miss', hold: this.hold };
  }

  private release(step: 'found' | 'let'): Turn {
    const { word } = this.hold!;
    if (step === 'found') this.left.delete(word);
    this.hold = null; this.passed = word; if (step === 'let') this.since = this.end;
    return { step, word };
  }

  hear(r: LiveReading): Turn {
    if ((r.round ?? 0) !== this.round || r.lost) return null; // entendu avant la reprise
    this.end = r.end ?? this.end;
    const h = this.hold;
    if (h) return r.again === 'ok' ? this.release('found') : r.again === 'miss' ? this.miss(h.word, r.faults.find(c => c.word === h.word) ?? h.fault) : null;
    const wrong = r.faults.filter(c => isMisread(c) && c.word > this.passed && c.t >= this.since).sort((a, b) => a.word - b.word)[0];
    return wrong ? this.miss(wrong.word, wrong) : null;
  }

  /** Un indice de plus, à sa demande : ce n'est pas un essai manqué. */
  hint() { if (this.hold) this.hold = { ...this.hold, help: more(this.hold.help) }; return this.hold; }
  skip(): Turn { return this.hold && this.release('let'); }
}
