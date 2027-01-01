import React, { useEffect, useState } from 'react';
import { Ear as EarIcon, RotateCcw } from 'lucide-react';
import { RULES } from '../coach/rules';
import { Word } from '../coach/text';
import { Take } from '../coach/useTake';
import type { Span } from '../coach/VoiceChart';
import type { Check } from '../coach/words/align';
import { doubtName, isFault, isMisread, isUnmeasured, KIND_ORDER, KIND_RULES, stopMadds } from '../coach/words/remarks';
import type { Verdict } from '../coach/words/retry';
import type { Ear } from '../coach/words/useReading';

const DOUBT = 'var(--gold)';
export const spelled = (w: Word) => w.parts.map(p => p.t).join('');

/** La couleur, le nom et le moment d'une remarque. */
export const colorIn = (_: Ear, c: Check) => (isFault(c) ? 'var(--bad)' : DOUBT); // à l'encre rouge, comme un professeur
export const nameIn = (ear: Ear, c: Check) => { const id = ear.ruleOf(c); return id ? RULES[id].n : doubtName(c); };
export const momentIn = (ear: Ear, c: Check): Span => {
  const s = ear.spanOf(c.word, c.t);
  return s && c.t >= s.a - 0.5 && c.t <= s.b + 0.5 ? [Math.min(s.a, c.t), Math.max(s.b, c.t + 0.15)] : [Math.max(0, c.t - 0.2), c.t + 0.4];
};
export function titleOf({ state, known, faults, checks, want }: Ear) {
  return state.step === 'load' ? `Préparation… ${Math.round(state.progress * 100)} %`
    : state.step === 'listen' ? `J'écoute… ${Math.round(state.progress * 100)} %`
    : !known ? 'Votre récitation'
    : faults.length ? `${faults.length} erreur${faults.length > 1 ? 's' : ''}`
    : !want.misread && !want.tajwid ? 'Corrections désactivées'
    : !want.tajwid ? 'Aucune erreur de lecture'
    : checks.some(c => KIND_ORDER.includes(c.kind) && c.ok !== null) ? (want.misread ? 'Aucune erreur entendue' : 'Aucune erreur de tajwid') : 'Règles non vérifiées';
}
/** Les remarques déjà reprises seules, communes à la page et au graphique. */
export type Redone = Map<Check, Verdict>;

/** Le mot que l'on entend pendant la réécoute, ou -1. */
export function useSpokenWord(take: Take, ear: Ear) {
  const [word, setWord] = useState(-1);
  useEffect(() => {
    if (!take.isPlaying) { setWord(-1); return; }
    let raf = 0;
    const tick = () => {
      const t = take.audio.current?.currentTime ?? -1;
      setWord(ear.said.find(s => t >= s.a && t < s.b)?.word ?? -1);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [take.isPlaying, take.audio, ear]);
  return word;
}

/** Quand il n'y a pas de résultat mot à mot : pourquoi, et quoi faire. */
export const EarStatus: React.FC<{ ear: Ear; auto: boolean; onEnable: () => void }> = ({ ear, auto, onEnable }) => {
  const { state } = ear;
  return (
    <>
      {state.step === 'idle' && (
        <>
          <p>Au premier usage, votre téléphone télécharge l'écoute mot à mot ; mieux vaut être en Wi-Fi. Votre voix reste sur l'appareil.</p>
          <button className="btn btn-primary" onClick={() => { if (auto) ear.start(); else onEnable(); }}><EarIcon className="w-4 h-4" />Trouver mes erreurs</button>
        </>
      )}
      {state.step === 'error' && (
        <>
          <p>{state.network ? "L'écoute mot à mot n'a pas pu se charger. Vérifiez votre connexion." : "L'écoute de cette prise a échoué."}</p>
          <button className="btn btn-secondary" onClick={ear.start}><RotateCcw className="w-4 h-4" />Réessayer</button>
        </>
      )}
      {ear.unrecognised && (
        <div className="space-y-2">
          <p><b>Je n'ai pas reconnu ce que vous récitez.</b> Récitez au moins un verset entier, en commençant à son début, ou ouvrez d'abord la bonne page.</p>
          {ear.heardText
            ? <p className="text-muted">Ce que j'ai entendu, en phonétique : <span className="ar text-xl text-ink" dir="rtl" lang="ar">{ear.heardText.slice(0, 160)}</span></p>
            : <p className="text-muted">Je n'ai entendu aucune lettre. Réécoutez-vous : si votre voix est faible ou coupée, rapprochez-vous du micro ou changez de micro dans le navigateur.</p>}
        </div>
      )}
    </>
  );
};

/** Ce qui a été écouté, et les limites de l'écoute. */
export const ReadingNotes: React.FC<{ ear: Ear }> = ({ ear: { checks, words, heardWords, recited, want } }) => {
  const kinds = KIND_ORDER.map(k => ({ k, all: checks.filter(c => c.kind === k && c.ok !== null) })).filter(x => x.all.length);
  const stops = stopMadds(checks), unmeasured = checks.filter(isUnmeasured).length, missed = words.filter((w, i) => recited(w) && !heardWords.has(i) && !checks.some(c => c.word === i && c.kind === 'w')).length, misread = checks.filter(c => isMisread(c) && isFault(c)).length;
  return (
    <section className="space-y-3">
      <h3 className="font-display text-xl">Ce que le coach a écouté</h3>
      {(kinds.length > 0 || want.misread) && (
        <ul className="text-sm text-muted space-y-1">
          {want.misread && <li>Lecture : mots, lettres et voyelles comparés au verset, {misread ? `${misread} à revoir` : 'rien à signaler'}</li>}
          {kinds.map(({ k, all }) => {
            const bad = all.filter(isFault).length;
            return <li key={k}>{RULES[KIND_RULES[k]![0]].n} : {all.length} endroit{all.length > 1 ? 's' : ''} écouté{all.length > 1 ? 's' : ''}, {bad ? `${bad} à revoir` : 'rien à signaler'}</li>;
          })}
        </ul>
      )}
      {!(want.misread && want.tajwid) && <p className="text-sm text-muted">{want.misread ? 'Les règles de tajwid ne sont' : want.tajwid ? 'Les erreurs de lecture ne sont' : 'Les erreurs de lecture et les règles de tajwid ne sont'} pas corrigées : c'est votre choix dans les réglages.</p>}
      <p className="text-sm text-muted">
        {stops.length > 1 && `Vos madds de l'arrêt durent à peu près ${stops.join(', ')} temps, dans l'ordre du passage${new Set(stops).size > 1 ? ' : choisissez une longueur et gardez-la' : ''}. `}
        {unmeasured > 0 && `${unmeasured} madd${unmeasured > 1 ? 's' : ''} allongé${unmeasured > 1 ? 's' : ''} n'${unmeasured > 1 ? 'ont' : 'a'} pas pu être mesuré${unmeasured > 1 ? 's' : ''} : récitez un verset de plus, le coach a besoin de vos madds naturels pour connaître votre rythme. `}
        {missed > 0 && `${missed} mot${missed > 1 ? 's' : ''} de ces versets ${missed > 1 ? "n'ont" : "n'a"} pas été reconnu${missed > 1 ? 's' : ''}. `}
        {(kinds.length > 0 || want.misread) && 'Le coach peut se tromper : réécoutez avant de corriger. '}
        {kinds.some(x => x.k === 'k') && "Il laisse passer beaucoup d'ikhfâ' mal faits. "}
        {(want.misread || want.tajwid) && `« À vérifier » : ce dont le coach n'est pas sûr, surtout ${want.misread ? `des lettres proches${want.tajwid ? ', ' : ''}` : ''}${want.tajwid ? "l'emphase, les chaddas, l'izhâr et les arrêts" : ''}.`}
      </p>
    </section>
  );
};
