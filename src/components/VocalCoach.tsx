import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Archive, AudioLines, CalendarCheck, Layers, Mic, NotebookPen, Search, Settings as Gear, Sun, Target, Timer, TrendingUp } from 'lucide-react';
import { DRILLS, Drill, PRIORITY, RULES } from '../coach/rules';
import type { Game } from '../coach/quiz';
import { agendaOf } from '../coach/review';
import { info, loadPage, pageOf, pageParts, toPageEnd } from '../coach/text';
import { tintInks } from '../coach/mushaf';
import { fr } from '../coach/feedback';
import { ReciterContext } from '../coach/reciters';
import { loadPrefs, Prefs, PrefsContext, storePrefs } from '../services/prefs';
import { saveTake } from '../services/storage';
import { CoachTake } from '../types/tajweed';
import { Book, BookPage } from './Book';
import { History, SurahPage } from './CoachHistory';
import { DrillEntry } from './DrillEntry';
import { DrillView } from './DrillView';
import { useDark, useSpread } from './MushafPage';
import { Recite } from './Recite';
import { Contents, Today } from './Home';
import { Games, Quiz, WeakPoints } from './Quiz';
import { agendaLine, Review, ReviewPlan } from './Review';
import { Session, SessionPlan } from './Session';
import { Settings } from './Settings';
import { SurahSheet, WithText } from './SurahPicker';
import { Count, Spark } from '../design/alive';
import { applySkin, skinOf } from '../design/skin';
import { Act } from '../design/hold';
import { Chapter, Fleuron, Ribbon, Ribbons, Toc } from '../design/components';

type Parts = 'home' | 'quran' | 'drills' | 'book';
const RIBBONS: Ribbon<Parts>[] = [{ id: 'home', label: 'Sommaire' }, { id: 'quran', label: 'Mushaf' }, { id: 'drills', label: 'Exercices' }, { id: 'book', label: 'Carnet' }];
const FIRST: Record<Exclude<Parts, 'quran'>, string> = { home: 'sommaire', drills: 'voix', book: 'carnet' };
const partOf = (at: string): Parts => (at === 'quran' ? 'quran' : at === 'sommaire' || at === 'jour' || ['seance', 'revision', 'defis', 'faibles', 'defi'].includes(at) ? 'home' : at === 'carnet' || at === 'progres' || at.startsWith('sourate') ? 'book' : 'drills');
/** Les écrans qui prennent toute la place : le mushaf, et un défi en cours. */
const whole = (at: string) => at === 'quran' || at === 'defi';
const LEFT = 700; // millisecondes : une page ouverte exprès quitte le livre une fois la feuille tournée

export const VocalCoach: React.FC<{ takes: CoachTake[]; setTakes: (t: CoachTake[]) => void; onBackup: () => void; onShut: () => void }> = ({ takes, setTakes, onBackup, onShut }) => {
  // L'app s'ouvre sur la page du Coran, choix de Mohamed ; at : la page ouverte, « quran » pour le mushaf.
  const [at, setAt] = useState('quran'), [busy, setBusy] = useState(false), wide = useSpread();
  const [drill, setDrill] = useState<Drill | null>(null), [opened, setOpened] = useState<number | null>(null), [session, setSession] = useState(false), [review, setReview] = useState(false), [game, setGame] = useState<Game>('faible');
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
  const go = (id: string) => { if (whole(id) !== whole(at)) setSweep(n => n + 1); setAt(id); };
  const openDrill = (id: string) => { const d = DRILLS.find(x => x.id === id); if (d) { setDrill(d); go(`exercice-${id}`); } };
  const openSurah = (n: number) => { setOpened(n); go(`sourate-${n}`); };
  const openSession = () => { setSession(true); go('seance'); };
  const openReview = () => { setReview(true); go('revision'); };
  const play = (g: Game) => { setGame(g); go('defi'); };
  const agenda = useMemo(() => agendaOf(takes, prefs), [takes, prefs.misread, prefs.tajwid, at]);
  const open = (surah: number, from: number, to: number) => { setPrefs({ surah, from, to }); go('quran'); };

  // La page d'un exercice ou d'une sourate s'ajoute après sa liste, et s'en va quand on l'a quittée : le micro se ferme avec elle.
  const drillId = drill && `exercice-${drill.id}`, surahId = opened && `sourate-${opened}`;
  useEffect(() => {
    const t = setTimeout(() => { if (drillId !== at) setDrill(null); if (surahId !== at) setOpened(null); if (at !== 'seance') setSession(false); if (at !== 'revision') setReview(false); }, wide ? 0 : LEFT);
    return () => clearTimeout(t);
  }, [at, drillId, surahId, wide]);

  const dark = useDark(), paper = prefs.paper === 'auto' ? (dark ? 'nuit' : 'jour') : prefs.paper;
  const skin = useMemo(() => skinOf(prefs.cover, prefs.tint), [prefs.cover, prefs.tint]);
  useLayoutEffect(() => { document.documentElement.dataset.paper = paper; applySkin(skin, paper === 'nuit'); tintInks(skin); }, [paper, skin]);

  const page = pageOf(prefs.surah, prefs.from);
  // La page est prête avant qu'on touche « Réciter » : le micro s'ouvre alors dans le geste même, ce que Safari exige.
  useEffect(() => { if (at === 'sommaire') void loadPage(page).catch(() => undefined); }, [at, page]);
  const recite = () => { begin.current = true; flushSync(() => go('quran')); };

  const voice: BookPage = { id: 'voix', folio: 'v', body: <DrillList g="voix" openDrill={openDrill} /> }, lengths: BookPage = { id: 'durees', folio: 'vi', body: <DrillList g="tajwid" openDrill={openDrill} /> };
  const work: BookPage | null = drill && { id: drillId!, body: <DrillView key={drill.id} drill={drill} prefs={prefs} setPrefs={setPrefs} save={save} onBack={() => go(drill.g === 'voix' ? 'voix' : 'durees')} /> };
  const book: BookPage = { id: 'carnet', folio: 'vii', body: <History takes={takes} onOpen={openSurah} onBackup={onBackup} recite={open} /> }, progress: BookPage = { id: 'progres', folio: 'viii', body: <Progress takes={takes} openDrill={openDrill} /> };
  const past: BookPage | null = opened ? { id: surahId as string, body: <SurahPage n={opened} takes={takes} onBack={() => go('carnet')} openDrill={openDrill} recite={open} /> } : null;
  // Sur une double page, l'exercice prend la page de gauche, en face de sa liste.
  const pages: BookPage[] = [
    { id: 'sommaire', folio: 'i', body: <Contents takes={takes} agenda={agenda} onReview={openReview} onSession={openSession} onRecite={recite} onResume={open} onSurahs={() => setSheet('surahs')} onSettings={() => setSheet('settings')} onGo={go} onShut={onShut} /> },
    { id: 'jour', folio: 'ii', body: <Today takes={takes} agenda={agenda} onReview={openReview} onSession={openSession} onDrill={openDrill} /> },
    ...(review ? [{ id: 'revision', body: <Review takes={takes} prefs={prefs} save={save} onDone={() => go('jour')} onRecite={recite} /> }, ...(wide ? [{ id: 'retour', body: <ReviewPlan /> }] : [])] : []),
    ...(session ? [{ id: 'seance', body: <Session takes={takes} prefs={prefs} save={save} onDone={() => go('jour')} /> }, ...(wide ? [{ id: 'garde', body: <SessionPlan /> }] : [])] : []),
    { id: 'defis', folio: 'iii', body: <Games takes={takes} onPlay={play} /> },
    { id: 'faibles', folio: 'iv', body: <WeakPoints takes={takes} onPlay={play} onOpen={(s, n) => { void loadPage(pageOf(s, n)).then(() => { setPrefs(toPageEnd(s, n)); go('quran'); }, () => undefined); }} /> },
    ...(!work ? [voice, lengths] : wide ? [drill!.g === 'voix' ? voice : lengths, work] : drill!.g === 'voix' ? [voice, work, lengths] : [voice, lengths, work]),
    ...(!past ? [book, progress] : wide ? [book, past] : [book, past, progress]),
  ];

  // Un appui long sur un ruban, ou sur le sommaire du mushaf : aller droit au but.
  const s = prefs.surah, contents = (
    <>
      <Act icon={CalendarCheck} name="Ma révision du jour" text={agendaLine(agenda)} onClick={openReview} />
      <Act icon={Layers} name="Mes points faibles" text="Un défi de cinq cartes" onClick={() => play('faible')} />
      <Act icon={AudioLines} name="Ma séance de 5 minutes" onClick={openSession} />
      <Act icon={Sun} name="Aujourd’hui" onClick={() => go('jour')} />
      <Act icon={NotebookPen} name="Mon carnet" onClick={() => go('carnet')} />
    </>
  );
  const menus: Record<Parts, React.ReactNode> = {
    home: contents,
    quran: <><Act icon={Mic} name="Réciter" text={info(s).tr} onClick={recite} /><Act icon={Search} name="Choisir une sourate" onClick={() => setSheet('surahs')} /><Act icon={Gear} name="Réglages" onClick={() => setSheet('settings')} /></>,
    drills: <>{DRILLS.filter(d => d.g === 'voix').slice(0, 4).map(d => <Act key={d.id} icon={AudioLines} name={d.n} onClick={() => openDrill(d.id)} />)}<Act icon={Timer} name="Régler les durées" onClick={() => go('durees')} /></>,
    book: <><Act icon={TrendingUp} name="Mes progrès" onClick={() => go('progres')} /><Act icon={Target} name="Mes mots difficiles" onClick={() => go('faibles')} /><Act icon={Archive} name="Sauvegarder ou retrouver" onClick={onBackup} /></>,
  };
  const context = useMemo(() => ({ prefs, setPrefs }), [prefs]);

  return (
    <PrefsContext value={context}><ReciterContext value={prefs.reciter}>
      {at === 'defi' ? <Quiz key={game} game={game} takes={takes} prefs={prefs} save={save} onDone={() => go('defis')} onBusy={setBusy} /> : at === 'quran' ? (
        <WithText surahs={pageParts(page).map(p => p.s)} label={`la page ${page}`}>
          <Recite prefs={prefs} setPrefs={setPrefs} takes={takes} save={save} onHome={() => go('sommaire')} contents={contents} onBackup={onBackup} onShut={onShut} due={agenda.today.length} onBusy={setBusy} begin={begin} />
        </WithText>
      ) : <Book pages={pages} at={at} onTurn={setAt} onShut={onShut} />}
      {sweep > 0 && <div key={sweep} className="bk-sweep" aria-hidden="true"><i /><b /></div>}
      <Ribbons ribbons={RIBBONS.map(r => ({ ...r, menu: menus[r.id], badge: r.id === 'home' && agenda.today.length ? agenda.today.length : undefined }))} value={partOf(at)} away={busy ? 'all' : whole(at) ? 'phone' : undefined} onChange={id => go(id === 'quran' ? id : FIRST[id])} />
      {sheet === 'surahs' && <SurahSheet value={prefs.surah} onClose={() => setSheet(null)} onPick={n => { setPrefs(toPageEnd(n, 1)); go('quran'); }} />}
      {sheet === 'settings' && <Settings onClose={() => setSheet(null)} prefs={prefs} setPrefs={setPrefs} firstUse={!takes.some(t => t.words)} onBackup={onBackup} onShut={onShut} />}
    </ReciterContext></PrefsContext>
  );
};

/* ---------- Exercices ---------- */

const DrillList: React.FC<{ g: Drill['g']; openDrill: (id: string) => void }> = ({ g, openDrill }) => (
  <>
    {g === 'voix' ? <Chapter title="Embellir la voix">Quelques minutes par jour, sans jamais forcer.</Chapter>
      : <Chapter title="Régler les durées">Un mot, une règle, un chronomètre à votre tempo.</Chapter>}
    <Toc>{DRILLS.filter(d => d.g === g).map(d => <DrillEntry key={d.id} drill={d} onClick={() => openDrill(d.id)} />)}</Toc>
    <Fleuron />
  </>
);

/* ---------- Progrès ---------- */

const UNITS: Record<string, [string, number, string]> = {
  tenue: ['cents', 0, 'plus bas, plus stable'], souffle: ['s', 1, 'plus haut, plus de souffle'],
  ancre: ['demi-ton', 2, 'plus bas, plus juste'], glisse: ['demi-tons', 1, 'étendue'],
};

const Progress: React.FC<{ takes: CoachTake[]; openDrill: (id: string) => void }> = ({ takes, openDrill }) => {
  if (!takes.length) return (
    <section className="space-y-4">
      <Chapter title="Mes progrès">Votre première prise ouvrira cette page.</Chapter>
      <p>Vous y suivrez votre souffle, votre stabilité et vos durées. Tout reste sur cet appareil.</p>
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
      <Chapter title="Mes progrès">{days} jour{days > 1 ? 's' : ''}, {takes.length} prise{takes.length > 1 ? 's' : ''}</Chapter>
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
      <p className="text-sm text-muted">Tout reste sur cet appareil.</p>
    </div>
  );
};
