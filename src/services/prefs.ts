import { createContext, useContext } from 'react';
import type { ReciterId } from '../coach/reciters';

/** Ce que le téléphone télécharge au premier usage : le modèle et son moteur. */
export const LIGHT_MB = 40, PRECISE_MB = 135;

const PREFS_KEY = 'zayyin_prefs_v1', OLD_PREFS = 'tajweed_coach_prefs_v1';
export type Paper = 'auto' | 'jour' | 'nuit';
/** Ce qui montre le mot en cours pendant la récitation ; dessinés dans livre.css. */
export type Guide = 'trainee' | 'bloc' | 'fleche' | 'loupe' | 'ligne';
/** Ce qu'on cache : tout, un mot sur deux, tout sauf la première lettre, la fin des versets, ou le texte flou. */
export type Veil = 'tout' | 'alterne' | 'lettre' | 'fin' | 'flou';
/** Ce que montre le sens : les mots, le verset, ou les deux. */
export type Gloss = 'deux' | 'mots' | 'verset';
/** colors : les lettres prennent la couleur de leur règle. reciter : le cheikh qu'on écoute. precise : écouter avec Muaalem léger. paper : le papier du livre, auto suit le mode sombre de l'appareil. line : voir le trait d'or pendant qu'on tient un madd. count : compter les temps au-dessus de la page pendant la récitation. voice : garder sa voix sur les mots manqués. lens : agrandir le verset qu'on récite. guide : l'indicateur du mot en cours. misread, tajwid : ce que l'app corrige, les erreurs de lecture et les règles de tajwid. hide : cacher les mots, qui se montrent une fois dits. strict : s'arrêter sur une erreur de lecture, et attendre que le mot soit repris. chime : prévenir par un son. after : essais manqués avant la première lettre. cover, tint : la couverture du livre et sa teinte. veil : ce que « cacher » cache ; odd : un mot sur deux, en commençant par l'autre. speed, repeat, gap : la vitesse du cheikh, combien de fois il redit chaque verset (0 : sans fin), et s'il se tait ensuite le temps de le répéter. replay : la vitesse à laquelle on se réécoute. gloss : ce que montre le sens. tip : l'astuce de l'appui long est encore à dire. */
export interface Prefs { surah: number; from: number; to: number; beginner: boolean; beat: number; words: boolean; live: boolean; colors: boolean; reciter: ReciterId; precise: boolean; paper: Paper; line: boolean; count: boolean; voice: boolean; lens: boolean; guide: Guide; misread: boolean; tajwid: boolean; hide: boolean; strict: boolean; chime: boolean; after: number; cover: string; tint: number; veil: Veil; odd: boolean; speed: number; repeat: number; gap: boolean; replay: number; gloss: Gloss; tip: boolean }
const DEFAULT_PREFS: Prefs = { surah: 1, from: 1, to: 7, beginner: true, beat: 0.45, words: true, live: true, colors: true, reciter: 'husary', precise: false, paper: 'auto', line: true, count: true, voice: true, lens: true, guide: 'trainee', misread: true, tajwid: true, hide: false, strict: false, chime: true, after: 3, cover: 'mamelouk', tint: 0, veil: 'tout', odd: false, speed: 1, repeat: 1, gap: false, replay: 1, gloss: 'deux', tip: true };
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

/** Les réglages, pour les boutons qui en portent un bout sous l'appui long. */
export const PrefsContext = createContext<{ prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }>({ prefs: DEFAULT_PREFS, setPrefs: () => undefined });
export const usePrefs = () => useContext(PrefsContext);

/** Ce mot est-il caché ? i : son rang dans le verset, n : le nombre de mots du verset. */
export const veiled = (veil: Veil, odd: boolean, i: number, n: number) => (veil === 'alterne' ? i % 2 === (odd ? 0 : 1) : veil === 'fin' ? i >= Math.min(3, Math.ceil(n / 3)) : true);
