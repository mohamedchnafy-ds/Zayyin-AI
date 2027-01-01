import { useEffect, useMemo, useRef, useState } from 'react';
import type { TakeWords } from '../../types/tajweed';
import { takeWords } from '../history';
import { verses as versesOf, Word } from '../text';
import type { Phrase } from '../dsp';
import type { Take } from '../useTake';
import type { Check, Said } from './align';
import type { Place } from './find';
import { NOTHING } from './live';
import { around, judge } from './retry';
import { isDoubt, isFault, ruleFor, Want, wanted } from './remarks';
import { LiveState, useLeadWord, useWords, WordsState } from './useWords';

export interface PassageVerse { n: number; words: Word[] }
/** Un mot du passage : verset, rang dans le verset, et s'il termine le verset. */
export interface PassageWord { n: number; i: number; word: Word; end: boolean }

/** L'écoute mot à mot d'une prise, prête à afficher. */
export function useReading({ take, surahNumber, verses, auto, direct, precise, misread, tajwid, recall = false, onHeard, onPlace }: {
  take: Take; surahNumber: number; verses: PassageVerse[]; auto: boolean; direct: boolean; precise: boolean; /** Ce qu'il faut corriger ; l'écoute, elle, ne change pas. */ misread: boolean; tajwid: boolean; /** Réciter de mémoire : en direct, seule la lecture compte ; le tajwid attend le résultat. */ recall?: boolean; /** Les versets entendus, premier et dernier : on peut ne réciter qu'une partie du passage. */
  onHeard: (w: TakeWords, verses: [number, number]) => void;
  /** La récitation est ailleurs : aller à ce passage, sans arrêter la prise. Faux si son texte n'a pas pu se charger. */
  onPlace: (p: Place) => Promise<boolean>;
}) {
  const { state: heardState, listen, ask, reset, live: heardLive, open, close, warm, lead, resume } = useWords(precise, auto);
  const words = useMemo<PassageWord[]>(() => verses.flatMap(v => v.words.map((w, i) => ({ n: v.n, i, word: w, end: i === v.words.length - 1 }))), [verses]);
  const want = useMemo<Want>(() => ({ misread, tajwid }), [misread, tajwid]);
  // Une écoute qui a trouvé la récitation ailleurs ne vaut qu'une fois l'écran arrivé à ce passage.
  const [unreachable, setUnreachable] = useState(false);
  const arrived = (p?: Place) => !p || (p.surah === surahNumber && p.from === verses[0].n && p.to === verses[verses.length - 1].n);
  const go = useRef(onPlace);
  go.current = onPlace;
  const livePlace = heardLive?.step === 'live' ? heardLive.reading.place : undefined, donePlace = heardState.step === 'done' ? heardState.place : undefined;
  const liveHere = arrived(livePlace), doneHere = arrived(donePlace);
  useEffect(() => { if (livePlace && !liveHere) void go.current(livePlace); }, [heardLive]);
  useEffect(() => { if (donePlace && !doneHere) void go.current(donePlace).then(ok => { if (!ok) setUnreachable(true); }); }, [heardState]);
  const live = useMemo<LiveState>(() => (!liveHere ? { step: 'live', reading: NOTHING } : heardLive?.step === 'live' ? { ...heardLive, reading: { ...heardLive.reading, faults: heardLive.reading.faults.filter(wanted(recall ? { misread: true, tajwid: false } : want)) } } : heardLive), [heardLive, liveHere, want, recall]);
  const state = useMemo<WordsState>(() => (doneHere ? heardState : unreachable ? { step: 'error', network: true } : { step: 'listen', progress: 1 }), [heardState, doneHere, unreachable]);
  const passage = () => ({
    surah: surahNumber, verseEnd: words.map(w => w.end),
    first: versesOf(surahNumber).filter(v => v[0] < verses[0].n).reduce((n, v) => n + v[1].split(' ').length, 0),
  });
  /** Les mots pour lesquels on a écouté : passé à un autre passage, le résultat d'avant ne vaut plus rien. */
  const heardIn = useRef(words);
  const start = () => {
    const samples = take.samples.current, result = take.result;
    if (samples && result) { setUnreachable(false); heardIn.current = words; listen({ samples, phrases: result.phrases, anywhere: true, recall, ...passage() }); }
  };
  /** Juge un mot repris seul, avec le rythme mesuré dans la prise entière. */
  const retry = async (c: Check, samples: Float32Array, phrases: Phrase[]) => {
    const { verseEnd, first, surah: n } = passage(), [from, to] = around(verseEnd, c.word);
    const r = await ask({ samples, phrases, surah: n, first: first + from, verseEnd: verseEnd.slice(from, to + 1), unit: reading?.unit });
    return judge(r, c.word - from, c.kind);
  };
  // En direct : le son part vers l'écoute dès le début de la prise, et s'arrête avec elle.
  take.listener.current = direct ? () => open(passage(), recall) : null;
  const recording = take.state === 'recording';
  useEffect(() => { if (recording) return close; }, [recording, close]);
  // Le mot en cours vient d'un suivi plus rapide que l'écoute qui juge ; ailleurs que sur ce passage, il ne vaut rien.
  const led = useLeadWord(lead, recording && direct), leading = liveHere && led < words.length ? led : -1;
  const latest = useRef(start);
  latest.current = start;
  const latestRetry = useRef(retry);
  useEffect(() => { if (take.result && auto) latest.current(); else reset(); }, [take.result, auto, reset]);

  const reading = state.step === 'done' && (donePlace || heardIn.current === words) ? state.reading : null;
  latestRetry.current = retry;
  const known = !!reading && reading.recognised;
  const heard = useRef(onHeard);
  heard.current = onHeard;
  useEffect(() => { if (reading && known) {
    const at = reading.said.map(s => words[s.word].n);
    heard.current(takeWords(reading, words.map(w => `${w.n}.${w.i}`), want), at.length ? [Math.min(...at), Math.max(...at)] : [verses[0].n, verses[verses.length - 1].n]);
  } }, [reading, want]);

  const phrases = take.result?.phrases;
  const latestAsk = useRef(ask);
  latestAsk.current = ask;
  return useMemo(() => {
    const checks: Check[] = known ? reading.checks.filter(wanted(want)) : [];
    const inTime = (a: Check, b: Check) => a.t - b.t;
    // Le dernier mot avant un silence dure jusqu'à la fin du souffle.
    const said: Said[] = !known ? [] : reading.said.map(s => {
      const end = phrases?.find(p => s.b >= p.a - 0.1 && s.b <= p.b + 0.1)?.b, next = reading.said.find(x => x.a > s.a);
      return end !== undefined && (!next || next.a > end) ? { ...s, b: Math.max(s.b, end) } : s;
    });
    const at = said.map(s => words[s.word].n), first = Math.min(...at), last = Math.max(...at);
    return {
      /** Ce mot est dans un verset récité ; vrai partout tant que rien n'est reconnu. */
      recited: (w: PassageWord) => !at.length || (w.n >= first && w.n <= last),
      want, warm, state, live, /** Le mot à éclairer pendant la récitation, ou -1. */ at: leading, start: () => latest.current(), words, twin: state.step === 'done' && !!state.twin,
      /** Attendre ce mot, après une erreur. */
      resume, /** Les mots déjà finis et reconnus, au plus tôt. */ seen: () => [...(lead.current?.seen ?? [])].filter(w => w <= leading),
      /** Écouter un autre son, sans toucher à cette lecture. */
      ask: ((j: Parameters<typeof ask>[0]) => latestAsk.current(j)) as typeof ask,
      retry: (c: Check, samples: Float32Array, phrases: Phrase[]) => latestRetry.current(c, samples, phrases), known, unrecognised: !!reading && !known, heardText: reading?.text ?? '', checks, said,
      faults: checks.filter(isFault).sort(inTime), doubts: checks.filter(isDoubt).sort(inTime),
      heardWords: new Set(known ? reading.heardWords : []),
      ruleOf: (c: Check) => ruleFor(c.kind, words[c.word]?.word, words[c.word + 1]?.word),
      /** Le moment où ce mot a été dit ; near départage un mot repris plusieurs fois. */
      spanOf: (word: number, near?: number): Said | undefined => {
        const all = said.filter(s => s.word === word);
        return near === undefined ? all[all.length - 1] : all.sort((x, y) => Math.abs((x.a + x.b) / 2 - near) - Math.abs((y.a + y.b) / 2 - near))[0];
      },
    };
  }, [want, warm, state, live, leading, words, known, reading, phrases, resume]);
}
export type Ear = ReturnType<typeof useReading>;
