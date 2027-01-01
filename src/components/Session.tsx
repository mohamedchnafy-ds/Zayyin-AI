import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play, Square } from 'lucide-react';
import { drillFeedback } from '../coach/feedback';
import { DRILLS, RULES } from '../coach/rules';
import { goals, surahForToday } from '../coach/session';
import { info } from '../coach/text';
import { usePair } from '../coach/usePair';
import { useCompared, useSheikhVerse, useVerseTry } from '../coach/useDuo';
import { useTake } from '../coach/useTake';
import { faultsOf, Try, wordsOf } from '../coach/verse';
import { VoiceLine } from '../coach/VoiceLine';
import { doubtName, remark, ruleFor } from '../coach/words/remarks';
import { useWords } from '../coach/words/useWords';
import { Chapter, Fleuron } from '../design/components';
import { ink } from '../design/lively';
import type { Prefs } from '../services/prefs';
import type { CoachTake } from '../types/tajweed';
import { SheikhVerse } from './CoachParts';
import { Stroke } from './DrillEntry';
import { cut, span } from './DuoPanel';
import { DuoAdvice, DuoChart, score } from './DuoView';
import { Arabic, Written } from './MushafPage';
import { spelled } from './ResultBoard';
import { WithText } from './SurahPicker';

const STEPS = ['La voix', 'Le verset', 'Le travail', 'Avant, après'];
const WARM = DRILLS.find(d => d.id === 'tenue')!;
type Props = { takes: CoachTake[]; prefs: Prefs; save: (t: CoachTake) => void; onDone: () => void };

/** Cinq minutes, dans l'ordre : chauffer la voix, dire un verset, le travailler avec le cheikh, s'entendre avant et après. */
export const Session: React.FC<Props> = p => {
  const [s] = useState(() => surahForToday(p.takes));
  return <WithText surahs={[s]} label="le verset du jour"><Steps {...p} s={s} /></WithText>;
};

/** Sur une double page, en face de la séance : comment elle se déroule. */
export const SessionPlan: React.FC = () => (
  <>
    <Chapter title="Cinq minutes par jour">Un seul verset, mais bien.</Chapter>
    <ol className="space-y-4 mt-4">
      {[['La voix', 'une note tenue, pour chauffer sans forcer.'], ['Le verset', 'vous le dites à votre façon.'], ['Le travail', 'votre mélodie se pose sur celle du cheikh, et vous choisissez une chose à changer.'], ['Avant, après', 'vous réécoutez les deux prises à la suite.']].map(([a, b]) => <li key={a}><b>{a}</b> : {b}</li>)}
    </ol>
    <Fleuron />
  </>
);

const MicButton: React.FC<{ on: boolean; wait: boolean; text: string; start: () => void; stop: () => void }> = ({ on, wait, text, start, stop }) => (
  <button className="btn btn-stage" disabled={wait} onClick={on ? stop : start}>{on ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}{on ? 'Terminer' : text}</button>
);

const Steps: React.FC<Props & { s: number }> = ({ takes, prefs, save, onDone, s }) => {
  const [list] = useState(() => goals(takes, s, prefs)), [pick, setPick] = useState(0), { v, todo } = list[pick % list.length], words = useMemo(() => wordsOf(s, v), [s, v]);
  const [step, setStep] = useState(0), top = useRef<HTMLDivElement>(null);
  const { ask, warm: ready } = useWords(prefs.precise, true);
  const { sheikh, model, retry } = useSheikhVerse(s, v, ask, step > 0), pair = usePair();
  const warm = useTake(r => { const f = drillFeedback(r, WARM, prefs.beat); if (f.value !== undefined) save({ t: Date.now(), kind: WARM.id, value: f.value }); });
  const first = useVerseTry(s, v, ask, save, prefs), next = useVerseTry(s, v, ask, save, prefs);
  const one = useCompared(model, first.heard), two = useCompared(model, next.heard);
  const go = (n: number) => { pair.stop(); warm.audio.current?.pause(); setStep(n); };
  useEffect(() => { top.current?.closest('.bk-prose')?.scrollTo({ top: 0 }); return step ? ink(top.current, { skip: 2 }) : undefined; }, [step]);
  // Une étape s'ouvre d'elle-même quand le coach a fini d'écouter.
  useEffect(() => { if (step === 1 && first.heard) go(2); }, [first.heard]);
  useEffect(() => { if (step === 2 && next.heard) go(3); }, [next.heard]);

  const verse = <p className="ar text-[32px] !leading-[1.95] text-center !my-2" dir="rtl" lang="ar"><Phrase s={s} v={v} /></p>;
  const status = (t: typeof first) => <>
    {t.state === 'recording' && <VoiceLine take={t.take} height={110} />}
    {t.state === 'wait' && <p className="text-center text-muted py-4" role="status">{typeof ready === 'number' && ready < 1 ? `J'installe l'écoute, ${Math.floor(ready * 100)} %…` : "J'écoute…"}</p>}
    {t.state === 'other' && <p role="alert" className="bk-alert">Je n'ai pas reconnu ce verset. Redites-le en entier, depuis le début.</p>}
    {t.state === 'failed' && <p role="alert" className="bk-alert">L'écoute n'a pas marché. Vérifiez votre connexion, puis réessayez.</p>}
    {t.take.error && <p role="alert" className="bk-alert">{t.take.error}</p>}
  </>;
  const word = (mine: Try) => (i: number) => {
    const a = model.step === 'ready' && model.verse.sung.words[i], b = mine.sung.words[i];
    if (a && b && model.step === 'ready') pair.play('word', [cut(model.verse.clip, a), cut({ src: mine.src }, b)]);
  };
  const chart = (duo: typeof one, mine: Try) => (
    model.step === 'failed' ? <div className="space-y-2"><p>{model.network ? `La récitation d’${sheikh.short} n'a pas pu se charger.` : `Je n'ai pas réussi à suivre ${sheikh.short} sur ce verset.`} Vos erreurs restent affichées.</p>{model.network && <button className="btn btn-secondary" onClick={retry}>Réessayer</button>}</div>
      : model.step === 'load' ? <p className="text-center text-muted py-6" role="status">J'écoute {sheikh.short} sur ce verset…</p>
      : duo ? <DuoChart duo={duo} words={words} his={model.verse.sung} mine={mine.sung} pair={pair} who={['his', 'mine']} name={sheikh.short} onWord={word(mine)} mark={duo.remarks[0] && 'word' in duo.remarks[0] ? duo.remarks[0].word : undefined} />
      : <p>Je n'ai pas reconnu assez de mots pour comparer les deux mélodies.</p>
  );
  const listen = (id: string, text: string, clips: () => Parameters<typeof pair.play>[1]) => {
    const on = pair.on?.id === id;
    return <button className="btn btn-secondary" onClick={on ? pair.stop : () => pair.play(id, clips())}>{on ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}{on ? 'Pause' : text}</button>;
  };

  const warmed = warm.result && drillFeedback(warm.result, WARM, prefs.beat), warming = warm.state === 'recording';
  const faults = first.heard ? faultsOf(first.heard, prefs) : [], left = next.heard ? faultsOf(next.heard, prefs) : [];
  return (
    <div ref={top} className="bk-session space-y-4">
      <Chapter title="Ma séance" back={{ to: 'Aujourd’hui', label: 'Quitter la séance', onClick: onDone }}>{info(s).tr}, verset {v}</Chapter>
      <ol className="bk-path" aria-label="Étapes">{STEPS.map((t, i) => <li key={t} aria-current={i === step ? 'step' : undefined} className={i < step ? 'bk-behind' : ''}>{t}</li>)}</ol>

      {step === 0 && <>
        <h2>Chauffez votre voix</h2>
        <Stroke id="tenue" />
        <p>{WARM.go}</p>
        {warming && <VoiceLine take={warm} height={110} />}
        {warm.error && <p role="alert" className="bk-alert">{warm.error}</p>}
        {warmed && !warming && <div aria-live="polite"><h3>{warmed.title}</h3><p>{warmed.advice}</p></div>}
        <div className="bk-acts">
          <MicButton on={warming} wait={warm.state === 'analysing'} text={warmed ? 'Refaire' : 'Commencer'} start={() => void warm.start()} stop={warm.stop} />
          {!warming && <button className={`btn ${warmed ? 'btn-primary' : 'btn-secondary'}`} onClick={() => { warm.reset(); go(1); }}>{warmed ? 'Continuer' : 'Passer'}</button>}
        </div>
      </>}

      {step === 1 && <>
        <h2>Dites ce verset</h2>
        <p>{todo ? `Il vous reste ${todo} mot${todo > 1 ? 's' : ''} à corriger ici.` : 'Écoutez-le une fois, puis dites-le à votre façon.'} Cette première prise servira de point de départ.</p>
        {verse}
        {status(first)}
        <div className="bk-acts">
          <MicButton on={first.state === 'recording'} wait={first.state === 'wait'} text="Réciter" start={first.start} stop={first.take.stop} />
          {first.state !== 'recording' && <><SheikhVerse s={s} v={v} short />
            {list.length > 1 && first.state !== 'wait' && <button className="btn btn-secondary" onClick={() => { first.reset(); setPick(pick + 1); }}>Autre verset</button>}</>}
        </div>
      </>}

      {step === 2 && first.heard && <>
        <h2>Travaillez une chose</h2>
        {next.state === 'recording' || next.state === 'wait' ? verse : <>
          {chart(one, first.heard)}
          {one && <DuoAdvice duo={one} words={words} name={sheikh.short} />}
          {faults.length > 0 && <section>
            <h3>Vos erreurs</h3>
            <ul className="bk-faults">{faults.slice(0, 3).map((c, i) => { const r = ruleFor(c.kind, words[c.word], words[c.word + 1]), t = remark(c); return <li key={i}><span className="ar" lang="ar" dir="rtl">{spelled(words[c.word])}</span><p><b>{r ? RULES[r].n : doubtName(c)}. </b>{t.heard} {t.fix}</p></li>; })}</ul>
          </section>}
        </>}
        {status(next)}
        <div className="bk-acts">
          <MicButton on={next.state === 'recording'} wait={next.state === 'wait'} text="Redire le verset" start={() => { pair.stop(); next.start(); }} stop={next.take.stop} />
          {next.state !== 'recording' && next.state !== 'wait' && model.step === 'ready' && listen('both', 'Lui, puis moi', () => [model.verse.clip, span(first.heard!)])}
        </div>
      </>}

      {step === 3 && first.heard && next.heard && <>
        <h2>Écoutez le chemin fait</h2>
        <div className="bk-acts bk-inline !mt-1">
          {listen('ba', 'Avant, puis après', () => [span(first.heard!), span(next.heard!)])}
          {model.step === 'ready' && listen('last', 'Lui, puis moi', () => [model.verse.clip, span(next.heard!)])}
        </div>
        <table className="bk-before">
          <thead><tr><td /><th>Avant</th><th>Après</th></tr></thead>
          <tbody>
            <tr><th>Erreurs</th><td>{faults.length}</td><td className={left.length < faults.length ? 'text-good' : ''}>{left.length}</td></tr>
            {one && two && score(one) && score(two) && <tr><th>Mots à sa hauteur</th><td>{one.follow} sur {one.compared}</td><td className={two.follow / two.compared > one.follow / one.compared ? 'text-good' : ''}>{two.follow} sur {two.compared}</td></tr>}
          </tbody>
        </table>
        {chart(two, next.heard)}
        {two && <DuoAdvice duo={two} words={words} name={sheikh.short} />}
        {left.length > 0 && <p>Encore à reprendre : {left.slice(0, 3).map((c, i) => <React.Fragment key={i}>{i > 0 && ', '}<span className="ar bk-in-text" lang="ar" dir="rtl">{spelled(words[c.word])}</span></React.Fragment>)}.</p>}
        <div className="bk-acts">
          <button className="btn btn-primary" onClick={onDone}>Terminer</button>
          <button className="btn btn-secondary" onClick={() => { next.reset(); go(2); }}>Encore une fois</button>
        </div>
        <Fleuron />
      </>}
    </div>
  );
};

/** Le verset, dans l'écriture du mushaf, qui va à la ligne entre deux mots. */
const Phrase: React.FC<{ s: number; v: number }> = ({ s, v }) => <>{wordsOf(s, v).map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<Written s={s} n={v} from={i}><Arabic word={w} /></Written></React.Fragment>)}</>;
