/* Les erreurs de lecture : une voyelle ou une lettre à la place d'une autre, un mot changé, sauté ou ajouté.
   L'alignement du tajwid tolère ces écarts pour rester juste sur les durées ; ici, on les cherche. */

/** near : pour chaque son écrit, la plus forte vraisemblance de chaque signe entre ses deux voisins, en logarithme. */
export interface Sounds { text: string; probs: number[]; times: number[]; near: Float32Array[] }
/** v : voyelle ; c : lettre ; w : mot. got vide : mot sauté ; want vide : mot ajouté.
    sure : faux quand le modèle confond souvent ces sons, à réécouter plutôt qu'à affirmer. */
export interface Slip { word: number; kind: 'v' | 'c' | 'w'; want: string; got: string; t: number; sure: boolean }
/** Le texte attendu tel qu'il a été parcouru : le mot de chaque signe, et son passage (un mot repris compte deux fois). */
export interface Told { text: string; word: number[]; visit: number[]; /** Passages suivis d'un arrêt. */ stop: boolean[] }

// Mesuré sur 8 cheikhs, des élèves et des phrases aux lettres changées : de combien ce qui est entendu doit être plus vraisemblable que ce qui était attendu.
const VOWEL = 2, LETTER = 4, LETTER_LIGHT = 8, MAYBE = 1; // le modèle léger confond plus de lettres, il lui en faut plus pour affirmer
const BROKEN = 0.5, SHORTEST = 2; // un mot dont moins de la moitié des lettres s'entendent n'est plus ce mot ; plus court, on ne peut pas le dire
const ADDED = 3; // lettres d'un mot ajouté
const LONG = 'اۥۦ', SHORT = 'َُِ', MUTE = 'ڇـؙ۪ۜٲ', NASAL = 'نم', ALIKE = 'لنمر'; // ALIKE : le modèle les prend l'une pour l'autre
const plain = (c: string) => (c === 'ں' ? 'ن' : c === '۾' ? 'م' : c);
const isVowel = (c: string) => c !== '' && (SHORT.includes(c) || LONG.includes(c));
const timbre = (c: string) => (LONG.includes(c) ? LONG.indexOf(c) : SHORT.indexOf(c));
interface Token { c: string; a: number; b: number; hidden: boolean }

/** Une longueur n'est pas une erreur de lecture : les répétitions comptent pour un seul son. */
function tokens(t: string): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < t.length; i++) {
    if (MUTE.includes(t[i])) continue;
    const c = plain(t[i]), last = out[out.length - 1];
    if (last?.c === c) { last.b = i; last.hidden ||= c !== t[i]; } else out.push({ c, a: i, b: i, hidden: c !== t[i] });
  }
  return out;
}

const cost = (x: Token, y: Token) => {
  if (x.c === y.c) return 0;
  if ((x.hidden || y.hidden) && NASAL.includes(x.c) && NASAL.includes(y.c)) return 0.1; // l'ikhfâ' et l'iqlâb sont jugés avec le tajwid
  const v = isVowel(x.c);
  if (v !== isVowel(y.c)) return 3;
  if (!v) return 1;
  return LONG.includes(x.c) === LONG.includes(y.c) ? 0.9 : timbre(x.c) === timbre(y.c) ? 0.5 : 1.2;
};
const lone = (x: Token) => (LONG.includes(x.c) ? 0.4 : isVowel(x.c) ? 0.7 : 1);

/** code : rang d'un signe dans les sorties du modèle. light : c'est le modèle léger. */
export function slips(told: Told, heard: Sounds, code: (c: string) => number, light: boolean): Slip[] {
  const R = tokens(told.text), H = tokens(heard.text), n = R.length, m = H.length, W = m + 1;
  if (!n || !m) return [];
  const d = new Float32Array((n + 1) * W), how = new Uint8Array((n + 1) * W);
  for (let i = 1; i <= n; i++) { d[i * W] = d[(i - 1) * W] + lone(R[i - 1]); how[i * W] = 1; }
  for (let j = 1; j <= m; j++) { d[j] = d[j - 1] + lone(H[j - 1]); how[j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const a = d[(i - 1) * W + j - 1] + cost(R[i - 1], H[j - 1]), b = d[(i - 1) * W + j] + lone(R[i - 1]), c = d[i * W + j - 1] + lone(H[j - 1]);
    const best = Math.min(a, b, c); d[i * W + j] = best; how[i * W + j] = best === a ? 0 : best === b ? 1 : 2;
  }
  const steps: [number, number][] = []; // -1 : rien en face
  for (let i = n, j = m; i || j;) { const h = how[i * W + j]; steps.push(h === 0 ? [--i, --j] : h === 1 ? [--i, -1] : [-1, --j]); }
  steps.reverse();

  const same = ([i, j]: [number, number]) => i >= 0 && j >= 0 && cost(R[i], H[j]) <= 0.1;
  /** De combien ce qui est entendu l'emporte sur ce qui était attendu. */
  const lead = (i: number, j: number) => {
    let got = 0, want = -99;
    for (let k = H[j].a; k <= H[j].b; k++) { got = Math.max(got, heard.probs[k]); want = Math.max(want, heard.near[k][code(R[i].c)]); }
    return Math.log(got) - want;
  };
  // Une voyelle longue écourtée n'est pas une autre voyelle : le tajwid s'en occupe.
  const fine = (k: number, way: number): boolean => {
    const s = steps[k]; if (!s) return true;
    const [i, j] = s, long = i < 0 ? LONG.includes(H[j].c) : j < 0 && LONG.includes(R[i].c);
    return long ? fine(k + way, way) : same(s);
  };

  const closing = (i: number) => { const v = told.visit[R[i].a]; return told.stop[v] && !R.slice(i + 1).some(x => told.visit[x.a] === v); };

  // Mot par mot : ce qui était attendu, retrouvé, et entendu à la place.
  interface Part { word: number; core: number; hit: number; hits: string; lost: string; got: Token[]; slips: Slip[]; from: number }
  const parts = new Map<number, Part>(), added: Slip[] = [];
  let extra: Token[] = [], before = -1, lastTime = heard.times[0];
  const text = (ts: Token[]) => ts.map(t => t.c).join('');
  const letters = (s: string) => [...s].filter(c => !isVowel(c)).join('');
  const flush = (next: number) => {
    const t = letters(text(extra));
    // Se reprendre sur un mot voisin n'est pas ajouter un mot.
    if (before >= 0 && next >= 0 && t.length >= ADDED) {
      const near = [told.visit[R[before].a] - 1, told.visit[R[before].a], told.visit[R[next].a], told.visit[R[next].a] + 1].map(v => letters(text(R.filter(x => told.visit[x.a] === v))));
      if (!near.some(w => w.length > 1 && (t.includes(w.slice(0, 3)) || w.includes(t.slice(0, 3))))) added.push({ word: told.word[R[next].a], kind: 'w', want: '', got: heard.text.slice(extra[0].a, extra[extra.length - 1].b + 1), t: heard.times[extra[0].a], sure: false });
    }
    extra = [];
  };
  steps.forEach(([i, j], k) => {
    if (i < 0) { extra.push(H[j]); const p = before >= 0 && parts.get(told.visit[R[before].a]); if (p) p.got.push(H[j]); return; }
    flush(i); before = i;
    const v = told.visit[R[i].a], x = R[i];
    let p = parts.get(v); if (!p) parts.set(v, p = { word: told.word[x.a], core: 0, hit: 0, hits: '', lost: '', got: [], slips: [], from: lastTime });
    if (!isVowel(x.c)) { p.core++; if (same([i, j])) { p.hit++; p.hits += x.c; } else if (j < 0) p.lost += x.c; }
    if (j < 0) return;
    p.got.push(H[j]); lastTime = heard.times[H[j].b];
    if (same([i, j])) return;
    const y = H[j], a = isVowel(x.c), b = lead(i, j);
    if (a !== isVowel(y.c) || (a && timbre(x.c) === timbre(y.c)) || b < MAYBE) return;
    // La dernière lettre avant un arrêt, muette ou rebondie, s'entend mal.
    const clean = fine(k - 1, -1) && fine(k + 1, 1) && !closing(i);
    p.slips.push({ word: p.word, kind: a ? 'v' : 'c', want: x.c, got: y.c, t: heard.times[y.a], sure: a ? b >= VOWEL : b >= (light ? LETTER_LIGHT : LETTER) && clean && !(ALIKE.includes(x.c) && ALIKE.includes(y.c)) });
  });

  // Un mot repris remplace sa première lecture.
  const last = new Map<number, Part & { own: number }>(), order = [...parts.values()];
  // Une lettre qui manque au mot voisin est sans doute la sienne : « rabbuka » sauté laisse le kâf de « wadda'aka ».
  order.forEach((p, i) => { const lost = (order[i - 1]?.lost ?? '') + (order[i + 1]?.lost ?? ''); last.set(p.word, { ...p, own: [...p.hits].filter(c => !lost.includes(c)).length }); });
  const out: Slip[] = [...added];
  const opening = last.get(order[0].word); // le tout premier son est souvent mal entendu
  for (const p of last.values()) {
    const said = letters(text(p.got));
    if (p.core >= SHORTEST && !p.own && p.hit <= p.core * BROKEN && said.length <= p.hit) out.push({ word: p.word, kind: 'w', want: 'x', got: '', t: p.from, sure: true });
    else if (p.core > SHORTEST && p.hit < p.core * BROKEN && said.length >= SHORTEST) out.push({ word: p.word, kind: 'w', want: 'x', got: text(p.got), t: p.from, sure: p !== opening });
    else {
      // Un écart affirmé suffit pour un mot : les doutes à côté de lui viennent souvent de la même erreur.
      const all = p === opening ? p.slips.map(s => ({ ...s, sure: s.sure && s.kind === 'v' })) : p.slips, sure = all.filter(s => s.sure);
      out.push(...(sure.length ? sure : all));
    }
  }
  return out.sort((x, y) => x.t - y.t);
}
