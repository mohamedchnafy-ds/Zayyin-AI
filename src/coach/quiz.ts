/* Les défis : des cartes tirées de ses propres difficultés. Ce qui résiste revient plus souvent ; ce qui est su s'efface. */
import type { CoachTake } from '../types/tajweed';
import { surahOf, versesOf } from './history';
import { planOf, sizeOf } from './review';
import { alike, bare, Sense, senseAt } from './sense';
import { info, toWords, verses, Word } from './text';
import { isMisread } from './words/remarks';

const DAY = 864e5, HALF = 21; // jours : une vieille erreur compte deux fois moins
const HEALED = 3;             // réussites de suite après lesquelles un mot n'est plus difficile

/** Un mot qui résiste. missed : combien de fois manqué ; heard : combien de fois récité ; ok : réussi depuis, et combien de fois de suite. */
export interface Weak { s: number; n: number; i: number; missed: number; heard: number; ok: number; score: number }
/** Les mots où la lecture hésite, du plus difficile au moins difficile. Le tajwid n'y entre pas : il se travaille dans les exercices. */
export function weakOf(takes: CoachTake[], now = Date.now()): Weak[] {
  const all = new Map<string, Weak & { weight: number }>();
  for (const t of [...takes].filter(t => t.words).sort((a, b) => a.t - b.t)) {
    const s = surahOf(t) ?? (t.word ? Number(t.word.split(':')[0]) : null), w = t.words!;
    if (!s) continue;
    const bad = new Set([...w.notes, ...(w.redone ?? [])].filter(x => x.sure && isMisread(x)).map(x => x.at));
    for (const at of new Set([...Object.keys(w.ok), ...bad])) {
      const key = `${s}:${at}`, was = all.get(key);
      if (!was && !bad.has(at)) continue;
      const [n, i] = at.split('.').map(Number), x = was ?? { s, n, i, missed: 0, heard: 0, ok: 0, score: 0, weight: 0 };
      x.heard++;
      if (bad.has(at)) { x.missed++; x.ok = 0; x.weight += 0.5 ** ((now - t.t) / DAY / HALF); } else x.ok++;
      all.set(key, x);
    }
  }
  return [...all.values()].filter(x => x.ok < HEALED).map(({ weight, ...x }) => ({ ...x, score: weight / (1 + x.ok) })).sort((a, b) => b.score - a.score);
}

/** Ce qui avait manqué la dernière fois dans ces versets ; null si l'un d'eux n'a jamais été récité. */
export function lastMissed(takes: CoachTake[], s: number, from: number, to: number): Set<string> | null {
  const out = new Set<string>(), past = takes.filter(t => t.words && surahOf(t) === s).sort((a, b) => b.t - a.t);
  for (let v = from; v <= to; v++) {
    const last = past.find(t => { const [a, b] = versesOf(t); return v >= a && v <= b && Object.keys(t.words!.ok).some(at => Math.floor(+at) === v); });
    if (!last) return null;
    for (const x of [...last.words!.notes, ...(last.words!.redone ?? [])]) if (x.sure && isMisread(x) && Math.floor(+x.at) === v) out.add(x.at);
  }
  return out;
}

export type Cloak = 'lire' | 'alterne' | 'fin' | 'lettre' | 'tout';
/** dire : des versets à réciter. trou : le mot qui manque. sens : ce que veut dire un mot. suite : le verset qui vient après. */
export type Card = { kind: 'dire'; s: number; from: number; to: number; cloak: Cloak; why: string } | { kind: 'trou' | 'sens'; s: number; from: number; to: number; i: number } | { kind: 'suite'; s: number; from: number; to: number };
export type Game = 'faible' | 'memoire' | 'chaine' | 'question';

const VERSES = 4, WORDS = 42; // ce qui tient sur une carte
/** Trois ou quatre versets autour de celui-ci, sans dépasser la carte. */
function around(s: number, v: number): [number, number] {
  let from = v, to = v, words = sizeOf(s, v);
  const fits = (x: number) => x >= 1 && x <= info(s).count && to - from + 1 < VERSES && words + sizeOf(s, x) <= WORDS;
  // Le verset d'avant d'abord : c'est l'élan qui manque le plus souvent.
  for (const step of [-1, 1, 1, -1, 1, 1, -1, -1]) { const x = step < 0 ? from - 1 : to + 1; if (fits(x)) { words += sizeOf(s, x); if (step < 0) from = x; else to = x; } }
  return [from, to];
}
/** Pour commencer, avant toute récitation : des sourates que presque tout le monde connaît. */
const FIRST: [number, number][] = [[1, 2], [112, 2], [114, 2], [113, 2], [110, 2], [108, 2], [103, 2], [111, 2], [109, 2], [106, 2]];
const CLOAKS: Cloak[] = ['lire', 'alterne', 'fin', 'lettre', 'tout'];

const mix = <T,>(list: T[]): T[] => list.map(x => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);

/** Un jeu de cartes. many : combien. */
export function deckOf(game: Game, takes: CoachTake[], many = game === 'question' ? 8 : game === 'chaine' ? 20 : 5): Card[] {
  const weak = weakOf(takes), plan = planOf(takes, { misread: true, tajwid: false }), places: { s: number; v: number; i?: number; why: string }[] = [];
  const add = (s: number, v: number, why: string, i?: number) => { if (!places.some(p => p.s === s && Math.abs(p.v - v) < 3)) places.push({ s, v, i, why }); };
  weak.forEach(x => add(x.s, x.n, x.ok ? 'à confirmer' : x.missed > 1 ? `manqué ${x.missed} fois` : 'manqué la dernière fois', x.i));
  // Un jeu sans rien de connu découragerait : deux cartes au moins sont déjà sues, quand il y en a.
  const hard = places.splice(0).slice(0, Math.max(1, Math.ceil(many * 0.7)));
  places.push(...hard);
  mix([...plan.values()].filter(d => !d.reading)).forEach(d => add(d.s, d.v, 'pour l’entretenir'));
  weak.forEach(x => add(x.s, x.n, 'à confirmer', x.i));
  (takes.length ? mix(FIRST) : FIRST).forEach(([s, v]) => add(s, v, 'pour commencer'));
  const list = game === 'chaine' ? [...places].reverse().sort((a, b) => Number(a.why.startsWith('manqué')) - Number(b.why.startsWith('manqué'))) : places;
  return list.slice(0, many).map((p, k): Card => {
    const [from, to] = around(p.s, p.v), last = to < info(p.s).count;
    if (game === 'question' || (game === 'faible' && k % 2)) {
      const size = sizeOf(p.s, p.v), i = p.i !== undefined && p.i < size ? p.i : Math.floor(Math.random() * size), turn = game === 'question' ? k % 3 : (k >> 1) % 2 ? 2 : 0;
      if (turn === 2 && last && info(p.s).count > 4) return { kind: 'suite', s: p.s, from: p.v < info(p.s).count ? p.v : p.v - 1, to: p.v < info(p.s).count ? p.v : p.v - 1 };
      return { kind: turn === 1 ? 'sens' : 'trou', s: p.s, from: p.v, to: p.v, i };
    }
    // On cache d'autant plus que le passage est su.
    const step = plan.get(`${p.s}:${p.v}`)?.step ?? 0, cloak = game === 'memoire' ? 'tout' : game === 'chaine' ? 'alterne' : p.why.startsWith('manqué') ? CLOAKS[1] : CLOAKS[Math.min(4, 1 + step)];
    return { kind: 'dire', s: p.s, from, to, cloak: !takes.length && game === 'faible' ? 'alterne' : cloak, why: p.why };
  });
}

export const textOf = (w: Word) => w.parts.map(p => p.t).join('');
/** Une réponse possible : un mot du Coran, un sens en français, ou le début d'un verset. */
export type Answer = { key: string; word?: { s: number; n: number; i: number; word: Word }; sense?: string; opening?: { s: number; n: number; count: number } };
const OPENING = 4;
/** Trois réponses, dont la bonne ; la sourate doit être chargée. Rien s'il n'y a pas de quoi hésiter. */
export function answersOf(c: Exclude<Card, { kind: 'dire' }>, sense: Sense | null | undefined): { all: Answer[]; good: string } | null {
  const text = verses(c.s);
  const two = (good: Answer, others: Answer[]) => { const seen = new Set([good.key]), wrong = others.filter(a => !seen.has(a.key) && !!seen.add(a.key)).slice(0, 2); return wrong.length < 2 ? null : { all: mix([good, ...wrong]), good: good.key }; };
  if (c.kind === 'suite') {
    const start = (n: number): Answer => { const words = toWords(text[n - 1]); return { key: words.slice(0, OPENING).map(w => bare(textOf(w))).join(' '), opening: { s: c.s, n, count: Math.min(OPENING, words.length) } }; };
    const near = text.map(v => v[0]).filter(n => n !== c.to && n !== c.to + 1).sort((a, b) => Math.abs(a - c.to) - Math.abs(b - c.to)).slice(0, 8);
    return two(start(c.to + 1), mix(near).map(start));
  }
  const words = text.filter(v => Math.abs(v[0] - c.from) < 25).flatMap(v => toWords(v).map((word, i) => ({ s: c.s, n: v[0], i, word }))), mine = words.find(w => w.n === c.from && w.i === c.i);
  if (!mine) return null;
  const name = (w: typeof mine) => bare(textOf(w.word)), me = name(mine);
  if (c.kind === 'trou') {
    // Les mots qui ressemblent le plus : c'est là qu'on hésite vraiment.
    const close = words.map(w => ({ w, near: alike(me, name(w)) })).filter(x => name(x.w) !== me && !name(x.w).includes(me) && name(x.w).length > 1).sort((a, b) => b.near - a.near).slice(0, 7);
    return two({ key: me, word: mine }, [close[0], ...mix(close.slice(1))].filter(Boolean).map(x => ({ key: name(x.w), word: x.w })));
  }
  if (!sense || sense[c.from - 1][1][c.i] === null) return null;
  const say = (w: typeof mine) => senseAt(sense, w.n, w.i), good = say(mine), plain = (t: string) => t.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-zà-ÿœ ]/g, '').trim();
  return two({ key: plain(good), sense: good }, mix(words).filter(w => sense[w.n - 1][1][w.i] !== null && alike(me, name(w)) < 0.6 && plain(say(w)).length > 2 && alike(plain(good), plain(say(w))) < 0.62).map(w => ({ key: plain(say(w)), sense: say(w) })));
}

/* ---------- Ce qu'on a gagné ---------- */

const KEY = 'zayyin_defis_v1';
/** seals : les cartes réussies depuis le début. best : le plus long sans-faute, en versets. */
export interface Won { seals: number; best: number; games: number }
export const loadWon = (): Won => { try { return { seals: 0, best: 0, games: 0, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { seals: 0, best: 0, games: 0 }; } };
export const addWon = (seals: number, chain = 0) => { const w = loadWon(), next = { seals: w.seals + seals, best: Math.max(w.best, chain), games: w.games + 1 }; try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* stockage indisponible */ } return next; };
