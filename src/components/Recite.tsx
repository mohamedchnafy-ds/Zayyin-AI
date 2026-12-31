import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AudioLines, ChevronLeft, ChevronRight, TableOfContents, Palette, Pause, Play, Settings as Gear, X, ZoomIn, ZoomOut } from 'lucide-react';
import { DRILLS, FAMILY_COLOR, PRIORITY, RULES } from '../coach/rules';
import { hizbOf, info, juzOf, loadPage, PAGE_COUNT, pageOf, pageParts, PageWord, toPageEnd, toWords, verses as textOf } from '../coach/text';
import { fr, passageFeedback, soundWarning } from '../coach/feedback';
import { Take, useTake } from '../coach/useTake';
import type { Check as WordCheck } from '../coach/words/align';
import type { Place } from '../coach/words/find';
import { ALL_HOLDS, HoldEar } from '../coach/hold';
import { doubtName, remark } from '../coach/words/remarks';
import { Ear as EarState, useReading } from '../coach/words/useReading';
import type { WarmState } from '../coach/words/useWords';
import { changeSince, pastOf } from '../coach/history';
import { LIGHT_MB, PRECISE_MB, type Prefs } from '../services/prefs';
import { keepVoice } from '../services/voice';
import type { CoachTake } from '../types/tajweed';
import { SinceLast } from './CoachHistory';
import { SelfCheck, Stats } from './CoachParts';
import { Correction, Glass, inOrder, Opened, WordInfo } from './Correction';
import { Hearing } from './Hearing';
import { HoldCount } from './HoldCount';
import { Arabic, MushafPage, SurahTitle, useSpread, wordId, Written } from './MushafPage';
import { Recorder, Sheikh } from './Recorder';
import { colorIn, EarStatus, momentIn, nameIn, ReadingNotes, Redone, ResultBoard, spelled, titleOf, useSpokenWord } from './ResultBoard';
import { Settings } from './Settings';
import { SurahPicker } from './SurahPicker';
import { Burst, Count, VoiceGlow } from '../design/alive';
import { SealButton, ToolButton } from '../design/components';

const missedStyle = (rule: string | null) => ({ color: rule ? 'var(--bad)' : 'var(--gold)', '--ink-line': rule ? 'var(--bad)' : 'var(--gold)' }) as React.CSSProperties;

/** Sur la page corrigée : le mot est repris à l'encre rouge et souligné à la plume ; redit et réussi, il passe au vert. */
const markStyle = (color: string, open: boolean) => ({ color, '--ink-line': color, background: open ? `color-mix(in srgb, ${color} 18%, transparent)` : undefined }) as React.CSSProperties;
const NONE: WordCheck[] = [];
const TOUCHED: React.CSSProperties = { background: 'var(--zy-lit)' };

/** Pendant la prise, à la place de l'en-tête : la dernière erreur entendue. La hauteur ne change jamais, pour que la page ne bouge pas. */
const LiveNote: React.FC<{ ear: EarState | null; surah: number }> = ({ ear, surah }) => {
  const plain = (t: string, s = surah) => <div className="zy-surah"><span><b>{info(s).tr}</b><i lang="ar" dir="rtl"><SurahTitle n={s} /></i></span><small>{t}</small></div>;
  if (!ear) return plain('Je vous écoute.');
  const { live, words, ruleOf } = ear;
  if (!live) return plain('Je vous écoute.');
  if (live.step !== 'live') return plain(live.progress < 1 ? `J'installe l'écoute, ${Math.round(live.progress * 100)} %. Vous pouvez réciter.` : 'Je vous écoute.');
  const { faults, at, lost, place } = live.reading, c = faults.reduce<(typeof faults)[number] | null>((a, b) => (!a || b.t >= a.t ? b : a), null);
  if (lost) return plain('Je cherche ce que vous récitez.');
  if (!c) return plain(place && at >= 0 ? `Je vous écoute, verset ${words[at].n}` : 'Je vous écoute.', place?.surah);
  const rule = ruleOf(c);
  return (
    <div key={`${c.word}${c.kind}`} className="zy-arrive zy-paper h-14 rounded-md bg-[var(--zy-glass)] text-ink px-3 flex items-center gap-3 overflow-hidden max-w-[640px] mx-auto">
      <p className="ar text-2xl !leading-[1.7] shrink-0 px-1" dir="rtl" lang="ar" ><Written s={place?.surah ?? surah} n={words[c.word].n} from={words[c.word].i} palette={rule ? 'bad' : 'gold'}><Arabic word={words[c.word].word} /></Written></p>
      <p className="text-[15.5px] leading-[1.12] line-clamp-3"><b>{rule && RULES[rule].n}</b> <span className="text-muted">{faults.length > 1 ? `(${faults.length} erreurs)` : ''}</span> {remark(c).heard}</p>
    </div>
  );
};

/** Sous le nom de la sourate, avant la prise : où en est le modèle, en une ligne courte. Déjà gardé sur le téléphone, il est prêt trop vite pour qu'on en parle. */
const useWarmNote = (warm: WarmState, mb: number): string | null => {
  const loading = typeof warm === 'number', [slow, setSlow] = useState(false), [told, setTold] = useState(false);
  useEffect(() => { if (!loading) return; const t = setTimeout(() => setSlow(true), 1500); return () => clearTimeout(t); }, [loading]);
  useEffect(() => { if (warm !== 'ready' || !slow) return; setSlow(false); setTold(true); const t = setTimeout(() => setTold(false), 5000); return () => { clearTimeout(t); setTold(false); }; }, [warm]);
  if (loading && slow) return warm < 1 ? `J'installe l'écoute : ${Math.floor(warm * 100)} % de ${mb} Mo` : "L'écoute est presque prête.";
  if (warm === 'failed') return "Écoute non téléchargée, je réessaierai";
  return told ? "L'écoute est prête." : null;
};

export const Recite: React.FC<{
  prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; takes: CoachTake[]; save: (t: CoachTake) => void;
  openDrill: (id: string) => void; onHome: () => void; onBackup: () => void; onShut: () => void; onBusy: (busy: boolean) => void;
  /** Vrai quand on arrive par « Réciter » : la prise commence aussitôt. */
  begin: React.RefObject<boolean>;
}> = ({ prefs, setPrefs, takes, save, openDrill, onHome, onBackup, onShut, onBusy, begin }) => {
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
  const latestTake = useRef(take);
  latestTake.current = take;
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

  // Le résultat reste sur la page : un mot touché s'explique, et le graphique de la voix s'ouvre à la demande.
  const [opened, setOpened] = useState<Opened | null>(null), [touched, setTouched] = useState(false), [board, setBoard] = useState(false);
  const [redone, setRedone] = useState<Redone>(new Map()), [told, setTold] = useState(false); // told : le message sur l'écoute a été fermé
  /** La page regardée après la prise : la tourner n'efface pas les corrections. */
  const [looked, setLooked] = useState<number | null>(null);
  useEffect(() => { setOpened(null); setTouched(false); setBoard(false); setRedone(new Map()); setTold(false); setLooked(null); }, [result, key]);
  const onRedone = (c: WordCheck, v: 'ok' | 'miss' | 'unclear') => setRedone(m => new Map(m).set(c, v));
  
  const verses = useMemo(() => all.filter(v => v[0] >= from && v[0] <= to).map(v => ({ n: v[0], words: toWords(v) })), [all, from, to]);
  const rules = useMemo(() => {
    const m = new Map<string, Set<number>>();
    verses.forEach(v => v.words.forEach(w => w.rules.forEach(r => m.set(r, (m.get(r) ?? new Set()).add(v.n)))));
    return PRIORITY.filter(r => m.has(r) && RULES[r].fam !== 'mut').map(r => ({ id: r, verses: [...m.get(r)!] }));
  }, [verses]);
  const direct = prefs.words && prefs.live, counter = useRef<HoldEar>(null);
  const ear = useReading({
    take, surahNumber: surah, verses, auto: prefs.words, direct, precise: prefs.precise, onPlace,
    onHeard: (w, [a, b]) => { if (latest.current) update({ ...latest.current, passage: `${surah}:${a}-${b}`, words: w }); },
  });

  // Sa voix est gardée sur chaque mot manqué, et sur un mot déjà manqué qu'il réussit : il pourra s'entendre progresser.
  useEffect(() => {
    const t = latest.current, sound = take.samples.current;
    if (!ear.known || !t?.words || !sound) return;
    const before = [...takes.filter(x => x.t !== t.t), t];
    void keepVoice(sound, t.t, [...ear.heardWords].flatMap(i => {
      const w = ear.words[i], at = `${w.n}.${w.i}`, c = ear.faults.find(f => f.word === i), s = ear.spanOf(i);
      if (!c && (!s || pastOf(before, surah, at).past[0]?.t !== t.t)) return [];
      return [{ word: `${surah}:${at}`, span: c ? momentIn(ear, c) : [s!.a, s!.b] as [number, number] }];
    }));
  }, [ear.known, ear.checks]);

  // Le compteur entend le même son que l'écoute, et avant elle : elle emporte le morceau.
  const listen = take.listener.current;
  if (prefs.count) take.listener.current = () => {
    const tell = listen?.(), e = counter.current = new HoldEar(ALL_HOLDS);
    return x => { e.push(x); tell?.(x); };
  };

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
  const home = pageOf(surah, from), page = (result && looked) || pageOf(surah, (recording ? reached : sheikhAt) ?? from);

  const wanted = useRef(home), [failed, setFailed] = useState(false);
  useEffect(() => { wanted.current = home; setFailed(false); }, [home]);
  // Les pages voisines sont prêtes avant qu'on les tourne.
  useEffect(() => { for (const p of [home + 1, home - 1]) if (p >= 1 && p <= PAGE_COUNT) void loadPage(p).catch(() => undefined); }, [home]);
  const goPage = async (p: number) => {
    if (busy || p < 1 || p > PAGE_COUNT) return false;
    wanted.current = p; setFailed(false);
    try { await loadPage(p); } catch { if (wanted.current === p) { wanted.current = home; setFailed(true); } return false; }
    if (wanted.current !== p) return false;
    choosePage(p);
    return true;
  };
  // Une page peut finir une sourate en une ligne et en ouvrir une autre : on prend celle qui y occupe le plus de versets.
  const mainPart = (p: number) => pageParts(p).reduce((a, b) => (b.to - b.from > a.to - a.from ? b : a));
  const choosePage = (p: number) => { const { s, from, to } = mainPart(p); setPrefs({ surah: s, from, to }); };
  const lookAt = async (p: number) => {
    if (p < 1 || p > PAGE_COUNT) return false;
    try { await loadPage(p); } catch { setFailed(true); return false; }
    setFailed(false); setLooked(p);
    return true;
  };
  const turn = (step: number) => { setPicked(null); if (!result) return goPage(wanted.current + step); setOpened(null); return lookAt(page + step); };
  const away = !!result && (page < home || page > pageOf(surah, to));
  /** Une nouvelle prise, sur la page que l'on regarde. Le micro s'ouvre dans le geste même : Safari l'exige. */
  const start = () => { if (away) flushSync(() => choosePage(page)); void latestTake.current.start(); };
  const [zoomed, setZoomed] = useState(false);
  const leaf = useSpread() ? 2 : 1, latestTurn = useRef(turn);
  latestTurn.current = turn;
  const covered = settings || !!picked || !!opened || board;
  useEffect(() => {
    if (covered) return;
    // Le mushaf se lit de droite à gauche : la page suivante est à gauche.
    const press = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === 'ArrowLeft') void latestTurn.current(leaf); else if (e.key === 'ArrowRight') void latestTurn.current(-leaf);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [covered, leaf]);
  const [hushed, setHushed] = useState(false);
  useEffect(() => { setHushed(false); }, [take.error, failed]);

  const inPassage = (w: PageWord) => w.s === surah && w.n >= from && w.n <= to;
  // La page corrigée : chaque mot à revoir, dans l'ordre de la page.
  const spokenWord = useSpokenWord(take, ear), remarks = result && ear.known ? inOrder(ear) : [];
  const idOf = (i: number) => wordId(surah, ear.words[i].n, ear.words[i].i);
  const marks = new Map<string, WordCheck>(), rank = new Map<string, number>();
  remarks.forEach(c => { const id = idOf(c.word); if (!marks.has(id) || (redone.get(marks.get(id)!) === 'ok' && redone.get(c) !== 'ok')) marks.set(id, c); if (!rank.has(id)) rank.set(id, rank.size); });
  const openId = opened && ear.words[opened.word] ? idOf(opened.word) : picked ? wordId(picked.s, picked.n, picked.i) : null, spokenId = result && spokenWord >= 0 && ear.words[spokenWord] ? idOf(spokenWord) : null;
  const look = (w: PageWord) => {
    const id = wordId(w.s, w.n, w.i), wrong = missed.get(id), mark = marks.get(id);
    if (result) return {
      out: !inPassage(w), ink: !!mark, lit: spokenId === id || (sheikhAt === w.n && w.s === surah),
      label: mark && `${spelled(w.word)}, à revoir : ${nameIn(ear, mark)}`,
      // Les corrections se posent une à une, dans l'ordre de la lecture.
      style: mark ? { ...markStyle(redone.get(mark) === 'ok' ? 'var(--good)' : colorIn(ear, mark), openId === id), animationDelay: `${Math.min(rank.get(id)! * 90, 1100)}ms` }
        : openId === id ? TOUCHED : undefined,
    };
    return {
      dim: !!focus && !(inPassage(w) && w.word.rules.includes(focus)),
      out: !inPassage(w), // seul le numéro du verset le dit : toute la page reste lisible
      ink: !!wrong, lit: nowId === id || (!recording && sheikhAt === w.n && w.s === surah),
      style: wrong ? missedStyle(ear.ruleOf(wrong)) : openId === id ? TOUCHED : undefined,
    };
  };
  const onWord = (w: PageWord) => {
    if (busy) return;
    const i = result && ear.known && w.s === surah ? ear.words.findIndex(x => x.n === w.n && x.i === w.i) : -1;
    if (i < 0 || !ear.recited(ear.words[i])) { setOpened(null); setPicked(w); return; }
    take.audio.current?.pause();
    setPicked(null); setTouched(true); setOpened({ word: i, c: remarks.find(c => c.word === i && redone.get(c) !== 'ok') ?? remarks.find(c => c.word === i) });
  };
  const openWord = (o: Opened | null) => {
    setOpened(o);
    if (o) { const p = pageOf(surah, ear.words[o.word].n); if (p !== page) void lookAt(p); }
  };
  // Le panneau couvre le bas de la page : elle glisse juste assez pour que le mot expliqué reste visible.
  const stage = useRef<HTMLElement>(null), panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = stage.current, glass = panel.current;
    if (!el) return;
    if (!glass || !openId) { el.style.transform = ''; return; }
    const clear = () => {
      const w = el.querySelector(`[data-page] [data-id="${openId}"]`)?.getBoundingClientRect(), top = el.getBoundingClientRect().top;
      if (!w) return;
      const g = glass.getBoundingClientRect();
      if (w.right < g.left || w.left > g.right) { el.style.transform = ''; return; } // sur grand écran, la note est à côté
      const over = el.offsetTop + w.bottom - top + 16 - glass.offsetTop;
      el.style.transform = over > 0 ? `translateY(${-Math.min(over, w.top - top - 8)}px)` : '';
    };
    clear();
    // Page agrandie ou tournée : on attend qu'elle ait fini de bouger.
    const later = setTimeout(clear, 400), ro = new ResizeObserver(clear);
    ro.observe(glass);
    return () => { clearTimeout(later); ro.disconnect(); };
  }, [openId, page, zoomed, board]);
  const follow = openId ?? spokenId ?? nowId ?? (!recording && sheikhAt ? wordId(surah, sheikhAt, 0) : null);
  const firstUse = !takes.some(t => t.words), size = prefs.precise ? PRECISE_MB : LIGHT_MB, warmNote = useWarmNote(ear.warm, size);
  const header = (
    <header className={`zy-band `}>
      <div>
        <button className="btn btn-ghost btn-icon shrink-0 zy-phone" aria-label="Sommaire" disabled={busy} onClick={onHome}><TableOfContents className="w-[22px] h-[22px]" strokeWidth={1.7} /></button>
        <h1><SurahPicker value={away ? mainPart(page).s : surah} disabled={busy} onPick={n => setPrefs(toPageEnd(n, 1))} place={(!result && warmNote) || (marks.size && !touched && !away && 'Touchez un mot coloré') || `Page ${page} · Juz ${juzOf(page)} · Hizb ${hizbOf(page)}`} /></h1>
        <button className="btn btn-secondary btn-icon shrink-0" aria-label="Réglages" disabled={busy} onClick={() => setSettings(true)}><Gear className="w-[21px] h-[21px]" strokeWidth={1.7} /></button>
      </div>
    </header>
  );
  const dialogs = (
    <>
      {settings && <Settings onClose={() => setSettings(false)} prefs={prefs} setPrefs={setPrefs} firstUse={firstUse} onBackup={onBackup} onShut={onShut}
        onPage={{ page: home, goPage, take, rules: rules.map(r => r.id), focus, setFocus }} />}
    </>
  );

  const notice = take.error ?? (failed ? "Cette page n'a pas pu se charger. Vérifiez votre connexion." : null);
  const good = remarks.filter(c => redone.get(c) === 'ok').length, checking = !!result && (ear.state.step === 'load' || ear.state.step === 'listen');
  const status = !!result && !told && (ear.state.step === 'idle' || ear.state.step === 'error' || ear.unrecognised || ear.twin);
  if (!board || !result) return (
    <div className={`zy-read zy-desk ${zoomed || openId ? 'zy-under' : ''}`}>
      {recording ? <header className="zy-band"><div><div className="zy-live"><LiveNote ear={direct ? ear : null} surah={surah} /></div></div></header> : header}
      {prefs.count && <HoldCount ear={counter} on={recording} beat={prefs.beat} held={heard?.held ?? NONE} nameOf={c => { const r = ear.ruleOf(c); return r ? RULES[r].n : doubtName(c); }} />}
      <main ref={stage} className="zy-stage" onClick={e => { if (openId && !(e.target as Element).closest('[data-id], button')) { take.audio.current?.pause(); openWord(null); setPicked(null); } }}>
        <MushafPage page={page} room={openId ? 0.35 : undefined} plain={!prefs.colors || !!marks.size} zoomed={zoomed} setZoomed={setZoomed} onWord={onWord} look={look} follow={follow} onTurn={busy ? null : turn} />
        {!recording && <>
          <button className="zy-turn zy-turn-next" aria-label="Page suivante" disabled={busy || page > PAGE_COUNT - leaf} onClick={() => void turn(leaf)}><ChevronLeft className="w-6 h-6" /></button>
          <button className="zy-turn zy-turn-prev" aria-label="Page précédente" disabled={busy || page <= leaf} onClick={() => void turn(-leaf)}><ChevronRight className="w-6 h-6" /></button>
        </>}
      </main>
      {recording && <VoiceGlow level={take.level} />}
      <section aria-label={recording ? 'Enregistrement' : 'Commandes'} inert={!!openId} className="zy-dock">
        {notice && !hushed && <p role="alert" className="zy-notice"><span>{notice}</span><button aria-label="Fermer le message" onClick={() => setHushed(true)}><X className="w-5 h-5" /></button></p>}
        {focus && !recording && !result && (!notice || hushed) && (
          <button className="btn !bg-[var(--zy-inset)] border border-line shadow-[var(--zy-float)] absolute -top-11 left-1/2 -translate-x-1/2 z-10" style={{ color: FAMILY_COLOR[RULES[focus].fam] }} onClick={() => setFocus(null)} aria-label={`Ne plus suivre : ${RULES[focus].n}`}>
            {RULES[focus].n}<X className="w-4 h-4" />
          </button>
        )}
        <div>
          <div key={recording ? 'prise' : result ? 'résultat' : 'repos'} className="zy-change contents">
          {recording ? (
            <>
              <Hearing take={take} spoken={heard?.spoken ?? []} note={heard || !direct ? 'Je vous écoute' : "L'écoute se prépare"}
                color={i => { const c = heard?.faults.find(f => f.word === i), rule = c && ear.ruleOf(c); return c && (rule ? FAMILY_COLOR[RULES[rule].fam] : 'var(--gold)'); }} />
            </>
          ) : result ? (
            <>
              <div className="zy-tools">
                <ToolButton icon={take.isPlaying ? Pause : Play} text={take.isPlaying ? 'Pause' : 'Réécouter'} label={take.isPlaying ? 'Mettre en pause' : 'Réécouter ma récitation'} on={take.isPlaying} onClick={() => take.play()} />
                <ToolButton icon={AudioLines} text="Ma voix" label="Voir le graphique et les mesures de ma voix" onClick={() => { setOpened(null); setBoard(true); }} />
                <ToolButton icon={X} text="Effacer" label="Effacer les corrections de la page" onClick={reset} />
              </div>
              <p className="zy-cue" aria-live="polite">{checking ? "J'écoute…" : ear.known && ear.faults.length ? <><Count value={ear.faults.length} /> erreur{ear.faults.length > 1 ? 's' : ''}</> : titleOf(ear)}<small>{checking ? titleOf(ear).replace(/\D+/, '') : good ? `${good} réussie${good > 1 ? 's' : ''}` : ear.doubts.length ? `${ear.doubts.length} à vérifier` : ''}</small></p>
            </>
          ) : (
            <>
              <div className="zy-tools">
                <Sheikh s={surah} from={from} to={to} stopWhen={busy} icon onVerse={setSheikhAt} />
                <ToolButton icon={Palette} text="Couleurs" label={prefs.colors ? 'Masquer les couleurs du tajwid' : 'Montrer les couleurs du tajwid'} on={prefs.colors} onClick={() => setPrefs({ colors: !prefs.colors })} />
                <ToolButton icon={zoomed ? ZoomOut : ZoomIn} text={zoomed ? 'Réduire' : 'Zoom'} label={zoomed ? 'Voir la page entière' : 'Agrandir la page'} on={zoomed} onClick={() => setZoomed(!zoomed)} />
              </div>
              <p className="zy-cue">{take.state === 'analysing' ? 'Analyse…' : <>Réciter<small>{direct && firstUse && ear.warm === null ? `${size} Mo à charger` : from === to ? `verset ${from}` : `versets ${from} à ${to}`}</small></>}</p>
            </>
          )}
          </div>
          {!!result && ear.known && !checking && !remarks.length && <span className="zy-perfect"><Burst /></span>}
          <SealButton state={recording ? 'on' : take.state === 'analysing' ? 'wait' : 'idle'} label={recording ? 'Terminer' : result ? 'Réciter à nouveau' : 'Réciter'} level={take.level} onClick={recording ? take.stop : start} />
        </div>
      </section>
      {status && !openId && (
        <Glass label="À propos de cette écoute" onClose={() => setTold(true)}>
          <div className="zy-glass-note">
            <div>{ear.twin ? <p>Ces mots existent à plusieurs endroits du Coran. Pour un autre endroit, ouvrez sa page avant de réciter.</p>
              : <EarStatus ear={ear} auto={prefs.words} onEnable={() => setPrefs({ words: true })} />}</div>
            <button className="zy-iconbtn zy-press" aria-label="Fermer" onClick={() => setTold(true)}><X className="w-5 h-5" /></button>
          </div>
        </Glass>
      )}
      {picked && <WordInfo word={picked} takes={takes} beginner={prefs.beginner} prefs={prefs} setPrefs={setPrefs} panel={panel} openDrill={openDrill} onClose={() => setPicked(null)}
        onRecite={alone => { setPrefs(alone ? { surah: picked.s, from: picked.n, to: picked.n } : toPageEnd(picked.s, picked.n)); setPicked(null); }} />}
      {opened && ear.known && ear.words[opened.word] && (
        <Correction ear={ear} take={take} takes={takes} now={current?.t} surahNumber={surah} opened={opened} beginner={prefs.beginner} prefs={prefs} setPrefs={setPrefs} redone={redone} panel={panel} onOpen={openWord} onRedone={onRedone} openDrill={openDrill} save={save} />
      )}
      {dialogs}
    </div>
  );

  const [first, last] = (current?.passage?.split(':')[1] ?? `${from}-${to}`).split('-').map(Number), recitedVerse = (n: number) => n >= first && n <= last;
  const change = current?.words ? changeSince(takes, current) : null;
  const previous = current && [...takes].reverse().find(x => x.t < current.t && x.passage === current.passage);
  const feedback = passageFeedback(result), warning = soundWarning(result);
  return (
    <div className="zy-read zy-desk bk-board">
      {header}
      <main className="zy-stage"><div className="zy-viewer bk-written"><div className="zy-face zy-paper"><div className="bk-frame"><div className="bk-text bk-prose"><div className="space-y-6">
        <ResultBoard take={take} result={result} ear={ear} surahNumber={surah} change={change} auto={prefs.words} beginner={prefs.beginner} redone={redone} onRedone={onRedone}
          onEnable={() => setPrefs({ words: true })} openDrill={openDrill} save={save} />
        <Recorder take={take} dock quiet={ear.faults.length > 0 || ear.doubts.length > 0} startLabel="Réciter">
          <button className="btn btn-stage-quiet !px-3.5" onClick={() => setBoard(false)}>Page</button>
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
      </div></div></div></div></div></main>
      {dialogs}
    </div>
  );
};
