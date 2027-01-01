import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Languages, Lightbulb, Mic, RotateCcw, Square } from 'lucide-react';
import { Agenda, agendaOf, dayOf, Due, inDays, planOf, sizeOf } from '../coach/review';
import { RULES } from '../coach/rules';
import { arabicNumber, info, toWords, verses } from '../coach/text';
import { useVerseTry } from '../coach/useDuo';
import { Ask, faultsOf, wordsOf } from '../coach/verse';
import { VoiceLine } from '../coach/VoiceLine';
import { doubtName, isMisread, remark, ruleFor } from '../coach/words/remarks';
import { useWords } from '../coach/words/useWords';
import { Burst } from '../design/alive';
import { Chapter, Fleuron } from '../design/components';
import { ink } from '../design/lively';
import { type Prefs, veiled } from '../services/prefs';
import { Hold } from '../design/hold';
import { HideMenu, MicMenu } from './Menus';
import { opening } from './Memory';
import { keepVoice } from '../services/voice';
import type { CoachTake } from '../types/tajweed';
import { SheikhVerse } from './CoachParts';
import { Arabic, Written } from './MushafPage';
import { spelled } from './ResultBoard';
import { Similar, VerseSense } from './Sense';
import { WithText } from './SurahPicker';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const CUE = 4; // mots du verset d'avant, pour savoir où reprendre
const WHOLE = 0.6;
type Props = { takes: CoachTake[]; prefs: Prefs; save: (t: CoachTake) => void; onDone: () => void; onRecite: () => void };

/** En une ligne, pour le sommaire et la page du jour. */
export const agendaLine = ({ today, more, next }: Agenda) => (today.length ? `${plural(today.length, 'verset')} à revoir aujourd’hui${more ? `, ${more} ${more > 1 ? 'attendront' : 'attendra'} demain` : ''}`
  : next !== null ? `Tout est à jour, la suite ${inDays(next)}` : 'Récitez une première fois, elle se remplira');

/** Les versets à redire aujourd'hui, l'un après l'autre. La liste est fixée en entrant : elle ne bouge pas pendant qu'on révise. */
export const Review: React.FC<Props> = p => {
  const [agenda] = useState(() => agendaOf(p.takes, p.prefs)), [today, setToday] = useState(agenda.today), top = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(-1), [done, setDone] = useState<Map<number, boolean>>(new Map()), { ask, warm } = useWords(p.prefs.precise, true);
  useEffect(() => { top.current?.closest('.bk-prose')?.scrollTo({ top: 0 }); return at >= 0 ? ink(top.current, { skip: 2 }) : undefined; }, [at]);
  const plan = useMemo(() => planOf(p.takes, p.prefs), [p.takes, p.prefs.misread, p.prefs.tajwid]), when = (d: Due) => inDays((plan.get(`${d.s}:${d.v}`)?.due ?? 0) - dayOf(Date.now()));
  const back = { to: 'Aujourd’hui', label: 'Quitter la révision', onClick: p.onDone }, good = [...done.values()].filter(Boolean).length;
  const list = (row: (d: Due, i: number) => React.ReactNode) => <ul className="bk-due">{today.map((d, i) => <li key={`${d.s}:${d.v}`}><span><b>{info(d.s).tr}</b>, verset {d.v}</span>{row(d, i)}</li>)}</ul>;

  if (!today.length) return (
    <div ref={top} className="bk-session space-y-4">
      <Chapter title="Ma révision" back={back} />
      <h2>{agenda.next !== null ? 'Tout est à jour' : 'Elle se remplira toute seule'}</h2>
      <p>{agenda.next !== null ? `Rien à revoir aujourd’hui. Votre prochain verset revient ${inDays(agenda.next)}.` : 'Récitez une page : les versets où vous vous trompez reviendront ici le lendemain, puis de moins en moins souvent.'}</p>
      <div className="bk-acts">
        {agenda.early.length > 0 && <button className="btn btn-primary" onClick={() => setToday(agenda.early)}>Revoir sans attendre</button>}
        <button className={`btn ${agenda.early.length ? 'btn-secondary' : 'btn-primary'}`} onClick={p.onRecite}><Mic className="w-5 h-5" />Réciter</button>
      </div>
      <Fleuron />
    </div>
  );
  return (
    <WithText surahs={[...new Set(today.map(d => d.s))]} label="les versets du jour">
      <div ref={top} className="bk-session space-y-4">
        <Chapter title="Ma révision" back={back}>{at < 0 ? plural(today.length, 'verset') : at < today.length ? `${info(today[at].s).tr}, verset ${today[at].v}` : 'C’est fini pour aujourd’hui'}</Chapter>
        {at >= 0 && <ol className="bk-path" aria-label="Versets du jour">{today.map((d, i) => <li key={i} aria-current={i === at ? 'step' : undefined} className={done.has(i) ? done.get(i) ? 'bk-known' : 'bk-behind' : ''}><span className="sr-only">Verset {i + 1}{done.has(i) ? done.get(i) ? ', réussi' : ', à revoir' : ''}</span></li>)}</ol>}

        {at < 0 && <>
          {list(d => <small>{d.reading ? `${plural(d.missed, 'mot')} à reprendre` : d.missed ? 'tajwid à soigner' : 'pour l’entretenir'}</small>)}
          {agenda.more > 0 && <p className="text-muted">{agenda.more === 1 ? 'Un autre verset attendra' : `${agenda.more} autres versets attendront`} demain : mieux vaut peu, chaque jour.</p>}
          <div className="bk-acts"><button className="btn btn-primary" onClick={() => setAt(0)}>Commencer</button></div>
        </>}

        {at >= 0 && at < today.length && <One key={at} due={today[at]} prefs={p.prefs} save={p.save} ask={ask} loading={typeof warm === 'number' && warm < 1 ? warm : null} when={() => when(today[at])}
          last={at === today.length - 1} onResult={ok => setDone(m => new Map(m).set(at, ok))} onNext={() => setAt(at + 1)} />}

        {at >= today.length && <>
          <h2 className="relative">{good === today.length ? 'Tout est juste' : good ? `${plural(good, 'verset réussi', 'versets réussis')} sur ${today.length}` : 'Ça viendra'}{good === today.length && <Burst />}</h2>
          <p>{good === today.length ? 'Ces versets reviendront de moins en moins souvent.' : 'Ceux qui résistent reviennent demain. C’est en y revenant qu’ils s’installent.'}</p>
          {list((d, i) => (done.has(i) ? <small className={done.get(i) ? 'text-good' : 'text-gilt'}>{done.get(i) && <Check className="w-4 h-4 inline" />} {when(d)}</small> : <small>passé, à revoir</small>))}
          <div className="bk-acts"><button className="btn btn-primary" onClick={p.onDone}>Terminer</button></div>
          <Fleuron />
        </>}
      </div>
    </WithText>
  );
};

/** Sur une double page, en face de la révision : comment les versets reviennent. */
export const ReviewPlan: React.FC = () => (
  <>
    <Chapter title="Un verset revient">Juste avant que vous ne l’oubliiez.</Chapter>
    <ol className="space-y-4 mt-4">
      {[['Manqué', 'il revient demain.'], ['Réussi', 'il revient après 2, 4, 8, puis 16, 30 et 60 jours.'], ['Seulement le tajwid à soigner', 'il garde son rythme.']].map(([a, b]) => <li key={a}><b>{a}</b> : {b}</li>)}
    </ol>
    <Fleuron />
  </>
);

/** Un verset : le dire, de mémoire ou non, voir ce qui a manqué, le redire ou passer au suivant. */
const One: React.FC<{ due: Due; prefs: Prefs; save: (t: CoachTake) => void; ask: Ask; loading: number | null; when: () => string; last: boolean; onResult: (ok: boolean) => void; onNext: () => void }> = ({ due: { s, v, missed, reading }, prefs, save, ask, loading, when, last, onResult, onNext }) => {
  const words = useMemo(() => wordsOf(s, v), [s, v]), [hidden, setHidden] = useState(true), [hints, setHints] = useState(0), [sense, setSense] = useState(false), saved = useRef(0);
  const t = useVerseTry(s, v, ask, x => { saved.current = x.t; save(x); }, prefs), { heard } = t, box = useRef<HTMLDivElement>(null);
  const faults = heard ? faultsOf(heard, prefs) : [], misread = faults.filter(isMisread), whole = !!heard?.reading && heard.reading.heardWords.length >= sizeOf(s, v) * WHOLE, ok = whole && !misread.length;
  useEffect(() => {
    if (!heard) return;
    const sound = t.take.samples.current;
    if (sound) void keepVoice(sound, saved.current, [...new Map(faults.map(f => [f.word, f])).values()].map(f => { const w = heard.sung.words[f.word]; return { word: `${s}:${v}.${f.word}`, span: w ?? [Math.max(0, f.t - 0.3), f.t + 0.9] }; }));
    if (whole || misread.length) onResult(ok);
    box.current?.closest('.bk-prose')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [heard]);

  const before = v > 1 ? toWords(verses(s)[v - 2]) : [], from = Math.max(0, before.length - CUE), recording = t.state === 'recording', wait = t.state === 'wait', wrong = new Set(faults.map(f => f.word));
  const again = () => { setHints(0); setSense(false); t.start(); };
  const line = (f: typeof faults[number], i: number) => { const r = ruleFor(f.kind, words[f.word], words[f.word + 1]), told = remark(f); return <li key={i}><span className="ar" lang="ar" dir="rtl">{spelled(words[f.word])}</span><p><b>{r ? RULES[r].n : doubtName(f)}. </b>{told.heard} {told.fix}</p></li>; };
  return (
    <div ref={box} className="space-y-4">
      <h2 className="relative">{!heard ? hidden ? 'De mémoire' : 'Dites ce verset' : ok ? 'C’est juste' : misread.length ? 'Presque' : 'Il en manque un peu'}{ok && <Burst />}</h2>
      <p role={heard ? 'status' : undefined}>{!heard ? reading ? `La dernière fois, ${missed > 1 ? `${missed} mots vous ont` : 'un mot vous a'} échappé ici.` : missed ? 'La lecture y est, le tajwid reste à soigner.' : 'Vous le savez déjà : on l’entretient.'
        : ok ? `Ce verset revient ${when()}.${faults.length ? ' Le tajwid reste à soigner :' : ''}` : misread.length ? `Regardez ${misread.length > 1 ? 'ces mots' : 'ce mot'}, puis redites le verset. Il revient demain.` : 'Je n’ai entendu qu’une partie du verset. Redites-le jusqu’au bout.'}</p>

      <div className="bk-recall" data-own>
        {before.length > 0 && !heard && <p className="ar bk-before-verse" dir="rtl" lang="ar"><Written s={s} n={v - 1} from={from} to={before.length - 1} palette="ink">{before.slice(from).map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<Arabic word={w} plain /></React.Fragment>)}</Written> <span className="text-gilt">﴿{arabicNumber(v - 1)}﴾</span></p>}
        <p className="ar" dir="rtl" lang="ar" aria-label={hidden && !heard ? `Verset caché, ${words.length} mots` : undefined}>{words.map((w, i) => {
          const veil = hidden && !heard && i >= hints && veiled(prefs.veil, prefs.odd, i, words.length), hid = veil, bad = wrong.has(i);
          return <React.Fragment key={i}>{i > 0 && ' '}<span data-veil={hid ? prefs.veil : undefined} className={`zy-word ${hid ? 'bk-hid' : ''} ${bad ? 'bk-missed' : ''}`}><span aria-hidden={hid || undefined}><Written s={s} n={v} from={i} palette={bad ? 'gold' : heard ? 'ink' : 'tajwid'}><Arabic word={w} plain={!!heard} /></Written></span>{hid && prefs.veil === 'lettre' && <b className="ar bk-hint" aria-hidden="true">{opening(w, 1)}</b>}</span></React.Fragment>;
        })}</p>
      </div>
      {!heard && !wait && <div className="bk-acts bk-inline !mt-1">
        {hidden && hints < words.length && <button className="btn btn-secondary" onClick={() => setHints(hints + 1)}><Lightbulb className="w-4 h-4" />{hints ? 'Le mot suivant' : 'Un indice'}</button>}
        <Hold title="Ce que je cache" menu={<HideMenu on={hidden} set={on => { setHidden(on); setHints(0); }} />}><button className="btn btn-secondary" onClick={() => { setHidden(!hidden); setHints(0); }}>{hidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}{hidden ? 'Montrer' : 'Cacher'}</button></Hold>
      </div>}

      {recording && <VoiceLine take={t.take} height={90} />}
      {wait && <p className="text-center text-muted py-4" role="status">{loading !== null ? `J'installe l'écoute, ${Math.floor(loading * 100)} %…` : "J'écoute…"}</p>}
      {t.state === 'other' && <p role="alert" className="bk-alert">Je n'ai pas reconnu ce verset. Redites-le en entier, ou montrez le texte pour vérifier.</p>}
      {t.state === 'failed' && <p role="alert" className="bk-alert">L'écoute n'a pas marché. Vérifiez votre connexion, puis réessayez.</p>}
      {t.take.error && <p role="alert" className="bk-alert">{t.take.error}</p>}

      {heard && <>
        {faults.length > 0 && <ul className="bk-faults">{[...misread, ...faults.filter(f => !isMisread(f))].slice(0, 4).map(line)}</ul>}
        {misread.filter(f => f.kind === 'w').slice(0, 1).map(f => <Similar key={f.word} s={s} n={v} word={{ i: f.word, got: f.got }} open />)}
        {!misread.some(f => f.kind === 'w') && <Similar s={s} n={v} />}
        {sense ? <VerseSense s={s} n={v} /> : <button className="zy-glass-more" onClick={() => setSense(true)}><Languages className="w-4 h-4" />Comprendre ce verset</button>}
      </>}

      <div className="bk-acts">
        {recording ? <button className="btn btn-stage" onClick={t.take.stop}><Square className="w-5 h-5 fill-current" />Terminer</button>
          : !heard ? <><Hold title="Ma récitation" menu={<MicMenu />} off={wait}><button className="btn btn-stage" disabled={wait} onClick={again}><Mic className="w-5 h-5" />Réciter</button></Hold>{!wait && <><SheikhVerse s={s} v={v} short /><button className="btn btn-secondary" onClick={onNext}>Passer</button></>}</>
          : <><button className={`btn ${ok ? 'btn-secondary' : 'btn-stage'}`} onClick={again}><RotateCcw className="w-4 h-4" />Redire</button><button className={`btn ${ok ? 'btn-primary' : 'btn-secondary'}`} onClick={onNext}>{last ? 'Finir' : 'Suivant'}<ArrowRight className="w-4 h-4" /></button></>}
      </div>
    </div>
  );
};
