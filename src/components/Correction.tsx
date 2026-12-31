import React, { useEffect, useRef, useState } from 'react';
import { Check as Tick, ChevronDown, ChevronLeft, ChevronRight, Flag, Play, Mic, RotateCcw, Target, X } from 'lucide-react';
import { RULES } from '../coach/rules';
import { info, PageWord, Word } from '../coach/text';
import type { Take } from '../coach/useTake';
import type { Check } from '../coach/words/align';
import { isFault, remark, shortBeats } from '../coach/words/remarks';
import type { Verdict } from '../coach/words/retry';
import type { Ear } from '../coach/words/useReading';
import type { CoachTake } from '../types/tajweed';
import { IconButton } from '../design/components';
import { useSmoothHeight } from '../design/alive';
import { useDrawer } from '../design/drawer';
import { FaultyWord } from './CoachHistory';
import { RuleCard, SheikhVerse } from './CoachParts';
import type { Prefs } from '../services/prefs';
import { heldRule, HOLD, HoldMadd } from './HoldMadd';
import { Arabic, Written } from './MushafPage';
import { colorIn, momentIn, nameIn, Redone, spelled } from './ResultBoard';
import { WordHistory } from './WordHistory';
import { WordRetry } from './WordRetry';

/** Les temps tenus, en losanges, comme les points d'un calligraphe. */
const Beats: React.FC<{ got: number; want: number }> = ({ got, want }) => (
  <p className="flex items-center gap-1.5" aria-hidden="true">{Array.from({ length: want }, (_, i) => <svg key={i} viewBox="0 0 24 24" className="w-6 h-6"><path d="M12 1.5L22.500 12L12 22.500L1.500 12z" fill={i < got ? 'var(--bad)' : 'none'} stroke="var(--bad)" strokeWidth="1.6" /></svg>)}</p>
);

/** Le mot ouvert sur la page corrigée ; c : sa remarque, absente quand le mot est juste. */
export interface Opened { word: number; c?: Check }
/** Les remarques dans l'ordre de la page ; pour un même mot, l'erreur avant le doute. */
export const inOrder = (ear: Ear) => [...ear.faults, ...ear.doubts].sort((x, y) => x.word - y.word || Number(isFault(y)) - Number(isFault(x)) || x.t - y.t);

/** Une plaque de verre posée sur la page, sans la cacher ni la bloquer. */
export const Glass: React.FC<React.PropsWithChildren<{ label: string; color?: string; onClose: () => void; panel?: React.Ref<HTMLElement>; /** Change avec le contenu : la hauteur suit en douceur. */ content?: string }>> = ({ label, color, onClose, panel, content, children }) => {
  const close = useRef(onClose), own = useRef<HTMLElement>(null);
  useDrawer('glass', own, own, onClose);
  useSmoothHeight(own, content);
  close.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) close.current(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return <section ref={el => { own.current = el; if (typeof panel === 'function') panel(el); else if (panel) panel.current = el; }} className="zy-glass zy-paper" role="dialog" aria-label={label} style={color ? { '--zy-tone': color } as React.CSSProperties : undefined}><i className="zy-grab" aria-hidden="true" />{children}</section>;
};

/** Les règles que porte un mot, chacune avec son explication. */
const Rules: React.FC<{ word: Word; beginner: boolean; openDrill: (id: string) => void }> = ({ word, beginner, openDrill }) => (word.rules.length
  ? <div className="grid gap-6 pb-3">{word.rules.map(r => <RuleCard key={r} id={r} beginner={beginner} openDrill={openDrill} />)}</div>
  : <p className="pb-2">Aucune règle particulière repérée sur ce mot. Soignez la sortie de chaque lettre.</p>);

/** L'exercice s'ouvre dans la note, à la demande. */
const Holding: React.FC<{ rule: string; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void }> = props => {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) setTimeout(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); }, [open]);
  return <div ref={box}>{open ? <HoldMadd {...props} /> : <button className="zy-glass-more" onClick={() => setOpen(true)}><Mic className="w-5 h-5" />M'entraîner à tenir ce madd</button>}</div>;
};

/** Un mot sans correction : le même panneau, avec ses règles et de quoi réciter à partir de lui. */
export const WordInfo: React.FC<{
  word: PageWord; takes: CoachTake[]; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; beginner: boolean; panel: React.Ref<HTMLElement>; onClose: () => void; onRecite: (alone: boolean) => void; openDrill: (id: string) => void;
}> = ({ word: { s, n, i, word }, takes, prefs, setPrefs, beginner, panel, onClose, onRecite, openDrill }) => { const held = heldRule(word.rules); return (
  <Glass label={`${spelled(word)}, verset ${n}`} onClose={onClose} panel={panel} content={spelled(word) + n}>
    <header>
      <div><h2>Verset {n}</h2><p>{info(s).tr}</p></div>
      <p className="ar" dir="rtl" lang="ar"><Written s={s} n={n} from={i}><Arabic word={word} /></Written></p>
      <IconButton icon={X} label="Fermer" onClick={onClose} />
    </header>
    <div key={spelled(word) + n} className="zy-glass-body" data-scroll><div className="zy-glass-text"><WordHistory takes={takes} s={s} n={n} i={i} /><Rules word={word} beginner={beginner} openDrill={openDrill} />{held && <Holding key={n + spelled(word)} rule={held} prefs={prefs} setPrefs={setPrefs} />}</div></div>
    <div className="zy-glass-acts">
      <button className="btn btn-primary" onClick={() => onRecite(false)}><Flag className="w-5 h-5" />Partir d'ici</button>
      <button className="btn btn-secondary" onClick={() => onRecite(true)}><Target className="w-5 h-5" />Ce verset seul</button>
      <SheikhVerse s={s} v={n} short />
    </div>
  </Glass>
); };

/** L'explication d'un mot, au-dessus de la page : ce qui a été entendu, le bon geste, puis le mot suivant. */
export const Correction: React.FC<{
  ear: Ear; take: Take; /** La prise expliquée ici, et toutes celles d'avant. */ now?: number; takes: CoachTake[]; surahNumber: number; opened: Opened; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void; beginner: boolean; redone: Redone; panel: React.Ref<HTMLElement>;
  onOpen: (o: Opened | null) => void; onRedone: (c: Check, v: Verdict) => void; openDrill: (id: string) => void; save: (t: CoachTake) => void;
}> = ({ ear, take, now, takes, surahNumber, opened, prefs, setPrefs, beginner, redone, panel, onOpen, onRedone, openDrill, save }) => {
  const { words, ruleOf, spanOf } = ear, { word, c } = opened, target = words[word];
  const list = inOrder(ear), at = c ? list.indexOf(c) : -1, last = at === list.length - 1;
  const rule = c ? ruleOf(c) ?? (c.kind === 'a' ? 'madd_246' : null) : null, sure = !!c && isFault(c), said = spanOf(word), done = !!c && redone.get(c) === 'ok';
  const [more, setMore] = useState(false), [retrying, setRetrying] = useState(false);
  const held = c ? (rule && HOLD[rule] ? rule : undefined) : heldRule(target.word.rules);
  const body = useRef<HTMLDivElement>(null);
  // Le mot suivant arrive de la droite, le précédent de la gauche.
  const seen = useRef(at), way = useRef('');
  if (seen.current !== at) { way.current = at < 0 || seen.current < 0 ? '' : at > seen.current ? 'zy-next' : 'zy-prev'; seen.current = at; }
  useEffect(() => { setMore(false); setRetrying(false); body.current?.scrollTo(0, 0); }, [word, c]);
  const close = () => { take.audio.current?.pause(); onOpen(null); };
  const go = (i: number) => { take.audio.current?.pause(); onOpen({ word: list[i].word, c: list[i] }); };
  const hear = () => {
    const [a, b] = c ? momentIn(ear, c) : [said!.a, said!.b];
    take.play(Math.max(0, a - 0.4), 1, b + 0.4);
  };
  const past = <WordHistory takes={takes} s={surahNumber} n={target.n} i={target.i} now={now} />;
  const told = c && remark(c), title = c ? nameIn(ear, c) : ear.heardWords.has(word) ? 'Rien à signaler' : 'Mot non reconnu';

  return (
    <>
      <Glass label={`${title}, ${spelled(target.word)}`} color={c && (done ? 'var(--good)' : colorIn(ear, c))} onClose={close} panel={panel} content={`${word} ${at} ${more}`}>
        <header>
          <div><h2>{title}</h2><p>{c && !sure ? 'À vérifier, ' : ''}{rule ? `${RULES[rule].t}, ` : ''}verset {target.n}</p></div>
          <p className="ar" dir="rtl" lang="ar"><Written s={surahNumber} n={target.n} from={target.i} palette={c ? (done ? 'good' : sure ? 'bad' : 'gold') : 'tajwid'}>{c ? <FaultyWord word={target.word} rule={rule} /> : <Arabic word={target.word} />}</Written></p>
          <IconButton icon={X} label="Fermer" onClick={close} />
        </header>
        <div ref={body} className="zy-glass-body" data-scroll aria-live="polite">
          <div key={c ? at : `mot ${word}`} className={`zy-glass-text ${way.current}`}>
            {told ? (
              <>
                {sure && c && 'stz'.includes(c.kind) && !Number.isNaN(c.ratio) && <Beats got={shortBeats(c)} want={c.kind === 'z' ? 6 : 5} />}
                <p>{told.heard}</p>
                <p className="zy-glass-fix"><b>{told.fix}</b></p>
                {!sure && <p className="text-muted">Je n'en suis pas certain : réécoutez-vous avant de corriger.</p>}
                {rule && beginner && <p className="text-muted">{RULES[rule].simple}</p>}
              </>
            ) : <>{past}<Rules word={target.word} beginner={beginner} openDrill={openDrill} /></>}
            {told && past}
            {held && <Holding key={`${word} ${at}`} rule={held} prefs={prefs} setPrefs={setPrefs} />}
            {rule && (
              <>
                <button className="zy-glass-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Moins' : 'Comment ne plus la refaire'}<ChevronDown className="w-4 h-4" /></button>
                {more && <RuleCard id={rule} bare beginner={beginner} openDrill={openDrill} />}
              </>
            )}
          </div>
        </div>
        <div className="zy-glass-acts">
          {sure && <button className="btn btn-primary" onClick={() => { take.audio.current?.pause(); setRetrying(true); }}>{done ? <Tick className="w-5 h-5" /> : <RotateCcw className="w-5 h-5" />}{done ? 'Réussi' : 'Reprendre'}</button>}
          {(c || said) && <button className="btn btn-secondary" onClick={hear}><Play className="w-5 h-5" />Moi</button>}
          <SheikhVerse s={surahNumber} v={target.n} short />
        </div>
        {c && list.length > 1 && (
          <nav aria-label="Mots à revoir">
            <button className="btn btn-secondary btn-icon" aria-label="Mot précédent" disabled={!at} onClick={() => go(at - 1)}><ChevronLeft className="w-5 h-5" /></button>
            <span>{at + 1} sur {list.length}</span>
            <button className="btn btn-secondary" onClick={() => (last ? close() : go(at + 1))}>{last ? <>Fini<Tick className="w-5 h-5" /></> : <>Mot suivant<ChevronRight className="w-5 h-5" /></>}</button>
          </nav>
        )}
      </Glass>
      {c && retrying && <WordRetry c={c} ear={ear} surahNumber={surahNumber} before={take} span={momentIn(ear, c)} save={save} onClose={() => setRetrying(false)} onVerdict={v => onRedone(c, v)} />}
    </>
  );
};
