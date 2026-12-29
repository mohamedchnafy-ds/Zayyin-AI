import React, { useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { DRILLS, Drill, PRIORITY, RULES } from '../coach/rules';
import { fragment, pageOf, pageParts } from '../coach/text';
import { drillFeedback, Feedback, fr, soundWarning } from '../coach/feedback';
import { useTake } from '../coach/useTake';
import { ReciterContext } from '../coach/reciters';
import { loadPrefs, Prefs, storePrefs } from '../services/prefs';
import { saveTake } from '../services/storage';
import { CoachTake } from '../types/tajweed';
import { History } from './CoachHistory';
import { RuleCard, SelfCheck, Stats } from './CoachParts';
import { Arabic } from './MushafPage';
import { Recite } from './Recite';
import { Recorder, Sheikh } from './Recorder';
import { WithText } from './SurahPicker';

export type View = 'recite' | 'drills' | 'history' | 'progress';
interface Props { takes: CoachTake[]; setTakes: (t: CoachTake[]) => void; onBackup: () => void; dark: boolean; onTheme: () => void }

export const VocalCoach: React.FC<Props> = ({ takes, setTakes, onBackup, dark, onTheme }) => {
  const [view, setView] = useState<View>('recite');
  const [drill, setDrill] = useState<Drill | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);

  const [opened, setOpened] = useState<number | null>(null);

  const setPrefs = (p: Partial<Prefs>) => setPrefsState(old => {
    const next = { ...old, ...p };
    storePrefs(next);
    return next;
  });
  const save = (t: CoachTake) => setTakes(saveTake(t));
  const openDrill = (id: string) => {
    setDrill(DRILLS.find(d => d.id === id) ?? null);
    setView('drills');
    window.scrollTo({ top: 0 });
  };

  const go = (v: View) => { setView(v); setDrill(null); setOpened(null); window.scrollTo({ top: 0 }); };

  // L'app s'ouvre sur la page du Coran ; tout le reste se rejoint par l'engrenage.
  if (view === 'recite') return (
    <ReciterContext value={prefs.reciter}>
      <WithText surahs={pageParts(pageOf(prefs.surah, prefs.from)).map(p => p.s)} label={`la page ${pageOf(prefs.surah, prefs.from)}`}>
        <Recite prefs={prefs} setPrefs={setPrefs} takes={takes} save={save} openDrill={openDrill} go={go} onBackup={onBackup} dark={dark} onTheme={onTheme} />
      </WithText>
    </ReciterContext>
  );
  return (
    <ReciterContext value={prefs.reciter}>
      <header className="sticky top-0 z-40 pt-[env(safe-area-inset-top)] bg-paper">
        <div className="max-w-3xl mx-auto px-2 h-14 flex items-center gap-1">
          <button className="btn btn-ghost btn-icon shrink-0" aria-label="Revenir à la page du Coran" onClick={() => go('recite')}><ArrowLeft className="w-5 h-5" /></button>
          <nav className="segmented" aria-label="Rubriques">
            {([['drills', 'Exercices'], ['history', 'Historique'], ['progress', 'Progrès']] as const).map(([id, label]) => (
              <button key={id} aria-pressed={view === id} onClick={() => go(id)}>{label}</button>
            ))}
          </nav>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 pt-5 sm:pt-8 pb-16 animate-enter">
        {view === 'drills' && (drill
          ? <DrillView key={drill.id} drill={drill} prefs={prefs} setPrefs={setPrefs} save={save} onBack={() => setDrill(null)} />
          : <DrillList openDrill={openDrill} />)}
        {view === 'history' && <History takes={takes} opened={opened} setOpened={setOpened} openDrill={openDrill} onBackup={onBackup}
          recite={(n, from, to) => { setPrefs({ surah: n, from, to }); go('recite'); }} />}
        {view === 'progress' && <Progress takes={takes} openDrill={openDrill} />}
      </main>
    </ReciterContext>
  );
};

/* ---------- Morceaux communs ---------- */

const Fragment: React.FC<{ drill: Drill; className?: string }> = ({ drill, className = '' }) => (
  <span className={`ar block ${className}`} dir="rtl" lang="ar">
    {fragment(drill.w!).map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<Arabic word={w} /></React.Fragment>)}
  </span>
);

/* ---------- Exercices ---------- */

const DrillList: React.FC<{ openDrill: (id: string) => void }> = ({ openDrill }) => (
  <div className="space-y-10">
    {([['voix', 'Embellir la voix', 'Quelques minutes par jour, sans jamais forcer.'], ['tajwid', 'Régler les durées', 'Un mot, une règle, un chronomètre à votre tempo.']] as const).map(([g, title, sub]) => (
      <section key={g}>
        <h2 className="font-display text-2xl">{title}</h2>
        <p className="text-muted mt-0.5 mb-4">{sub}</p>
        <ul className="surface overflow-hidden divide-y divide-line">
          {DRILLS.filter(d => d.g === g).map(d => (
            <li key={d.id}>
              <button className="row min-h-[76px]" aria-label={`Commencer : ${d.n}`} onClick={() => openDrill(d.id)}>
                <span className="flex-1 min-w-0">
                  <b className="block font-display text-[17px]">{d.n}</b>
                  <span className="block text-sm text-muted">{d.goal ?? RULES[d.r!].t}</span>
                </span>
                {d.w && <Fragment drill={d} className="text-[26px] !leading-[1.7] shrink-0" />}
                <ChevronRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    ))}
  </div>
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
    <div className="space-y-7">
      <button className="btn btn-ghost -ml-4 !text-muted" onClick={onBack}><ArrowLeft className="w-4 h-4" />Tous les exercices</button>
      <section className="space-y-3">
        <h2 className="font-display text-[28px] leading-tight">{d.n}</h2>
        {d.w ? (
          <>
            <Fragment drill={d} className="text-[44px] !leading-[1.9] text-center" />
            <RuleCard id={d.r!} beginner={prefs.beginner} />
            <p className="text-sm text-muted">{d.ear ? 'Arrêtez-vous sur le dernier mot, puis réécoutez la fin au ralenti.' : 'Réglez le tempo, suivez le point qui bat, et ne récitez que ces mots.'}</p>
            <Sheikh s={d.w[0]} from={d.w[1]} to={d.w[1]} stopWhen={take.state === 'recording'} />
          </>
        ) : (<><p className="leading-relaxed">{d.go}</p><p className="text-muted leading-relaxed">{d.tip}</p></>)}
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

const Spark: React.FC<{ values: number[] }> = ({ values }) => {
  if (values.length < 2) return null;
  const lo = Math.min(...values), hi = Math.max(...values);
  const Y = (v: number) => 6 + (1 - (hi > lo ? (v - lo) / (hi - lo) : 0.5)) * 36; // sur 48 px de haut
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 200},${Y(v)}`);
  return (
    <div className="relative h-12 mt-3 mr-1.5 text-gilt" aria-hidden="true">
      <svg viewBox="0 0 200 48" preserveAspectRatio="none" className="w-full h-full overflow-visible">
        <polyline points={pts.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute right-0 w-2.5 h-2.5 -mr-[5px] -mt-[5px] rounded-full bg-current" style={{ top: Y(values[values.length - 1]) }} />
    </div>
  );
};

const Progress: React.FC<{ takes: CoachTake[]; openDrill: (id: string) => void }> = ({ takes, openDrill }) => {
  if (!takes.length) return (
    <section className="py-6 space-y-4 max-w-md">
      <h2 className="font-display text-2xl">Votre première prise ouvrira ce carnet</h2>
      <p className="text-muted">Vous y suivrez votre souffle, votre stabilité et vos durées. Seuls les chiffres sont gardés, jamais votre voix.</p>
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
    <div className="space-y-6">
      <h2 className="font-display text-[28px] leading-tight">{takes.length} prise{takes.length > 1 ? 's' : ''} sur {days} jour{days > 1 ? 's' : ''}</h2>
      {review.length > 0 && (
        <section className="rounded-card bg-gilt-soft p-5">
          <h3 className="font-semibold">Règles que vous avez notées à revoir</h3>
          <p className="mt-1">{review.map(r => RULES[r].n).join(', ')}</p>
        </section>
      )}
      <dl className="grid sm:grid-cols-2 gap-3">
        {rows.map(({ name, values, unit: [u, digits, hint] }) => (
          <div key={name} className="surface p-5">
            <dt className="font-medium">{name}</dt>
            <dd><span className="block font-display text-[28px] leading-tight tabular-nums mt-1">{fr(values[values.length - 1], digits)} {u}</span>
              <span className="text-sm text-muted">{hint}, {values.length} mesure{values.length > 1 ? 's' : ''}</span><Spark values={values.slice(-20)} /></dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">Seuls les chiffres sont gardés, jamais votre voix.</p>
    </div>
  );
};
