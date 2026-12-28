import index from './quran/index.json';
import s1 from './quran/1.json';
import s102 from './quran/102.json';
import s108 from './quran/108.json';
import s110 from './quran/110.json';
import s112 from './quran/112.json';
import { refsUrl } from './words/refsUrl';
import { PRIORITY, RULES, Family } from './rules';

type Annotation = [number, number, string];
/** Numéro, texte, règles, puis les signes d'arrêt s'il y en a : [rang du mot, signe]. */
export type Verse = [number, string, Annotation[], [number, string][]?];
/** count : nombre de versets. first : dernier verset du passage proposé à l'ouverture. */
export interface SurahInfo { n: number; ar: string; tr: string; fr: string; count: number; first: number }
/** stop : signe d'arrêt du mushaf, à la fin du mot. */
export interface Word { parts: { t: string; fam: Family | null }[]; rules: string[]; stop?: string }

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
/** La sourate s'ouvre par la basmala, sauf At-Tawba ; dans Al-Fâtiha, c'est le verset 1. */
export const opensWithBasmala = (n: number) => n !== 1 && n !== 9;

/** Une prise couvre au plus MAX_WORDS mots, soit environ une page du mushaf ; un verset seul passe toujours. */
export const MAX_WORDS = 150;
const SHORT = { verses: 7, words: 45 }; // passage proposé
const size = (v: Verse) => v[1].split(' ').length;
const reach = (all: Verse[], from: number, words: number, verses: number, step: 1 | -1) => {
  let to = from, total = size(all[from - 1]);
  for (let k = from + step; k >= 1 && k <= all.length && Math.abs(k - from) < verses && (total += size(all[k - 1])) <= words; k += step) to = k;
  return to;
};
/** Dernier verset que l'on peut réciter d'une prise à partir de celui-ci. */
export const furthest = (n: number, from: number) => reach(verses(n), from, MAX_WORDS, Infinity, 1);
/** Le passage proposé à partir de ce verset, ou celui qui finit juste avant. */
export const passageFrom = (n: number, from: number) => ({ from, to: reach(verses(n), from, SHORT.words, SHORT.verses, 1) });
export const passageBefore = (n: number, from: number) => ({ from: reach(verses(n), from - 1, SHORT.words, SHORT.verses, -1), to: from - 1 });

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
    at = end + 1;
    return { parts, rules, stop: stops?.find(x => x[0] === k)?.[1] };
  });
}

export const fragment = ([s, v, a, b]: [number, number, number, number]) =>
  toWords(verses(s)[v - 1]).slice(a, b + 1);

export const arabicNumber = (n: number) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[+d]);

/** Cheikh Al-Husary, comme dans le reste de l'app. */
export const husaryUrl = (s: number, v: number) =>
  `https://everyayah.com/data/Husary_128kbps/${String(s).padStart(3, '0')}${String(v).padStart(3, '0')}.mp3`;
