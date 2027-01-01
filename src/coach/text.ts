import index from './quran/index.json';
import layout from './quran/pages.json';
import s1 from './quran/1.json';
import s102 from './quran/102.json';
import s108 from './quran/108.json';
import s110 from './quran/110.json';
import s112 from './quran/112.json';
import { MAX_WORDS } from './words/find';
import { refsUrl } from './words/refsUrl';
import { PRIORITY, RULES, Family } from './rules';

type Annotation = [number, number, string];
/** Numéro, texte, règles, puis les signes d'arrêt s'il y en a : [rang du mot, signe]. */
export type Verse = [number, string, Annotation[], [number, string][]?];
/** count : nombre de versets. */
export interface SurahInfo { n: number; ar: string; tr: string; fr: string; count: number }
/** Un son à tenir, et ses temps : de lo à hi. */
export interface Held { rule: string; lo: number; hi: number }
const HELD: Record<string, [number, number]> = { madd_munfasil: [4, 5], madd_muttasil: [4, 5], madd_6: [6, 6], madd_246: [2, 6], ghunnah: [2, 2], ikhfa: [2, 2], ikhfa_shafawi: [2, 2], iqlab: [2, 2], idghaam_ghunnah: [2, 2], idghaam_shafawi: [2, 2] };
/** holds : ce qui se tient dans ce mot, dans l'ordre où on le dit. stop : signe d'arrêt du mushaf, à la fin du mot. */
export interface Word { parts: { t: string; fam: Family | null }[]; rules: string[]; holds: Held[]; stop?: string }

export const SURAHS: SurahInfo[] = index;
export const info = (n: number) => SURAHS[n - 1] ?? SURAHS[0];

/* Une sourate par fichier, chargée à la demande. Celles des exercices sont dans l'app. */
const files = import.meta.glob<string>('./quran/[0-9]*.json', { query: '?url&no-inline', import: 'default', eager: true });
const texts = new Map<number, Verse[]>(([[1, s1], [102, s102], [108, s108], [110, s110], [112, s112]] as const).map(([n, v]) => [n, v as unknown as Verse[]]));
const pending = new Map<number, Promise<void>>();

export const hasText = (n: number) => texts.has(info(n).n);
/** Le texte d'une sourate déjà chargée. */
export const verses = (n: number): Verse[] => {
  const v = texts.get(info(n).n);
  if (!v) throw new Error(`Sourate ${n} non chargée`);
  return v;
};
export function loadText(n: number): Promise<void> {
  n = info(n).n;
  // La prononciation attendue suit, pour que l'écoute marche aussi sans connexion.
  void fetch(refsUrl(n)).catch(() => undefined);
  if (texts.has(n)) return Promise.resolve();
  let p = pending.get(n);
  if (!p) {
    p = fetch(files[`./quran/${n}.json`]).then(async r => {
      if (!r.ok) throw new Error('text');
      texts.set(n, await r.json());
    }).finally(() => pending.delete(n));
    pending.set(n, p);
  }
  return p;
}

export const BASMALA = verses(1)[0][1];

const size = (v: Verse) => v[1].split(' ').length;
const reach = (all: Verse[], from: number, words: number, verses: number, step: 1 | -1) => {
  let to = from, total = size(all[from - 1]);
  for (let k = from + step; k >= 1 && k <= all.length && Math.abs(k - from) < verses && (total += size(all[k - 1])) <= words; k += step) to = k;
  return to;
};
/** Dernier verset que l'on peut réciter d'une prise à partir de celui-ci. */
export const furthest = (n: number, from: number) => reach(verses(n), from, MAX_WORDS, Infinity, 1);

/* Les 604 pages du mushaf de Médine. Chaque page commence et finit avec un verset entier. */
const PAGES = layout as [number, number, number[]][];
/* Première page de chaque hizb, d'après son premier verset (npm quran-meta) ; la page 62 s'ouvre un verset avant le juz 4, que les mushafs y annoncent. */
const HIZB = [1, 12, 22, 32, 42, 52, 62, 73, 82, 93, 102, 113, 122, 132, 142, 151, 162, 173, 182, 193, 202, 212, 222, 232, 242, 252, 262, 273, 282, 293, 302, 313, 322, 332, 342, 352, 362, 372, 382, 392, 402, 414, 422, 432, 442, 452, 462, 472, 482, 492, 503, 514, 522, 532, 542, 553, 562, 572, 582, 592];
export const PAGE_COUNT = PAGES.length;
export const hizbOf = (page: number) => HIZB.filter(p => p <= page).length;
export const juzOf = (page: number) => Math.ceil(hizbOf(page) / 2);
export const pageOf = (s: number, v: number) => {
  let lo = 0, hi = PAGES.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1, [a, b] = PAGES[m]; if (a < s || (a === s && b <= v)) lo = m; else hi = m - 1; }
  return lo + 1;
};
/** Ce que la page contient de chaque sourate, versets compris. */
export const pageParts = (page: number): { s: number; from: number; to: number }[] => {
  const [s, v] = PAGES[page - 1], next = PAGES[page] ?? [115, 1], parts = [];
  for (let n = s; n < next[0] || (n === next[0] && next[1] > 1); n++) parts.push({ s: n, from: n === s ? v : 1, to: n === next[0] ? next[1] - 1 : info(n).count });
  return parts;
};
/** Le passage récité à partir de ce verset : jusqu'à la fin de la page, sans changer de sourate. */
export const toPageEnd = (s: number, from: number) => ({ surah: s, from, to: pageParts(pageOf(s, from)).find(p => p.s === s)!.to });
export const loadPage = (page: number) => Promise.all(pageParts(page).map(p => loadText(p.s)));

export interface PageWord { s: number; n: number; i: number; word: Word; end: boolean }
export type PageLine = { title: number } | { basmala: true } | { words: PageWord[] };
/** Les lignes d'une page dont les sourates sont chargées, comme dans le mushaf imprimé. */
export function pageLines(page: number): PageLine[] {
  const parts = pageParts(page), first = parts[0].from === 1 ? parts[0].s : parts[0].s + 1;
  const all = parts.flatMap(({ s, from, to }) => verses(s).slice(from - 1, to).flatMap(v => toWords(v).map((word, i, w) => ({ s, n: v[0], i, word, end: i === w.length - 1 }))));
  let at = 0, title = first;
  return PAGES[page - 1][2].map(c => (c < 0 ? { title: title++ } : c === 0 ? { basmala: true } : { words: all.slice(at, at += c) }));
}

/** Compare des noms écrits à la française ou à l'anglaise : Yassine et Ya-Sin, Ar-Rahmane et Ar-Rahman, Al-Kahf et kahf. */
const plain = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/ou|oo/g, 'u').replace(/ch/g, 'sh').replace(/dj/g, 'j').replace(/ee/g, 'i').replace(/[^a-z0-9\u0621-\u064a]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/(.)\1/g, '$1').replace(/([a-z]{2})[eh]$/, '$1');
export function findSurahs(asked: string): SurahInfo[] {
  const q = asked.trim();
  if (/^\d+$/.test(q)) return SURAHS.filter(s => String(s.n) === q).concat(SURAHS.filter(s => String(s.n) !== q && String(s.n).startsWith(q)));
  const name = plain(q);
  return SURAHS.filter(s => [s.tr, s.fr, s.ar].some(x => plain(x).includes(name)));
}

const rank = (r: string) => PRIORITY.indexOf(r);
const strongest = (a: string | null, b: string | null) => (!a ? b : !b ? a : rank(a) <= rank(b) ? a : b);
const isMark = (c: string) => /\p{M}/u.test(c);

/**
 * Découpe un verset en mots colorés. Le texte n'est jamais modifié : on ne fait que le découper.
 * Une couleur commence toujours sur une lettre, et lâm + alif restent ensemble (ligature).
 */
export function toWords([, text, notes, stops]: Verse): Word[] {
  const rule: (string | null)[] = Array(text.length).fill(null);
  for (const [a, b, r] of notes) for (let i = a; i < b; i++) rule[i] = strongest(rule[i], r);

  let at = 0;
  return text.split(' ').map((w, k) => {
    const letters: { t: string; r: string | null }[] = [];
    for (let i = 0; i < w.length; i++) {
      const prev = letters[letters.length - 1], r = rule[at + i];
      const lamAlif = prev && prev.t[0] === 'ل' && !/[اآأإٱ]/.test(prev.t) && 'اآأإٱ'.includes(w[i]);
      if (prev && (isMark(w[i]) || lamAlif)) { prev.t += w[i]; prev.r = strongest(prev.r, r); }
      else letters.push({ t: w[i], r });
    }
    const parts: Word['parts'] = [];
    for (const l of letters) {
      const fam = l.r ? RULES[l.r].fam : null, last = parts[parts.length - 1];
      if (last && last.fam === fam) last.t += l.t; else parts.push({ t: l.t, fam });
    }
    const end = at + w.length;
    const rules = [...new Set(notes.filter(([a, b]) => a < end && b > at).map(x => x[2]))].sort((x, y) => rank(x) - rank(y));
    const holds = notes.filter(([a, , r]) => a >= at && a < end && HELD[r]).sort((x, y) => x[0] - y[0]).map(([, , r]) => ({ rule: r, lo: HELD[r][0], hi: HELD[r][1] }));
    at = end + 1;
    return { parts, rules, holds, stop: stops?.find(x => x[0] === k)?.[1] };
  });
}

export const fragment = ([s, v, a, b]: [number, number, number, number]) =>
  toWords(verses(s)[v - 1]).slice(a, b + 1);

export const arabicNumber = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);
