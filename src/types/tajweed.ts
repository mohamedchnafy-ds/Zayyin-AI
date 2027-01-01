import type { Check } from '../coach/words/align';

/** Une remarque du mot à mot. at : "verset.mot", mot compté depuis 0. sure : erreur affirmée, sinon à vérifier à l'oreille. */
export interface WordNote extends Pick<Check, 'kind' | 'fault' | 'letter' | 'ratio' | 'got'> { at: string; sure: boolean }
/** Un mot repris pendant la prise. tries : essais manqués. found : réussi avant la fin. */
export interface RedoneNote extends WordNote { tries: number; found: boolean }
/** Ce que le mot à mot a entendu dans une prise. ok : mot reconnu -> règles réussies, une lettre par règle. */
export interface TakeWords { ok: Record<string, string>; notes: WordNote[]; /** Récité de mémoire : les mots qui ont arrêté la récitation. */ redone?: RedoneNote[] }

/** Une prise : seulement des chiffres. Le son des mots manqués est à part, dans services/voice.ts. */
export interface CoachTake {
  t: number;                              // date (ms)
  kind: string;                           // 'passage', 'mot' (un mot repris seul) ou identifiant d'exercice
  passage?: string;                       // ex. "1:1-7"
  word?: string;                          // mot repris seul, ex. "1:7.3"
  value?: number;                         // mesure de l'exercice
  breath?: number;                        // souffle le plus long (s)
  range?: number;                         // étendue (demi-tons)
  self?: Record<string, boolean>;         // règle -> réussie, notée à l'oreille
  words?: TakeWords;                      // absent si le mot à mot n'a pas été lancé
}
