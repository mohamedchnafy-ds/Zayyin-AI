import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Languages, X } from 'lucide-react';
import { loadPair, Pair, pairsAt, Piece, pieceWords, senseAt, slidInto, useSense, useSimilar } from '../coach/sense';
import { arabicNumber, info, pageLines, pageParts, PageWord, toWords, verses } from '../coach/text';
import { IconButton } from '../design/components';
import { usePrefs } from '../services/prefs';
import { Glass, GlassTop, Panel } from './Glass';
import { Arabic, Written } from './MushafPage';

/** Ce qui est entre parenthèses n'est pas dans le texte arabe : le traducteur l'ajoute pour qu'on comprenne. */
export const Gloss: React.FC<{ text: string }> = ({ text }) => <>{text.split(/(\([^)]*\)|\[[^\]]*\])/).map((t, i) => (i % 2 ? <span key={i} className="bk-added">{t}</span> : t))}</>;

/** Le sens d'un mot, sous son nom. onVerse : ouvre tout le verset. */
export const WordSense: React.FC<{ s: number; n: number; i: number; onVerse?: () => void }> = ({ s, n, i, onVerse }) => {
  const sense = useSense(s);
  if (!sense) return sense === null ? <p className="bk-sense text-muted">Le sens de ce mot n'a pas pu se charger.</p> : <p className="bk-sense" aria-hidden="true">&nbsp;</p>;
  return <p className="bk-sense"><span lang="fr"><Gloss text={senseAt(sense, n, i)} /></span>{onVerse && <button onClick={onVerse}><Languages className="w-4 h-4" />Le verset</button>}</p>;
};

/** Les renvois aux notes du traducteur, qui ne sont pas dans nos données. */
const NOTE = /\[\d+\]/g;
/** Un verset mot à mot, puis sa traduction. */
export const VerseSense: React.FC<{ s: number; n: number; onWord?: (i: number) => void }> = ({ s, n, onWord }) => {
  const sense = useSense(s), { prefs: { gloss } } = usePrefs();
  if (!sense) return <p className="text-muted py-3" role="status">{sense === null ? "La traduction n'a pas pu se charger. Vérifiez votre connexion." : 'Je charge la traduction…'}</p>;
  const [text, mots] = sense[n - 1], words = toWords(verses(s)[n - 1]);
  // Deux mots traduits ensemble restent ensemble.
  const groups = words.reduce<number[][]>((g, _, i) => { if (mots[i] === null) g[g.length - 1].push(i); else g.push([i]); return g; }, []);
  return (
    <div className="bk-verse">
      {gloss === 'verset' && <p className="ar bk-whole" dir="rtl" lang="ar">{words.map((w, i) => <React.Fragment key={i}>{i > 0 && ' '}<Written s={s} n={n} from={i}><Arabic word={w} /></Written></React.Fragment>)} <span className="text-gilt">﴿{arabicNumber(n)}﴾</span></p>}
      {gloss !== 'verset' && <div className="bk-gloss" dir="rtl">
        {groups.map(g => {
          const body = <><span className="ar" lang="ar"><Written s={s} n={n} from={g[0]} to={g[g.length - 1]}>{g.map((i, k) => <React.Fragment key={i}>{k > 0 && ' '}<Arabic word={words[i]} /></React.Fragment>)}</Written></span><small lang="fr" dir="ltr"><Gloss text={mots[g[0]]!} /></small></>;
          return onWord ? <button key={g[0]} onClick={() => onWord(g[0])}>{body}</button> : <span key={g[0]}>{body}</span>;
        })}
        <span className="bk-nth text-gilt" aria-hidden="true">﴿{arabicNumber(n)}﴾</span>
      </div>}
      {gloss !== 'mots' && <p className="bk-says" lang="fr">{text.replace(NOTE, '')}</p>}
    </div>
  );
};

/** La page ouverte, expliquée mot à mot. at : le verset par lequel commencer. */
export const SensePanel: React.FC<{ page: number; at: { s: number; n: number }; panel: Panel; onWord: (w: PageWord) => void; /** Le panneau d'où l'on vient. */ onBack?: () => void; onClose: () => void }> = ({ page, at, panel, onWord, onBack, onClose }) => {
  const parts = pageParts(page), body = useRef<HTMLDivElement>(null), first = useRef(true), here = parts.some(p => p.s === at.s && at.n >= p.from && at.n <= p.to);
  const ready = useSense(parts[0].s), all = pageLines(page).flatMap(l => ('words' in l ? l.words : []));
  const where = parts.map(p => `${info(p.s).tr}, ${p.from === p.to ? `verset ${p.from}` : `versets ${p.from} à ${p.to}`}`).join(' ; ');
  useEffect(() => {
    if (!ready || !body.current) return;
    const to = first.current && here ? body.current.querySelector<HTMLElement>(`[data-verse="${at.s}:${at.n}"]`) : null;
    first.current = false;
    body.current.scrollTop = to ? to.offsetTop - body.current.offsetTop - 8 : 0;
  }, [page, !!ready]);
  return (
    <Glass label="Comprendre mot à mot" panel={panel} onClose={onClose} content={String(page)}>
      {onBack ? <GlassTop title="Mot à mot" text={where} back="Revenir au mot" onBack={onBack} onClose={onClose} />
        : <header><div><h2>Mot à mot</h2><p>{where}</p></div><IconButton icon={X} label="Fermer" onClick={onClose} /></header>}
      <div ref={body} className="zy-glass-body bk-tall" data-scroll>
        {parts.map(p => (
          <section key={p.s}>
            {parts.length > 1 && <h3>{info(p.s).tr}</h3>}
            {Array.from({ length: p.to - p.from + 1 }, (_, k) => p.from + k).map(n => (
              <div key={n} data-verse={`${p.s}:${n}`}><VerseSense s={p.s} n={n} onWord={i => { const w = all.find(x => x.s === p.s && x.n === n && x.i === i); if (w) onWord(w); }} /></div>
            ))}
          </section>
        ))}
        <p className="bk-source">Mots : Dr Usama Nonnenmacher. Versets : Rachid Maach, QuranEnc.com. Une traduction des sens ne remplace pas le texte arabe.</p>
      </div>
    </Glass>
  );
};

/* ---------- Les versets qui se ressemblent ---------- */

const Side: React.FC<{ piece: Piece; who: string }> = ({ piece, who }) => {
  const words = pieceWords(piece), [a, b] = [words[0].n, words[words.length - 1].n];
  return (
    <div>
      <small>{who} : {info(piece[0]).tr}, {a === b ? `verset ${a}` : `versets ${a} et ${b}`}</small>
      <p className="ar" dir="rtl" lang="ar">{words.map((w, k) => <React.Fragment key={k}>{k > 0 && ' '}<span className={w.own ? 'bk-own' : undefined}><Written s={w.s} n={w.n} from={w.i} palette={w.own ? 'gold' : 'ink'}><Arabic word={w.word} plain /></Written></span></React.Fragment>)}</p>
    </div>
  );
};

/** Ce verset et un autre qui lui ressemble, l'un sous l'autre, avec les mots qui les distinguent en or. word : seulement autour de ce mot ; got : ce qui a été entendu à sa place. */
export const Similar: React.FC<{ s: number; n: number; word?: { i: number; got?: string }; open?: boolean }> = ({ s, n, word, open = false }) => {
  const found = useSimilar(s, n), [loaded, setLoaded] = useState(false), [shown, setShown] = useState(open), [at, setAt] = useState(0);
  useEffect(() => {
    let alive = true;
    setLoaded(false); setAt(0); setShown(open);
    if (found.length) void Promise.all(found.map(loadPair)).then(() => { if (alive) setLoaded(true); }, () => undefined);
    return () => { alive = false; };
  }, [found, word?.i]);
  if (!loaded) return null;
  const near = word ? pairsAt(found, n, word.i) : found, got = word?.got;
  const slid = got ? near.find(p => slidInto(p, n, word!.i, got)) : undefined, list = slid ? [slid, ...near.filter(p => p !== slid)] : near, pair: Pair | undefined = list[at % Math.max(1, list.length)];
  if (!pair) return null;
  const [mine, other] = pair, same = !mine[4].length && !other[4].length, see = shown || !!slid;
  return (
    <section className="bk-similar" aria-label="Verset semblable">
      {!see ? <button className="zy-glass-more" onClick={() => setShown(true)}>Ne pas confondre avec {info(other[0]).tr}, verset {pieceWords(other)[0].n}<ChevronDown className="w-4 h-4" /></button> : <>
        <h3>{slid === pair ? 'Vous êtes parti sur un autre verset' : 'À ne pas confondre'}</h3>
        <p>{slid === pair ? 'Ces deux passages se ressemblent, et vous avez dit le mot de l’autre.' : same ? 'Ces deux passages sont identiques : c’est la suite qui change.' : 'Les mots en or sont ceux qui les distinguent.'}</p>
        <Side piece={mine} who="Ici" /><Side piece={other} who="Là-bas" />
        {list.length > 1 && <button className="zy-glass-more" onClick={() => setAt((at + 1) % list.length)}>Un autre verset proche ({(at % list.length) + 1} sur {list.length})</button>}
      </>}
    </section>
  );
};
