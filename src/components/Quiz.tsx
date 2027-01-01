import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, Pause, Play, RotateCcw, SkipForward, Trash2, X } from 'lucide-react';
import { Answer, addWon, answersOf, Card, Cloak, deckOf, Game, lastMissed, loadWon, Weak, weakOf } from '../coach/quiz';
import { useSense } from '../coach/sense';
import { arabicNumber, BASMALA, info, toWords, verses as textOf } from '../coach/text';
import { useTake } from '../coach/useTake';
import type { Help } from '../coach/words/recall';
import { isMisread, remark } from '../coach/words/remarks';
import { useReading } from '../coach/words/useReading';
import { useRecall } from '../coach/words/useRecall';
import { Burst, Count, VoiceGlow } from '../design/alive';
import { Chapter, Entry, Figure, Fleuron, IconButton, SealButton, ToolButton, Toc } from '../design/components';
import { Act, Hold } from '../design/hold';
import { ink } from '../design/lively';
import { Motion, project, still, Trail } from '../design/motion';
import { type Prefs, usePrefs, type Veil, veiled } from '../services/prefs';
import { keepVoice } from '../services/voice';
import type { CoachTake } from '../types/tajweed';
import { Hearing } from './Hearing';
import { Helpers, opening, RecallNote } from './Memory';
import { HideMenu, MicMenu, ReplayMenu, VEILS } from './Menus';
import { Arabic, Look, SurahTitle, wordId, Written } from './MushafPage';
import { Sheikh } from './Recorder';
import { momentIn, spelled } from './ResultBoard';
import { Gloss } from './Sense';
import { WithText } from './SurahPicker';
import { Verse } from './VerseLens';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const WHOLE = 0.6, SLOP = 9; // part du passage à entendre ; pixels
export const GAMES: { id: Game; title: string; text: string }[] = [
  { id: 'faible', title: 'Mes points faibles', text: 'Cinq cartes, là où vous hésitez' },
  { id: 'memoire', title: 'Les yeux fermés', text: 'Cinq passages, texte caché' },
  { id: 'chaine', title: 'Sans une faute', text: 'Jusqu’où irez-vous d’affilée ?' },
  { id: 'question', title: 'Questions', text: 'Huit cartes sans micro : mots, sens, suite' },
];
const ASK = { trou: 'Quel mot manque ici ?', sens: 'Que veut dire ce mot ?', suite: 'Quel verset vient ensuite ?' } as const;
const CLOAK: Record<Cloak, string> = { lire: 'À livre ouvert', alterne: 'Un mot sur deux', fin: 'Finissez les versets', lettre: 'Premières lettres', tout: 'De mémoire' };
type Mark = 'won' | 'lost' | 'skip';

/* ---------- La page du livre ---------- */

/** Les jeux, et ce qu'on y a gagné. */
export const Games: React.FC<{ takes: CoachTake[]; onPlay: (g: Game) => void }> = ({ takes, onPlay }) => {
  const won = useMemo(loadWon, [takes]);
  return (
    <>
      <Chapter title="Mes défis">{takes.some(t => t.words) ? 'Des cartes tirées de vos récitations' : 'Récitez, et les cartes viseront vos difficultés'}</Chapter>
      <ul className="bk-games">{GAMES.map(g => <li key={g.id}><button className="zy-press" data-game={g.id} onClick={() => onPlay(g.id)}><GameArt id={g.id} /><span><b>{g.title}</b><small>{g.text}</small></span></button></li>)}</ul>
      {won.seals > 0 && <><h2>Mes sceaux</h2><div className="bk-figures"><Figure value={<Count value={won.seals} />} legend={won.seals > 1 ? 'cartes réussies' : 'carte réussie'} />{won.best > 0 && <Figure value={<Count value={won.best} />} legend={won.best > 1 ? 'versets sans une faute' : 'verset sans une faute'} />}</div></>}
      <Fleuron />
    </>
  );
};
/** Une petite carte dessinée par jeu. */
const GameArt: React.FC<{ id: Game }> = ({ id }) => (
  <svg viewBox="0 0 44 56" aria-hidden="true">
    <rect x="2" y="2" width="40" height="52" rx="2" className="a" /><rect x="5.500" y="5.500" width="33" height="9" className="b" />
    {id === 'faible' && <path d="M10 23h24M10 31h11m7 0h6M10 39h24M10 47h16" className="c" />}{id === 'faible' && <path d="M22 31h5" className="d" />}
    {id === 'memoire' && <path d="M10 23h24M10 31h24M10 39h24M10 47h16" className="c" strokeDasharray="1 4" />}
    {id === 'chaine' && <><circle cx="14" cy="25" r="4" className="d" /><circle cx="22" cy="34" r="4" className="d" /><circle cx="30" cy="43" r="4" className="d" /><path d="M17 28l2 3M25 37l2 3" className="c" /></>}
    {id === 'question' && <><path d="M17 27a5 5 0 1 1 7.500 4.300c-2 1.200-2.500 2-2.500 4" className="d" /><path d="M22 42v.5" className="d" /></>}
  </svg>
);

/** Les mots qui résistent, sourate par sourate. */
export const WeakPoints: React.FC<{ takes: CoachTake[]; onPlay: (g: Game) => void; onOpen: (s: number, n: number) => void }> = ({ takes, onPlay, onOpen }) => {
  const weak = useMemo(() => weakOf(takes).slice(0, 12), [takes]), most = Math.max(1, ...weak.map(w => w.missed));
  return (
    <>
      <Chapter title="Mes mots difficiles">{weak.length ? 'Ceux où votre lecture hésite' : 'Rien ne vous résiste pour l’instant'}</Chapter>
      {!weak.length ? <p className="mt-4">Quand vous récitez, les mots manqués viennent s’écrire ici. Ils s’effacent après trois réussites de suite.</p>
        : <WithText surahs={[...new Set(weak.map(w => w.s))]} label="vos mots difficiles">
          <ul className="bk-weak">{weak.map(w => <WeakRow key={wordId(w.s, w.n, w.i)} w={w} most={most} onOpen={() => onOpen(w.s, w.n)} />)}</ul>
          <button className="btn btn-primary w-full !h-[52px] mt-4" onClick={() => onPlay('faible')}>M’entraîner sur ces mots</button>
        </WithText>}
      <Fleuron />
    </>
  );
};
const WeakRow: React.FC<{ w: Weak; most: number; onOpen: () => void }> = ({ w, most, onOpen }) => {
  const word = toWords(textOf(w.s)[w.n - 1])[w.i];
  if (!word) return null;
  return (
    <li><button onClick={onOpen}>
      <span><b>{info(w.s).tr}</b>, verset {w.n}<small>manqué {plural(w.missed, 'fois', 'fois')} sur {w.heard}{w.ok ? `, réussi ${w.ok > 1 ? `${w.ok} fois` : 'une fois'} depuis` : ''}</small><i aria-hidden="true" style={{ '--part': w.missed / most } as React.CSSProperties} /></span>
      <span className="ar" lang="ar" dir="rtl"><Written s={w.s} n={w.n} from={w.i}><Arabic word={word} /></Written></span>
    </button></li>
  );
};

/* ---------- Le jeu ---------- */

type Props = { game: Game; takes: CoachTake[]; prefs: Prefs; save: (t: CoachTake) => void; onDone: () => void; onBusy: (b: boolean) => void };
export const Quiz: React.FC<Props> = p => {
  const [round, setRound] = useState(0), latest = useRef(p.takes);
  latest.current = p.takes;
  const deck = useMemo(() => deckOf(p.game, latest.current), [p.game, round]);
  return <WithText surahs={[...new Set(deck.map(c => c.s))]} label="vos cartes"><Table key={round} {...p} deck={deck} again={() => setRound(round + 1)} /></WithText>;
};

const Table: React.FC<Props & { deck: Card[]; again: () => void }> = ({ game, deck, takes, prefs, save, onDone, onBusy, again }) => {
  const [at, setAt] = useState(0), [marks, setMarks] = useState<Map<number, Mark>>(new Map()), [told, setTold] = useState<{ card: Extract<Card, { kind: 'dire' }>; before: number | null; now: number }[]>([]);
  const [over, setOver] = useState(false), ended = over || at >= deck.length, card = deck[Math.min(at, deck.length - 1)], say = card.kind === 'dire';
  const surah = card.s, verses = useMemo(() => textOf(surah).slice(card.from - 1, card.to).map(v => ({ n: v[0], words: toWords(v) })), [card]);
  const past = useRef(takes), before = useMemo(() => lastMissed(past.current, card.s, card.from, card.to), [card]);
  past.current = takes;

  // Ce que la carte cache, tant qu'on n'a rien choisi soi-même.
  const [own, setOwn] = useState(false), [hide, setHide] = useState(say && card.cloak !== 'lire'), veil: Veil = own || !say || card.cloak === 'lire' ? prefs.veil : card.cloak;
  useEffect(() => { setHide(say && (own || card.cloak !== 'lire')); }, [card]);
  const mask = (on: boolean) => { setOwn(true); setHide(on); };

  const latest = useRef<CoachTake | null>(null);
  const take = useTake(r => { latest.current = { t: Date.now(), kind: 'passage', passage: `${surah}:${card.from}-${card.to}`, breath: Math.max(...r.phrases.map(p => p.dur)), range: r.range }; });
  const recording = take.state === 'recording', busy = recording || take.state === 'analysing';
  const ear = useReading({ take, surahNumber: surah, verses, auto: true, direct: true, precise: prefs.precise, misread: true, tajwid: prefs.tajwid, recall: true, onPlace: nowhere,
    onHeard: (words, [a, b]) => {
      const t = latest.current;
      if (!t || !say) return;
      const redone = memory.stops().filter(x => ear.words[x.word]).map(({ word, fault: c, tries, found }) => ({ at: `${ear.words[word].n}.${ear.words[word].i}`, kind: c.kind, letter: c.letter, got: c.got, sure: true, tries, found }));
      save({ ...t, passage: `${surah}:${a}-${b}`, words: redone.length ? { ...words, redone } : words });
    } });
  const memory = useRecall({ on: say, strict: prefs.strict && game !== 'chaine', sound: prefs.chime, after: prefs.after, take, ear, place: `${at}` }), { hold } = memory;
  useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy]);
  useEffect(() => { take.reset(); setPicked(null); }, [at]);

  // Le résultat d'une récitation.
  const result = take.result, missed = useMemo(() => new Set([...ear.faults.filter(isMisread).map(f => f.word), ...memory.left]), [ear.faults, memory.left]), soft = new Set(ear.faults.filter(f => !isMisread(f) && !missed.has(f.word)).map(f => f.word));
  const judged = say && !!result && ear.known, lost = judged && missed.size > 0, whole = judged && ear.heardWords.size >= ear.words.length * WHOLE, good = whole && !missed.size;
  const deaf = say && !!result && (ear.unrecognised || ear.state.step === 'error'), waiting = say && (take.state === 'analysing' || (!!result && !judged && !deaf));
  const healed = judged && before ? [...before].filter(at => { const i = ear.words.findIndex(w => `${w.n}.${w.i}` === at); return i >= 0 && !missed.has(i) && ear.heardWords.has(i); }) : [];
  const mark = (m: Mark) => setMarks(all => new Map(all).set(at, m));
  useEffect(() => {
    if (!judged || card.kind !== 'dire' || (!whole && !lost)) return;
    mark(good ? 'won' : 'lost');
    setTold(t => [...t.filter(x => x.card !== card), { card, before: before && before.size, now: missed.size }]);
    const sound = take.samples.current;
    if (sound && latest.current) void keepVoice(sound, latest.current.t, ear.faults.map(f => { const w = ear.words[f.word]; return { word: `${surah}:${w.n}.${w.i}`, span: momentIn(ear, f) }; }));
  }, [judged, ear.checks]);

  // Une question.
  const sense = useSense(card.s), [picked, setPicked] = useState<string | null>(null);
  const qa = useMemo(() => (card.kind === 'dire' ? null : card.kind === 'sens' && sense === undefined ? undefined : answersOf(card, sense) ?? (card.kind === 'sens' ? answersOf({ ...card, kind: 'trou' }, null) : null)), [card, sense === undefined]);
  const asked = card.kind === 'sens' && qa && qa.all.every(a => a.word) ? 'trou' : card.kind;
  const answer = (a: Answer) => { if (picked === null && qa) { setPicked(a.key); mark(a.key === qa.good ? 'won' : 'lost'); navigator.vibrate?.(a.key === qa.good ? [8, 40, 8] : 14); } };
  const settled = marks.has(at) && marks.get(at) !== 'skip', fall = game === 'chaine' && lost;

  /* La pile : la carte du dessus suit le doigt, puis s'envole ; celle d'en dessous monte. */
  const pile = useRef<HTMLDivElement>(null), front = useRef<HTMLDivElement>(null);
  const next = useCallback((side = 1, speed = 0) => {
    const el = front.current, box = pile.current;
    if (el && box && !still()) {
      const ghost = el.cloneNode(true) as HTMLElement, x = new DOMMatrix(getComputedStyle(el).transform).m41, w = box.clientWidth * 1.35;
      ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.classList.add('bk-thrown'); box.append(ghost);
      const go = ghost.animate([{ transform: `translateX(${x}px) rotate(${x / 26}deg)` }, { transform: `translateX(${side * w}px) rotate(${side * 17}deg)` }], { duration: Math.max(230, 460 - Math.abs(speed) / 8), easing: 'cubic-bezier(0.3, 0.3, 0.3, 1)', fill: 'both' }), gone = () => ghost.remove();
      go.finished.then(gone, gone);
    }
    if (el) el.style.transform = '';
    now.current.leave();
  }, []);
  const leave = () => { take.reset(); setPicked(null); if (!marks.has(at)) mark('skip'); if (fall) setOver(true); else setAt(at + 1); };
  const now = useRef({ busy, ended, leave });
  now.current = { busy: busy || waiting, ended, leave };
  // Une carte sans réponses possibles passe d'elle-même.
  useEffect(() => { if (!say && qa === null) next(); }, [qa]);
  useEffect(() => {
    const el = front.current;
    if (!el || ended) return;
    const spring = new Motion({ x: 0 }, ({ x }) => { el.style.transform = x ? `translateX(${x}px) rotate(${x / 26}deg)` : ''; }), trail = new Trail();
    let from: { id: number; x: number; y: number } | null = null, drag = false, swallow = false;
    const down = (e: PointerEvent) => { if (from || now.current.busy || (e.pointerType === 'mouse' && e.button)) return; from = { id: e.pointerId, x: e.clientX - spring.at.x, y: e.clientY }; drag = swallow = false; trail.clear(); };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const dx = e.clientX - from.x;
      if (!drag) {
        if (Math.hypot(dx, e.clientY - from.y) < SLOP) return;
        if (Math.abs(e.clientY - from.y) > Math.abs(dx)) { from = null; return; }
        drag = swallow = true;
      }
      trail.add(e.clientX, e.clientY); spring.set({ x: dx });
    };
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      from = null;
      if (!drag) return;
      const v = e.type === 'pointerup' ? trail.speed().x : 0, end = spring.at.x + project(v);
      if (e.type === 'pointerup' && Math.abs(end) > el.clientWidth * 0.42 && end * spring.at.x > 0) { spring.stop(); next(Math.sign(end), v); } else spring.go({ x: 0 }, { velocity: { x: v }, damping: 0.75, response: 0.36 });
    };
    const click = (e: MouseEvent) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener('pointerdown', down); el.addEventListener('click', click, true);
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return () => { spring.stop(); el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, [at, ended]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' && !now.current.busy && !now.current.ended && !document.querySelector('[role="dialog"]')) next(-1); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useLayoutEffect(() => (at || ended ? ink(front.current?.querySelector('[data-ink]') ?? null, { delay: 140, below: false }) : undefined), [at, ended]);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (judged || picked !== null) body.current?.scrollTo({ top: body.current.scrollHeight, behavior: still() ? 'auto' : 'smooth' }); }, [judged, picked]);

  // La fin : ce qui est gagné est gardé, une seule fois.
  const seals = [...marks.values()].filter(m => m === 'won').length, chain = told.filter(t => !t.now).reduce((n, { card: c }) => n + c.to - c.from + 1, 0), record = useRef(loadWon().best), kept = useRef(false);
  useEffect(() => { if (ended && !kept.current) { kept.current = true; addWon(seals, game === 'chaine' ? chain : 0); } }, [ended]);

  const live = ear.live?.step === 'live' ? ear.live.reading : null, nowAt = hold?.word ?? ear.at, rank = useMemo(() => new Map(ear.words.map((w, i) => [`${w.n}.${w.i}`, i])), [ear.words]), sizes = useMemo(() => new Map(verses.map(v => [v.n, v.words.length])), [verses]);
  const [sheikhAt, setSheikhAt] = useState<number | null>(null);
  const look: Look = w => {
    const i = rank.get(`${w.n}.${w.i}`) ?? -1;
    if (judged) return missed.has(i) ? { ink: true, style: GOLD } : { lit: false, ink: healed.includes(`${w.n}.${w.i}`), style: healed.includes(`${w.n}.${w.i}`) ? GREEN : undefined };
    const help = memory.helpOn(i), hid = hide && !memory.done(i) && help < 3 && sheikhAt !== w.n && veiled(veil, own && prefs.odd, w.i, sizes.get(w.n) ?? 1), tip = (help || (hid && veil === 'lettre' ? 1 : 0)) as Help;
    return { hid, veil, hint: hid && tip ? opening(w.word, tip) : undefined, held: hold?.word === i ? hold.tries : undefined, found: memory.cheer?.kind === 'found' && memory.cheer.word === i, now: recording && nowAt === i, said: recording && nowAt >= 0 && ear.words[nowAt]?.n === w.n && i < nowAt, lit: sheikhAt === w.n, label: undefined };
  };

  const size = verses.reduce((n, v) => n + v.words.length, 0), where = card.from === card.to ? `verset ${card.from}` : `versets ${card.from} à ${card.to}`;
  const start = () => { void take.start(); }, tone = size <= 16 ? 'l' : size <= 28 ? 'm' : size <= 44 ? 's' : 'xs';
  const talk = !judged ? null : good ? !before ? ['C’est juste', 'Premier passage, et rien ne manque.'] : before.size ? ['C’est gagné', `${before.size > 1 ? `Les ${before.size} mots qui vous résistaient sont` : 'Le mot qui vous résistait est'} passé${before.size > 1 ? 's' : ''}.`] : ['Toujours juste', 'Vous le tenez bien.']
    : !lost ? ['Il en manque un peu', 'Je n’ai entendu qu’une partie. Redites la carte jusqu’au bout.']
    : before && missed.size < before.size ? ['Ça s’améliore', `${before.size} mots vous échappaient, il en reste ${missed.size}.`]
    : before && before.size ? ['Encore un passage', `${plural(missed.size, 'mot')} à reprendre, comme ${missed.size === before.size ? 'la dernière fois' : 'souvent les jours sans'}. Redites la carte.`] : ['Presque', `${plural(missed.size, 'mot')} à reprendre, en or sur la carte.`];

  return (
    <div className="zy-read zy-desk bk-quiz">
      <header className="zy-band"><div>{recording ? <div className="zy-live">{live && !live.lost && !live.faults.length || hold || memory.cheer || memory.hinted ? <RecallNote memory={memory} ear={ear} surah={surah} hide={hide} /> : <div className="zy-surah"><span><b>{info(surah).tr}</b></span><small>{live?.lost ? 'Je cherche ce que vous récitez.' : 'Je vous écoute.'}</small></div>}</div> : <>
        <IconButton icon={X} label="Quitter le défi" onClick={onDone} />
        <div className="zy-surah"><span><b>{GAMES.find(g => g.id === game)!.title}</b></span>
          <ol className="bk-pips" aria-label={ended ? 'Terminé' : `Carte ${at + 1} sur ${deck.length}`}>{deck.map((_, i) => <li key={i} data-at={i === at && !ended ? '' : undefined} data-mark={marks.get(i)} />)}</ol></div>
        <span className="bk-won" aria-label={plural(seals, 'sceau gagné', 'sceaux gagnés')}><SealMark /><b key={seals}>{seals}</b></span></>}
      </div></header>

      <main className="zy-stage" data-guide={prefs.guide}>
        <div ref={pile} className="bk-pile">
          {[2, 1].filter(k => !ended && at + k <= deck.length).map(k => <div key={at + k} className="bk-card" data-under={k} aria-hidden="true"><div className="bk-frame"><div className="zy-cartouche">{deck[at + k] && <SurahTitle n={deck[at + k].s} />}</div></div></div>)}
          <div key={ended ? 'fin' : at} ref={front} className="bk-card zy-paper" data-front>
            <div className="bk-frame">
              {ended ? (
                <div className="bk-card-body" data-ink>
                  <div className="bk-prize"><SealMark />{seals > 0 && <Burst />}</div>
                  <h2>{game === 'chaine' ? chain > record.current ? 'Nouveau record' : plural(chain, 'verset sans une faute', 'versets sans une faute') : seals === deck.length ? 'Toutes les cartes sont à vous' : seals ? `${plural(seals, 'carte gagnée', 'cartes gagnées')} sur ${deck.length}` : 'On les retrouvera'}</h2>
                  <p>{game === 'chaine' ? chain > record.current ? `${plural(chain, 'verset')} d’affilée, sans une faute.` : record.current ? `Votre record : ${plural(record.current, 'verset')}.` : 'La prochaine fois, un peu plus loin.' : seals === deck.length ? 'Elles reviendront, plus difficiles.' : 'Celles qui résistent reviendront d’elles-mêmes.'}</p>
                  {told.length > 0 && <ul className="bk-gains">{told.map(({ card: c, before: b, now: n }, i) => <li key={i}><span><b>{info(c.s).tr}</b> {c.from === c.to ? c.from : `${c.from} à ${c.to}`}</span><span className={n ? 'text-gilt' : 'text-good'}>{b !== null && b !== n && <><s>{b}</s> </>}{n ? `${n} à reprendre` : 'juste'}</span></li>)}</ul>}
                  <div className="bk-acts !static"><button className="btn btn-primary" onClick={again}>Encore</button><button className="btn btn-secondary" onClick={onDone}>Terminer</button></div>
                </div>
              ) : <>
                <h2 className="zy-cartouche"><SurahTitle n={surah} /></h2>
                <p className="bk-rule"><span>{card.kind === 'dire' ? own && hide ? VEILS.find(v => v.id === veil)!.name : hide ? CLOAK[card.cloak] : 'À livre ouvert' : ASK[asked as keyof typeof ASK]}</span><span>{where}</span></p>
                <div ref={body} className="bk-card-body" data-ink>
                  {card.kind === 'dire' ? <>
                    {card.from === 1 && surah !== 1 && surah !== 9 && <p className="ar bk-card-basmala" dir="rtl" lang="ar"><Written s={1} n={1} from={0} to={3} palette="ink">{BASMALA}</Written></p>}
                    <div className="ar bk-card-text" data-size={tone} dir="rtl" lang="ar">{verses.map(v => <Verse key={v.n} s={surah} v={v} place="now" plain={judged || !prefs.colors} look={look} />)}</div>
                    {talk && <div className="bk-told" role="status"><h3>{talk[0]}</h3><p>{talk[1]}{good && soft.size > 0 && ` Le tajwid reste à soigner sur ${plural(soft.size, 'mot')}.`}</p>
                      {lost && <ul className="bk-faults">{ear.faults.filter(isMisread).slice(0, 3).map((f, i) => <li key={i}><span className="ar" lang="ar" dir="rtl">{spelled(ear.words[f.word].word)}</span><p>{remark(f).heard}</p></li>)}</ul>}</div>}
                    {deaf && <p role="alert" className="bk-alert">{ear.unrecognised ? 'Je n’ai pas reconnu ces versets. Redites-les en entier, ou écoutez-les d’abord.' : 'L’écoute n’a pas marché. Vérifiez votre connexion, puis réessayez.'}</p>}
                    {take.error && <p role="alert" className="bk-alert">{take.error}</p>}
                  </> : qa ? <Question kind={asked as 'trou'} card={card} qa={qa} picked={picked} onPick={answer} /> : <p className="text-muted text-center py-6">Je prépare la question…</p>}
                </div>
                {settled && (good || (qa && picked === qa.good)) && <span className="bk-stamp"><SealMark /><Burst /></span>}
                {card.kind === 'dire' && !judged && !recording && <p className="bk-why">{before?.size ? `${plural(before.size, 'mot')} à reprendre la dernière fois` : card.why}</p>}
              </>}
            </div>
          </div>
        </div>
      </main>

      {recording && <VoiceGlow level={take.level} />}
      <section aria-label="Commandes" className="zy-dock" data-done={ended ? '' : undefined} inert={ended}>
        {recording && <Helpers memory={memory} hide={hide} />}
        <div>
          <div key={`${recording}${settled}${say}`} className="zy-change contents">
            {recording ? <Hearing take={take} spoken={live?.spoken ?? []} note={live ? 'Je vous écoute' : "L'écoute se prépare"} color={i => (live?.faults.some(f => f.word === i) ? 'var(--gold)' : undefined)} />
              : say ? <>
                <div className="zy-tools">
                  {judged ? <Hold title="Me réécouter" menu={<ReplayMenu />}><ToolButton icon={take.isPlaying ? Pause : Play} text={take.isPlaying ? 'Pause' : 'Réécouter'} label="Me réécouter" on={take.isPlaying} onClick={() => take.play(undefined, prefs.replay)} /></Hold>
                    : <Sheikh s={surah} from={card.from} to={card.to} stopWhen={busy || waiting || ended} icon onVerse={setSheikhAt} />}
                  {judged ? <Sheikh s={surah} from={card.from} to={card.to} stopWhen={busy || ended} icon onVerse={setSheikhAt} /> : <Hold title="Ce que je cache" off={busy || waiting} menu={<HideMenu live={game !== 'chaine'} now={veil} on={hide} set={mask} />}><ToolButton icon={hide ? EyeOff : Eye} text={hide ? 'Caché' : 'Cacher'} label={hide ? 'Montrer le texte' : 'Cacher le texte'} on={hide} disabled={busy || waiting} onClick={() => setHide(!hide)} /></Hold>}
                  <ToolButton icon={settled ? ArrowLeft : SkipForward} text={settled ? fall ? 'Finir' : 'Suivante' : 'Passer'} label={settled ? 'Carte suivante' : 'Passer cette carte'} on={settled} disabled={busy || waiting} onClick={() => next(-1)} />
                </div>
                <p className="zy-cue" aria-live="polite">{waiting ? "J'écoute…" : judged ? 'Redire' : 'Réciter'}<small>{typeof ear.warm === 'number' && ear.warm < 1 ? `écoute, ${Math.floor(ear.warm * 100)} %` : judged ? 'encore une fois' : hide ? 'de mémoire' : where}</small></p>
              </> : <div className="bk-onward"><button className={`btn ${settled ? 'btn-primary' : 'btn-secondary'}`} onClick={() => next(-1)}>{settled ? <>{at + 1 < deck.length ? 'Carte suivante' : 'Voir le résultat'}<ArrowLeft className="w-5 h-5" /></> : <>Passer<SkipForward className="w-5 h-5" /></>}</button></div>}
          </div>
          {say && <Hold title={recording ? 'Cette prise' : 'Ma récitation'} off={waiting} menu={recording ? <><Act icon={RotateCcw} name="Reprendre du début" text="La prise en cours est oubliée" onClick={start} /><Act icon={Trash2} name="Arrêter sans garder" onClick={take.reset} /></> : <MicMenu live={game !== 'chaine'} quiz />}>
            <SealButton state={recording ? 'on' : waiting ? 'wait' : 'idle'} label={recording ? 'Terminer' : judged ? 'Redire la carte' : 'Réciter la carte'} level={take.level} onClick={recording ? take.stop : start} /></Hold>}
        </div>
      </section>
    </div>
  );
};
const nowhere = async () => false;
const GOLD = { color: 'var(--gold)', '--ink-line': 'var(--gold)' } as React.CSSProperties, GREEN = { color: 'var(--good)', '--ink-line': 'var(--good)' } as React.CSSProperties;

/** Le sceau gagné : l'étoile de la reliure, à la cire. */
export const SealMark: React.FC = () => <svg className="bk-sealmark" viewBox="0 0 100 100" aria-hidden="true"><rect x="17" y="17" width="66" height="66" rx="9" /><rect x="17" y="17" width="66" height="66" rx="9" transform="rotate(45 50 50)" /><path d="M33 51l12 12 23-25" /></svg>;

/** Une question et ses trois réponses. */
const Question: React.FC<{ kind: 'trou' | 'sens' | 'suite'; card: Card; qa: { all: Answer[]; good: string }; picked: string | null; onPick: (a: Answer) => void }> = ({ kind, card, qa, picked, onPick }) => {
  const { s, from: n } = card, i = 'i' in card ? card.i : -1, words = toWords(textOf(s)[n - 1]), sense = useSense(s), { prefs } = usePrefs();
  return (
    <>
      <p className="ar bk-card-text bk-asked" data-size={words.length <= 9 ? 'l' : words.length <= 20 ? 'm' : words.length <= 40 ? 's' : 'xs'} dir="rtl" lang="ar">{words.map((w, k) => <React.Fragment key={k}>{k > 0 && ' '}{kind === 'trou' && k === i && picked === null ? <span className="bk-gap" role="img" aria-label="mot manquant" />
        : <span className={k === i ? kind === 'sens' ? 'bk-target' : 'bk-filled' : undefined}><Written s={s} n={n} from={k} palette={kind === 'trou' && k === i ? 'good' : prefs.colors ? 'tajwid' : 'ink'}><Arabic word={w} /></Written></span>}</React.Fragment>)} <span className="text-gilt">﴿{arabicNumber(n)}﴾</span></p>
      <div className="bk-answers" role="group" aria-label={ASK[kind]}>
        {qa.all.map(a => {
          const right = a.key === qa.good, state = picked === null ? undefined : right ? 'good' : a.key === picked ? 'bad' : 'rest';
          return (
            <button key={a.key} data-state={state} disabled={picked !== null} onClick={() => onPick(a)}>
              {a.sense !== undefined ? <span lang="fr"><Gloss text={a.sense} /></span>
                : a.word ? <span className="ar" lang="ar" dir="rtl"><Written s={a.word.s} n={a.word.n} from={a.word.i} palette="ink"><Arabic word={a.word.word} plain /></Written></span>
                : <span className="ar" lang="ar" dir="rtl"><Written s={a.opening!.s} n={a.opening!.n} from={0} to={a.opening!.count - 1} palette="ink">{toWords(textOf(a.opening!.s)[a.opening!.n - 1]).slice(0, a.opening!.count).map(spelled).join(' ')}</Written></span>}
              {state === 'good' && <Check className="w-5 h-5" aria-label="la bonne réponse" />}{state === 'bad' && <X className="w-5 h-5" aria-label="votre réponse" />}
            </button>
          );
        })}
      </div>
      {picked !== null && <p className="bk-told" role="status"><b>{picked === qa.good ? 'C’est ça.' : 'Pas cette fois.'}</b>{sense && ` ${sense[n - 1][0].replace(/\[\d+\]/g, '')}`}</p>}
    </>
  );
};
