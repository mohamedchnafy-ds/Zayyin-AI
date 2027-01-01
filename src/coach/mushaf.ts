/*
 * L'écriture du mushaf de Médine (Uthman Taha, complexe du roi Fahd, édition 1441 H) : une police par page, un signe par mot.
 * Les couleurs du tajwid sont dans la police ; on les accorde au papier avec des palettes.
 * quran/glyphs.json, construit par scripts/build_glyphs.py, dit quel signe est quel mot.
 */
import { useEffect, useState } from 'react';
import data from './quran/glyphs.json';
import titles from '../design/fonts/titres.woff2?url&no-inline';
import { Skin, skinOf } from '../design/skin';
import { loadPrefs } from '../services/prefs';
import { loadPage, pageLines, pageOf, PageLine, PageWord } from './text';

const files = import.meta.glob<string>('/node_modules/@tlawat/mushaf-fonts-qpc-v4-tajweed/fonts/*', { query: '?url&no-inline', import: 'default', eager: true });
const urls: string[] = [];
for (const [path, url] of Object.entries(files)) urls[+path.match(/p(\d+)\.woff2?$/)![1]] = url;

/** t : le signe du mot, avec son signe d'arrêt. */
export type Piece = { kind: 'word'; t: string; w: PageWord } | { kind: 'end' | 'sajda' | 'quarter'; t: string; w?: PageWord };
export type GlyphLine = { title: number } | { basmala: true } | { pieces: Piece[] };
const KIND = { e: 'end', s: 'sajda', q: 'quarter' } as const;
const { pages, jumps } = data as { pages: string[]; jumps: [number, number, number][] };

/** Les lignes d'une page en signes de sa police ; les mots sont ceux de pageLines. */
export function glyphLines(page: number, lines: PageLine[] = pageLines(page)): GlyphLine[] {
  const jump = jumps.find(j => j[0] === page), words = lines.flatMap(l => ('words' in l ? l.words : []));
  let rank = 0, at = 0;
  const rows = pages[page - 1].split('|').map(row => {
    const out: Piece[] = [];
    for (const [, kind, times] of row.matchAll(/([a-z])(\d*)/g)) for (let k = 0; k < (+times || 1); k++) {
      const t = String.fromCharCode(jump && rank >= jump[1] ? jump[2] + rank - jump[1] : 0xfc41 + rank);
      rank++;
      if (kind === 'm') out[out.length - 1].t += t;
      else if (kind === 'w') out.push({ kind: 'word', t, w: words[at++] });
      else out.push({ kind: KIND[kind as keyof typeof KIND], t, w: kind === 'q' ? undefined : words[at - 1] });
    }
    return out;
  });
  let row = 0;
  return lines.map(l => ('words' in l ? { pieces: rows[row++] } : l));
}
export const BASMALA_GLYPHS = '\ufc41\ufc42\ufc43\ufc44'; // le premier verset, dans la police de la page 1
export const titleGlyph = (surah: number) => String.fromCharCode(0xf100 + surah - 1);

/* Les encres. Une palette ne lit pas les variables CSS : elle est écrite pour chaque papier.
   madd, nez, qal : vives et loin de l'encre, car un trait aussi fin paraît plus sombre qu'il n'est. Le madd est orange pour ne pas se confondre avec le rouge des erreurs. */
type Ink = 'none' | 'ink' | 'mut' | 'madd' | 'nez' | 'qal' | 'bad' | 'good' | 'gold' | 'ring' | 'petal' | 'fill';
const INKS = {
  jour: { none: '#0000', ink: '#1d1a16', mut: '#9a8f7b', madd: '#e04e00', nez: '#009440', qal: '#0a74f0', bad: '#b3202a', good: '#0c6b43', gold: '#8a6414', petal: '#b88a2b', fill: '#f5e6bd' },
  nuit: { none: '#0000', ink: '#f4ebd2', madd: '#ff8a3d', nez: '#2fdc7f', qal: '#45a9ff', bad: '#ff8f86', good: '#79d8a4', gold: '#f0c75a', ring: '#c79a3c', petal: '#c79a3c' },
};
/** Le médaillon des versets suit la couverture, comme le cadre. */
let skin = skinOf(loadPrefs().cover, loadPrefs().tint);
const inks = (paper: 'jour' | 'nuit'): Record<Ink, string> => (paper === 'jour' ? { ...INKS.jour, ring: skin.t3 } : { ...INKS.nuit, mut: skin.n8, fill: skin.n5 });
/** Rang de chaque couleur dans la police : 0 et 7 l'encre (7, les lettres emphatiques), 1, 2 et 15 les lettres muettes, 3, 4, 5 et 9 les madds, 6 le nez, 8 la qalqala, 10 à 13 la rosace du verset. 14 encadre des voyelles pour l'étude : ce cadre n'est pas dans le mushaf imprimé, on ne le montre pas. */
const TAJWID: Ink[] = ['ink', 'mut', 'mut', 'madd', 'madd', 'madd', 'nez', 'ink', 'qal', 'madd', 'ring', 'petal', 'fill', 'ink', 'ink', 'mut'];
const PLAIN = ['ink', 'bad', 'good', 'gold', 'madd', 'nez', 'qal', 'mut'] as const;
/** Les seules lettres d'une règle, le reste transparent : reposées sur le mot, elles l'épaississent (.zy-vif). */
const RULED: Ink[] = ['madd', 'nez', 'qal'];
const inkOf = (p: Palette | 'vif', ink: Ink, i: number): Ink => (p === 'vif' ? (RULED.includes(ink) ? ink : 'none') : p === 'tajwid' || (i > 9 && i < 14) ? ink : p);
export type Palette = 'tajwid' | (typeof PLAIN)[number];
export const paletteStyle = (p: Palette) => ({ fontPalette: `var(--p-${p})` }) as React.CSSProperties;
const sheet = (css = '') => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }));
sheet(`@font-face{font-family:"mushaf titres";src:url("${titles}") format("woff2")}`);

const family = (page: number) => `mushaf ${page}`;
export const glyphFont = (page: number) => `"${family(page)}"`;
const loads = new Map<string, Promise<void>>(), ready = new Set<string>();
function declare(page: number) {
  sheet(`@font-face{font-family:${glyphFont(page)};src:url("${urls[page]}");font-display:block}`);
  palettes.append(paletteCss(page));
}
/** Une teinte a ses propres noms de palette : en changer redessine les lettres à coup sûr. */
const named = (paper: string, p: string) => `--${paper}-${p}-${skin.t3.slice(1)}-${skin.n5.slice(1)}`;
function paletteCss(page: number) {
  const f = glyphFont(page), css: string[] = [];
  for (const paper of ['jour', 'nuit'] as const) for (const p of ['tajwid', 'vif', ...PLAIN] as const) {
    const c = inks(paper);
    css.push(`@font-palette-values ${named(paper, p)}{font-family:${f};override-colors:${TAJWID.map((ink, i) => `${i} ${i === 14 ? '#0000' : c[inkOf(p, ink, i)]}`).join(',')}}`);
  }
  return css.join('');
}
const names = () => (['jour', 'nuit'] as const).map(paper => `${paper === 'jour' ? ':root' : ':root[data-paper="nuit"]'}{${['tajwid', 'vif', ...PLAIN].map(p => `--p-${p}:${named(paper, p)}`).join(';')}}`).join('');
const chosen = sheet(names()), palettes = sheet();
/** Réécrit les palettes des pages déjà ouvertes quand la couverture change. */
export function tintInks(next: Skin) {
  if (next.t3 === skin.t3 && next.n5 === skin.n5) return;
  skin = next;
  palettes.textContent = [...declared].map(paletteCss).join('');
  chosen.textContent = names();
}
function load(name: string, sample: string, before?: () => void) {
  let p = loads.get(name);
  if (!p) {
    before?.();
    p = document.fonts.load(`20px "${name}"`, sample).then(l => { if (!l.length) throw new Error('font'); ready.add(name); });
    p.catch(() => loads.delete(name));
    loads.set(name, p);
  }
  return p;
}
const declared = new Set<number>();
export const loadGlyphs = (page: number) => load(family(page), '\ufc41', () => { if (!declared.has(page)) { declared.add(page); declare(page); } });
const loadTitles = () => load('mushaf titres', titleGlyph(1));

/** Vrai quand ces polices sont là, faux si l'une manque (sans connexion), null en attendant. */
function useFonts(names: string[], start: () => Promise<unknown>) {
  const key = names.join(), all = names.every(n => ready.has(n));
  const [seen, setSeen] = useState<{ key: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (all) return;
    let alive = true;
    start().then(() => { if (alive) setSeen({ key, ok: true }); }, () => { if (alive) setSeen({ key, ok: false }); });
    return () => { alive = false; };
  }, [key]);
  return all || (seen?.key === key ? seen.ok : null);
}
export const usePageFont = (page: number, basmala: boolean) => useFonts([family(page), `texte ${page}`, ...(basmala ? [family(1)] : [])],
  () => Promise.all([loadGlyphs(page), loadPage(page).then(() => ready.add(`texte ${page}`)), basmala && loadGlyphs(1)]));
export const useTitleFont = () => useFonts(['mushaf titres'], loadTitles) === true;

/** Les signes de quelques mots d'un verset dont la sourate est chargée, pour les écrire hors de la page. */
export const glyphsOf = (s: number, n: number) => glyphLines(pageOf(s, n)).flatMap(l => ('pieces' in l ? l.pieces : [])).filter(p => p.kind === 'word' && p.w.s === s && p.w.n === n).map(p => p.t);
