/* Pose une voix sur celle du cheikh, mot par mot : chaque mot occupe la même place chez les deux,
   et chaque voix est ramenée à sa propre hauteur. On compare la forme de la mélodie, jamais le timbre ni le grave. */
import { med, pct, Analysis } from './dsp';
import type { Said } from './words/align';

/** Un mot tel qu'il a été dit, en secondes ; null s'il n'a pas été entendu. */
export type Place = [number, number] | null;
/** Un verset dit par quelqu'un. */
export interface Sung { semi: number[]; words: Place[]; phrases: { a: number; b: number }[]; holds: { a: number; b: number; dur: number }[] }

export type Remark =
  | { kind: 'breath'; word: number }
  | { kind: 'hold'; word: number; his: number; mine: number }
  | { kind: 'flat'; his: number; mine: number }
  | { kind: 'high' | 'low'; word: number; gap: number };
/** his, mine : les deux lignes au même pas, en demi-tons autour de la hauteur de chacun ; NaN dans les silences. bounds : début de chaque mot, puis fin. */
export interface Duo { step: number; his: number[]; mine: number[]; bounds: number[]; /** Mots dont la hauteur suit la sienne, sur ceux qu'on a pu comparer. */ close: boolean[]; compared: number; follow: number; remarks: Remark[] }

const STEP = 0.02;
/** Demi-tons : en dessous, deux mots sont à la même hauteur ; au-dessus, l'écart s'entend nettement. */
const NEAR = 1.75, FAR = 3;
/** Un son tenu qui compte, en secondes, et la part qu'il faut en garder à son propre rythme. */
const HELD = 0.8, KEPT = 0.6;
/** Pause entendue au milieu d'un verset, en secondes. */
const PAUSE = 0.3;
/** Une mélodie sans relief : moins de FLAT fois l'étendue du cheikh, avec au moins WIDER demi-tons d'écart. */
const FLAT = 0.55, WIDER = 2;

const real = (v: number[]) => v.filter(x => !Number.isNaN(x));

/** Les mots d'un verset, à partir de l'écoute. offset : rang du premier mot du verset dans le passage. */
export function sung(r: Pick<Analysis, 'semi' | 'phrases' | 'holds'>, said: Said[], offset: number, count: number): Sung {
  const words: Place[] = Array.from({ length: count }, (_, i) => {
    const s = said.filter(x => x.word === offset + i).pop(); // un mot repris : la dernière fois compte
    if (!s) return null;
    // Le mot commence un peu avant son premier son reconnu, et ne déborde pas sur le silence qui le suit.
    const p = r.phrases.find(q => s.a >= q.a - 0.15 && s.a <= q.b + 0.05), a = Math.max(p?.a ?? 0, s.a - 0.06);
    const next = said.find(x => x.a > s.a), b = p && p.b < s.b ? p.b : !next || (p && next.a > p.b) ? p?.b ?? s.b : s.b;
    return b - a > 0.08 ? [a, b] : null;
  });
  // Un seul mot mal reconnu entre deux autres, ou tout au début : il occupe la place laissée libre, dans le même souffle.
  words.forEach((w, i) => {
    const next = words[i + 1], prev = words[i - 1];
    if (w || !next || (i && !prev)) return;
    const from = prev ? prev[1] : r.phrases.find(p => next[0] >= p.a && next[0] <= p.b)?.a ?? next[0];
    if (next[0] - from >= 0.2 && next[0] - from < 3 && !r.phrases.some(p => p.a > from + 0.1 && p.a < next[0] - 0.1)) words[i] = [from, next[0]];
  });
  return { semi: r.semi, words, phrases: r.phrases, holds: r.holds };
}

/** Le plus long son tenu qui commence dans ce mot. */
const heldIn = ({ holds }: Sung, [a, b]: [number, number]) => Math.max(0, ...holds.filter(h => (h.a + h.b) / 2 >= a - 0.05 && h.a < b).map(h => Math.min(h.b, b + 0.1) - h.a));
/** Une pause sépare ces deux mots. */
const pausedAfter = ({ phrases }: Sung, w: [number, number], next: [number, number]) => phrases.some((p, i) => {
  const q = phrases[i + 1]; return !!q && q.a - p.b >= PAUSE && p.b > w[0] && q.a <= next[0] + 0.2 && q.a > w[0] + 0.1;
});

/** Enlève les mesures égarées : un saut d'octave isolé, ou un éclat trop bref pour être une note. */
function tidy(v: number[]): number[] {
  const kept = v.map((x, i) => (Math.abs(x - med(real(v.slice(Math.max(0, i - 15), i + 16)))) <= 5 ? x : NaN));
  for (let i = 0; i < kept.length;) {
    if (Number.isNaN(kept[i])) { i++; continue; }
    let e = i; while (e < kept.length && !Number.isNaN(kept[e])) e++;
    if (e - i < 3) kept.fill(NaN, i, e);
    i = e;
  }
  return kept;
}

/** Compare une voix à celle du cheikh sur un même verset ; null si trop peu de mots sont communs. */
export function compare(his: Sung, mine: Sung): Duo | null {
  const both = his.words.map((w, i) => !!w && !!mine.words[i]), found = both.filter(Boolean).length;
  if (found < Math.min(2, both.length) || found < both.length * 0.6) return null;
  let H: number[] = [], M: number[] = [];
  const at: number[] = [], bounds: number[] = [];
  his.words.forEach((w, i) => {
    bounds.push(H.length * STEP);
    if (!w) return;
    const n = Math.max(1, Math.round((w[1] - w[0]) / STEP)), m = mine.words[i];
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      H.push(his.semi[Math.floor((w[0] + f * (w[1] - w[0])) * 100)] ?? NaN);
      M.push(m ? mine.semi[Math.floor((m[0] + f * (m[1] - m[0])) * 100)] ?? NaN : NaN);
      at.push(i);
    }
  });
  bounds.push(H.length * STEP);
  H = tidy(H); M = tidy(M);
  const shared = H.map((h, k) => !Number.isNaN(h) && !Number.isNaN(M[k]));
  if (shared.filter(Boolean).length * STEP < 0.5) return null;
  // Chacun chante dans sa tonalité : on pose les deux lignes là où elles se superposent le mieux.
  const hc = med(H.filter((_, k) => shared[k])), mc = hc + med(M.map((v, k) => v - H[k]).filter((_, k) => shared[k]));
  const h = H.map(v => v - hc), m = M.map(v => v - mc);

  // Hauteur de chaque mot, chez l'un et chez l'autre.
  const gaps = his.words.map((_, i) => {
    const k = h.map((_, j) => j).filter(j => at[j] === i && shared[j]);
    return k.length * STEP < 0.12 ? NaN : med(k.map(j => m[j])) - med(k.map(j => h[j]));
  });
  const compared = real(gaps).length, close = gaps.map(g => Math.abs(g) <= NEAR);
  const wide = (v: number[]) => { const r = real(v); return pct(r, 0.92) - pct(r, 0.08); }, hisWide = wide(h.filter((_, k) => shared[k])), mineWide = wide(m.filter((_, k) => shared[k]));

  const spoken = (s: Sung) => s.words.reduce((t, w, i) => t + (w && both[i] ? w[1] - w[0] : 0), 0), pace = spoken(mine) / spoken(his);
  const remarks: Remark[] = [];
  for (let i = 0; i + 1 < his.words.length; i++) {
    const w = mine.words[i], n = mine.words[i + 1], a = his.words[i], b = his.words[i + 1];
    if (w && n && a && b && pausedAfter(mine, w, n) && !pausedAfter(his, a, b)) remarks.push({ kind: 'breath', word: i });
  }
  const short = his.words.flatMap((w, i): Extract<Remark, { kind: 'hold' }>[] => {
    const x = mine.words[i];
    if (!w || !x) return [];
    const a = heldIn(his, w), b = heldIn(mine, x);
    return a >= HELD && b < a * Math.min(1, pace) * KEPT ? [{ kind: 'hold', word: i, his: a, mine: b }] : [];
  }).sort((x, y) => (y.his - y.mine) - (x.his - x.mine));
  remarks.push(...short.slice(0, 2));
  // Une voix plate s'écarte partout : le dire une fois vaut mieux que mot par mot.
  if (mineWide < hisWide * FLAT && hisWide - mineWide >= WIDER) remarks.push({ kind: 'flat', his: hisWide, mine: mineWide });
  remarks.push(...gaps.map((gap, word) => ({ gap, word })).filter(g => Math.abs(g.gap) >= FAR).sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap)).slice(0, 2)
    .map(({ gap, word }): Remark => ({ kind: gap > 0 ? 'low' : 'high', word, gap: Math.abs(gap) })));
  return { step: STEP, his: h, mine: m, bounds, close, compared, follow: close.filter(Boolean).length, remarks };
}

/** Reprises de souffle au milieu d'un verset, là où le mushaf ne met pas de signe d'arrêt. */
export function cutsIn(said: Said[], words: { end: boolean; word: { stop?: string } }[], phrases: { a: number; b: number }[]): number {
  const order = [...said].sort((x, y) => x.a - y.a);
  return order.filter((s, i) => {
    const n = order[i + 1], w = words[s.word];
    return !!n && !w.end && !w.word.stop && n.word <= s.word + 1 && phrases.some((p, k) => { const q = phrases[k + 1]; return !!q && q.a - p.b >= PAUSE && p.b > s.a && q.a > s.a + 0.1 && q.a <= n.a + 0.2; });
  }).length;
}
