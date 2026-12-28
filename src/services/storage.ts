import type { CoachTake } from '../types/tajweed';

/* Clé partagée avec Tajwīd Mastery, publiée à la même adresse : dans un même navigateur, l'historique est commun.
   Ce carnet contient aussi les chapitres et les quiz de Tajwīd Mastery : on ne touche qu'à coachTakes. */
const KEY = 'tajweed_user_stats_v1';
const MAX_TAKES = 1500;
type Book = Record<string, unknown> & { coachTakes?: CoachTake[] };

const load = (): Book => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; } catch { return {}; }
};
const store = (book: Book, takes: CoachTake[]) => {
  const kept = [...new Map(takes.map(t => [t.t, t])).values()].sort((a, b) => a.t - b.t).slice(-MAX_TAKES);
  try { localStorage.setItem(KEY, JSON.stringify({ ...book, coachTakes: kept, lastActive: Date.now() })); } catch { /* stockage plein ou refusé */ }
  // Demande au navigateur de ne pas effacer ces données de lui-même.
  void navigator.storage?.persist?.().catch(() => undefined);
  return kept;
};

export const loadTakes = (): CoachTake[] => load().coachTakes ?? [];

/** Ajoute la prise, ou la remplace si elle existe déjà (même date). */
export const saveTake = (take: CoachTake) => { const book = load(); return store(book, [...(book.coachTakes ?? []), take]); };

export const exportBook = () => JSON.stringify(load());

const isTake = (t: unknown): t is CoachTake => {
  const x = t as CoachTake | null;
  return !!x && typeof x.t === 'number' && typeof x.kind === 'string' && (x.passage === undefined || /^\d+:\d+-\d+$/.test(x.passage));
};

/** Ajoute une sauvegarde à ce qui est déjà là, sans rien effacer. Rend le nombre de prises ajoutées, ou null si le texte n'est pas une sauvegarde. */
export const importBook = (text: string): number | null => {
  let from: Book;
  try { from = JSON.parse(text); } catch { return null; }
  if (!from || !Array.isArray(from.coachTakes)) return null;
  const book = load(), had = book.coachTakes ?? [], known = new Set(had.map(t => t.t));
  const fresh = from.coachTakes.filter(t => isTake(t) && !known.has(t.t));
  store({ ...from, ...book }, [...had, ...fresh]);
  return fresh.length;
};
