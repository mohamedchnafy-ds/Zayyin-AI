/* Compare ce que le modèle a entendu à ce qu'il fallait entendre, mot par mot.
   Adapté de imam.py, HisnLabs Tajweed v2 (Apache-2.0). Voir remarks.ts pour ce qui est affirmé et ce qui reste à vérifier à l'oreille. */

/** q : qalqala, g : ghunna, d : idghâm avec ghunna, l : idghâm sans ghunna, k : ikhfâ', b : iqlâb,
    s : madd munfasil, t : madd muttasil, z : madd lâzim, n : madd naturel, h : chadda, i : izhâr,
    c : lettre, v : voyelle, w : mot sauté, changé ou ajouté (voir slips.ts),
    a : madd de l'arrêt, e : lettre lourde, f : râ' léger. */
import { codeOf, legible } from './hear';
import { slips, Told } from './slips';

export type Kind = 'q' | 'g' | 'd' | 'l' | 'k' | 'b' | 's' | 't' | 'z' | 'n' | 'h' | 'i' | 'c' | 'v' | 'a' | 'e' | 'f' | 'w';
type Unit = [Kind, number, number, number];
export type Form = [string, Unit[]];
/** Enchaîné, arrêt après, départ dessus, mot seul. Voir scripts/build_word_refs.py. */
export type WordForms = (Form | null)[];

export interface Heard { text: string; probs: number[]; times: number[]; heavy: number[]; light: number[]; near: Float32Array[] }
/** ok : null quand le modèle n'est pas assez sûr pour se prononcer. */
export interface Check { word: number; kind: Kind; ok: boolean | null; fault?: 'absent' | 'short' | 'clear'; letter: string; t: number; ratio?: number; prob?: number; got?: string; /** Erreur de lecture que l'on affirme ; sinon elle reste à réécouter. */ sure?: boolean }
/** Un mot tel qu'il a été dit : une lecture, avec son début et sa fin approchés, en secondes. */
export interface Said { word: number; a: number; b: number }
/** recognised : le passage a été reconnu. text : ce que le modèle a écrit. unit : durée du madd naturel de ce récitateur, en secondes ; NaN s'il en manque pour la mesurer. */
export interface Reading { checks: Check[]; heardWords: number[]; said: Said[]; recognised: boolean; text: string; unit: number; /** Le dernier mot abordé, même à peine entamé : hit sons reconnus sur core, depuis a. */ reach?: Reach }
export interface Reach { word: number; a: number; hit: number; core: number }

/** Pour suivre une voix qui n'a pas fini. open : le dernier mot peut n'être qu'entamé. free : elle peut avoir commencé à n'importe quel mot, et non au début d'un verset. */
export interface Going { open?: boolean; free?: boolean; /** Le mot que l'on attend, après une erreur : on peut repartir de lui ou d'un peu avant. */ resume?: number; /** De combien de mots on peut revenir en arrière. */ back?: number }

const MIN_PROB = 0.3;
/** Un madd allongé dure au moins deux madds naturels du même récitateur ; en dessous de ce rapport, il est trop court. */
export const SHORT_MADD = 1.85;
/** Un madd naturel deux fois plus bref que les autres a perdu sa longueur. Plus haut, c'est le pas du modèle (40 ms) et l'élan de la phrase que l'on mesure : à 0,7, des récitateurs confirmés et une quarantaine d'élèves sur 159 étaient repris à tort. */
const DROPPED = 0.5;
/** Voyelle avalée avant l'arrêt. */
const SWALLOWED = 0.7;
/** Une ghunna dure deux temps, comme un madd naturel : chez qui récite vite, elle est brève sans être trop courte. */
const NASAL = 1;
const LONG = 'اۥۦ', HARAKAT = 'َُِ', MIN_NATURAL = 2;
const STOP = 2, JOIN_VERSES = 1, REPEAT = 1, BACK = 4, FAR = 3, EXTRA = 0.5, UNREAD = 0.6, LATE = 3, SAME = 0.4; // LATE : prix fixe pour commencer ou finir ailleurs qu'aux bords du passage
const WHOLE = 0.5, PART = 0.4; // part des lettres retrouvées, sur tout le passage ou sur les mots parcourus
// Dans un long passage, quelques mots courants se retrouvent toujours : MINE est la part de ce qui a été dit qui doit venir du passage.
// Si l'on a surtout récité autre chose après, il faut BEYOND lettres retrouvées, sans trous (SURE).
const MINE = 0.45, BEYOND = 20, SURE = 0.7;
export const NOT_CORE = new Set('اۥۦَُِںڇ۾ـٲؙ۪ۜ');

/** Chemin le moins coûteux à travers les mots : arrêts, reprises quelques mots plus haut, versets enchaînés ou non. */
function path(words: WordForms[], verseEnd: boolean[], h: string, { free = false, open = false, resume = -1, back = BACK }: Going) {
  const W = words.length, N = h.length;
  const base: number[] = [], len: number[] = [], sym: string[] = [], owner: number[] = [];
  for (let w = 0; w < W; w++) for (let f = 0; f < 4; f++) {
    const p = words[w][f]?.[0], usable = p !== undefined && !(w === 0 && f < 2) && !(w === W - 1 && f % 2 === 0);
    base.push(sym.length); len.push(usable ? p.length : -1);
    if (usable) for (let i = 0; i <= p.length; i++) { sym.push(i ? p[i - 1] : ''); owner.push(w * 4 + f); }
  }
  // Un madd ou une ghunna trop court n'est qu'une longueur perdue, pas un son manqué : c'est justement ce qu'il faut entendre.
  const drop = Float32Array.from(sym, (c, s) => (c && c === sym[s - 1] ? SAME : 1));
  const S = sym.length, from = new Int32Array(S * (N + 1)); // -1 : même place, un son en trop ; -2 : son lu ; -3 : son omis ; ≥ 0 : saut
  let prev = new Float32Array(S).fill(Infinity), cur = new Float32Array(S);
  const verseStart = verseEnd.map((_, w) => { while (w > 0 && !verseEnd[w - 1]) w--; return w; });
  // Avant le passage (basmala) ou après un arrêt (on continue au-delà du passage choisi), des sons en trop comptent peu.
  const spare = new Uint8Array(S);
  for (let n = 1; n < W * 4; n += 2) if (len[n] >= 0) spare[base[n] + len[n]] = 1;

  const relax = (v: Float32Array, j: number) => {
    const row = j * S;
    const jump = (a: number, to: number, cost: number) => {
      if (len[to] >= 0 && v[a] + cost < v[base[to]]) { v[base[to]] = v[a] + cost; from[row + base[to]] = a; return true; }
      return false;
    };
    for (let pass = 0, again = true; again && pass < 3; pass++) {
      again = false;
      for (let w = 0; w < W; w++) for (let f = 0; f < 4; f++) {
        const n = w * 4 + f; if (len[n] < 0) continue;
        const b = base[n], end = b + len[n];
        for (let s = b + 1; s <= end; s++) { const o = v[s - 1] + drop[s]; if (o < v[s]) { v[s] = o; from[row + s] = -3; } }
        if (f % 2 === 0) { const c = verseEnd[w] ? JOIN_VERSES : 0; jump(end, n - f + 4, c); jump(end, n - f + 5, c); }
        else for (let r = Math.max(0, Math.min(verseStart[w], w - back + 1, resume < 0 ? w : verseStart[resume])); r <= Math.min(W - 1, w + 1); r++) {
          // On reprend quelques mots plus haut, au début du verset, ou au mot attendu.
          if (r < w - back + 1 && r !== verseStart[w] && !(resume >= 0 && (r === verseStart[resume] || (r <= resume && r > resume - BACK)))) continue;
          const c = (verseEnd[w] ? 0 : STOP) + (r <= w ? REPEAT : 0) + (r < w - BACK + 1 && r !== verseStart[w] && r !== resume ? FAR : 0);
          for (const g of [2, 3]) if (jump(end, r * 4 + g, c) && r <= w) again = true;
        }
      }
    }
  };
  // On commence au début du passage, ou plus loin, au début d'un autre verset.
  for (let w = 0; w < W; w++) {
    const verse = w === 0 || verseEnd[w - 1];
    if (verse || free) for (const f of [2, 3]) {
      const n = w * 4 + f;
      if (len[n] >= 0) { prev[base[n]] = !w || w === resume ? 0 : verse ? LATE : LATE + 1; if (verse) spare[base[n]] = 1; }
    }
  }
  from.fill(-1, 0, S);
  relax(prev, 0);
  for (let j = 1; j <= N; j++) {
    const row = j * S, c = h[j - 1], more = j > 1 && c === h[j - 2] ? SAME : 1;
    for (let s = 0; s < S; s++) {
      let v = prev[s] + (spare[s] ? Math.min(EXTRA, more) : more), how = -1;
      if (sym[s]) { const d = prev[s - 1] + (sym[s] === c ? 0 : 1); if (d <= v) { v = d; how = -2; } }
      cur[s] = v; from[row + s] = how;
    }
    relax(cur, j);
    [prev, cur] = [cur, prev];
  }
  // On peut s'arrêter avant la fin du passage choisi.
  let best = Infinity, s = -1, unread = 0;
  for (let w = W - 1; w >= 0; w--) {
    const left = Math.min(LATE, unread * UNREAD);
    for (const f of [1, 3]) { const n = w * 4 + f; if (len[n] >= 0) { const e = base[n] + len[n], v = prev[e] + left; if (v < best) { best = v; s = e; } } }
    // La voix continue : le dernier mot peut n'être qu'entamé.
    if (open) for (let f = 0; f < 4; f++) { const n = w * 4 + f; for (let e = base[n] + 1; e < base[n] + len[n] + (f % 2 ? 0 : 1); e++) if (prev[e] + left < best) { best = prev[e] + left; s = e; } }
    unread += words[w][3]![0].length;
  }
  const steps: { s: number; j: number; how: number }[] = [];
  for (let j = N; ;) {
    const how = from[j * S + s];
    if (j === 0 && how === -1) break;
    steps.push({ s, j, how });
    if (how >= 0) s = how; else if (how === -1) j--; else if (how === -2) { s--; j--; } else s--;
  }
  return { steps: steps.reverse(), sym, owner };
}

/** known : le madd naturel mesuré dans une prise plus longue, pour juger un mot repris seul. going : pendant la récitation, voir Going. */
export function read(words: WordForms[], verseEnd: boolean[], heard: Heard, known = NaN, going: Going = {}): Reading {
  const h = heard.text, none: Reading = { checks: [], heardWords: [], said: [], recognised: false, text: h, unit: NaN };
  if (!h || !words.length) return none;
  const { steps, sym, owner } = path(words, verseEnd, h, going);
  const told: Told = { text: '', word: [], visit: [], stop: [] };

  // Texte attendu tel qu'il a été récité, et position entendue de chaque son attendu.
  let ref = '';
  const b: number[] = [0], units: { kind: Kind; s: number; e: number; word: number; visit: number }[] = [];
  const visits: { word: number; form: number; core: number; hit: number; a: number; b: number }[] = [];
  let open = -1;
  const visit = (n: number) => {
    const w = n >> 2, f = words[w][n & 3]!; open = visits.length;
    visits.push({ word: w, form: n & 3, core: 0, hit: 0, a: NaN, b: NaN });
    for (const [kind, s, e, o] of f[1]) units.push({ kind, s: ref.length + s, e: ref.length + e, word: w + o, visit: open });
  };
  for (const { s, j, how } of steps) {
    if (how >= 0) { visit(owner[s]); continue; }
    if (open < 0) visit(owner[s]);
    if (how === -1) { b[ref.length] = j; continue; }
    const c = sym[s];
    if (how === -2 && h[j - 1] === c) { const v = visits[open], t = heard.times[j - 1]; if (Number.isNaN(v.a)) v.a = t; v.b = t; }
    if (!NOT_CORE.has(c)) { visits[open].core++; if (how === -2 && h[j - 1] === c) visits[open].hit++; }
    ref += c; b[ref.length] = j; told.word.push(visits[open].word); told.visit.push(open);
  }

  told.text = ref; told.stop = visits.map(v => v.form % 2 === 1); 
  const clear = visits.map(v => v.hit >= Math.max(1, v.core * 0.5));
  const lastOfBreath = (v: number) => visits[v].form % 2 === 1;
  const count = (t: string, c: string) => t.split(c).length - 1;
  const stretch = (a: number, z: number, c: string) => {
    let k = Math.max(0, a); while (k < z && h[k] !== c) k++;
    if (k >= Math.min(z, h.length)) return [0, 0];
    let s = k, e = k; while (s > 0 && h[s - 1] === c) s--; while (e < h.length && h[e] === c) e++;
    return [s, e];
  };
  const run = (a: number, z: number, c: string) => { const [s, e] = stretch(a, z, c); return e - s; };
  /** Durée d'une voyelle, de son attaque au son suivant ; NaN si elle ne s'entend pas ou si rien ne la suit. */
  const vowel = (u: (typeof units)[number]) => {
    const c = ref[u.s], from = Math.max(0, b[u.s] - 1), to = Math.min(h.length, b[u.e] + 1);
    let k = from; while (k < to && h[k] !== c) k++;
    let s = k, e = k;
    if (k < to) { while (s > 0 && h[s - 1] === c) s--; while (e < h.length && h[e] === c) e++; if (s > 0 && HARAKAT.includes(h[s - 1])) s--; }
    else { // Voyelle si brève que le modèle n'écrit qu'une voyelle courte.
      k = from; while (k < to && h[k] !== HARAKAT[LONG.indexOf(c)]) k++;
      if (k >= to) return NaN;
      s = k; e = k + 1;
    }
    return e < h.length ? heard.times[e] - heard.times[s] : NaN;
  };
  const natural = units.filter(u => u.kind === 'n' && clear[u.visit] && !lastOfBreath(u.visit)).map(vowel).filter(d => d > 0.08 && d < 2).sort((x, y) => x - y);
  const middle = natural.length ? (natural[(natural.length - 1) >> 1] + natural[natural.length >> 1]) / 2 : NaN, own = natural.length >= MIN_NATURAL ? middle : NaN;
  // Seul, on récite souvent plus lentement : si ce passage a son propre madd naturel, c'est le plus long des deux qui sert.
  const unit = Number.isNaN(known) ? own : Math.max(known, middle || 0);

  /** Il manque un seul son à cette ghunna, mais elle dure bien deux temps au rythme de ce récitateur. */
  const held = (a: number, z: number, c: string, golden: number) => {
    const [s, e] = stretch(a, z, c);
    return e - s === golden - 1 && e < h.length && heard.times[e] - heard.times[s] >= NASAL * unit;
  };

  const last = new Map<string, Check>();
  units.forEach(u => {
    const hs = b[u.s], he = b[u.e], c = ref[u.s], golden = u.e - u.s;
    const near = h.slice(Math.max(0, hs - 1), he + 1);
    const extraNun = count(h.slice(Math.max(0, hs - 2), he), 'ن') > count(ref.slice(Math.max(0, u.s - 2), u.e), 'ن');
    // Un madd naturel est lui-même dans l'étalon : il en faut un de plus pour le juger.
    const ratio = !'stzna'.includes(u.kind) ? undefined : u.kind !== 'n' ? vowel(u) / unit : !Number.isNaN(known) ? vowel(u) / known : natural.length <= MIN_NATURAL ? NaN : vowel(u) / unit;
    const deaf = 'ef'.includes(u.kind) && Number.isNaN(heard.heavy[Math.min(hs, h.length - 1)]); // ce modèle n'entend pas l'emphase
    let fault: Check['fault'];
    if (ratio !== undefined) { if (ratio < (u.kind === 'n' ? DROPPED : u.kind === 'a' ? SWALLOWED : SHORT_MADD)) fault = 'short'; }
    else if (u.kind === 'e' || u.kind === 'f') {
      // On ne doute que si le modèle entend nettement le contraire, et rien de ce qui était attendu.
      if (h[hs] === c) {
        let e = hs + 1; while (e < h.length && (h[e] === c || HARAKAT.includes(h[e]))) e++;
        const heavy = Math.max(...heard.heavy.slice(hs, e)), light = Math.max(...heard.light.slice(hs, e));
        if (u.kind === 'e' ? light >= 0.9 && heavy <= 0.1 : heavy >= 0.9 && light <= 0.1) fault = 'absent';
      }
    }
    else if (u.kind === 'h') { if (run(hs - 1, he + 1, c) === 1) fault = 'short'; }
    else if (u.kind === 'i') { if (!h.slice(hs, he + 1).includes('ن') && /[ں۾]/.test(near)) fault = 'absent'; }
    else if (u.kind === 'q') { if (!near.includes('ڇ')) fault = 'absent'; }
    else if (u.kind === 'b') { if (!near.includes('۾')) fault = 'absent'; }
    else if (u.kind === 'l') { if (extraNun) fault = 'clear'; }
    else if (u.kind === 'k') {
      const n = run(hs, Math.max(he, hs + 1), 'ں');
      if (!n && h.slice(hs, he + 1).includes('ن')) fault = 'clear'; else if (n && n < golden - 1) fault = 'short';
    } else {
      if (u.kind === 'd' && c !== 'ن' && extraNun) fault = 'clear';
      else if (run(hs - 1, he + 1, c) < golden && !held(hs - 1, he + 1, c, golden)) fault = 'short';
    }
    const seg = heard.probs.slice(Math.max(0, hs - 1), he + 1), sure = seg.length > 0 && Math.min(...seg) >= MIN_PROB;
    // L'idghâm se joue entre deux mots : les deux doivent avoir été reconnus.
    const sound = clear[u.visit] && (visits[u.visit].word === u.word || clear[u.visit - 1] !== false);
    // Un mot repris remplace sa première lecture ; deux fois la même règle dans un mot font deux remarques.
    const rank = units.filter(x => x.visit === u.visit && x.word === u.word && x.kind === u.kind).indexOf(u);
    last.set(`${u.kind}${u.word}.${rank}`, {
      word: u.word, kind: u.kind, ok: !sound || deaf || Number.isNaN(ratio) || (fault && !sure) ? null : !fault, fault: sound && sure ? fault : undefined,
      letter: u.kind === 'q' ? ref[u.s - 1] : c, t: heard.times[Math.min(hs, h.length - 1)], ratio, prob: seg.length ? Math.min(...seg) : 0,
    });
  });
  // Une voyelle, une lettre ou un mot à la place d'un autre : ce n'est plus du tajwid, mais la lecture même.
  const misread = going.open ? [] : slips(told, heard, codeOf, !Number.isNaN(heard.heavy[0])).map((s): Check => ({ word: s.word, kind: s.kind, ok: false, sure: s.sure, letter: s.want, got: s.kind === 'w' ? legible(s.got) : s.got, t: s.t }));
  const letters = (t: string) => [...t].filter(c => !NOT_CORE.has(c)).length, size = (w: number) => letters(words[w][3]![0]);
  // Un mot dure jusqu'au suivant ; le dernier avant un arrêt s'arrête à son dernier son, l'écran l'étend jusqu'au silence.
  const said = visits.flatMap((v, i): Said[] => {
    if (!clear[i] || Number.isNaN(v.a)) return [];
    const next = visits[i + 1];
    return [{ word: v.word, a: v.a, b: !lastOfBreath(i) && next && next.a > v.b ? next.a : v.b }];
  });
  const best = new Map<number, number>();
  visits.forEach(v => best.set(v.word, Math.max(best.get(v.word) ?? 0, v.hit)));
  // On peut n'avoir récité qu'une partie du passage : c'est sur les mots parcourus que l'on se prononce.
  const sum = (ns: Iterable<number>) => [...ns].reduce((a, n) => a + n, 0), hits = sum(best.values()), again = sum(visits.map(v => v.hit));
  const whole = hits / Math.max(1, sum(words.map((_, w) => size(w)))), span = hits / Math.max(1, sum([...best.keys()].map(size)));
  return {
    checks: [...last.values(), ...misread].sort((x, y) => x.word - y.word || x.t - y.t),
    heardWords: [...new Set(visits.filter((_, i) => clear[i]).map(v => v.word))],
    said,
    recognised: whole >= WHOLE || (hits >= 5 && span >= PART && again >= letters(h) * MINE) || (hits >= BEYOND && span >= SURE),
    text: h,
    unit: own,
    reach: visits.length ? (({ word, a, hit, core }) => ({ word, a, hit, core }))(visits[visits.length - 1]) : undefined,
  };
}
