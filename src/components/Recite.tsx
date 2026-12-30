import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, House, Mic, Settings as Gear, Square, X, ZoomIn, ZoomOut } from 'lucide-react';
import { DRILLS, FAMILY_COLOR, PRIORITY, RULES } from '../coach/rules';
import { info, loadPage, PAGE_COUNT, pageOf, pageParts, PageWord, toPageEnd, toWords, verses as textOf } from '../coach/text';
import { fr, passageFeedback, soundWarning } from '../coach/feedback';
import { Take, useTake } from '../coach/useTake';
import type { Check as WordCheck } from '../coach/words/align';
import type { Place } from '../coach/words/find';
import { remark } from '../coach/words/remarks';
import { Ear as EarState, useReading } from '../coach/words/useReading';
import type { WarmState } from '../coach/words/useWords';
import { changeSince } from '../coach/history';
import { VoiceLine } from '../coach/VoiceLine';
import { LIGHT_MB, PRECISE_MB, type Prefs } from '../services/prefs';
import type { CoachTake } from '../types/tajweed';
import { SinceLast } from './CoachHistory';
import { RuleCard, SelfCheck, Stats } from './CoachParts';
import { Arabic, MushafPage, wordId } from './MushafPage';
import { Recorder, Sheikh } from './Recorder';
import { ReadingNotes, ResultBoard } from './ResultBoard';
import { Settings } from './Settings';
import { SurahPicker, WithText } from './SurahPicker';
import { Sheet } from '../design/components';

const missedStyle = (rule: string | null): React.CSSProperties => {
  const color = rule ? FAMILY_COLOR[RULES[rule].fam] : 'var(--gold)';
  return { background: `color-mix(in srgb, ${color} 24%, transparent)`, boxShadow: `inset 0 -3px 0 ${color}` };
};

/** Pendant la prise : la dernière erreur entendue. La hauteur ne change jamais, pour que la page ne bouge pas. */
const LiveNote: React.FC<{ ear: EarState }> = ({ ear: { live, words, ruleOf } }) => {
  const plain = (t: string) => <p className="h-14 flex items-center justify-center text-center text-sm">{t}</p>;
  if (!live) return plain('Je vous écoute.');
  if (live.step !== 'live') return plain(live.progress < 1 ? `Je prépare l'écoute, ${Math.round(live.progress * 100)} %. Vous pouvez réciter.` : 'Je vous écoute.');
  const { faults, at, lost, place } = live.reading, c = faults.reduce<(typeof faults)[number] | null>((a, b) => (!a || b.t >= a.t ? b : a), null);
  if (lost) return plain('Je cherche ce que vous récitez.');
  if (!c) return plain(place && at >= 0 ? `${info(place.surah).tr}, verset ${words[at].n}` : 'Je vous écoute.');
  const rule = ruleOf(c);
  return (
    <div className="h-14 rounded-2xl bg-[var(--zy-inset)] text-ink px-3 flex items-center gap-3 overflow-hidden">
      <p className="ar text-2xl !leading-[1.7] shrink-0 rounded-lg px-1" dir="rtl" lang="ar" style={missedStyle(rule)}><Arabic word={words[c.word].word} /></p>
      <p className="text-[13px] leading-tight line-clamp-3"><b>{rule && RULES[rule].n}</b> <span className="text-muted">{faults.length > 1 ? `(${faults.length} erreurs)` : ''}</span> {remark(c).heard}</p>
    </div>
  );
};

/** Sous la page, avant la prise : où en est le modèle. Déjà gardé sur le téléphone, il est prêt trop vite pour qu'on en parle. */
const useWarmNote = (warm: WarmState, mb: number): string | null => {
  const loading = typeof warm === 'number', [slow, setSlow] = useState(false), [told, setTold] = useState(false);
  useEffect(() => { if (!loading) return; const t = setTimeout(() => setSlow(true), 1500); return () => clearTimeout(t); }, [loading]);
  useEffect(() => { if (warm !== 'ready' || !slow) return; setSlow(false); setTold(true); const t = setTimeout(() => setTold(false), 5000); return () => { clearTimeout(t); setTold(false); }; }, [warm]);
  if (loading && slow) return warm < 1 ? `Je télécharge l'écoute : ${Math.floor(warm * 100)} % de ${mb} Mo, une seule fois. Vous pouvez déjà réciter.` : "L'écoute est presque prête.";
  if (warm === 'failed') return "L'écoute n'a pas pu se télécharger. Je réessaierai quand vous réciterez.";
  return told ? "L'écoute est prête." : null;
};

export const Recite: React.FC<{
  prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; takes: CoachTake[]; save: (t: CoachTake) => void;
  openDrill: (id: string) => void; onHome: () => void; onBackup: () => void; onBusy: (busy: boolean) => void;
  /** Vrai quand on arrive par « Réciter » : la prise commence aussitôt. */
  begin: React.RefObject<boolean>;
}> = ({ prefs, setPrefs, takes, save, openDrill, onHome, onBackup, onBusy, begin }) => {
  const { surah, from, to } = prefs, all = textOf(surah), key = `${surah}:${from}-${to}`;
  const [settings, setSettings] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [picked, setPicked] = useState<PageWord | null>(null);
  const [current, setCurrent] = useState<CoachTake | null>(null);
  const latest = useRef<CoachTake | null>(null);
  const update = (t: CoachTake) => { latest.current = t; setCurrent(t); save(t); };

  const take = useTake(r => {
    const f = passageFeedback(r), t: CoachTake = { t: Date.now(), kind: 'passage', passage: key, breath: f.breath, range: r.range };
    update(t);
  });
  const { reset, result } = take, recording = take.state === 'recording', busy = recording || take.state === 'analysing';
  // Changer de passage arrête la prise, sauf quand c'est la récitation elle-même qui y a mené.
  const foundAt = useRef(''), takeState = useRef(take.state);
  takeState.current = take.state;
  useEffect(() => { if (foundAt.current === key) return; foundAt.current = ''; setFocus(null); setPicked(null); reset(); }, [key, reset]);
  const onPlace = async (p: Place) => {
    const before = takeState.current;
    try { await loadPage(pageOf(p.surah, p.from)); } catch { return false; }
    // La prise s'est arrêtée entre-temps : l'écoute complète dira où aller.
    if (takeState.current !== before) return false;
    foundAt.current = `${p.surah}:${p.from}-${p.to}`;
    setPrefs({ surah: p.surah, from: p.from, to: p.to });
    return true;
  };
  useEffect(() => { window.scrollTo({ top: 0 }); }, [result]);

  const verses = useMemo(() => all.filter(v => v[0] >= from && v[0] <= to).map(v => ({ n: v[0], words: toWords(v) })), [all, from, to]);
  const rules = useMemo(() => {
    const m = new Map<string, Set<number>>();
    verses.forEach(v => v.words.forEach(w => w.rules.forEach(r => m.set(r, (m.get(r) ?? new Set()).add(v.n)))));
    return PRIORITY.filter(r => m.has(r) && RULES[r].fam !== 'mut').map(r => ({ id: r, verses: [...m.get(r)!] }));
  }, [verses]);
  const direct = prefs.words && prefs.live;
  const ear = useReading({
    take, surahNumber: surah, verses, auto: prefs.words, direct, precise: prefs.precise, onPlace,
    onHeard: (w, [a, b]) => { if (latest.current) update({ ...latest.current, passage: `${surah}:${a}-${b}`, words: w }); },
  });

  useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy]);
  // Après les autres effets : l'écoute en direct doit déjà être branchée sur la prise.
  useEffect(() => { if (begin.current) { begin.current = false; void take.start(); } }, []);

  // Pendant la récitation : les mots manqués, en couleur, et le mot en cours.
  const heard = ear.live?.step === 'live' ? ear.live.reading : null;
  const missed = new Map<string, WordCheck>((heard?.faults ?? []).map(c => { const w = ear.words[c.word]; return [wordId(surah, w.n, w.i), c] as const; }));
  const now = heard && ear.words[heard.at], nowId = now ? wordId(surah, now.n, now.i) : null;

  // La page suit le verset récité, ou celui du cheikh écouté, quand le passage en couvre plusieurs.
  const [sheikhAt, setSheikhAt] = useState<number | null>(null), [reached, setReached] = useState<number | null>(null);
  useEffect(() => { setReached(null); }, [recording, key]);
  useEffect(() => { if (now) setReached(now.n); }, [now?.n, key]);
  const home = pageOf(surah, from), page = pageOf(surah, (recording ? reached : sheikhAt) ?? from);

  const wanted = useRef(home), [failed, setFailed] = useState(false);
  useEffect(() => { wanted.current = home; setFailed(false); }, [home]);
  // Les pages voisines sont prêtes avant qu'on les tourne.
  useEffect(() => { for (const p of [home + 1, home - 1]) if (p >= 1 && p <= PAGE_COUNT) void loadPage(p).catch(() => undefined); }, [home]);
  const goPage = async (p: number) => {
    if (busy || p < 1 || p > PAGE_COUNT) return false;
    wanted.current = p; setFailed(false);
    try { await loadPage(p); } catch { if (wanted.current === p) { wanted.current = home; setFailed(true); } return false; }
    if (wanted.current !== p) return false;
    // Une page peut finir une sourate en une ligne et en ouvrir une autre : on prend celle qui y occupe le plus de versets.
    const first = pageParts(p).reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
    setPrefs({ surah: first.s, from: first.from, to: first.to });
    return true;
  };
  const turn = (step: 1 | -1) => void goPage(wanted.current + step);
  const latestTurn = useRef(turn);
  latestTurn.current = turn;
  const covered = settings || !!picked || !!result;
  useEffect(() => {
    if (covered) return;
    // Le mushaf se lit de droite à gauche : la page suivante est à gauche.
    const press = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') latestTurn.current(1); else if (e.key === 'ArrowRight') latestTurn.current(-1);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [covered]);
  const touch = useRef<[number, number] | null>(null);

  const inPassage = (w: PageWord) => w.s === surah && w.n >= from && w.n <= to;
  const look = (w: PageWord) => {
    const id = wordId(w.s, w.n, w.i), wrong = missed.get(id);
    return {
      dim: !!focus && !(inPassage(w) && w.word.rules.includes(focus)),
      out: !inPassage(w), // seul le numéro du verset le dit : toute la page reste lisible
      lit: nowId === id || (!recording && sheikhAt === w.n && w.s === surah),
      style: wrong ? missedStyle(ear.ruleOf(wrong)) : undefined,
    };
  };
  const onWord = (w: PageWord) => { if (!busy) setPicked(w); };
  const follow = nowId ?? (!recording && sheikhAt ? wordId(surah, sheikhAt, 0) : null);
  const firstUse = !takes.some(t => t.words), size = prefs.precise ? PRECISE_MB : LIGHT_MB, warmNote = useWarmNote(ear.warm, size);
  const header = (
    <header className={`zy-band ${result ? 'sticky top-0 z-[19]' : ''}`}>
      <div>
        <button className="btn btn-ghost btn-icon shrink-0 zy-phone" aria-label="Accueil" disabled={busy} onClick={onHome}><House className="w-[22px] h-[22px]" strokeWidth={1.7} /></button>
        <h1 className="flex-1 min-w-0"><SurahPicker value={surah} disabled={busy} onPick={n => setPrefs(toPageEnd(n, 1))}
          place={`${from === to ? `Verset ${from}` : `Versets ${from} à ${to}`}, page ${page}`} /></h1>
        <button className="btn btn-secondary btn-icon shrink-0" aria-label="Réglages" disabled={busy} onClick={() => setSettings(true)}><Gear className="w-[21px] h-[21px]" strokeWidth={1.7} /></button>
      </div>
    </header>
  );
  const dialogs = (
    <>
      {settings && <Settings onClose={() => setSettings(false)} prefs={prefs} setPrefs={setPrefs} firstUse={firstUse} onBackup={onBackup}
        onPage={{ page: home, goPage, take, rules: rules.map(r => r.id), focus, setFocus }} />}
      {picked && (
        <Sheet onClose={() => setPicked(null)} title={`Verset ${picked.n}`} subtitle={info(picked.s).tr}>
          <div className="space-y-5">
            <p className="ar text-4xl text-center" dir="rtl" lang="ar"><Arabic word={picked.word} /></p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={() => { setPrefs(toPageEnd(picked.s, picked.n)); setPicked(null); }}>Réciter à partir d'ici</button>
              <button className="btn btn-secondary" onClick={() => { setPrefs({ surah: picked.s, from: picked.n, to: picked.n }); setPicked(null); }}>Ce verset seul</button>
            </div>
            {picked.word.rules.length
              ? picked.word.rules.map(r => <RuleCard key={r} id={r} beginner={prefs.beginner} openDrill={openDrill} />)
              : <p>Aucune règle particulière repérée sur ce mot. Soignez la sortie de chaque lettre.</p>}
          </div>
        </Sheet>
      )}
    </>
  );

  if (!result) return (
    <div className="zy-read">
      {recording ? <div className="pt-[env(safe-area-inset-top)] bg-paper" /> : header}
      <main className="flex-1 min-h-0 w-full max-w-3xl mx-auto px-1 sm:px-2 touch-pan-y"
        onTouchStart={e => { touch.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }}
        onTouchEnd={e => {
          const a = touch.current, b = e.changedTouches[0]; touch.current = null;
          if (!a) return;
          const dx = b.clientX - a[0], dy = b.clientY - a[1];
          if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) turn(dx > 0 ? 1 : -1);
        }}>
        <WithText surahs={pageParts(page).map(p => p.s)} label={`la page ${page}`}>
          <MushafPage page={page} plain={!prefs.colors} zoom={prefs.zoom} setZoom={zoom => setPrefs({ zoom })} onWord={onWord} look={look} follow={follow} />
        </WithText>
      </main>
      <PageDock take={take} note={direct && <LiveNote ear={ear} />}
        caption={failed ? "Cette page n'a pas pu se charger. Vérifiez votre connexion." : warmNote ?? (direct && firstUse && ear.warm === null ? `${size} Mo à charger au premier essai, de préférence en Wi-Fi` : null)}
        focus={focus} clearFocus={() => setFocus(null)}>
        <button className="btn btn-ghost !w-12 !h-12 !p-0" aria-label="Page suivante" disabled={busy || home === PAGE_COUNT} onClick={() => turn(1)}><ChevronLeft className="w-6 h-6" /></button>
        <Sheikh s={surah} from={from} to={to} stopWhen={busy} icon onVerse={setSheikhAt} />
        <button className="btn btn-primary !h-12 !px-7 !text-base" disabled={busy} onClick={() => void take.start()}>{take.state === 'analysing' ? 'Analyse…' : <><Mic className="w-5 h-5" />Réciter</>}</button>
        <button className="btn btn-ghost !w-12 !h-12 !p-0" aria-label={prefs.zoom > 1 ? 'Voir la page entière' : 'Agrandir le texte'} onClick={() => setPrefs({ zoom: prefs.zoom > 1 ? 1 : 1.5 })}>
          {prefs.zoom > 1 ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}</button>
        <button className="btn btn-ghost !w-12 !h-12 !p-0" aria-label="Page précédente" disabled={busy || home === 1} onClick={() => turn(-1)}><ChevronRight className="w-6 h-6" /></button>
      </PageDock>
      {dialogs}
    </div>
  );

  const [first, last] = (current?.passage?.split(':')[1] ?? `${from}-${to}`).split('-').map(Number), recitedVerse = (n: number) => n >= first && n <= last;
  const change = current?.words ? changeSince(takes, current) : null;
  const previous = current && [...takes].reverse().find(x => x.t < current.t && x.passage === current.passage);
  const feedback = passageFeedback(result), warning = soundWarning(result);
  return (
    <>
      {header}
      <main className="max-w-3xl mx-auto px-4 pt-1 pb-8 space-y-6 animate-enter">
        <ResultBoard take={take} result={result} ear={ear} surahNumber={surah} change={change} auto={prefs.words} beginner={prefs.beginner}
          onEnable={() => setPrefs({ words: true })} openDrill={openDrill} save={save} />
        <Recorder take={take} dock quiet={ear.faults.length > 0 || ear.doubts.length > 0} startLabel="Réciter">
          <button className="btn btn-stage-quiet !px-3.5" onClick={reset}>Page</button>
        </Recorder>
        {current && (
          <div className="space-y-10 pt-4">
            {warning && <p className="well p-4 text-sm">{warning}</p>}
            <h2 className="font-display text-[28px] leading-tight">{feedback.title}</h2>
            <section className="surface p-5 space-y-3 !mt-5">
              <h3 className="label !text-gilt">Votre priorité pour la prochaine prise</h3>
              <p className="leading-relaxed">{feedback.advice}</p>
              <button className="btn btn-secondary" onClick={() => openDrill(feedback.drill)}>{DRILLS.find(d => d.id === feedback.drill)!.n}</button>
            </section>
            <section>
              <h3 className="font-display text-xl mb-3">Votre voix, mesurée</h3>
              <Stats stats={feedback.stats} />
              {previous?.breath !== undefined && previous.range !== undefined && (
                <p className="text-sm text-muted mt-2">Dernière fois sur ce passage : souffle {fr(previous.breath)} s, étendue {fr(previous.range)} demi-tons.</p>
              )}
            </section>
            {change && <SinceLast surahNumber={surah} change={change} />}
            {ear.known && <ReadingNotes ear={ear} />}
            <section>
              <h3 className="font-display text-xl">Votre tajwīd, à l'oreille</h3>
              <p className="text-sm text-muted mt-1 mb-3">Pour toutes les règles du passage, votre oreille reste le meilleur juge. Réécoutez-vous et notez chaque règle du passage.</p>
              <ul className="surface divide-y divide-line">
                {rules.map(r => ({ ...r, verses: r.verses.filter(recitedVerse) })).filter(r => r.id !== 'madd_2' && r.verses.length).map(r => (
                  <li key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <span><b style={{ color: FAMILY_COLOR[RULES[r.id].fam] }}>{RULES[r.id].n}</b>, {RULES[r.id].t}
                      <span className="block text-sm text-muted">Verset{r.verses.length > 1 ? 's' : ''} {r.verses.join(', ')}</span></span>
                    <SelfCheck label={RULES[r.id].n} value={current.self?.[r.id]}
                      onChange={ok => update({ ...current, self: { ...current.self, [r.id]: ok } })} />
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>
      {dialogs}
    </>
  );
};

/** Sous la page : les commandes, puis pendant la prise la dernière erreur, la ligne de la voix et le bouton d'arrêt. */
const PageDock: React.FC<{ take: Take; note: React.ReactNode; caption: React.ReactNode; focus: string | null; clearFocus: () => void; children: React.ReactNode }> = ({ take, note, caption, focus, clearFocus, children }) => {
  const { seconds } = take;
  if (take.state === 'recording') return (
    <section aria-label="Enregistrement" className="bg-stage text-stage-ink border-t border-line rounded-t-[32px] px-4 pt-3 animate-enter pb-[max(10px,env(safe-area-inset-bottom))]">
      <div className="max-w-3xl mx-auto space-y-1.5">
        {note}
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0"><VoiceLine take={take} height={window.innerHeight >= 720 ? 72 : 52} /></div>
          <div className="text-center shrink-0">
            <button className="btn btn-stage !px-5" onClick={take.stop}><Square className="w-4 h-4 fill-current" />Terminer</button>
            <p className="text-[13px] mt-1 tabular-nums opacity-70">{Math.floor(seconds / 60)}:{String(Math.floor(seconds % 60)).padStart(2, '0')}</p>
          </div>
        </div>
      </div>
    </section>
  );
  return (
    <section aria-label="Commandes" className="relative px-3 pt-1 pb-[max(10px,env(safe-area-inset-bottom))]">
      {focus && (
        <button className="btn !bg-[var(--zy-inset)] border border-line shadow-[var(--zy-float)] absolute -top-12 left-1/2 -translate-x-1/2 z-10" style={{ color: FAMILY_COLOR[RULES[focus].fam] }} onClick={clearFocus} aria-label={`Ne plus suivre : ${RULES[focus].n}`}>
          {RULES[focus].n}<X className="w-4 h-4" />
        </button>
      )}
      {take.error
        ? <p role="alert" className="text-center text-[13px] leading-tight text-bad mb-1.5">{take.error}</p>
        : <p aria-live="polite" className="text-center text-[13px] leading-tight text-muted mb-1.5 empty:hidden">{caption}</p>}
      <div className="max-w-[400px] mx-auto flex items-center justify-between rounded-full bg-soft border border-line p-1.5">{children}</div>
    </section>
  );
};
