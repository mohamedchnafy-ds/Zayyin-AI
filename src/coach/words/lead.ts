/* Le mot à éclairer en ce moment. Le suivi sait où la voix en était il y a une demi-seconde : on avance d'un mot
   au rythme de cette voix tant qu'elle ne se tait pas, et l'écoute qui juge, plus lente et plus sûre, reprend la main en cas de désaccord. */
import { HoldEar } from '../hold';
import type { Tracking } from './track';

const RATE = 16000, FRAME = 320;  // une mesure de force toutes les 20 ms
const NEAR = 500, QUIET = 0.1;    // la voix se tait sous cette part de son niveau des dix dernières secondes
/** Réglés sur 112 récitations de huit récitateurs : au-delà d'un mot d'avance, on se trompe plus qu'on ne gagne. */
export const LEAD = { ahead: 1, margin: 0.1, held: 0.12, keep: 0.7 };
const STALE = 3;                  // secondes sans nouvelle du suivi : on s'en remet à l'écoute qui juge
const BEHIND = 2, BEYOND = 4, STRIKES = 2; // mots d'écart tolérés avec elle, et désaccords de suite avant de la croire

export class Lead {
  private n = 0;                  // échantillons reçus
  private start = Infinity;       // l'instant, à l'horloge de l'appareil, où la prise a commencé
  private rest = new Float32Array(0);
  private levels: number[] = [];
  private silent: number[] = [0]; // mesures muettes, cumulées
  private track: Tracking | null = null;
  private past: { end: number; at: number }[] = [];
  private judgedAt = -1;
  private lost = false;
  private strikes = 0;
  private doubt = false;
  private hold = new HoldEar();
  /** Les mots finis et reconnus par le suivi : on peut les montrer à qui récite de mémoire. */
  readonly seen = new Set<number>();
  private granted = -1;           // le mot d'avance déjà accordé
  private since = 0;

  /** resync : le suivi s'est perdu, voici le mot où l'écoute qui juge le situe. */
  constructor(private resync: (word: number) => void = () => undefined, private o = LEAD) {}

  /** Le son à 16 kHz, à l'instant wall (millisecondes) où il arrive. */
  push(x: Float32Array, wall: number) {
    this.n += x.length;
    this.hold.push(x);
    this.start = Math.min(this.start, wall - (this.n / RATE) * 1000);
    const all = new Float32Array(this.rest.length + x.length); all.set(this.rest); all.set(x, this.rest.length);
    let i = 0;
    for (; i + FRAME <= all.length; i += FRAME) {
      let e = 0; for (let k = i; k < i + FRAME; k++) e += all[k] * all[k];
      this.levels.push(Math.sqrt(e / FRAME));
      const near = this.levels.slice(-NEAR).sort((a, b) => a - b), voice = near[Math.floor(near.length * 0.9)];
      this.silent.push(this.silent[this.silent.length - 1] + (this.levels[this.levels.length - 1] < voice * QUIET ? 1 : 0));
    }
    this.rest = all.slice(i);
  }

  /** Secondes de son reçues. */
  get seconds() { return this.n / RATE; }

  /** Le suivi repart sur un autre passage : ce qu'il disait ne vaut plus. */
  moved() { this.seen.clear(); this.track = null; this.past = []; this.strikes = 0; this.doubt = false; }

  /** Secondes de la prise à l'instant wall. */
  clock(wall: number) { return (wall - this.start) / 1000; }

  private silence(a: number, b: number) {
    const at = (t: number) => this.silent[Math.max(0, Math.min(this.silent.length - 1, Math.round((t * RATE) / FRAME)))];
    return ((at(b) - at(a)) * FRAME) / RATE;
  }

  heard(t: Tracking) {
    // Une écoute qui ne reconnaît rien, un instant, n'éteint pas le mot déjà éclairé.
    const was = this.track;
    t.said?.forEach(w => this.seen.add(w));
    this.track = t.at < 0 && was && was.at >= 0 ? { ...was, end: t.end, eta: [] } : t;
    this.past.push({ end: t.end, at: t.at });
    if (this.past.length > 200) this.past.splice(0, 100);
  }

  /** L'écoute qui juge : at est le mot où elle en était à end, ou -1. lost : il récite ailleurs, on ne sait pas encore où. */
  judged(at: number, end: number, lost = false) {
    this.judgedAt = at; this.lost = lost;
    if (at < 0) return;
    let then: { end: number; at: number } | undefined;
    for (const p of this.past) if (p.end <= end) then = p; else break;
    if (!then) return;
    const d = then.at - at;
    if (then.at >= 0 && d >= -BEHIND && d <= BEYOND) { this.strikes = 0; this.doubt = false; return; }
    if (++this.strikes < STRIKES) return;
    this.strikes = 0; this.doubt = true; this.track = null; this.past = [];
    this.resync(at);
  }

  /** Le mot à éclairer à l'instant now, en secondes de la prise ; -1 : aucun. */
  word(now: number): number {
    const t = this.track;
    if (this.lost) return -1;
    if (this.doubt || !t || t.at < 0 || now - t.end > STALE) return this.judgedAt;
    let w = t.at;
    // Le temps de silence ne fait pas avancer : on ne passe pas au mot suivant pendant qu'il reprend son souffle.
    const spoken = now - this.silence(t.end, now);
    for (let k = 0; k < Math.min(this.o.ahead, t.eta.length); k++) if (spoken >= t.eta[k] + this.o.margin) w = t.at + 1 + k;
    if (w === t.at) {
      // Un mot éclairé d'avance ne s'éteint pas aussitôt : l'or ne recule pas pour revenir l'instant d'après.
      if (this.granted === t.at + 1 && now - this.since < this.o.keep) return this.granted;
      this.granted = -1;
      return w;
    }
    // Un son tenu (un madd, une ghunna) appartient encore au mot en cours : on attend qu'il change pour passer au suivant.
    if (w > this.granted && this.o.held && this.hold.now >= this.o.held) return Math.max(t.at, Math.min(w, this.granted));
    if (w !== this.granted) { this.granted = w; this.since = now; }
    return w;
  }
}
