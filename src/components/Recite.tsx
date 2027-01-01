import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AudioLines, ChevronLeft, ChevronRight, TableOfContents, BookX, Ear as Listen, Eye, EyeOff, Languages, Mic, Pause, Play, RotateCcw, Target, Trash2, Settings as Gear, X } from 'lucide-react';
import { Drill, DRILLS, FAMILY_COLOR, PRIORITY, RULES } from '../coach/rules';
import { furthest, Held, hizbOf, info, juzOf, loadPage, PAGE_COUNT, pageOf, pageParts, PageWord, toPageEnd, toWords, verses as textOf } from '../coach/text';
import { passageFeedback } from '../coach/feedback';
import { Take, useTake } from '../coach/useTake';
import type { Check as WordCheck } from '../coach/words/align';
import type { Place } from '../coach/words/find';
import { ALL_HOLDS, HoldEar } from '../coach/hold';
import { doubtName, remark } from '../coach/words/remarks';
import { Ear as EarState, useReading } from '../coach/words/useReading';
import type { WarmState } from '../coach/words/useWords';
import type { Help } from '../coach/words/recall';
import { useRecall } from '../coach/words/useRecall';
import { pastOf } from '../coach/history';
import { fromMemory, LIGHT_MB, LISTENING, PRECISE_MB, type Prefs, veiled } from '../services/prefs';
import { keepVoice } from '../services/voice';
import type { CoachTake } from '../types/tajweed';
import { Correction, inOrder, Opened, WordInfo } from './Correction';
import { DrillView } from './DrillView';
import { DuoPanel } from './DuoPanel';
import { Glass } from './Glass';
import { Hearing } from './Hearing';
import { HoldCount } from './HoldCount';
import { Helpers, opening, RecallNote } from './Memory';
import { Arabic, MushafPage, SurahTitle, useSpread, wordId, Written } from './MushafPage';
import { Sheikh } from './Recorder';
import { colorIn, EarStatus, momentIn, nameIn, Redone, spelled, titleOf, useSpokenWord } from './ResultBoard';
import { SensePanel } from './Sense';
import { Settings } from './Settings';
import { SurahPicker } from './SurahPicker';
import { VerseLens } from './VerseLens';
import { VoicePanel } from './VoicePanel';
import { Burst, Count, VoiceGlow } from '../design/alive';
import { SealButton, ToolButton } from '../design/components';
import { Act, HELD, Hold, Pop, useHold } from '../design/hold';
import { Gather, write } from '../design/lively';
import { HideMenu, LookMenu, MicMenu, ReplayMenu, SenseMenu, VoiceMenu } from './Menus';
import { GoTo } from './GoTo';
import { OPENING } from './Cover';

const MISSED = { color: 'var(--bad)', '--ink-line': 'var(--bad)', background: 'color-mix(in srgb, var(--bad) 14%, transparent)' } as React.CSSProperties;

/** Sur la page corrigée : le mot est repris à l'encre rouge et souligné à la plume ; redit et réussi, il passe au vert. */
const markStyle = (color: string, open: boolean) => ({ color, '--ink-line': color, background: open ? `color-mix(in srgb, ${color} 18%, transparent)` : undefined }) as React.CSSProperties;
/** De mémoire, une erreur se dit en or plutôt qu'en rouge. */
const GENTLE = { color: 'var(--gold)', '--ink-line': 'var(--gold)' } as React.CSSProperties;
const NONE: WordCheck[] = [], NO_HOLDS: Held[] = [];
const HESITATE = 1500; // millisecondes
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
    <div key={`${c.word}${c.kind}`} className="zy-arrive zy-paper bk-heard rounded-md bg-[var(--zy-glass)] text-ink px-3 flex items-center gap-3 overflow-hidden max-w-[640px] mx-auto">
      <p className="ar text-2xl !leading-[1.7] shrink-0 px-1" dir="rtl" lang="ar" ><Written s={place?.surah ?? surah} n={words[c.word].n} from={words[c.word].i} palette="bad"><Arabic word={words[c.word].word} /></Written></p>
      <p className="line-clamp-3"><b>{rule ? RULES[rule].n : doubtName(c)}</b> <span className="text-muted">{faults.length > 1 ? `(${faults.length} erreurs)` : ''}</span> {remark(c).heard}</p>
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
  onHome: () => void; /** Ce que propose l'appui long sur le sommaire. */ contents: React.ReactNode; onBackup: () => void; onShut: () => void; /** Versets à revoir aujourd'hui. */ due: number; onBusy: (busy: boolean) => void;
  /** Vrai quand on arrive par « Réciter » : la prise commence aussitôt. */
  begin: React.RefObject<boolean>;
}> = ({ prefs, setPrefs, takes, save, onHome, contents, onBackup, onShut, due, onBusy, begin }) => {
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
  const [opened, setOpened] = useState<Opened | null>(null), [touched, setTouched] = useState(false), [board, setBoard] = useState(false), [duo, setDuo] = useState(false);
  /** Un exercice ouvert depuis un panneau s'y pose à son tour : la page, les corrections et le panneau d'avant restent. */
  const [drill, setDrill] = useState<Drill | null>(null), openDrill = (id: string) => { take.audio.current?.pause(); setDrill(DRILLS.find(d => d.id === id) ?? null); };
  /** Le sens de la page, mot à mot ; il s'ouvre par-dessus le mot touché, et y ramène. */
  const [sense, setSense] = useState<{ s: number; n: number } | null>(null);
  const shut = () => { take.audio.current?.pause(); setSense(null); setOpened(null); setPicked(null); setBoard(false); setDuo(false); setDrill(null); };
  const [redone, setRedone] = useState<Redone>(new Map()), [told, setTold] = useState(false); // told : le message sur l'écoute a été fermé
  /** La page regardée après la prise : la tourner n'efface pas les corrections. */
  const [looked, setLooked] = useState<number | null>(null);
  useEffect(() => { setOpened(null); setTouched(false); setBoard(false); setDuo(false); setRedone(new Map()); setTold(false); setLooked(null); setDrill(null); }, [result, key]);
  useEffect(() => { if (busy) setSense(null); }, [busy]);
  useEffect(() => { setOpened(null); }, [prefs.misread, prefs.tajwid]);
  const onRedone = (c: WordCheck, v: 'ok' | 'miss' | 'unclear') => setRedone(m => new Map(m).set(c, v));
  
  const verses = useMemo(() => all.filter(v => v[0] >= from && v[0] <= to).map(v => ({ n: v[0], words: toWords(v) })), [all, from, to]);
  const rules = useMemo(() => {
    const m = new Map<string, Set<number>>();
    verses.forEach(v => v.words.forEach(w => w.rules.forEach(r => m.set(r, (m.get(r) ?? new Set()).add(v.n)))));
    return PRIORITY.filter(r => m.has(r) && RULES[r].fam !== 'mut').map(r => ({ id: r, verses: [...m.get(r)!] }));
  }, [verses]);
  const direct = prefs.words && prefs.live, counter = useRef<HoldEar>(null);
  const recall = fromMemory(prefs);
  const ear = useReading({
    take, surahNumber: surah, verses, auto: prefs.words, direct, precise: prefs.precise, misread: prefs.misread, tajwid: prefs.tajwid, recall, onPlace,
    onHeard: (w, [a, b]) => {
      const t = latest.current;
      if (!t) return;
      const redone = stops().map(({ word, fault: c, tries, found }) => ({ at: `${ear.words[word].n}.${ear.words[word].i}`, kind: c.kind, letter: c.letter, got: c.got, sure: true, tries, found }));
      update({ ...t, passage: `${surah}:${a}-${b}`, words: redone.length ? { ...w, redone } : w });
    },
  });

  const memory = useRecall({ on: recall, strict: prefs.strict, sound: prefs.chime, after: prefs.after, take, ear, place: key }), { hold } = memory;
  /** Les arrêts de cette prise ; aucun si elle n'a pas été récitée de mémoire. */
  const stops = () => (recall ? memory.stops().filter(x => ear.words[x.word]) : []);

  // Sa voix est gardée sur chaque mot manqué, et sur un mot déjà manqué qu'il réussit : il pourra s'entendre progresser.
  useEffect(() => {
    const t = latest.current, sound = take.samples.current;
    if (!ear.known || !t?.words || !sound) return;
    const before = [...takes.filter(x => x.t !== t.t), t];
    void keepVoice(sound, t.t, [...new Set([...ear.heardWords, ...ear.faults.map(f => f.word), ...stops().map(x => x.word)])].flatMap(i => {
      const w = ear.words[i], at = `${w.n}.${w.i}`, c = ear.faults.find(f => f.word === i) ?? ear.doubts.find(d => d.word === i), s = ear.spanOf(i), stop = stops().find(x => x.word === i)?.fault;
      // L'erreur qui l'a arrêté, et non la reprise réussie ensuite : c'est elle que l'historique raconte.
      if (stop) return [{ word: `${surah}:${at}`, span: [stop.t - 0.3, stop.t + 1.5] as [number, number] }];
      if (!c && (!s || pastOf(before, surah, at).past[0]?.t !== t.t)) return [];
      return [{ word: `${surah}:${at}`, span: c ? momentIn(ear, c) : [s!.a, s!.b] as [number, number] }];
    }));
  }, [ear.known, ear.checks]);

  // Le compteur entend le même son que l'écoute, et avant elle : elle emporte le morceau.
  const listen = take.listener.current;
  const counting = prefs.count && !recall; // de mémoire, seule la lecture compte, et une durée à tenir trahirait le mot
  if (counting) take.listener.current = () => {
    const tell = listen?.(), e = counter.current = new HoldEar(ALL_HOLDS);
    return x => { e.push(x); tell?.(x); };
  };

  useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy]);
  // Après les autres effets : l'écoute en direct doit déjà être branchée sur la prise.
  useEffect(() => { if (begin.current) { begin.current = false; void take.start(); } }, []);

  // Pendant la récitation : les mots manqués, en couleur, et le mot en cours.
  const heard = ear.live?.step === 'live' ? ear.live.reading : null;
  const missed = new Map<string, WordCheck>((heard?.faults ?? []).map(c => { const w = ear.words[c.word]; return [wordId(surah, w.n, w.i), c] as const; }));
  const at = hold?.word ?? ear.at, now = ear.words[at], nowId = now ? wordId(surah, now.n, now.i) : null;

  // Le verset récité s'agrandit dès qu'il est reconnu, et reprend sa place à la fin ; une hésitation de l'écoute ne le referme pas.
  const [aim, setAim] = useState<{ n: number; i: number } | null>(null);
  useEffect(() => {
    if (recording && now) { setAim({ n: now.n, i: now.i }); return; }
    if (!recording) { setAim(null); return; }
    const t = setTimeout(() => setAim(null), HESITATE);
    return () => clearTimeout(t);
  }, [recording, now?.n, now?.i, key]);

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
  const byHand = useRef(false);
  const turn = (step: number) => { byHand.current = true; setPicked(null); setBoard(false); setDuo(false); setDrill(null); if (!result) return goPage(wanted.current + step); setOpened(null); return lookAt(page + step); };
  const away = !!result && (page < home || page > pageOf(surah, to));
  /** Une nouvelle prise, sur la page que l'on regarde. Le micro s'ouvre dans le geste même : Safari l'exige. */
  const start = () => { if (away) flushSync(() => choosePage(page)); void latestTake.current.start(); };
  const [zoomed, setZoomed] = useState(false);
  const leaf = useSpread() ? 2 : 1, latestTurn = useRef(turn);
  latestTurn.current = turn;
  const covered = settings || !!picked || !!opened || board || !!sense;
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
  const ids = useMemo(() => ear.words.map(w => wordId(surah, w.n, w.i)), [ear.words, surah]);
  // Les mots suivis pendant la prise : leur lumière rejoint le sceau quand l'app réécoute.
  const followed = useRef<[number, number] | null>(null);
  if (recording && ear.at >= 0) followed.current = followed.current ? [Math.min(followed.current[0], ear.at), Math.max(followed.current[1], ear.at)] : [ear.at, ear.at];
  useEffect(() => { if (recording) followed.current = null; }, [recording, key]);
  const rankOf = useMemo(() => new Map(ids.map((id, i) => [id, i])), [ids]);
  const lengths = useMemo(() => new Map(verses.map(v => [v.n, v.words.length])), [verses]);
  const look = (w: PageWord) => {
    const id = wordId(w.s, w.n, w.i), i = rankOf.get(id) ?? -1, wrong = missed.get(id), mark = marks.get(id);
    const again = result && !mark ? memory.redone.get(i) : undefined;
    if (result) return {
      out: !inPassage(w), ink: !!mark || !!again, lit: spokenId === id || (sheikhAt === w.n && w.s === surah),
      label: mark ? `${spelled(w.word)}, à revoir : ${nameIn(ear, mark)}` : again ? `${spelled(w.word)}, ${memory.left.has(i) ? 'à revoir' : 'repris'}` : undefined,
      // Les corrections se posent une à une, dans l'ordre de la lecture.
      style: mark ? { ...markStyle(redone.get(mark) === 'ok' ? 'var(--good)' : colorIn(ear, mark), openId === id), animationDelay: `${Math.min(rank.get(id)! * 90, 1100)}ms` }
        : again ? markStyle('var(--gold)', openId === id) : openId === id ? TOUCHED : undefined,
    };
    const held = hold?.word === i ? hold.tries : undefined, hid = prefs.hide && i >= 0 && !memory.done(i) && openId !== id && memory.helpOn(i) < 3 && veiled(prefs.veil, prefs.odd, w.i, lengths.get(w.n) ?? 1), help = (memory.helpOn(i) || (hid && prefs.veil === 'lettre' ? 1 : 0)) as Help;
    return {
      dim: !!focus && !(inPassage(w) && w.word.rules.includes(focus)),
      out: !inPassage(w), // seul le numéro du verset le dit : toute la page reste lisible
      hid, veil: prefs.veil, hint: hid && help ? opening(w.word, help) : undefined, held, found: memory.cheer?.kind === 'found' && memory.cheer.word === i,
      ink: !!wrong && held === undefined, now: recording && nowId === id, said: recording && !!now && w.s === surah && w.n === now.n && w.i < now.i,
      lit: !recording && sheikhAt === w.n && w.s === surah,
      style: held !== undefined ? undefined : wrong ? (recall ? GENTLE : MISSED) : openId === id ? TOUCHED : undefined,
    };
  };
  const onWord = (w: PageWord) => {
    if (busy) return;
    setSense(null);
    setBoard(false); setDuo(false); setDrill(null);
    const i = result && ear.known && w.s === surah ? ear.words.findIndex(x => x.n === w.n && x.i === w.i) : -1;
    if (i < 0 || !ear.recited(ear.words[i])) { setOpened(null); setPicked(w); return; }
    take.audio.current?.pause();
    setPicked(null); setTouched(true); setOpened({ word: i, c: remarks.find(c => c.word === i && redone.get(c) !== 'ok') ?? remarks.find(c => c.word === i) });
  };
  const openWord = (o: Opened | null) => {
    setOpened(o);
    if (o) { const p = pageOf(surah, ear.words[o.word].n); if (p !== page) void lookAt(p); }
  };
  // Pendant qu'il réécoute sa voix, le mot entendu reste visible au-dessus du panneau, même entre deux mots.
  const lastSpoken = useRef<string | null>(null);
  if (!board || !take.isPlaying) lastSpoken.current = null; else if (spokenId) lastSpoken.current = spokenId;
  const inView = openId ?? lastSpoken.current, over = !!openId || board || !!sense;
  // Le panneau couvre le bas de la page : elle glisse juste assez pour que le mot expliqué reste visible.
  const stage = useRef<HTMLElement>(null), [glass, setGlass] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    if (!glass || !inView) { el.style.transform = ''; return; }
    const clear = () => {
      const w = el.querySelector(`[data-page] [data-id="${inView}"]`)?.getBoundingClientRect(), top = el.getBoundingClientRect().top;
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
  }, [inView, page, zoomed, glass]);
  const follow = openId ?? spokenId ?? nowId ?? (!recording && sheikhAt ? wordId(surah, sheikhAt, 0) : null);
  const firstUse = !takes.some(t => t.words), size = prefs.precise ? PRECISE_MB : LIGHT_MB, warmNote = useWarmNote(ear.warm, size);
  const onAll = () => setSettings(true);
  const header = (
    <header className={`zy-band `}>
      <div>
        <Hold title="Ouvrir" menu={contents} off={busy}><button className="btn btn-ghost btn-icon shrink-0 zy-phone" aria-label={due ? `Sommaire, ${due} à revoir aujourd'hui` : 'Sommaire'} disabled={busy} onClick={onHome}><TableOfContents className="w-[22px] h-[22px]" strokeWidth={1.7} />{due > 0 && <i className="bk-wait" aria-hidden="true">{due}</i>}</button></Hold>
        <h1><SurahPicker value={away ? mainPart(page).s : surah} disabled={busy} onPick={n => setPrefs(toPageEnd(n, 1))} menu={<GoTo takes={takes} surah={surah} page={home} goPage={goPage} open={async (s, n) => { await loadPage(pageOf(s, n)); setPrefs(toPageEnd(s, n)); }} />} place={(!result && warmNote) || (marks.size && !touched && !away && 'Touchez un mot coloré') || `Page ${page} · Juz ${juzOf(page)} · Hizb ${hizbOf(page)}`} /></h1>
        <Hold title="Affichage" off={busy} menu={<LookMenu><Act icon={BookX} name="Refermer le livre" onClick={onShut} /><Act icon={Gear} name="Tous les réglages" onClick={onAll} /></LookMenu>}><button className="btn btn-secondary btn-icon shrink-0" aria-label="Réglages" disabled={busy} onClick={onAll}><Gear className="w-[21px] h-[21px]" strokeWidth={1.7} /></button></Hold>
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
  // La page s'écrit quand le livre s'ouvre, et quand on va à une autre page sans la tourner.
  useEffect(() => {
    const now = () => write(document.querySelector('.zy-read [data-page]'));
    window.addEventListener(OPENING, now);
    return () => window.removeEventListener(OPENING, now);
  }, []);
  useLayoutEffect(() => {
    const hand = byHand.current;
    byHand.current = false;
    if (!hand && !recording && !sheikhAt) document.querySelectorAll('.zy-read [data-page]').forEach(write);
  }, [page]);
  // L'appui long a été trouvé : l'astuce s'en va.
  useEffect(() => { if (!prefs.tip) return; const found = () => setPrefs({ tip: false }); window.addEventListener(HELD, found); return () => window.removeEventListener(HELD, found); }, [prefs.tip]);
  /** Lance l'écoute du cheikh à partir d'un verset. */
  const hear = useRef<((from: number, to: number) => void) | null>(null), wordHold = useHold(on => on.closest<HTMLElement>('[data-page] [data-id]'), busy);
  const range = async (p: { from?: number; to?: number }) => { const f = p.from ?? from; try { await loadPage(pageOf(surah, f)); } catch { return; } setPrefs({ from: f, to: Math.max(f, Math.min(p.to ?? to, furthest(surah, f))) }); };
  const good = remarks.filter(c => redone.get(c) === 'ok').length, checking = !!result && (ear.state.step === 'load' || ear.state.step === 'listen');
  const status = !!result && !told && (ear.state.step === 'idle' || ear.state.step === 'error' || ear.unrecognised || ear.twin);
  // Le verset agrandi laisse son haut libre : sur téléphone le compteur s'y pose, sans prendre de place à la page. Sinon sa ligne reste gardée.
  const floating = leaf === 1 && prefs.lens && direct;
  const count = counting && <HoldCount paper={floating} ear={counter} on={recording} beat={prefs.beat} held={heard?.held ?? NONE} nameOf={c => { const r = ear.ruleOf(c); return r ? RULES[r].n : doubtName(c); }}
    at={ear.at} holds={w => ear.words[w]?.word.holds ?? NO_HOLDS} idOf={w => wordId(surah, ear.words[w].n, ear.words[w].i)} ruleName={r => RULES[r].n} />;
  /** Un verset de la page, d'après le mot sur lequel on reste appuyé. */
  const held = wordHold.at && (() => { const [s, v] = wordHold.at.dataset.id!.split(':'); return { s: +s, n: Math.floor(+v) }; })();
  const listenTo = (one: boolean) => { const p = toPageEnd(held!.s, held!.n); flushSync(() => { if (p.surah !== surah || result) { reset(); setPrefs(p); } }); hear.current?.(held!.n, one ? held!.n : p.to); };
  const reciteFrom = (one: boolean) => { flushSync(() => setPrefs(one ? { surah: held!.s, from: held!.n, to: held!.n } : toPageEnd(held!.s, held!.n))); void latestTake.current.start(); };
  return (
    <div className={`zy-read zy-desk ${zoomed || over ? 'zy-under' : ''}`}>
      {recording ? <header className="zy-band"><div><div className="zy-live">{recall && <RecallNote memory={memory} ear={ear} surah={surah} hide={prefs.hide} /> || <LiveNote ear={direct ? ear : null} surah={surah} />}</div></div></header> : header}
      {!floating && count}
      <main ref={stage} {...wordHold.on} className="zy-stage" data-guide={prefs.guide} onClick={e => { if (over && !(e.target as Element).closest('[data-id], button')) shut(); }}>
        <MushafPage page={page} room={openId ? 0.35 : undefined} plain={!prefs.colors || !!marks.size || (!!result && memory.redone.size > 0)} setZoomed={setZoomed} onWord={onWord} look={look} follow={follow} onTurn={busy ? null : turn} />
        <VerseLens surah={surah} verses={verses} aim={prefs.lens && recording ? aim : null} plain={!prefs.colors} look={look} />
        {floating && count}
        {!recording && <>
          <button className="zy-turn zy-turn-next" aria-label="Page suivante" disabled={busy || page > PAGE_COUNT - leaf} onClick={() => void turn(leaf)}><ChevronLeft className="w-6 h-6" /></button>
          <button className="zy-turn zy-turn-prev" aria-label="Page précédente" disabled={busy || page <= leaf} onClick={() => void turn(-leaf)}><ChevronRight className="w-6 h-6" /></button>
        </>}
      </main>
      {(take.state === 'analysing' || checking) && <Gather words={followed.current ? ids.slice(followed.current[0], followed.current[1] + 1) : ids} />}
      {recording && <VoiceGlow level={take.level} />}
      <section aria-label={recording ? 'Enregistrement' : 'Commandes'} inert={over} className="zy-dock">
        {notice && !hushed && <p role="alert" className="zy-notice"><span>{notice}</span><button aria-label="Fermer le message" onClick={() => setHushed(true)}><X className="w-5 h-5" /></button></p>}
        {focus && !recording && !result && (!notice || hushed) && (
          <button className="btn !bg-[var(--zy-inset)] border border-line shadow-[var(--zy-float)] absolute -top-11 left-1/2 -translate-x-1/2 z-10" style={{ color: FAMILY_COLOR[RULES[focus].fam] }} onClick={() => setFocus(null)} aria-label={`Ne plus suivre : ${RULES[focus].n}`}>
            {RULES[focus].n}<X className="w-4 h-4" />
          </button>
        )}
        {recording && recall && <Helpers memory={memory} hide={prefs.hide} />}
        <div>
          <div key={recording ? 'prise' : result ? 'résultat' : 'repos'} className="zy-change contents">
          {recording ? (
            <>
              <Hearing take={take} spoken={heard?.spoken ?? []} note={heard || !direct ? 'Je vous écoute' : "L'écoute se prépare"}
                color={i => { const c = heard?.faults.find(f => f.word === i), rule = c && ear.ruleOf(c); return c && (recall ? 'var(--gold)' : rule ? FAMILY_COLOR[RULES[rule].fam] : 'var(--bad)'); }} />
            </>
          ) : result ? (
            <>
              <div className="zy-tools">
                <Hold title="Me réécouter" menu={<ReplayMenu />}><ToolButton icon={take.isPlaying ? Pause : Play} text={take.isPlaying ? 'Pause' : 'Réécouter'} label={take.isPlaying ? 'Mettre en pause' : 'Réécouter ma récitation'} on={take.isPlaying} onClick={() => take.play(undefined, prefs.replay)} /></Hold>
                <Hold title="Ma voix" menu={<VoiceMenu onDuo={ear.said.length ? () => { setPicked(null); setOpened(null); take.audio.current?.pause(); setBoard(true); setDuo(true); } : undefined} />}><ToolButton icon={AudioLines} text="Ma voix" label="Voir le graphique et les mesures de ma voix" onClick={() => { setPicked(null); setDuo(false); setBoard(true); }} /></Hold>
                <ToolButton icon={X} text="Effacer" label="Effacer les corrections de la page" onClick={reset} />
              </div>
              <p className="zy-cue" aria-live="polite">{checking ? "J'écoute…" : ear.known && ear.faults.length ? <><Count value={ear.faults.length} /> erreur{ear.faults.length > 1 ? 's' : ''}</> : ear.known && memory.left.size ? `${memory.left.size} mot${memory.left.size > 1 ? 's' : ''} à revoir` : ear.known && memory.redone.size ? 'Bien repris' : titleOf(ear)}<small>{checking ? titleOf(ear).replace(/\D+/, '') : good ? `${good} réussie${good > 1 ? 's' : ''}` : memory.redone.size > memory.left.size ? `${memory.redone.size - memory.left.size} mot${memory.redone.size - memory.left.size > 1 ? 's' : ''} repris` : ear.doubts.length ? `${ear.doubts.length} à vérifier` : ''}</small></p>
            </>
          ) : (
            <>
              <div className="zy-tools">
                <Sheikh s={surah} from={from} to={to} stopWhen={busy} icon onVerse={setSheikhAt} play={hear} onAll={onAll} />
                <Hold title="Le sens" menu={<SenseMenu onAll={onAll} />} off={busy}><ToolButton icon={Languages} text="Sens" label="Comprendre la page mot à mot" disabled={busy} onClick={() => { setPicked(null); setSense({ s: surah, n: from }); }} /></Hold>
                <Hold title="Ce que je cache" menu={<HideMenu live on={prefs.hide} set={hide => setPrefs(hide ? { hide, ...LISTENING } : { hide })} onAll={onAll} />} off={busy}><ToolButton icon={prefs.hide ? EyeOff : Eye} text={prefs.hide ? 'Caché' : 'Cacher'} label={prefs.hide ? 'Montrer le texte' : 'Cacher le texte pour réciter de mémoire'} on={prefs.hide} disabled={busy} onClick={() => setPrefs(prefs.hide ? { hide: false } : { hide: true, ...LISTENING })} /></Hold>
              </div>
              <p className="zy-cue">{take.state === 'analysing' ? 'Analyse…' : <>Réciter<small>{direct && firstUse && ear.warm === null ? `${size} Mo à charger` : prefs.hide ? 'de mémoire' : from === to ? `verset ${from}` : `versets ${from} à ${to}`}</small></>}</p>
            </>
          )}
          </div>
          {!!result && ear.known && !checking && !remarks.length && !memory.left.size && (ear.want.misread || ear.want.tajwid) && <span className="zy-perfect"><Burst /></span>}
          <Hold title={recording ? 'Cette prise' : 'Ma récitation'} off={take.state === 'analysing'} menu={recording ? <><Act icon={RotateCcw} name="Reprendre du début" text="La prise en cours est oubliée" onClick={start} /><Act icon={Trash2} name="Arrêter sans garder" onClick={reset} /></>
            : <MicMenu live onAll={onAll} range={result ? undefined : { from, to, first: 1, last: Math.max(to, furthest(surah, from)), set: range }} />}><SealButton state={recording ? 'on' : take.state === 'analysing' ? 'wait' : 'idle'} label={recording ? 'Terminer' : result ? 'Réciter à nouveau' : 'Réciter'} level={take.level} onClick={recording ? take.stop : start} /></Hold>
        </div>
      </section>
      {status && !over && (
        <Glass label="À propos de cette écoute" onClose={() => setTold(true)}>
          <div className="zy-glass-note">
            <div>{ear.twin ? <p>Ces mots existent à plusieurs endroits du Coran. Pour un autre endroit, ouvrez sa page avant de réciter.</p>
              : <EarStatus ear={ear} auto={prefs.words} onEnable={() => setPrefs({ words: true })} />}</div>
            <button className="zy-iconbtn zy-press" aria-label="Fermer" onClick={() => setTold(true)}><X className="w-5 h-5" /></button>
          </div>
        </Glass>
      )}
      {prefs.tip && !recording && !result && !over && !notice && !focus && <p className="bk-tip"><span><b>Restez appuyé</b> sur un bouton ou sur un mot : ses réglages s'ouvrent.</span><button aria-label="Fermer l'astuce" onClick={() => setPrefs({ tip: false })}><X className="w-5 h-5" /></button></p>}
      {wordHold.at && held && <Pop anchor={wordHold.at} title={`Verset ${held.n}`} text={info(held.s).tr} onClose={wordHold.close}>
        {!result && <><Act icon={Listen} name="Écouter ce verset" onClick={() => listenTo(true)} /><Act icon={Play} name="Écouter à partir d'ici" onClick={() => listenTo(false)} /></>}
        <Act icon={Mic} name="Réciter à partir d'ici" onClick={() => reciteFrom(false)} /><Act icon={Target} name="Réciter ce verset seul" onClick={() => reciteFrom(true)} />
        <Act icon={Languages} name="Comprendre ce verset" onClick={() => { setPicked(null); setOpened(null); setBoard(false); setSense(held); }} />
      </Pop>}
      {drill && over && <DrillView key={drill.id} drill={drill} prefs={prefs} setPrefs={setPrefs} save={save} panel={setGlass} onBack={() => setDrill(null)} onClose={shut} />}
      {sense && !drill && <SensePanel page={page} at={sense} panel={setGlass} onWord={onWord} onBack={picked || opened ? () => setSense(null) : undefined} onClose={shut} />}
      {picked && !drill && !sense && <WordInfo word={picked} onSense={() => setSense({ s: picked.s, n: picked.n })} takes={takes} beginner={prefs.beginner} prefs={prefs} setPrefs={setPrefs} panel={setGlass} openDrill={openDrill} onClose={() => setPicked(null)}
        onRecite={alone => { setPrefs(alone ? { surah: picked.s, from: picked.n, to: picked.n } : toPageEnd(picked.s, picked.n)); setPicked(null); }} />}
      {opened && !drill && !sense && ear.known && ear.words[opened.word] && (
        <Correction onSense={() => setSense({ s: surah, n: ear.words[opened.word].n })} ear={ear} take={take} takes={takes} now={current?.t} surahNumber={surah} opened={opened} beginner={prefs.beginner} prefs={prefs} setPrefs={setPrefs} redone={redone} panel={setGlass} onOpen={openWord} onRedone={onRedone} openDrill={openDrill} save={save} />
      )}
      {board && duo && !sense && !drill && result && <DuoPanel take={take} ear={ear} surahNumber={surah} panel={setGlass} onBack={() => setDuo(false)} onClose={shut} save={save} />}
      {board && !duo && !sense && !drill && result && current && (
        <VoicePanel take={take} result={result} ear={ear} surahNumber={surah} current={current} takes={takes} rules={rules} panel={setGlass} openDrill={openDrill} onDuo={() => { take.audio.current?.pause(); setDuo(true); }}
          onClose={shut} onPin={c => { take.audio.current?.pause(); setBoard(false); setTouched(true); openWord({ word: c.word, c }); }}
          onSelf={(r, ok) => update({ ...current, self: { ...current.self, [r]: ok } })} />
      )}
      {dialogs}
    </div>
  );
};
