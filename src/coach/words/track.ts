/* Le mot en cours, au plus près de la voix : une écoute courte et fréquente, à part de celle qui juge.
   Elle ne dit que où l'on en est, jamais ce qui est juste ou faux. */
import { Heard, read, Said, WordForms } from './align';
import type { Passage } from './find';
import { decode, join, LEAD, Model, part, RATE, SILENCE } from './hear';
import { MelStream } from './mel';

/** at : le mot en cours, ou -1. a : l'instant où il a commencé, end : jusqu'où le son a été écouté, en secondes de la prise.
    eta : les instants où les mots suivants du verset devraient commencer, au rythme de cette voix. */
export interface Tracking { at: number; a: number; end: number; eta: number[]; /** Les mots finis et reconnus. */ said?: number[] }
export const NOWHERE: Tracking = { at: -1, a: 0, end: 0, eta: [] };

export interface TrackOptions { window: number; keep: number; context: number; edge: number; minNew: number; hits: number; tail: number; front: number; lead: number }
/** Réglés sur 112 récitations de huit récitateurs, vérifiés sur 112 autres. */
/** window, keep, context : au-delà de window secondes écoutées, on fige ce qui a plus de keep et on garde context avant la coupe. edge : le tout dernier son est souvent faux.
    hits : sons reconnus pour dire un mot entamé. front, lead : silence ajouté avant et après, comme dans les sons que le modèle a appris. */
export const TRACK: TrackOptions = { window: 1.6, keep: 0.8, context: 0.8, edge: 0.1, minNew: 0.12, hits: 2, tail: 12, front: LEAD, lead: 0.2 };

const SPAN = 100, AHEAD = 60; // mots : ce que l'on compare à ce qui vient d'être entendu
const LONG_VERSE = 40;       // secondes : au-delà, on ne remonte plus jusqu'au début du verset
const PACE_WORDS = 10, MIN_PACE = 3, ETA = 3;
const SETTLED = 3;           // mots reconnus pour savoir où l'on est, quand la voix est prise en route

export class Tracker {
  private mel: MelStream;
  private buf = new Float32Array(RATE * 30);
  private size = 0;
  private heardTo = 0;
  private from = 0;           // début de la fenêtre écoutée
  private cut = 0;            // tout ce qui précède est figé dans past
  private past: Heard = SILENCE;
  private w0 = 0;             // premier mot comparé : ce qui a été dit avant est oublié
  private last = -1;
  private loose = false;      // on ne sait plus où il en est : il peut reprendre à n'importe quel mot
  private words: Promise<WordForms[]>;
  private o: TrackOptions;

  /** origin : secondes de la prise déjà passées quand ce suivi commence ; tous les instants rendus comptent depuis le début de la prise. */
  constructor(private passage: Passage, load: (p: Passage) => Promise<WordForms[]>, private model: Model, o: Partial<TrackOptions> = {}, private origin = 0) {
    this.o = { ...TRACK, ...o };
    this.mel = new MelStream(model.front);
    this.words = load(passage);
    this.words.catch(() => undefined);
    this.loose = origin > 1; // la voix est prise en route
  }

  push(x: Float32Array) {
    if (this.size + x.length > this.buf.length) {
      const next = new Float32Array(Math.max(this.buf.length * 2, this.size + x.length)); next.set(this.buf.subarray(0, this.size)); this.buf = next;
    }
    this.buf.set(x, this.size); this.size += x.length;
  }

  get waiting() { return this.size / RATE - this.heardTo >= this.o.minNew; }

  /** L'écoute qui juge sait où il en est, et nous non : on repart de là. */
  resync(word: number) {
    const { verseEnd } = this.passage;
    let w = Math.max(0, Math.min(word, verseEnd.length - 1)); while (w > 0 && !verseEnd[w - 1]) w--;
    this.w0 = w; this.last = -1; this.loose = true;
    const t = this.heardTo - 6, n = this.past.times.findIndex(x => x >= t);
    this.past = n < 0 ? SILENCE : part(this.past, n);
  }

  async step(): Promise<Tracking> {
    const { window, keep, context, edge, front, lead } = this.o, end = this.size / RATE;
    // En retard (modèle encore en chargement), on ne rattrape pas : seul compte le mot dit maintenant.
    if (end - this.from > window + context + 1) { this.from = end - window - context; this.cut = Math.max(this.cut, this.from + context / 2); }
    this.heardTo = end;
    const a = Math.round(this.from * 100), ready = this.mel.grow(this.buf.subarray(0, this.size));
    const n = Math.floor((Math.min(ready, Math.round(end * 100)) - a) / 2) * 2;
    if (n <= 0) return { ...NOWHERE, end: end + this.origin };
    const all = await decode(this.mel.window(a, a + n, front * 100, lead * 100), a / 100 + LEAD - front, n / 100 + front + lead, this.model.run);
    let first = all.times.findIndex(t => t > this.cut), last = all.times.length;
    if (first < 0) first = last;
    while (last > first && all.times[last - 1] > end - edge) last--;
    const fresh = part(all, first, last), heard = join(this.past, fresh);
    if (end - this.from > window) this.freeze(fresh, end, keep, context);
    const now = this.place(await this.words, heard, end), o = this.origin;
    return { at: now.at, said: now.said, a: now.a + o, end: end + o, eta: now.eta.map(t => t + o) };
  }

  /** Coupe dans le plus grand creux entre deux sons différents, jamais au milieu d'un son tenu. */
  private freeze(h: Heard, end: number, keep: number, context: number) {
    let at = -1, gap = 0;
    for (let i = 1; i < h.times.length && h.times[i] < end - keep / 2; i++) {
      if (h.times[i] < end - keep - 1 || h.text[i] === h.text[i - 1]) continue;
      const g = h.times[i] - h.times[i - 1]; if (g > gap) { gap = g; at = i; }
    }
    if (at > 0) { this.cut = (h.times[at - 1] + h.times[at]) / 2; this.past = join(this.past, part(h, 0, at)); }
    else if (!h.times.some(t => t < end - keep)) this.cut = Math.max(this.cut, end - keep); // long silence
    else { const n = h.times.filter(t => t < end - keep).length; this.past = join(this.past, part(h, 0, n)); this.cut = end - keep; }
    this.from = Math.max(this.from, this.cut - context);
  }

  private place(words: WordForms[], heard: Heard, end: number): Tracking {
    if (heard.text.length < 3) return { ...NOWHERE, end };
    const { verseEnd } = this.passage, w0 = this.w0, to = Math.min(words.length, Math.max(w0 + SPAN, this.last + AHEAD));
    const r = read(words.slice(w0, to), verseEnd.slice(w0, to), heard, NaN, { open: true, free: this.loose }), said = r.said.map(s => ({ ...s, word: s.word + w0 }));
    // Un mot à peine entamé ne compte qu'après quelques sons reconnus : un seul peut être un hasard.
    const reach = r.reach, begun = said[said.length - 1];
    if (begun && said.length > 1 && reach && reach.word + w0 === begun.word && reach.hit < Math.min(this.o.hits, reach.core)) said.pop();
    const now = said[said.length - 1];
    if (!now) return { ...NOWHERE, end };
    const at = now.word, a = now.a;
    // Pris en route, quelques sons peuvent convenir à plusieurs endroits : on attend d'avoir reconnu quelques mots.
    if (said.length > SETTLED) this.loose = false; else if (this.loose) return { ...NOWHERE, end };
    this.last = at;
    this.forget(said, end);
    return { at, a, end, eta: this.eta(words, said, at, a), said: said.map(s => s.word).filter(w => w !== at) };
  }

  /** On ne garde que les dernières secondes, depuis le début d'un verset quand il n'est pas trop loin. */
  private forget(said: Said[], end: number) {
    const { verseEnd } = this.passage, old = said.filter(s => s.a <= end - this.o.tail && s.word >= this.w0);
    if (!old.length) return;
    const starts = old.filter(s => s.word === 0 || verseEnd[s.word - 1]);
    const s = starts.length ? starts[starts.length - 1] : end - (this.past.times[0] ?? end) > LONG_VERSE ? old[old.length - 1] : null;
    if (!s || s.word === this.w0) return;
    const n = this.past.times.findIndex(t => t >= s.a - 0.01);
    if (n < 0) return;
    this.w0 = s.word; this.past = part(this.past, n);
  }

  /** Quand les mots suivants du verset devraient commencer, d'après la durée des derniers mots dits. */
  private eta(words: WordForms[], said: Said[], at: number, a: number): number[] {
    const { verseEnd } = this.passage, size = (w: number) => words[w][3]![0].length, rates: number[] = [];
    for (let i = said.length - 2; i >= 0 && rates.length < PACE_WORDS; i--) {
      const s = said[i];
      if (said[i + 1].word === s.word + 1 && !verseEnd[s.word] && s.b > s.a) rates.push((s.b - s.a) / size(s.word));
    }
    if (rates.length < MIN_PACE) return [];
    rates.sort((x, y) => x - y);
    const pace = rates[rates.length >> 1], out: number[] = [];
    for (let w = at, t = a; out.length < ETA && w + 1 < words.length && !verseEnd[w]; w++) { t += size(w) * pace; out.push(t); }
    return out;
  }
}
