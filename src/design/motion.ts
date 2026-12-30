/**
 * Le mouvement de l'app : des ressorts, jamais des durées. Un ressort part de ce qui est à l'écran, garde la vitesse
 * du doigt et change de but en route. Réglages d'Apple : damping (1 : aucun rebond) et response (en secondes).
 */
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Values<K extends string> = Record<K, number>;
interface Go<K extends string> { response?: number; damping?: number; velocity?: Partial<Values<K>>; onRest?: () => void }

export class Motion<K extends string> {
  /** Ce qui est à l'écran, la vitesse par seconde, et le but. */
  at: Values<K>; v: Values<K>; to: Values<K>;
  private frame = 0; private last = 0; private how: Go<K> = {};
  constructor(start: Values<K>, private draw: (at: Values<K>, v: Values<K>) => void, /** L'écart sous lequel un axe est arrivé : en pixels, ou pour ceux de fine, en fraction. */
    private fine: readonly NoInfer<K>[] = []) {
    this.at = { ...start }; this.to = { ...start }; this.v = this.zero();
  }
  private keys() { return Object.keys(this.at) as K[]; }
  private zero() { return Object.fromEntries(Object.keys(this.at).map(k => [k, 0])) as Values<K>; }
  get moving() { return this.frame !== 0; }

  /** Suit le doigt : la valeur est posée telle quelle. */
  set(p: Partial<Values<K>>) { this.stop(); Object.assign(this.at, p); this.to = { ...this.at }; this.draw(this.at, this.v); }
  /** Arrêt sur place, là où l'élément se trouve. */
  stop() { cancelAnimationFrame(this.frame); this.frame = 0; this.v = this.zero(); }
  /** Décale tout le repère sans couper le mouvement. */
  shift(k: K, by: number) { this.at[k] += by; this.to[k] += by; this.draw(this.at, this.v); }
  go(to: Partial<Values<K>>, how: Go<K> = {}) {
    Object.assign(this.to, to); Object.assign(this.v, how.velocity); this.how = how;
    if (still()) { this.set(this.to); how.onRest?.(); return; }
    if (!this.frame) { this.last = performance.now(); this.frame = requestAnimationFrame(this.step); }
  }
  private step = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, now - this.last) / 1000), z = this.how.damping ?? 1, w = (2 * Math.PI) / (this.how.response ?? 0.4);
    this.last = now;
    let calm = true;
    for (const k of this.keys()) {
      const d = this.at[k] - this.to[k], v = this.v[k], e = Math.exp(-z * w * dt);
      let nd: number, nv: number;
      if (z >= 1) { const c = v + w * d; nd = (d + c * dt) * e; nv = (c - w * (d + c * dt)) * e; }
      else {
        const wd = w * Math.sqrt(1 - z * z), c = (v + z * w * d) / wd, cos = Math.cos(wd * dt), sin = Math.sin(wd * dt);
        nd = e * (d * cos + c * sin); nv = e * ((c * wd - z * w * d) * cos - (d * wd + z * w * c) * sin);
      }
      this.at[k] = this.to[k] + nd; this.v[k] = nv;
      const rest = this.fine.includes(k) ? 0.002 : 0.3;
      if (Math.abs(nd) > rest || Math.abs(nv) > rest * 20) calm = false;
    }
    if (calm) { this.frame = 0; Object.assign(this.at, this.to); this.v = this.zero(); this.draw(this.at, this.v); this.how.onRest?.(); return; }
    this.frame = requestAnimationFrame(this.step);
    this.draw(this.at, this.v);
  };
}

/** Où finirait un geste lâché à cette vitesse, en pixels : la décélération d'un défilement d'iOS. */
export const project = (v: number, rate = 0.998) => ((v / 1000) * rate) / (1 - rate);
/** Au-delà d'un bord, l'élément résiste de plus en plus au lieu de se bloquer. */
export const rubber = (over: number, size: number) => (over * size * 0.55) / (size + 0.55 * Math.abs(over));

/** La vitesse du doigt au moment où il se lève, en pixels par seconde. */
export class Trail {
  private points: { t: number; x: number; y: number }[] = [];
  clear() { this.points = []; }
  add(x: number, y: number) { const t = performance.now(); this.points = [...this.points.filter(p => t - p.t < 90), { t, x, y }]; }
  speed() {
    const now = performance.now(), l = this.points.filter(p => now - p.t < 110), a = l[0], b = l[l.length - 1];
    return !a || b.t - a.t < 8 ? { x: 0, y: 0 } : { x: ((b.x - a.x) / (b.t - a.t)) * 1000, y: ((b.y - a.y) / (b.t - a.t)) * 1000 };
  }
}
