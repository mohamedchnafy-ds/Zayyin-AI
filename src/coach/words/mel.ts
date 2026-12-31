/* Spectre log-mel (80 bandes, une mesure toutes les 10 ms), à la longueur réelle du son. Chaque modèle a le sien. */
const N = 400, HOP = 160, MELS = 80, RATE = 16000;
export interface Mel { data: Float32Array; frames: number }
/** Une oreille : comment préparer le son pour un modèle. */
export interface Front {
  /** Une mesure brute, centrée sur l'échantillon mid ; écrit ses 80 bandes dans out. */
  measure: (at: (i: number) => number, mid: number, out: Float32Array) => void;
  /** Met les mesures à l'échelle et dans l'ordre attendus par le modèle. null : silence. */
  scale: (rows: (Float32Array | null)[]) => Mel;
}

/** Filtres triangulaires, échelle de Slaney : [première case, poids]. */
function slaney(fft: number): [number, number[]][] {
  const toHz = (m: number) => (m < 15 ? (m * 200) / 3 : 1000 * Math.exp((Math.log(6.4) / 27) * (m - 15)));
  const max = 15 + Math.log(RATE / 2 / 1000) / (Math.log(6.4) / 27);
  const hz = Array.from({ length: MELS + 2 }, (_, i) => toHz((max * i) / (MELS + 1)));
  return Array.from({ length: MELS }, (_, m) => {
    const [lo, mid, hi] = [hz[m], hz[m + 1], hz[m + 2]], w: number[] = [];
    let first = -1;
    for (let k = 0; k <= fft / 2; k++) {
      const f = (k * RATE) / fft, v = Math.min((f - lo) / (mid - lo), (hi - f) / (hi - mid));
      if (v > 0) { if (first < 0) first = k; w.push((v * 2) / (hi - lo)); }
    }
    return [Math.max(0, first), w];
  });
}

/** fft : taille de la transformée ; span : période de la fenêtre de Hann ; pre : préaccentuation ; log : passage au logarithme. */
function measurer(fft: number, span: number, pre: number, log: (s: number) => number): Front['measure'] {
  const bins = fft / 2 + 1, half = fft / 2, filters = slaney(fft);
  const hann = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / span));
  const cosT = Float64Array.from({ length: fft }, (_, i) => Math.cos((2 * Math.PI * i) / fft));
  const sinT = Float64Array.from({ length: fft }, (_, i) => Math.sin((2 * Math.PI * i) / fft));
  return (at, mid, out) => {
    const buf = new Float64Array(fft), off = (fft - N) / 2;
    for (let i = 0; i < N; i++) { const p = mid - N / 2 + i; buf[off + i] = (pre ? at(p) - pre * at(p - 1) : at(p)) * hann[i]; }
    // Signal réel : on replie autour du centre pour diviser le calcul par deux.
    const power = new Float64Array(bins);
    for (let k = 0; k < bins; k++) {
      let re = buf[0] + (k & 1 ? -buf[half] : buf[half]), im = 0;
      for (let i = 1, p = k; i < half; i++, p = (p + k) % fft) {
        re += (buf[i] + buf[fft - i]) * cosT[p]; im += (buf[i] - buf[fft - i]) * sinT[p];
      }
      power[k] = re * re + im * im;
    }
    for (let m = 0; m < MELS; m++) {
      const [first, w] = filters[m]; let s = 0;
      for (let k = 0; k < w.length; k++) s += w[k] * power[first + k];
      out[m] = log(s);
    }
  };
}

/** Tajweed v2, issu de Whisper : bandes d'abord, échelle calée sur le son le plus fort. */
export const WHISPER: Front = {
  measure: measurer(400, N, 0, s => Math.log10(Math.max(s, 1e-10))),
  scale(rows) {
    const frames = rows.length, data = new Float32Array(MELS * frames);
    let top = -Infinity;
    for (const r of rows) if (r) for (let m = 0; m < MELS; m++) if (r[m] > top) top = r[m];
    for (let t = 0; t < frames; t++) for (let m = 0; m < MELS; m++) data[m * frames + t] = (Math.max(rows[t]?.[m] ?? -10, top - 8) + 4) / 4;
    return { data, frames };
  },
};

const FLOOR = 2 ** -24, MUTE = Math.log(FLOOR);
/** Muaalem léger, issu de NeMo : temps d'abord, sans mise à l'échelle. */
export const NEMO: Front = {
  measure: measurer(512, N - 1, 0.97, s => Math.log(s + FLOOR)),
  scale(rows) {
    const data = new Float32Array(MELS * rows.length).fill(MUTE);
    rows.forEach((r, t) => { if (r) data.set(r, t * MELS); });
    return { data, frames: rows.length };
  },
};

export function logMel(x: Float32Array, { measure, scale }: Front): Mel {
  const frames = Math.min(3000, Math.floor(Math.floor(x.length / HOP) / 2) * 2);
  const at = (i: number) => x[i < 0 ? -i : i >= x.length ? 2 * x.length - 2 - i : i] ?? 0;
  return scale(Array.from({ length: frames }, (_, t) => { const r = new Float32Array(MELS); measure(at, t * HOP, r); return r; }));
}

/** Mesures d'un son qui arrive peu à peu : chacune n'est calculée qu'une fois. */
export class MelStream {
  constructor(private front: Front) {}
  private rows: (Float32Array | null)[] = [];
  /** x : tout le son reçu jusqu'ici. Rend le nombre de mesures prêtes. */
  grow(x: Float32Array) {
    const at = (i: number) => x[i] ?? 0;
    while (this.rows.length * HOP + N / 2 <= x.length) { const r = new Float32Array(MELS); this.front.measure(at, this.rows.length * HOP, r); this.rows.push(r); }
    return this.rows.length;
  }
  /** Les mesures de from à to, entre lead mesures de silence avant et after mesures après. Ce qui précède from n'est plus gardé. */
  window(from: number, to: number, lead: number, after = lead) {
    for (let t = from - 1; t >= 0 && this.rows[t]; t--) this.rows[t] = null;
    return this.front.scale([...Array<null>(lead).fill(null), ...this.rows.slice(from, to), ...Array<null>(after).fill(null)]);
  }
}
