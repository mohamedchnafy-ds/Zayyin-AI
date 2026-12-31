/*
 * Un son tenu, mesuré au fil de la voix : le timbre ne change pas, la mélodie peut bouger.
 * Même calcul que les « sons tenus » de dsp.ts, sans jamais regarder plus de 40 ms en avant.
 * Il ne reconnaît pas le mot : on l'écoute sur un mot choisi d'avance.
 */
import { SR } from './dsp';

const HOP = 160, N = 512, EDGES = [100, 300, 500, 750, 1000, 1400, 1900, 2500, 3300], LMIN = 13, LMAX = 125, W = 256;
const CHANGE = 5.5, MISS = 4, CLEAR = 0.72, SHORTEST = 18; // réglés sur 52 madds de quatre récitateurs
/** Plus strict sur le timbre : le meilleur accord sur 52 madds longs et 160 ghunnas, qui se détachent mal de la voyelle d'avant. */
export const ALL_HOLDS = 4.5;
const WIN = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const COS = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)), SIN = Float32Array.from({ length: N / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / N));

function fft(re: Float32Array, im: Float32Array) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const half = len >> 1, step = N / len;
    for (let k = 0; k < half; k++) for (let i = k, c = COS[k * step], s = SIN[k * step]; i < N; i += len) {
      const j = i + half, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
      re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
    }
  }
}
/** À quel point le son se répète, de 0 à 1 : une voix, pas un souffle. */
function clarity(y: Float32Array) {
  let sum = 0, best = 1;
  for (let l = 1; l <= LMAX; l++) {
    let d = 0;
    for (let i = 0; i < W; i += 2) { const e = y[i] - y[i + l]; d += e * e; }
    sum += d;
    const q = sum ? (d * l) / sum : 1;
    if (l >= LMIN && q < best) best = q;
  }
  return 1 - best;
}

export class HoldEar {
  /** Durée, en secondes, du son tenu en ce moment ; 0 quand rien n'est tenu. */
  now = 0;
  /** Le plus long son tenu depuis le début. */
  longest = 0;
  /** Les derniers sons tenus, terminés : début et durée, en secondes depuis le début. */
  past: { a: number; s: number }[] = [];
  /** Force du son, en décibels. */
  db = -99;
  private sound = new Float32Array(0); private from = 0; private t = 0;
  private frames: { db: number; bands: number[]; clear: number }[] = [];
  private floor = NaN; private top = NaN; private start = -1; private last = 0; private miss = 0;
  private re = new Float32Array(N); private im = new Float32Array(N); private y = new Float32Array(W + LMAX + 2);

  /** change : l'écart de timbre, en décibels, au-delà duquel ce n'est plus le même son. */
  constructor(private change = CHANGE) {}

  /** Le son à 16 kHz, par morceaux. */
  push(x: Float32Array) {
    const all = new Float32Array(this.sound.length + x.length);
    all.set(this.sound); all.set(x, this.sound.length); this.sound = all;
    const { re, im, y } = this;
    for (;; this.t++) {
      const c = this.t * HOP + HOP / 2 - this.from;
      if (c + N / 2 + 300 > all.length) break;
      let e = 0;
      for (let i = 0; i < N; i++) { const v = all[c - N / 2 + i] || 0; re[i] = v * WIN[i]; im[i] = 0; if (i >= 96 && i < 416) e += v * v; }
      fft(re, im);
      const bands: number[] = [];
      for (let k = 0; k < 8; k++) { let s = 0; for (let j = Math.round((EDGES[k] * N) / SR); j < Math.round((EDGES[k + 1] * N) / SR); j++) s += re[j] * re[j] + im[j] * im[j]; bands.push(10 * Math.log10(s + 1e-7)); }
      for (let i = 0; i < y.length; i++) { const q = c - (W + LMAX) + 2 * i; y[i] = ((all[q - 1] || 0) + 2 * (all[q] || 0) + (all[q + 1] || 0)) / 4; }
      const db = 10 * Math.log10(e / 320 + 1e-10);
      this.db = db;
      this.frames.push({ db, bands, clear: db > -60 ? clarity(y) : 0 });
      this.judge();
    }
    const drop = Math.max(0, this.t * HOP - this.from - 1200);
    if (drop > 8000) { this.sound = all.slice(drop); this.from += drop; }
  }
  private judge() {
    const F = this.frames, i = this.t - 4;
    if (F.length % 10 === 0) { const l = F.slice(-800).map(f => f.db).sort((a, b) => a - b); this.floor = l[Math.floor(0.06 * l.length)]; this.top = l[Math.floor(0.95 * l.length)]; }
    if (i < 0) return;
    const gate = this.top - this.floor >= 12 ? Math.max(this.floor + 8, this.top - 32) : Math.max(-48, (this.top || -30) - 15);
    const f = F[i], was = F[Math.max(0, i - 4)].bands, will = F[this.t].bands;
    const mean = will.reduce((s, x, k) => s + x - was[k], 0) / 8, change = will.reduce((s, x, k) => s + Math.min(12, Math.abs(x - was[k] - mean)), 0) / 8;
    const on = f.db > gate;
    if (on && f.clear > CLEAR && change < this.change) { if (this.start < 0) this.start = i; this.miss = 0; this.last = i; }
    else if (this.start >= 0 && (++this.miss > MISS || !on)) {
      const s = (this.last + 1 - this.start) / 100;
      if (s >= SHORTEST / 100) this.past = [...this.past.slice(-30), { a: this.start / 100, s }];
      this.start = -1;
    }
    this.now = this.start < 0 ? 0 : (this.last + 1 - this.start) / 100;
    if (this.last + 1 - this.start >= SHORTEST) this.longest = Math.max(this.longest, this.now);
  }
}
