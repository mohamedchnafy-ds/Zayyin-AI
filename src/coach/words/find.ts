/* Retrouve dans tout le Coran l'endroit récité, d'après les consonnes entendues.
   Certains passages se répètent d'une sourate à l'autre : tant que plusieurs endroits conviennent, on ne choisit pas. */
import { NOT_CORE } from './align';

/** Une prise couvre au plus MAX_WORDS mots, soit la page la plus longue du mushaf ; un verset seul passe toujours. */
export const MAX_WORDS = 161;

export interface Passage { surah: number; first: number; verseEnd: boolean[] }
/** Un passage retrouvé, avec ses versets. */
export interface Place extends Passage { from: number; to: number }
/** here : c'est le passage choisi, ou rien ne dit le contraire. sure : aucun autre endroit ne convient. place : c'est ailleurs. */
export interface Found { here: boolean; sure: boolean; place?: Place }

const SPAN = 80, HOP = 40;     // lettres comparées d'un coup, et pas entre deux essais
const ENOUGH = 11, CLEAR = 4;  // lettres retrouvées, et avance sur le deuxième endroit
const DENSE = 0.5;             // part des lettres entendues, à partir du morceau aligné, qui doit être juste
const BRIEF = 7, NEAT = 0.7;   // à la fin, un verset très court suffit s'il est presque entièrement juste
const BASMALA = 'بسم لله ررحمن ررحم';
// L'isti'âdha n'est pas un verset, mais ressemble à la fin de 16:98 : l'entendre ne dit pas où l'on récite.
const REFUGE = ['ءعذ بلله من ششيطن ررجم', 'ءعذ بلله سسمع لعلم من ششيطن ررجم'];

interface Hit { score: number; a: number; b: number; from: number }

/** Les consonnes, sans les lettres tenues : la même écriture pour ce qui est entendu et pour ce qui est attendu. */
export function skeleton(t: string): string {
  let s = '';
  for (const c of t) if (!NOT_CORE.has(c) && c !== s[s.length - 1]) s += c;
  return s;
}

export class Finder {
  private letters: Uint8Array;
  private word: Uint32Array;                       // rang du mot de chaque lettre, dans tout le Coran
  private opening: Uint8Array;                     // 1 : lettre d'une basmala d'ouverture
  private verseOf: { surah: number; n: number }[] = []; // par verset
  private wordsAt: number[] = [];                  // premier mot de chaque verset ; la basmala d'ouverture n'est pas comptée
  private startOf: number[] = [];                  // premier verset de chaque sourate
  private codes = new Map<string, number>();

  /** text : search.txt, un verset par ligne, une ligne vide entre deux sourates. */
  constructor(text: string) {
    const letters: number[] = [], word: number[] = [], opening: number[] = [];
    let last = -1, count = 0;
    const add = (w: string, at: number, intro = 0) => {
      for (const c of w) {
        if (c === '-') continue;
        let k = this.codes.get(c); if (k === undefined) this.codes.set(c, k = this.codes.size + 1);
        if (k !== last) { letters.push(k); word.push(at); opening.push(intro); last = k; }
      }
    };
    text.trim().split('\n\n').forEach((s, i) => {
      this.startOf.push(this.verseOf.length);
      // La basmala d'ouverture mène au premier verset : dite seule, elle convient partout, avec la suite elle désigne la sourate.
      if (i !== 0 && i !== 8) BASMALA.split(' ').forEach(w => add(w, count, 1));
      s.split('\n').forEach((v, n) => {
        this.verseOf.push({ surah: i + 1, n: n + 1 }); this.wordsAt.push(count);
        for (const w of v.split(' ')) add(w, count++);
      });
    });
    for (const phrase of REFUGE) phrase.split(' ').forEach(w => add(w, count));
    this.wordsAt.push(count); this.startOf.push(this.verseOf.length);
    this.letters = Uint8Array.from(letters); this.word = Uint32Array.from(word); this.opening = Uint8Array.from(opening);
  }

  /** Verset qui contient ce mot. */
  private verse(word: number) {
    let lo = 0, hi = this.verseOf.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.wordsAt[m] <= word) lo = m; else hi = m - 1; }
    return lo;
  }

  /** L'endroit qui ressemble le plus à q et ceux qui en sont à moins de CLEAR, sans se chevaucher, du meilleur au moins bon. */
  private search(q: number[]): Hit[] {
    const n = q.length, T = this.letters;
    const row = new Int16Array(n + 1), begin = new Int32Array(n + 1), qa = new Int16Array(n + 1);
    let hits: Hit[] = [], floor = BRIEF;
    for (let t = 0; t < T.length; t++) {
      const c = T[t];
      let diag = 0, diagBegin = t, diagQ = 0, left = 0, leftBegin = t, leftQ = 0, best = 0, bestBegin = 0, bestQ = 0;
      for (let i = 1; i <= n; i++) {
        const up = row[i], upBegin = begin[i], upQ = qa[i];
        let v = diag + (q[i - 1] === c ? 1 : -1), b = diag ? diagBegin : t, z = diag ? diagQ : i - 1;
        if (up - 1 > v) { v = up - 1; b = upBegin; z = upQ; }
        if (left - 1 > v) { v = left - 1; b = leftBegin; z = leftQ; }
        if (v < 0) v = 0;
        diag = up; diagBegin = upBegin; diagQ = upQ;
        row[i] = left = v; begin[i] = leftBegin = b; qa[i] = leftQ = z;
        if (v > best) { best = v; bestBegin = b; bestQ = z; }
      }
      if (best < floor) continue;
      const at = hits.findIndex(h => h.b >= bestBegin && h.a <= t);
      if (at < 0) hits.push({ score: best, a: bestBegin, b: t, from: bestQ });
      else if (best > hits[at].score) hits[at] = { score: best, a: bestBegin, b: t, from: bestQ };
      else continue;
      if (best - CLEAR + 1 > floor) { floor = best - CLEAR + 1; hits = hits.filter(h => h.score >= floor); }
    }
    return hits.sort((x, y) => y.score - x.score);
  }

  private place(first: number): Place {
    const { surah, n } = this.verseOf[first], end = this.startOf[surah];
    let last = first;
    while (last + 1 < end && this.wordsAt[last + 2] - this.wordsAt[first] <= MAX_WORDS) last++;
    const verseEnd: boolean[] = [];
    for (let v = first; v <= last; v++) for (let w = this.wordsAt[v]; w < this.wordsAt[v + 1]; w++) verseEnd.push(w === this.wordsAt[v + 1] - 1);
    return { surah, from: n, to: this.verseOf[last].n, first: this.wordsAt[first] - this.wordsAt[this.startOf[surah - 1]], verseEnd };
  }

  /** heard : tout ce qui a été entendu. final : la récitation est finie, il faut choisir même si deux endroits se valent. */
  find(heard: string, chosen: Passage, final = false): Found {
    const all = [...skeleton(heard)].map(c => this.codes.get(c) ?? 0);
    const w0 = this.wordsAt[this.startOf[chosen.surah - 1]] + chosen.first, w1 = w0 + chosen.verseEnd.length;
    const inside = (h: Hit) => this.word[h.b] >= w0 && this.word[h.a] < w1;
    /** Le verset où la récitation a commencé, en remontant de ce qui a été dit avant le morceau reconnu. */
    const back = (h: Hit, before: number) => {
      const surah = this.verse(this.word[h.b]), start = this.startOf[this.verseOf[surah].surah - 1];
      return Math.max(start, this.verse(this.word[Math.max(0, h.a - before)]));
    };
    let open: { hits: Hit[]; at: number } | null = null;
    // En direct, la fin de ce qui est entendu ; à la fin, chaque morceau depuis le début.
    const starts = final ? Array.from({ length: Math.max(1, Math.ceil((all.length - SPAN) / HOP) + 1) }, (_, i) => i * HOP) : [Math.max(0, all.length - SPAN)];
    for (const at of starts) {
      const hits = this.search(all.slice(at, at + SPAN)), top = hits[0], words = this.wordsAt[this.wordsAt.length - 1];
      if (!top || hits.some(h => this.word[h.b] === words)) continue;
      const brief = final && all.length <= SPAN && top.score >= all.length * NEAT;
      if (!brief && (top.score < ENOUGH || top.score < (Math.min(SPAN, all.length - at) - top.from) * DENSE)) continue;
      if (hits.some(inside)) { if (hits.length === 1) return { here: true, sure: true }; }
      else if (hits.length === 1) return { here: false, sure: true, place: this.place(back(top, at + top.from)) };
      if (!open || top.score > open.hits[0].score) open = { hits, at };
    }
    if (!open) return { here: true, sure: false };
    const { hits, at } = open;
    if (hits.some(inside)) return { here: true, sure: false };
    if (!final) return { here: false, sure: false };
    // Plusieurs endroits identiques : le plus proche du passage choisi. Une basmala seule est celle de la Fatiha.
    const best = hits.filter(h => h.score === hits[0].score), far = (h: Hit) => (best.some(x => this.opening[x.b]) ? h.a : Math.abs(this.word[h.a] - w0));
    const near = best.sort((x, y) => far(x) - far(y))[0];
    return { here: false, sure: false, place: this.place(back(near, at + near.from)) };
  }
}
