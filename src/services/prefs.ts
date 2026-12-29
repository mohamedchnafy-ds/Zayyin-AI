import type { ReciterId } from '../coach/reciters';

/** Ce que le téléphone télécharge au premier usage : le modèle et son moteur. */
export const LIGHT_MB = 40, PRECISE_MB = 135;

const PREFS_KEY = 'zayyin_prefs_v1', OLD_PREFS = 'tajweed_coach_prefs_v1';
/** colors : les lettres prennent la couleur de leur règle. zoom : 1 pour la page entière. reciter : le cheikh qu'on écoute. precise : écouter avec Muaalem léger. */
export interface Prefs { surah: number; from: number; to: number; beginner: boolean; beat: number; words: boolean; live: boolean; colors: boolean; zoom: number; reciter: ReciterId; precise: boolean }
const DEFAULT_PREFS: Prefs = { surah: 1, from: 1, to: 7, beginner: true, beat: 0.45, words: true, live: true, colors: true, zoom: 1, reciter: 'husary', precise: false };
export const loadPrefs = (): Prefs => {
  try {
    const mine = localStorage.getItem(PREFS_KEY);
    // Premier lancement : le passage et le tempo viennent de Tajwīd Mastery ; les erreurs en direct sont actives d'office.
    return mine ? { ...DEFAULT_PREFS, ...JSON.parse(mine) } : { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(OLD_PREFS) || '{}'), words: true, live: true };
  } catch { return DEFAULT_PREFS; }
};

export const storePrefs = (p: Prefs) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ } };
