import { coverOf } from './covers';

/**
 * Les couleurs de l'app suivent la teinte de la couverture : la table, les rubans, les titres, le cadre, le papier de nuit.
 * Chaque matière garde sa clarté de référence (donc ses contrastes) ; seules la teinte et l'intensité viennent du cuir.
 * Les couleurs qui ont un sens ne bougent pas : règles de tajwid, erreurs, or de la voix, rouge du micro.
 */
type Lch = [number, number, number];
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function toLch(hex: string): Lch {
  const [r, g, b] = [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), (Math.atan2(y, x) * 180) / Math.PI];
}
/** L'intensité baisse tant que l'écran ne peut pas montrer la couleur. */
function toRgb([L, C, H]: Lch): number[] {
  for (let c = C; ; c -= 0.004) {
    const k = Math.max(0, c), x = k * Math.cos((H * Math.PI) / 180), y = k * Math.sin((H * Math.PI) / 180);
    const l = (L + 0.3963377774 * x + 0.2158037573 * y) ** 3, m = (L - 0.1055613458 * x - 0.0638541728 * y) ** 3, s = (L - 0.0894841775 * x - 1.291485548 * y) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    if (!k || rgb.every(v => v > -0.0005 && v < 1.0005)) return rgb.map(v => Math.round(gamma(Math.min(1, Math.max(0, v))) * 255));
  }
}

/** Clarté et intensité de chaque matière. t : la toile (table, titres, rubans), de la plus sombre à la plus claire ; n : le papier de nuit. */
const TOILE: Record<string, [number, number]> = { t0: [0.243, 0.1], t1: [0.295, 0.11], t2: [0.335, 0.13], t3: [0.37, 0.14], t4: [0.42, 0.135], t5: [0.45, 0.15] };
const NUIT: Record<string, [number, number]> = { n0: [0.13, 0.018], n1: [0.18, 0.04], n2: [0.213, 0.05], n3: [0.238, 0.052], n4: [0.277, 0.064], n5: [0.313, 0.07], n6: [0.345, 0.072], n7: [0.385, 0.07], n8: [0.605, 0.05] };
const RED = '#a51d2a', GOLD = '#8a6414', GREEN = '#1d6b4a', BROWN = '#6b4423';
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function skinOf(cover: string, tint: number) {
  const leather = coverOf(cover, tint).tint[1], [L, C, H] = toLch(leather), hue = (H + 360) % 360;
  const force = C < 0.015 ? C / 0.075 : clamp(C / 0.075, 0.55, 1); // un cuir noir donne une app noire, pas grise et bleue
  const depth = clamp(0.7 + (L - 0.2) * 2.4, 0.66, 1), red = force > 0.5 && (hue < 42 || hue > 345), green = hue > 130 && hue < 190 && force > 0.5;
  const vars: Record<string, string> = {}, rgb: Record<string, number[]> = {};
  const put = (name: string, [l, c]: [number, number], k: number) => { rgb[name] = toRgb([l * k, c * force, hue]); vars[name] = `#${rgb[name].map(v => v.toString(16).padStart(2, '0')).join('')}`; };
  for (const [name, m] of Object.entries(TOILE)) put(name, m, name > 't3' ? Math.sqrt(depth) : depth);
  for (const [name, m] of Object.entries(NUIT)) put(name, m, 1);
  vars.veil = rgb.n1.join(' ');
  // Le ruban de la partie ouverte et les trois outils restent distincts de la toile.
  vars.here = red ? GOLD : RED;
  vars.third = green ? BROWN : GREEN;
  return vars;
}
export type Skin = ReturnType<typeof skinOf>;

const KEY = 'zayyin_skin';
/** Pose les couleurs sur la page. Elles sont gardées telles quelles : index.html les remet avant le premier affichage. */
export function applySkin(skin: Skin, night: boolean) {
  const root = document.documentElement, css = Object.entries(skin).map(([k, v]) => `--sk-${k}:${v}`).join(';');
  root.style.cssText = css;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night ? skin.n1 : skin.t2);
  try { localStorage.setItem(KEY, css); } catch { /* stockage indisponible */ }
}
