import type { ReciterId } from '../coach/reciters';

/** Ce que le téléphone télécharge au premier usage : le modèle et son moteur. */
export const LIGHT_MB = 40, PRECISE_MB = 135;

const PREFS_KEY = 'zayyin_prefs_v1', OLD_PREFS = 'tajweed_coach_prefs_v1';
export type Paper = 'auto' | 'jour' | 'nuit';
/** Ce qui montre le mot en cours pendant la récitation ; dessinés dans livre.css. */
export type Guide = 'trainee' | 'bloc' | 'fleche' | 'loupe' | 'ligne';
/** colors : les lettres prennent la couleur de leur règle. reciter : le cheikh qu'on écoute. precise : écouter avec Muaalem léger. paper : le papier du livre, auto suit le mode sombre de l'appareil. line : voir le trait d'or pendant qu'on tient un madd. count : compter les temps au-dessus de la page pendant la récitation. voice : garder sa voix sur les mots manqués. lens : agrandir le verset qu'on récite. guide : l'indicateur du mot en cours. misread, tajwid : ce que l'app corrige, les erreurs de lecture et les règles de tajwid. hide : cacher les mots, qui se montrent une fois dits. strict : s'arrêter sur une erreur de lecture, et attendre que le mot soit repris. chime : prévenir par un son. after : essais manqués avant la première lettre. cover, tint : la couverture du livre et sa teinte. */
export interface Prefs { surah: number; from: number; to: number; beginner: boolean; beat: number; words: boolean; live: boolean; colors: boolean; reciter: ReciterId; precise: boolean; paper: Paper; line: boolean; count: boolean; voice: boolean; lens: boolean; guide: Guide; misread: boolean; tajwid: boolean; hide: boolean; strict: boolean; chime: boolean; after: number; cover: string; tint: number }
const DEFAULT_PREFS: Prefs = { surah: 1, from: 1, to: 7, beginner: true, beat: 0.45, words: true, live: true, colors: true, reciter: 'husary', precise: false, paper: 'auto', line: true, count: true, voice: true, lens: true, guide: 'trainee', misread: true, tajwid: true, hide: false, strict: false, chime: true, after: 3, cover: 'mamelouk', tint: 0 };
export const loadPrefs = (): Prefs => {
  try {
    const mine = localStorage.getItem(PREFS_KEY);
    // Premier lancement : le passage et le tempo viennent de Tajwīd Mastery ; les erreurs en direct sont actives d'office.
    // Avant, le papier de nuit était un oui ou un non : un oui reste la nuit, un non suit désormais l'appareil.
    const { night, ...kept } = JSON.parse(mine || '{}');
    return mine ? { ...DEFAULT_PREFS, ...(night && { paper: 'nuit' }), ...kept } : { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(OLD_PREFS) || '{}'), words: true, live: true };
  } catch { return DEFAULT_PREFS; }
};

/** Réciter de mémoire a besoin de l'écoute en direct et des erreurs de lecture. */
export const LISTENING = { words: true, live: true, misread: true } as const;
export const fromMemory = (p: Prefs) => p.words && p.live && (p.hide || p.strict);

export const storePrefs = (p: Prefs) => { try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* stockage indisponible */ } };
