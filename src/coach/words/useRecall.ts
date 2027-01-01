import { useEffect, useRef, useState } from 'react';
import { chime } from '../chime';
import type { Take } from '../useTake';
import { Help, Hold, more, Recall } from './recall';
import type { Ear } from './useReading';

/** Ce qui vient de se passer, le temps de le dire. */
export type Cheer = { kind: 'found' | 'let' | 'verse'; word: number } | null;
const CHEER = 2400; // millisecondes
const LATE = 3;     // mots : au-delà, un mot que l'app n'a pas bien entendu se montre quand même

/**
 * Réciter de mémoire. on : l'écoute ne regarde que la lecture ; strict : une erreur arrête la récitation.
 * shown : les mots que l'on peut montrer, parce qu'ils ont été dits.
 */
export function useRecall({ on, strict, sound, after, take, ear, place }: { on: boolean; strict: boolean; sound: boolean; after: number; take: Take; ear: Ear; /** Le passage ouvert. */ place: string }) {
  const coach = useRef<Recall>(null), [hold, setHold] = useState<Hold | null>(null), [cheer, setCheer] = useState<Cheer>(null);
  const [hint, setHint] = useState<{ word: number; help: Help } | null>(null), [redone, setRedone] = useState<ReadonlyMap<number, number>>(new Map()), [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [, redraw] = useState(0);
  const shown = useRef(new Set<number>()), recording = take.state === 'recording', going = on && recording;
  const latest = useRef({ resume: ear.resume, sound, strict });
  latest.current = { resume: ear.resume, sound, strict };

  useEffect(() => {
    if (!going) { setHold(null); setHint(null); setCheer(null); return; }
  }, [going]);
  // Une prise, ou un autre passage que la récitation a fait trouver : on repart de rien.
  useEffect(() => { if (going) { setRedone(new Map()); setLeft(new Set()); } }, [going, place]);
  /** La dernière prise de mémoire : elle sert encore au résultat, une fois finie. */
  const past = useRef<Recall>(null);
  useEffect(() => { shown.current = new Set(); coach.current = going ? past.current = new Recall(after, w => latest.current.resume(w)) : null; }, [going, place, after]);

  const heard = going && ear.live?.step === 'live' ? ear.live.reading : null;
  useEffect(() => {
    const c = coach.current;
    if (!heard || !c) return;
    if (latest.current.strict) {
      const turn = c.hear(heard);
      if (turn) {
        setHold(c.hold); setHint(null); setRedone(new Map(c.redone)); setLeft(new Set(c.left));
        if (turn.step === 'miss') {
          // Ce qu'il a dit après l'erreur se recouvre : il le redira.
          for (const w of shown.current) if (w >= turn.hold.word) shown.current.delete(w);
          setCheer(null);
          const ac = take.context.current;
          if (latest.current.sound && ac?.state === 'running') chime(ac);
        } else { shown.current.add(turn.word); setCheer({ kind: turn.step, word: turn.word }); }
        return;
      }
    }
    if (c.hold) return;
    const before = shown.current.size;
    for (const w of heard.heardWords) shown.current.add(w);
    for (const f of heard.faults) if (!latest.current.strict) shown.current.add(f.word);
    for (let w = heard.at - LATE; w >= 0 && !shown.current.has(w); w--) shown.current.add(w);
    if (shown.current.size !== before) redraw(n => n + 1);
    // Un verset vient de finir, sans qu'il ait fallu s'y reprendre.
    const at = heard.at, end = ear.words[at - 1]?.end ? at - 1 : -1;
    if (end >= 0 && end !== told.current) { told.current = end; if (!heard.faults.some(f => ear.words[f.word]?.n === ear.words[end].n)) setCheer({ kind: 'verse', word: end }); }
  }, [heard]);
  const told = useRef(-1);
  useEffect(() => { told.current = -1; }, [going, place]);
  useEffect(() => { if (!cheer) return; const t = setTimeout(() => setCheer(null), CHEER); return () => clearTimeout(t); }, [cheer]);

  // Le suivi rapide reconnaît les mots plus tôt que l'écoute qui juge.
  if (going && !hold) ear.seen().forEach(w => shown.current.add(w));
  const done = (w: number) => shown.current.has(w);
  /** Le mot à souffler : celui que l'on reprend, sinon le premier qui n'a pas encore été dit. */
  const next = () => { let w = Math.max(0, heard?.at ?? 0); while (done(w)) w++; return w; };
  if (hint && done(hint.word)) setHint(null);
  return {
    hold, cheer, redone, left, done, shown: shown.current.size,
    /** Les mots qui ont arrêté la récitation, chacun avec sa première erreur, pour l'historique. */
    stops: () => [...(past.current?.first ?? [])].map(([word, fault]) => ({ word, fault, tries: past.current!.redone.get(word) ?? 1, found: !past.current!.left.has(word) })),
    /** L'aide donnée sur ce mot. */
    helpOn: (w: number): Help => (hold?.word === w ? hold.help : hint?.word === w ? hint.help : 0),
    hinted: hint,
    hint: () => {
      const c = coach.current;
      if (!c) return;
      if (c.hold) { setHold(c.hint()); return; }
      const word = next();
      if (word < ear.words.length) setHint(h => ({ word, help: h?.word === word ? more(h.help) : 1 }));
    },
    skip: () => { const t = coach.current?.skip(); if (t?.step === 'let') { shown.current.add(t.word); setHold(null); setCheer({ kind: 'let', word: t.word }); } },
  };
}
export type RecallState = ReturnType<typeof useRecall>;
