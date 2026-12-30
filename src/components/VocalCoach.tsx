import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Anchor, BookOpen, Dumbbell, Ear, House, LucideIcon, Minus, Plus, Timer, TrendingUp, Waves, Wind } from 'lucide-react';
import { DRILLS, Drill, PRIORITY, RULES } from '../coach/rules';
import { fragment, loadPage, pageOf, pageParts, toPageEnd } from '../coach/text';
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
import { Home } from './Home';
import { Settings } from './Settings';
import { SurahSheet, WithText } from './SurahPicker';
import { List, ScreenTitle, Segmented, Shortcut, Tab, TabBar } from '../design/components';

type Tabs = 'home' | 'quran' | 'drills' | 'book';
const TABS: Tab<Tabs>[] = [
  { id: 'home', label: 'Accueil', icon: House }, { id: 'quran', label: 'Mushaf', icon: BookOpen },
  { id: 'drills', label: 'Exercices', icon: Dumbbell }, { id: 'book', label: 'Suivi', icon: TrendingUp },
];

export const VocalCoach: React.FC<{ takes: CoachTake[]; setTakes: (t: CoachTake[]) => void; onBackup: () => void }> = ({ takes, setTakes, onBackup }) => {
  // L'app s'ouvre sur la page du Coran, choix de Mohamed ; l'accueil est un onglet.
  const [view, setView] = useState<Tabs>('quran'), [busy, setBusy] = useState(false);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const [opened, setOpened] = useState<number | null>(null), [part, setPart] = useState<'history' | 'progress'>('history');
  const [sheet, setSheet] = useState<'surahs' | 'settings' | null>(null);
  const begin = useRef(false);
  /** Un écran ouvert vient de la droite ; en revenir ramène la liste par la gauche. */
  const [back, setBack] = useState(false), slide = (deep: boolean) => (deep ? 'zy-push' : back ? 'zy-pop' : '');

  const setPrefs = (p: Partial<Prefs>) => setPrefsState(old => {
    const next = { ...old, ...p };
    storePrefs(next);
    return next;
  });
  const save = (t: CoachTake) => setTakes(saveTake(t));
  const go = (v: Tabs) => { setBack(false); setView(v); setDrill(null); setOpened(null); window.scrollTo({ top: 0 }); };
  const openDrill = (id: string) => { go('drills'); setDrill(DRILLS.find(d => d.id === id) ?? null); };
  const open = (surah: number, from: number, to: number) => { setPrefs({ surah, from, to }); go('quran'); };

  const page = pageOf(prefs.surah, prefs.from);
  // La page est prête avant qu'on touche « Réciter » : le micro s'ouvre alors dans le geste même, ce que Safari exige.
  useEffect(() => { if (view === 'home') void loadPage(page).catch(() => undefined); }, [view, page]);
  const recite = () => { begin.current = true; flushSync(() => go('quran')); };

  return (
    <ReciterContext value={prefs.reciter}>
      {view === 'home' && <Home takes={takes} onRecite={recite} onResume={open} onDrill={openDrill} onSurahs={() => setSheet('surahs')} onSettings={() => setSheet('settings')} />}
      {view === 'quran' && (
        <WithText surahs={pageParts(page).map(p => p.s)} label={`la page ${page}`}>
          <Recite prefs={prefs} setPrefs={setPrefs} takes={takes} save={save} openDrill={openDrill} onHome={() => go('home')} onBackup={onBackup} onBusy={setBusy} begin={begin} />
        </WithText>
      )}
      {view === 'drills' && (
        <main key={drill?.id ?? 'liste'} className={`zy-screen ${slide(!!drill)}`}>
          {drill
            ? <DrillView drill={drill} prefs={prefs} setPrefs={setPrefs} save={save} onBack={() => { setBack(true); setDrill(null); window.scrollTo({ top: 0 }); }} />
            : <DrillList openDrill={openDrill} />}
        </main>
      )}
      {view === 'book' && (
        <main key={opened ?? 'liste'} className={`zy-screen space-y-5 ${slide(!!opened)}`}>
          {!opened && (
            <>
              <ScreenTitle title="Suivi" />
              <div className="max-w-md"><Segmented label="Rubriques" value={part} onChange={setPart} options={[{ id: 'history', label: 'Historique' }, { id: 'progress', label: 'Progrès' }]} /></div>
            </>
          )}
          {part === 'history' ? <History takes={takes} opened={opened} setOpened={n => { setBack(n === null); setOpened(n); }} openDrill={openDrill} onBackup={onBackup} recite={open} />
            : <Progress takes={takes} openDrill={openDrill} />}
        </main>
      )}
      <TabBar tabs={TABS} value={view} away={busy ? 'all' : view === 'quran' ? 'phone' : undefined} onChange={go} />
      {sheet === 'surahs' && <SurahSheet value={prefs.surah} onClose={() => setSheet(null)} onPick={n => { setPrefs(toPageEnd(n, 1)); go('quran'); }} />}
      {sheet === 'settings' && <Settings onClose={() => setSheet(null)} prefs={prefs} setPrefs={setPrefs} firstUse={!takes.some(t => t.words)} onBackup={onBackup} />}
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

const VOICE_ICON: Record<string, LucideIcon> = { tenue: Waves, souffle: Wind, ancre: Anchor, glisse: TrendingUp };

const DrillList: React.FC<{ openDrill: (id: string) => void }> = ({ openDrill }) => (
  <div>
    <ScreenTitle title="Exercices" />
    <div className="grid min-[760px]:grid-cols-2 gap-x-[var(--zy-gap)] gap-y-9 mt-6">
    {([['voix', 'Embellir la voix', 'Quelques minutes par jour, sans jamais forcer.'], ['tajwid', 'Régler les durées', 'Un mot, une règle, un chronomètre à votre tempo.']] as const).map(([g, title, sub]) => (
      <section key={g}>
        <h2 className="zy-h">{title}</h2>
        <p className="zy-sub mt-1 mb-4">{sub}</p>
        <List>
          {DRILLS.filter(d => d.g === g).map(d => (
            <Shortcut key={d.id} icon={VOICE_ICON[d.id] ?? (d.ear ? Ear : Timer)} name={`Commencer : ${d.n}`} title={d.n} text={d.goal ?? RULES[d.r!].t} onClick={() => openDrill(d.id)}
              side={d.w && <Fragment drill={d} className="text-[24px] !leading-[1.7] shrink-0" />} />
          ))}
        </List>
      </section>
    ))}
    </div>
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
    <div className="space-y-6 max-w-2xl mx-auto">
      <ScreenTitle title={d.n} back={{ to: 'Exercices', label: 'Tous les exercices', onClick: onBack }} />
      <section className="space-y-3 !mt-3">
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
      <h2 className="zy-h">{takes.length} prise{takes.length > 1 ? 's' : ''} sur {days} jour{days > 1 ? 's' : ''}</h2>
      {review.length > 0 && (
        <section className="surface p-5">
          <h3 className="label !text-gilt">Règles que vous avez notées à revoir</h3>
          <p className="mt-1">{review.map(r => RULES[r].n).join(', ')}</p>
        </section>
      )}
      <dl className="grid min-[760px]:grid-cols-2 gap-[var(--zy-gap)]">
        {rows.map(({ name, values, unit: [u, digits, hint] }) => (
          <div key={name} className="surface p-5">
            <dt className="font-medium">{name}</dt>
            <dd><span className="zy-key block mt-1.5 mb-1">{fr(values[values.length - 1], digits)} {u}</span>
              <span className="text-sm text-muted">{hint}, {values.length} mesure{values.length > 1 ? 's' : ''}</span><Spark values={values.slice(-20)} /></dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">Seuls les chiffres sont gardés, jamais votre voix.</p>
    </div>
  );
};
