import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Minus, Plus } from 'lucide-react';
import { DRILLS, Drill, PRIORITY, RULES } from '../coach/rules';
import { loadPage, pageOf, pageParts, toPageEnd } from '../coach/text';
import { drillFeedback, Feedback, fr, soundWarning } from '../coach/feedback';
import { useTake } from '../coach/useTake';
import { ReciterContext } from '../coach/reciters';
import { loadPrefs, Prefs, storePrefs } from '../services/prefs';
import { saveTake } from '../services/storage';
import { CoachTake } from '../types/tajweed';
import { Book, BookPage } from './Book';
import { History, SurahPage } from './CoachHistory';
import { RuleCard, SelfCheck, Stats } from './CoachParts';
import { DrillEntry, Stroke } from './DrillEntry';
import { Fragment, useSpread } from './MushafPage';
import { Recite } from './Recite';
import { Recorder, Sheikh } from './Recorder';
import { Contents, Today } from './Home';
import { Settings } from './Settings';
import { SurahSheet, WithText } from './SurahPicker';
import { Count, Spark } from '../design/alive';
import { Chapter, Fleuron, Ribbon, Ribbons, Toc } from '../design/components';

type Parts = 'home' | 'quran' | 'drills' | 'book';
const RIBBONS: Ribbon<Parts>[] = [{ id: 'home', label: 'Sommaire' }, { id: 'quran', label: 'Mushaf' }, { id: 'drills', label: 'Exercices' }, { id: 'book', label: 'Carnet' }];
const FIRST: Record<Exclude<Parts, 'quran'>, string> = { home: 'sommaire', drills: 'voix', book: 'carnet' };
const partOf = (at: string): Parts => (at === 'quran' ? 'quran' : at === 'sommaire' || at === 'jour' ? 'home' : at === 'carnet' || at === 'progres' || at.startsWith('sourate') ? 'book' : 'drills');
const LEFT = 700; // millisecondes : une page ouverte exprès quitte le livre une fois la feuille tournée

export const VocalCoach: React.FC<{ takes: CoachTake[]; setTakes: (t: CoachTake[]) => void; onBackup: () => void; onShut: () => void }> = ({ takes, setTakes, onBackup, onShut }) => {
  // L'app s'ouvre sur la page du Coran, choix de Mohamed ; at : la page ouverte, « quran » pour le mushaf.
  const [at, setAt] = useState('quran'), [busy, setBusy] = useState(false), wide = useSpread();
  const [drill, setDrill] = useState<Drill | null>(null), [opened, setOpened] = useState<number | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const [sheet, setSheet] = useState<'surahs' | 'settings' | null>(null);
  const [sweep, setSweep] = useState(0);
  const begin = useRef(false);

  const setPrefs = (p: Partial<Prefs>) => setPrefsState(old => {
    const next = { ...old, ...p };
    storePrefs(next);
    return next;
  });
  const save = (t: CoachTake) => setTakes(saveTake(t));
  /** Entre le mushaf et le reste du livre, une feuille passe. */
  const go = (id: string) => { if ((id === 'quran') !== (at === 'quran')) setSweep(n => n + 1); setAt(id); };
  const openDrill = (id: string) => { const d = DRILLS.find(x => x.id === id); if (d) { setDrill(d); go(`exercice-${id}`); } };
  const openSurah = (n: number) => { setOpened(n); go(`sourate-${n}`); };
  const open = (surah: number, from: number, to: number) => { setPrefs({ surah, from, to }); go('quran'); };

  // La page d'un exercice ou d'une sourate s'ajoute après sa liste, et s'en va quand on l'a quittée : le micro se ferme avec elle.
  const drillId = drill && `exercice-${drill.id}`, surahId = opened && `sourate-${opened}`;
  useEffect(() => {
    const t = setTimeout(() => { if (drillId !== at) setDrill(null); if (surahId !== at) setOpened(null); }, wide ? 0 : LEFT);
    return () => clearTimeout(t);
  }, [at, drillId, surahId, wide]);

  useLayoutEffect(() => { document.documentElement.dataset.paper = prefs.night ? 'nuit' : 'jour'; }, [prefs.night]);

  const page = pageOf(prefs.surah, prefs.from);
  // La page est prête avant qu'on touche « Réciter » : le micro s'ouvre alors dans le geste même, ce que Safari exige.
  useEffect(() => { if (at === 'sommaire') void loadPage(page).catch(() => undefined); }, [at, page]);
  const recite = () => { begin.current = true; flushSync(() => go('quran')); };

  const voice: BookPage = { id: 'voix', folio: 'iii', body: <DrillList g="voix" openDrill={openDrill} /> }, lengths: BookPage = { id: 'durees', folio: 'iv', body: <DrillList g="tajwid" openDrill={openDrill} /> };
  const work: BookPage | null = drill && { id: drillId!, body: <DrillView key={drill.id} drill={drill} prefs={prefs} setPrefs={setPrefs} save={save} onBack={() => go(drill.g === 'voix' ? 'voix' : 'durees')} /> };
  const book: BookPage = { id: 'carnet', folio: 'v', body: <History takes={takes} onOpen={openSurah} onBackup={onBackup} recite={open} /> }, progress: BookPage = { id: 'progres', folio: 'vi', body: <Progress takes={takes} openDrill={openDrill} /> };
  const past: BookPage | null = opened ? { id: surahId as string, body: <SurahPage n={opened} takes={takes} onBack={() => go('carnet')} openDrill={openDrill} recite={open} /> } : null;
  // Sur une double page, l'exercice prend la page de gauche, en face de sa liste.
  const pages: BookPage[] = [
    { id: 'sommaire', folio: 'i', body: <Contents takes={takes} onRecite={recite} onResume={open} onSurahs={() => setSheet('surahs')} onSettings={() => setSheet('settings')} onGo={go} onShut={onShut} /> },
    { id: 'jour', folio: 'ii', body: <Today takes={takes} onDrill={openDrill} /> },
    ...(!work ? [voice, lengths] : wide ? [drill!.g === 'voix' ? voice : lengths, work] : drill!.g === 'voix' ? [voice, work, lengths] : [voice, lengths, work]),
    ...(!past ? [book, progress] : wide ? [book, past] : [book, past, progress]),
  ];

  return (
    <ReciterContext value={prefs.reciter}>
      {at === 'quran' ? (
        <WithText surahs={pageParts(page).map(p => p.s)} label={`la page ${page}`}>
          <Recite prefs={prefs} setPrefs={setPrefs} takes={takes} save={save} openDrill={openDrill} onHome={() => go('sommaire')} onBackup={onBackup} onShut={onShut} onBusy={setBusy} begin={begin} />
        </WithText>
      ) : <Book pages={pages} at={at} onTurn={setAt} onShut={onShut} />}
      {sweep > 0 && <div key={sweep} className="bk-sweep" aria-hidden="true"><i /><b /></div>}
      <Ribbons ribbons={RIBBONS} value={partOf(at)} away={busy ? 'all' : at === 'quran' ? 'phone' : undefined} onChange={id => go(id === 'quran' ? id : FIRST[id])} />
      {sheet === 'surahs' && <SurahSheet value={prefs.surah} onClose={() => setSheet(null)} onPick={n => { setPrefs(toPageEnd(n, 1)); go('quran'); }} />}
      {sheet === 'settings' && <Settings onClose={() => setSheet(null)} prefs={prefs} setPrefs={setPrefs} firstUse={!takes.some(t => t.words)} onBackup={onBackup} onShut={onShut} />}
    </ReciterContext>
  );
};

/* ---------- Morceaux communs ---------- */

const FragmentLine: React.FC<{ drill: Drill; className?: string }> = ({ drill, className = '' }) => (
  <span className={`ar block ${className}`} dir="rtl" lang="ar"><Fragment drill={drill} /></span>
);

/* ---------- Exercices ---------- */

const DrillList: React.FC<{ g: Drill['g']; openDrill: (id: string) => void }> = ({ g, openDrill }) => (
  <>
    {g === 'voix' ? <Chapter title="Embellir la voix">Quelques minutes par jour, sans jamais forcer.</Chapter>
      : <Chapter title="Régler les durées">Un mot, une règle, un chronomètre à votre tempo.</Chapter>}
    <Toc>{DRILLS.filter(d => d.g === g).map(d => <DrillEntry key={d.id} drill={d} onClick={() => openDrill(d.id)} />)}</Toc>
    <Fleuron />
  </>
);

const DrillView: React.FC<{
  drill: Drill; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; save: (t: CoachTake) => void;
  onBack: () => void;
}> = ({ drill: d, prefs, setPrefs, save, onBack }) => {
  const [current, setCurrent] = useState<CoachTake | null>(null);
  const taps = useRef<number[]>([]);
  const take = useTake(r => {
    const f = drillFeedback(r, d, prefs.beat);
    if (f.value === undefined && !d.ear) { setCurrent(null); return; }
    const t: CoachTake = { t: Date.now(), kind: d.id, value: f.value };
    setCurrent(t); save(t);
  });
  const feedback: Feedback | null = take.result ? drillFeedback(take.result, d, prefs.beat) : null;
  const warning = take.result && soundWarning(take.result);
  const setBeat = (v: number) => setPrefs({ beat: Math.min(0.9, Math.max(0.25, Math.round(v * 100) / 100)) });
  const tap = () => {
    const now = performance.now(), l = taps.current;
    if (l.length && now - l[l.length - 1] > 1500) l.length = 0;
    l.push(now);
    if (l.length > 2) setBeat((now - l[0]) / (l.length - 1) / 1000);
  };

  return (
    <div className="space-y-5">
      <Chapter title={d.n} back={{ to: 'Exercices', label: 'Tous les exercices', onClick: onBack }} />
      <section className="space-y-3 !mt-3">
        {d.w ? (
          <>
            <FragmentLine drill={d} className="text-[44px] !leading-[1.9] text-center" />
            <RuleCard id={d.r!} beginner={prefs.beginner} />
            <p className="text-sm text-muted">{d.ear ? 'Arrêtez-vous sur le dernier mot, puis réécoutez la fin au ralenti.' : 'Réglez le tempo, suivez le point qui bat, et ne récitez que ces mots.'}</p>
            <Sheikh s={d.w[0]} from={d.w[1]} to={d.w[1]} stopWhen={take.state === 'recording'} />
          </>
        ) : (<><Stroke id={d.id} /><p className="leading-relaxed">{d.go}</p><p className="text-muted leading-relaxed">{d.tip}</p></>)}
      </section>
      {d.pick && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm">Un temps dure <b className="tabular-nums">{fr(prefs.beat, 2)} s</b></span>
          <button className="btn btn-secondary btn-icon" aria-label="Temps plus court" onClick={() => setBeat(prefs.beat - 0.03)}><Minus className="w-4 h-4" /></button>
          <button className="btn btn-secondary btn-icon" aria-label="Temps plus long" onClick={() => setBeat(prefs.beat + 0.03)}><Plus className="w-4 h-4" /></button>
          <button className="btn btn-secondary" onClick={tap}>Taper le tempo</button>
        </div>
      )}
      <Recorder take={take} beat={d.pick ? prefs.beat : undefined} slowTail={d.ear} startLabel="Commencer" />
      {feedback && (
        <section className="space-y-4" aria-live="polite">
          {warning && <p className="well p-4 text-sm">{warning}</p>}
          <h3 className="font-display text-[26px] leading-tight">{feedback.title}</h3>
          <p className="leading-relaxed">{feedback.advice}</p>
          {d.ear && current && <SelfCheck label={d.n} value={current.self?.[d.r!]} onChange={ok => { const t = { ...current, self: { [d.r!]: ok } }; setCurrent(t); save(t); }} />}
          <Stats stats={feedback.stats} />
          {feedback.note && <p className="text-sm text-muted">{feedback.note}</p>}
        </section>
      )}
    </div>
  );
};

/* ---------- Progrès ---------- */

const UNITS: Record<string, [string, number, string]> = {
  tenue: ['cents', 0, 'plus bas, plus stable'], souffle: ['s', 1, 'plus haut, plus de souffle'],
  ancre: ['demi-ton', 2, 'plus bas, plus juste'], glisse: ['demi-tons', 1, 'étendue'],
};

const Progress: React.FC<{ takes: CoachTake[]; openDrill: (id: string) => void }> = ({ takes, openDrill }) => {
  if (!takes.length) return (
    <section className="space-y-4">
      <Chapter title="Vos progrès">Votre première prise ouvrira cette page.</Chapter>
      <p>Vous y suivrez votre souffle, votre stabilité et vos durées. Seuls les chiffres sont gardés, jamais votre voix.</p>
      <button className="btn btn-primary" onClick={() => openDrill('tenue')}>Commencer par la note droite</button>
    </section>
  );
  const days = new Set(takes.map(t => new Date(t.t).toDateString())).size;
  const verdicts: Record<string, boolean> = {};
  takes.forEach(t => Object.entries(t.self ?? {}).forEach(([r, ok]) => { if (RULES[r]) verdicts[r] = ok; }));
  const review = PRIORITY.filter(r => verdicts[r] === false);
  const rows = [
    { name: 'Souffle en récitation', values: takes.flatMap(t => (t.kind === 'passage' && t.breath !== undefined ? [t.breath] : [])), unit: UNITS.souffle },
    ...DRILLS.filter(d => !d.ear).map(d => ({
      name: d.n, values: takes.flatMap(t => (t.kind === d.id && t.value !== undefined ? [t.value] : [])),
      unit: UNITS[d.id] ?? (['temps', 1, `cible ${d.lo === d.hi ? d.lo : `${d.lo} à ${d.hi}`}`] as [string, number, string]),
    })),
  ].filter(r => r.values.length);
  return (
    <div className="space-y-5">
      <Chapter title="Vos progrès">{days} jour{days > 1 ? 's' : ''}, {takes.length} prise{takes.length > 1 ? 's' : ''}</Chapter>
      {review.length > 0 && (
        <section className="surface py-4">
          <h3 className="label !text-gilt">Règles que vous avez notées à revoir</h3>
          <p className="mt-1">{review.map(r => RULES[r].n).join(', ')}</p>
        </section>
      )}
      <dl className="bk-measures">
        {rows.map(({ name, values, unit: [u, digits, hint] }) => (
          <div key={name}>
            <dt className="font-medium">{name}</dt>
            <dd><span className="zy-key block mt-1.5 mb-1"><Count value={values[values.length - 1]} show={n => `${fr(n, digits)} ${u}`} /></span>
              <span className="text-sm text-muted">{hint}, {values.length} mesure{values.length > 1 ? 's' : ''}</span><Spark values={values.slice(-20)} /></dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">Seuls les chiffres sont gardés, jamais votre voix.</p>
    </div>
  );
};
