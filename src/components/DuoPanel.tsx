import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Mic, Pause, Play, Square } from 'lucide-react';
import { sung } from '../coach/melody';
import type { Clip } from '../coach/player';
import { info } from '../coach/text';
import { usePair } from '../coach/usePair';
import { useCompared, useSheikhVerse, useVerseTry } from '../coach/useDuo';
import type { Take } from '../coach/useTake';
import type { Try } from '../coach/verse';
import { wordsOf } from '../coach/verse';
import { VoiceLine } from '../coach/VoiceLine';
import type { Ear } from '../coach/words/useReading';
import type { CoachTake } from '../types/tajweed';
import { DuoAdvice, DuoChart, score } from './DuoView';
import { Hold } from '../design/hold';
import { Glass, GlassTop, Panel } from './Glass';
import { SheikhMenu } from './Menus';

const span = (t: Try): Clip => { const w = t.sung.words.filter(x => x !== null); return { src: t.src, from: Math.max(0, w[0][0] - 0.25), to: w[w.length - 1][1] + 0.35 }; };
/** Un seul mot, un peu élargi : on l'entend mal coupé trop près. */
const cut = (c: Clip, at: [number, number]): Clip => ({ src: c.src, from: Math.max(0, at[0] - 0.08), to: at[1] + 0.08 });
export { span, cut };

/** Sa mélodie posée sur celle du cheikh, un verset à la fois. La récitation et ses corrections restent dessous. */
export const DuoPanel: React.FC<{ take: Take; ear: Ear; surahNumber: number; panel: Panel; onBack: () => void; onClose: () => void; save: (t: CoachTake) => void }> = ({ take, ear, surahNumber: s, panel, onBack, onClose, save }) => {
  const verses = useMemo(() => [...new Set(ear.said.map(x => ear.words[x.word].n))].sort((a, b) => a - b), [ear.said]);
  const [v, setV] = useState(verses[0]), at = verses.indexOf(v), words = useMemo(() => wordsOf(s, v), [s, v]);
  const { sheikh, instead, model, retry } = useSheikhVerse(s, v, ear.ask), pair = usePair();
  const before = useMemo<Try | null>(() => {
    const first = ear.words.findIndex(w => w.n === v), src = take.audio.current?.src;
    if (!take.result || !src || first < 0) return null;
    const x = sung(take.result, ear.said, first, words.length);
    return x.words.some(Boolean) ? { sung: x, src, reading: null } : null;
  }, [ear.said, v]);
  const again = useVerseTry(s, v, ear.ask, save, ear.want), mine = again.heard ?? before;
  const duo = useCompared(model, mine), old = useCompared(model, before), recording = again.state === 'recording';
  useEffect(() => { pair.stop(); again.reset(); }, [v]);

  const both = () => { if (model.step === 'ready' && mine) pair.play('both', [model.verse.clip, span(mine)]); };
  const word = (i: number) => {
    const a = model.step === 'ready' && model.verse.sung.words[i], b = mine?.sung.words[i];
    if (a && b && model.step === 'ready') pair.play('word', [cut(model.verse.clip, a), cut({ src: mine.src }, b)]);
  };
  const was = old && score(old), now = duo && score(duo), mark = duo?.remarks[0] && 'word' in duo.remarks[0] ? duo.remarks[0].word : undefined;
  return (
    <Glass label="Ma mélodie et la sienne" onClose={onClose} panel={panel} content={`${v} ${model.step} ${again.state} ${!!duo}`}>
      <GlassTop title="Ma mélodie" text={`${info(s).tr}, verset ${v}`} back="Revenir à ma voix" onBack={onBack} onClose={onClose}>
        {verses.length > 1 && <div className="bk-steps">
          <button className="zy-iconbtn zy-press" aria-label="Verset précédent" disabled={at <= 0 || recording} onClick={() => setV(verses[at - 1])}><ChevronLeft className="w-5 h-5" /></button>
          <button className="zy-iconbtn zy-press" aria-label="Verset suivant" disabled={at >= verses.length - 1 || recording} onClick={() => setV(verses[at + 1])}><ChevronRight className="w-5 h-5" /></button>
        </div>}
      </GlassTop>
      <div className="zy-glass-body" data-scroll>
        <div className="zy-glass-text">
          {recording ? <><p className="ar text-[28px] !leading-[1.9] text-center" dir="rtl" lang="ar">{words.map(w => w.parts.map(p => p.t).join('')).join(' ')}</p><VoiceLine take={again.take} height={96} /></>
            : again.state === 'wait' ? <p className="text-center text-muted py-10">J'écoute…</p>
            : model.step === 'load' ? <p className="text-center text-muted py-10" role="status">J'écoute {sheikh.short} sur ce verset…</p>
            : model.step === 'failed' ? <div className="py-4 space-y-3"><p>{model.network ? `La récitation d’${sheikh.short} n'a pas pu se charger. Vérifiez votre connexion.` : `Je n'ai pas réussi à suivre ${sheikh.short} sur ce verset. Essayez-en un autre.`}</p>{model.network && <button className="btn btn-secondary" onClick={retry}>Réessayer</button>}</div>
            : duo && mine ? <>
              <DuoChart key={`${v}${again.state}`} duo={duo} words={words} his={model.verse.sung} mine={mine.sung} pair={pair} name={sheikh.short} mark={mark} onWord={word}
                who={['his', 'mine']} />
              {again.heard && now && <p><b>Cette fois : {now}.</b>{was && ` Avant : ${was}.`}</p>}
              <DuoAdvice key={again.state + v} duo={duo} words={words} name={sheikh.short} />
              <p className="text-muted">Touchez un mot pour l'entendre chez lui, puis chez vous.{instead && ` La voix d’${instead.short} ne peut pas encore être comparée : c'est ${sheikh.short} qui sert de modèle.`}</p>
            </> : <p className="py-4">Je n'ai pas reconnu assez de mots de ce verset pour comparer. Redites-le seul, en entier.</p>}
          {again.state === 'other' && <p role="alert" className="bk-alert">Je n'ai pas reconnu ce verset. Redites-le en entier, depuis le début.</p>}
          {again.state === 'failed' && <p role="alert" className="bk-alert">L'écoute n'a pas marché. Réessayez.</p>}
          {again.take.error && <p role="alert" className="bk-alert">{again.take.error}</p>}
          {pair.failed && <p role="alert" className="bk-alert">La lecture n'a pas marché. Vérifiez votre connexion, puis réessayez.</p>}
        </div>
      </div>
      <div className="zy-glass-acts">
        {!recording && <Hold title="Comparer ma voix à" menu={<SheikhMenu compare />}><button className="btn btn-primary" disabled={!duo || again.state === 'wait'} onClick={pair.on ? pair.stop : both}>{pair.on ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}{pair.on ? (pair.on.at ? 'Vous' : 'Lui') : 'Lui, puis moi'}</button></Hold>}
        <button className="btn btn-stage" disabled={again.state === 'wait'} onClick={recording ? again.take.stop : () => { pair.stop(); again.start(); }}>{recording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}{recording ? 'Terminer' : 'Redire le verset'}</button>
      </div>
    </Glass>
  );
};
