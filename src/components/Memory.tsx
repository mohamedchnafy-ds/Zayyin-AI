import React from 'react';
import { Lightbulb, RotateCcw, SkipForward, Sparkles } from 'lucide-react';
import { info, Word } from '../coach/text';
import type { Help } from '../coach/words/recall';
import { remark } from '../coach/words/remarks';
import type { Ear } from '../coach/words/useReading';
import type { RecallState } from '../coach/words/useRecall';
import { Spoken } from '../design/lively';
import { Arabic, SurahTitle, Written } from './MushafPage';

/** Les lettres d'un mot, chacune avec ses voyelles et ses signes. */
function letters(word: Word): string[] {
  const out: string[] = [];
  for (const c of word.parts.map(p => p.t).join('')) if (out.length && /[\p{M}ۥۦـ]/u.test(c)) out[out.length - 1] += c; else out.push(c);
  return out;
}
/** Ce qu'on souffle : la première lettre, puis la moitié du mot. L'article ne dit rien : la lettre qui le suit vient avec lui. */
export function opening(word: Word, help: Help): string {
  const all = letters(word), first = all[0].startsWith('ٱ') ? (all[1]?.startsWith('ل') ? 3 : 2) : 1;
  const n = help === 1 ? first : help === 2 ? Math.max(first + 1, Math.ceil(all.length / 2)) : all.length;
  return n < all.length ? `${all.slice(0, n).join('')}\u200d` : all.join(''); // le liant garde à la lettre sa forme de début de mot
}

// À chaque essai sa phrase : on ne compte pas les fautes, on dit quoi faire.
const AGAIN: [string, string][] = [
  ['On reprend ici', 'Redites ce passage, ou repartez un peu avant.'],
  ['Encore une fois', "Prenez votre temps, c'est en reprenant qu'on retient."],
  ['Vous y êtes presque', 'Respirez, puis repartez du début du verset.'],
];
const HELP: Record<1 | 2 | 3, [string, string]> = {
  1: ['Un petit indice', 'Le mot commence ainsi.'],
  2: ['Un peu plus', 'Voici le début du mot.'],
  3: ['Le voici', 'Lisez-le, puis continuez votre récitation.'],
};
const CHEER = { found: ["Voilà, c'est ça !", 'Continuez, je vous suis.'], let: ['On avance', 'Vous reviendrez à ce mot plus tard.'], verse: ['', 'Continuez ainsi.'] };

/** En haut, pendant qu'on récite de mémoire : ce qu'il faut reprendre, un encouragement, ou le chemin parcouru. Rien tant que l'écoute n'est pas prête. */
export const RecallNote: React.FC<{ memory: RecallState; ear: Ear; surah: number; hide: boolean }> = ({ memory: { hold, cheer, hinted, shown }, ear, surah, hide }) => {
  if (ear.live?.step !== 'live' || ear.live.reading.lost) return null;
  const { words } = ear, { faults } = ear.live.reading, helped = hold?.help ? hold : hinted;
  const thread = <i className="bk-thread" aria-hidden="true" style={{ transform: `scaleX(${Math.min(1, shown / Math.max(1, words.length))})` }} />;
  if (hold || helped) {
    const { word, help } = helped ?? hold!, w = words[word];
    if (!w) return null;
    const [title, text] = help && hide ? HELP[help] : AGAIN[Math.min(AGAIN.length, hold?.tries ?? 1) - 1];
    return (
      <div key={`${word}.${hold?.tries}.${help}`} role="status" className="zy-arrive zy-paper bk-heard bk-again">
        {!hide ? <p className="ar" dir="rtl" lang="ar"><Written s={surah} n={w.n} from={w.i} palette="gold"><Arabic word={w.word} /></Written></p>
          : help ? <p className="ar" dir="rtl" lang="ar">{opening(w.word, help)}</p> : <i aria-hidden="true"><RotateCcw size={22} strokeWidth={1.8} /></i>}
        <p><b>{title}</b>{!hide && hold?.fault.got ? remark(hold.fault).heard : text}</p>
      </div>
    );
  }
  if (cheer) {
    const [title, text] = CHEER[cheer.kind];
    return <div key={`${cheer.kind}${cheer.word}`} role="status" className="zy-surah bk-cheer"><span>{cheer.kind !== 'let' && <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />}<b><Spoken text={title || `Verset ${words[cheer.word].n}, c'est dit`} /></b></span><small>{text}</small>{thread}</div>;
  }
  if (faults.length) return null;
  return <div className="zy-surah"><span><b>{info(surah).tr}</b><i lang="ar" dir="rtl"><SurahTitle n={surah} /></i></span><small>{shown ? `${shown} mot${shown > 1 ? 's' : ''} sur ${words.length}` : hide ? 'Je vous écoute, de mémoire.' : 'Je vous écoute.'}</small>{thread}</div>;
};

/** Au-dessus de la barre : demander un indice, ou continuer sans le mot. */
export const Helpers: React.FC<{ memory: RecallState; hide: boolean }> = ({ memory: { hold, hint, skip, hinted }, hide }) => {
  const help = hold?.help ?? hinted?.help ?? 0;
  if (!hide && !hold) return null;
  return (
    <div className="bk-helpers">
      {hide && help < 3 && <button key={hold?.word} className={`btn ${hold ? 'bk-offer' : ''}`} onClick={hint}><Lightbulb className="w-[18px] h-[18px]" strokeWidth={1.8} />{help ? 'Un autre indice' : 'Un indice'}</button>}
      {hold && <button className="btn" onClick={skip}><SkipForward className="w-[18px] h-[18px]" strokeWidth={1.8} />Passer ce mot</button>}
    </div>
  );
};
