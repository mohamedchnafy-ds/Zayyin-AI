/* Écoute pendant la récitation : on réécoute sans cesse les dernières secondes, et on ne juge que les mots déjà dépassés.
   Le résultat complet, après « Terminer », reste la référence. */
import { Check, Heard, NOT_CORE, read, Said, WordForms } from './align';
import type { Finder, Passage, Place } from './find';
import { decode, join, LEAD, legible, Model, part, RATE, SILENCE } from './hear';
import { MelStream } from './mel';
import { isFault, isMisread } from './remarks';

/** at : le mot en cours, ou -1 ; faults : les erreurs affirmées jusqu'ici.
    lost : ce n'est pas le passage choisi, et on ne sait pas encore où c'est. place : retrouvé ailleurs, les rangs des mots sont ceux de ce passage. */
export interface LiveReading { at: number; /** Jusqu'où le son a été écouté, en secondes. */ end?: number; heardWords: number[]; faults: Check[]; /** Les derniers sons à tenir, reconnus et déjà dépassés. */ held?: Check[]; lost?: boolean; place?: Place; /** Les derniers sons entendus, tels quels, coupés là où les mots commencent. */ spoken?: Spoken[]; /** Combien de fois on a repris ; ce qui a été entendu avant la dernière reprise ne compte plus. */ round?: number; /** Le mot attendu vient d'être redit : juste, ou non. */ again?: 'ok' | 'miss' }
/** word : le mot de la page auquel ces sons répondent, ou -1. */
export interface Spoken { word: number; text: string }
export const NOTHING: LiveReading = { at: -1, heardWords: [], faults: [] };

// Secondes : au-delà de window, on fige ce qui a plus de keep et on garde context avant la coupe. De mémoire, l'élève attend d'être arrêté : on écoute moins long, donc plus souvent.
export const PACE = { full: { window: 6, keep: 3, context: 2 }, recall: { window: 4.5, keep: 3, context: 2 } };
const EDGE = 0.25;    // au bord du son, le dernier signe est souvent faux
const PAUSE = 0.9;    // sans nouveau son depuis ce temps, le son tenu peut être compté
// Tenir un long madd n'apporte aucun nouveau son : pour dire un mot fini, il faut que la voix se soit vraiment tue.
const FRAME = 800, QUIET = 0.1, SILENT = 0.6; // échantillons ; part du niveau habituel de la voix ; secondes
const LAST_WORDS = 8, LAST_SOUNDS = 60; // ce qui tient à l'écran, avec de la marge
// De mémoire, on peut partir sur une autre suite : des consonnes qui ne répondent à aucun mot du passage.
const STRAY = 11, STRAY_QUIET = 5, STRAY_AGAIN = 3; // en parlant, une fois la voix tue, et au mot que l'on reprend
export const REDO = 12;             // mots : qui cherche la suite reprend de plus loin
const CHIME = 0.45;                 // secondes : le son qui prévient d'une erreur entre aussi dans le micro
const BEFORE = 25, AFTER = 70;      // mots comparés autour de celui que l'on reprend
const RUN_ON = 1.2, DEAF = 6;       // après le son, il finit sa phrase sur son élan : secondes qui ne comptent pas, et mots au-delà desquels il n'a rien entendu
const MIN_NEW = 0.45, MIN_COVER = 4; // il faut quelques sons reconnus avant de se prononcer

/** Ce qui a été entendu, et non ce qui était attendu : l'alignement ne sert qu'à placer les blancs. */
export function spoken(h: Heard, said: Said[]): Spoken[] {
  const out: { word: number; text: string }[] = [{ word: -1, text: '' }];
  for (let i = Math.max(0, h.text.length - LAST_SOUNDS * (said.length ? 3 : 1)), k = 0; i < h.text.length; i++) {
    const before = k;
    while (k < said.length && h.times[i] >= said[k].a) k++;
    if (k > before) out.push({ word: said[k - 1].word, text: '' });
    out[out.length - 1].text += h.text[i];
  }
  return out.map(x => ({ word: x.word, text: legible(x.text) })).filter(x => x.text).slice(-LAST_WORDS);
}

export class LiveEar {
  private mel: MelStream;
  private buf = new Float32Array(RATE * 30);
  private size = 0;
  private heardTo = 0;
  private from = 0;           // début de la fenêtre écoutée
  private cut = 0;            // tout ce qui précède est figé dans past
  private past: Heard = SILENCE;
  private before = new Set<string>();
  private bounced = new Set<string>(); // rebonds entendus au moins une fois
  private levels: number[] = [];

  private words: Promise<WordForms[]>;
  private place?: Place;
  private settled = false;    // on sait où il récite : on ne cherche plus
  private round = 0;
  private again = -1;         // le mot que l'on reprend, ou -1
  private reached = 0;
  private strayed = -1;
  private cut0 = 0;           // le moment de la dernière reprise

  /** finder : absent tant que l'index du Coran n'est pas chargé ; on suit alors le passage choisi. */
  constructor(private passage: Passage, private load: (p: Passage) => Promise<WordForms[]>, private model: Model, private finder: () => Finder | null, /** Réciter de mémoire : dire aussi quand la suite n'est pas la bonne. */ private recall = false) {
    this.mel = new MelStream(model.front);
    this.words = load(passage);
    this.words.catch(() => undefined);
  }

  push(x: Float32Array) {
    if (this.size + x.length > this.buf.length) {
      const next = new Float32Array(Math.max(this.buf.length * 2, this.size + x.length)); next.set(this.buf.subarray(0, this.size)); this.buf = next;
    }
    this.buf.set(x, this.size); this.size += x.length;
  }

  /** Une erreur l'arrête : on oublie ce qui a été dit, et on attend ce mot. */
  resume(word: number) {
    this.round++; this.again = word; this.settled = true;
    this.past = SILENCE; this.before.clear(); this.bounced.clear();
    this.cut = this.cut0 = this.size / RATE + CHIME; this.from = this.heardTo = this.size / RATE;
  }

  private get pace() { return this.recall ? PACE.recall : PACE.full; }
  get waiting() { return this.size / RATE - this.heardTo >= MIN_NEW; }

  async step(): Promise<LiveReading> {
    // En retard (modèle encore en chargement), on rattrape fenêtre par fenêtre.
    const round = this.round, { window, context } = this.pace, end = Math.min(this.size / RATE, this.from + window + context);
    this.heardTo = end;
    const a = Math.round(this.from * 100), ready = this.mel.grow(this.buf.subarray(0, this.size));
    const n = Math.floor((Math.min(ready, Math.round(end * 100)) - a) / 2) * 2;
    const all = await decode(this.mel.window(a, a + n, LEAD * 100), a / 100, n / 100 + 2 * LEAD, this.model.run);
    if (round !== this.round) return { ...NOTHING, end, round }; // repris pendant le calcul
    let first = all.times.findIndex(t => t > this.cut), last = all.times.length;
    if (first < 0) first = last;
    while (last > first && all.times[last - 1] > end - EDGE) last--;
    const fresh = part(all, first, last);
    const heard = join(this.past, fresh);
    if (end - this.from > window) this.freeze(fresh, end);
    if (!(await this.locate(heard.text))) return { ...NOTHING, end, lost: true, round, spoken: spoken(heard, []) };
    const words = await this.words;
    if (round !== this.round) return { ...NOTHING, end, round };
    return { ...this.judge(words, heard, end), end, round, place: this.place };
  }

  /** Faux tant qu'il récite ailleurs que dans le passage choisi sans que l'on sache où. */
  private async locate(text: string) {
    const finder = this.settled ? null : this.finder();
    if (!finder) return true;
    const found = finder.find(text, this.passage);
    if (found.place) {
      const words = this.load(found.place);
      try { await words; } catch { return false; } // hors connexion : on réessaiera à la prochaine écoute
      this.words = words; this.passage = this.place = found.place; this.before.clear(); this.bounced.clear();
    }
    this.settled = found.sure;
    return found.here || !!found.place;
  }

  /** Coupe dans le plus grand creux entre deux sons différents, jamais au milieu d'un madd. */
  private freeze(h: Heard, end: number) {
    const { keep: KEEP, context: CONTEXT } = this.pace;
    let at = -1, gap = 0;
    for (let i = 1; i < h.times.length && h.times[i] < end - KEEP / 2; i++) {
      if (h.times[i] < end - KEEP - 2 || h.text[i] === h.text[i - 1]) continue;
      const g = h.times[i] - h.times[i - 1]; if (g > gap) { gap = g; at = i; }
    }
    if (at > 0) { this.cut = (h.times[at - 1] + h.times[at]) / 2; this.past = join(this.past, part(h, 0, at)); }
    else if (!h.times.some(t => t < end - KEEP)) this.cut = Math.max(this.cut, end - KEEP); // long silence
    else { const n = h.times.filter(t => t < end - KEEP).length; this.past = join(this.past, part(h, 0, n)); this.cut = end - KEEP; }
    this.from = Math.max(this.from, this.cut - CONTEXT);
  }

  /** Depuis combien de secondes la voix s'est tue. */
  private quietFor(end: number) {
    const n = Math.floor((end * RATE) / FRAME);
    while (this.levels.length < n) {
      let e = 0; const i = this.levels.length * FRAME;
      for (let k = i; k < i + FRAME; k++) e += this.buf[k] ** 2;
      this.levels.push(Math.sqrt(e / FRAME));
    }
    const near = this.levels.slice(Math.max(0, n - 200), n).sort((x, y) => x - y), voice = near[Math.floor(near.length * 0.9)] ?? 0;
    let k = n; while (k > 0 && this.levels[k - 1] < voice * QUIET) k--;
    return ((n - k) * FRAME) / RATE;
  }

  /** Lit ce qui a été entendu ; après une reprise, seulement autour du mot attendu. */
  private read(words: WordForms[], heard: Heard) {
    const { verseEnd } = this.passage, t = this.again;
    if (t < 0) return read(words, verseEnd, heard, NaN, this.recall ? { back: REDO } : {});
    let a = Math.max(0, t - BEFORE); while (a > 0 && !verseEnd[a - 1]) a--;
    const z = Math.min(words.length, Math.max(t, this.reached) + AFTER), r = read(words.slice(a, z), verseEnd.slice(a, z), heard, NaN, { free: true, resume: t - a, back: REDO });
    return { ...r, checks: r.checks.map(c => ({ ...c, word: c.word + a })), said: r.said.map(s => ({ ...s, word: s.word + a })), heardWords: r.heardWords.map(w => w + a) };
  }

  /** Les sons entendus depuis le dernier mot reconnu, quand ils sont trop nombreux pour en faire partie. */
  private stray(heard: Heard, now: Said | undefined, silent: boolean): Check | null {
    const word = now ? now.word + 1 : this.again;
    if (word < 0 || word >= this.passage.verseEnd.length) return null;
    const from = heard.times.findIndex(t => t > (now ? now.b : this.cut0 + RUN_ON));
    if (from < 0) return null;
    let n = 0, last = ''; for (const c of heard.text.slice(from)) { if (!NOT_CORE.has(c) && c !== last) n++; last = c; }
    if (n < (!silent ? STRAY : word === this.again ? STRAY_AGAIN : STRAY_QUIET)) return null;
    return { word, kind: 'w', ok: false, sure: true, letter: 'x', got: legible(heard.text.slice(from)), t: heard.times[from] };
  }

  private judge(words: WordForms[], heard: Heard, end: number): LiveReading {
    const raw = { ...NOTHING, spoken: spoken(heard, []) };
    if (heard.text.length < MIN_COVER) return raw;
    const r = this.read(words, heard), now = r.said[r.said.length - 1], silent = this.quietFor(end) >= SILENT;
    // Deux écoutes de suite : un mot long, pas encore fini, ne répond à rien non plus.
    const lost = this.recall ? this.stray(heard, now, silent) : null, stray = lost && this.strayed === lost.word ? lost : null;
    this.strayed = lost?.word ?? -1;
    if (!now) return stray ? { ...raw, faults: [stray], again: stray.word === this.again ? 'miss' : undefined } : raw;
    this.reached = Math.max(this.reached, now.word);
    const passed = (c: Check) => c.word !== now.word && c.t < now.a, paused = end - heard.times[heard.times.length - 1] > PAUSE;
    // Un madd naturel se compare à tous les autres : il attend le résultat complet.
    // Une ghunna brève peut être juste chez qui récite vite : tant que son rythme n'est pas mesuré, elle attend aussi.
    const early = (c: Check) => c.kind === 'n' || ('gd'.includes(c.kind) && c.fault === 'short' && Number.isNaN(r.unit));
    const wrong = r.checks.filter(c => isFault(c) && !early(c) && (silent || passed(c)));
    const key = (c: Check) => `${c.kind}${c.word}`, bounce = (c: Check) => `${c.word}${c.letter}`;
    // Un rebond bref peut échapper à une écoute : l'avoir entendu une fois suffit.
    for (const c of r.checks) if (c.kind === 'q' && c.ok) this.bounced.add(bounce(c));
    // Les règles qui se jouent avec le mot suivant ne sont montrées que si deux écoutes de suite les trouvent manquées.
    let faults = wrong.filter(c => (c.kind === 'q' ? !this.bounced.has(bounce(c)) : 'stz'.includes(c.kind) || this.before.has(key(c))));
    this.before = new Set(wrong.map(key));
    if (stray && !faults.some(c => c.word === stray.word)) faults.push(stray);
    // Ce qu'il a dit sur son élan, avant de reprendre le mot, ne sera pas jugé.
    const redo = this.again < 0 ? undefined : r.said.filter(s => s.word === this.again).pop();
    if (redo) faults = faults.filter(c => c.word === this.again || c.t >= redo.a);
    const again = this.again < 0 ? undefined : this.verdict(faults, wrong, r.said, silent);
    const held = r.checks.filter(c => 'stzagdkb'.includes(c.kind) && (c.ok !== null || Number.isNaN(c.ratio)) && (paused || passed(c))).sort((x, y) => x.t - y.t).slice(-3);
    return { at: now.word, again, held, faults, heardWords: r.heardWords, spoken: spoken(heard, r.said) };
  }

  /** Le mot repris est-il juste, cette fois ? */
  private verdict(faults: Check[], wrong: Check[], said: Said[], silent: boolean): 'ok' | 'miss' | undefined {
    const w = this.again, now = said[said.length - 1];
    // Dans son élan, il a pu continuer après l'erreur : ce n'est pas avoir sauté le mot une deuxième fois.
    const mine = (c: Check) => c.word === w && isMisread(c) && c.t > this.cut0 + RUN_ON && (!!c.got || said[0].word < w);
    if (faults.some(mine)) return 'miss';
    // Reparti juste après le mot, une fois l'élan passé ; ou il n'a pas entendu le son, et continue.
    const first = said[0];
    if (first.word > w && !said.some(s => s.word <= w) && ((first.word === w + 1 && first.a > this.cut0 + RUN_ON) || said.length >= DEAF)) return 'miss';
    return said.some(s => s.word === w) && (silent || now.word > w) && !wrong.some(mine) ? 'ok' : undefined;
  }
}
