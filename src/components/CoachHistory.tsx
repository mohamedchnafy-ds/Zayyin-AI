import React, { useState } from 'react';
import { Check, ChevronDown, Minus, RotateCcw, X } from 'lucide-react';
import { FAMILY_COLOR, RULES } from '../coach/rules';
import { arabicNumber, info, toWords, verses, Word } from '../coach/text';
import { fr } from '../coach/feedback';
import { Change, dayTime, Outcome, surahOf, track, Tracked, versesOf, wordAt } from '../coach/history';
import { doubtName, remark, ruleFor } from '../coach/words/remarks';
import { HearWord } from './WordHistory';
import { WithText } from './SurahPicker';
import { Weeks } from '../design/alive';
import { Chapter, Entry, Toc } from '../design/components';
import type { CoachTake, WordNote } from '../types/tajweed';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const spelled = (w?: Word) => w?.parts.map(p => p.t).join('') ?? '';

/** Le mot fautif : seule la partie touchée par la règle garde sa couleur. */
export const FaultyWord: React.FC<{ word: Word; rule: string | null }> = ({ word, rule }) => {
  const fam = rule ? RULES[rule].fam : null, marked = fam && word.parts.some(p => p.fam === fam);
  return <>{word.parts.map((p, i) => (
    <span key={i} style={marked ? (p.fam === fam ? { color: FAMILY_COLOR[fam] } : { opacity: 0.45 }) : undefined}>{p.t}</span>
  ))}</>;
};

/** Après une prise : ce qui est corrigé, ce qui résiste, ce qui est nouveau. */
export const SinceLast: React.FC<{ surahNumber: number; change: Change }> = ({ surahNumber, change }) => {
  const rows = ([['Corrigé', change.fixed, 'text-good'], ['Encore manqué', change.still, 'text-bad'], ['Nouvelle erreur', change.fresh, 'text-bad']] as const).filter(r => r[1].length);
  return (
    <section className="surface p-4 space-y-2">
      <h4 className="font-semibold">Par rapport à vos récitations précédentes</h4>
      {!rows.length && <p className="text-sm text-muted">Aucun changement sur les erreurs suivies.</p>}
      {rows.map(([label, list, tone]) => (
        <div key={label} className="flex items-baseline justify-between gap-4">
          <span className={`text-sm font-semibold shrink-0 ${tone}`}>{label}</span>
          <span className="ar text-2xl" dir="rtl" lang="ar">{[...new Set(list.map(x => x.at))].map(at => spelled(wordAt(surahNumber, at).word)).join('، ')}</span>
        </div>
      ))}
    </section>
  );
};

const MARK: Record<Outcome, [typeof Check, string, string]> = {
  miss: [X, 'bg-bad-bg text-bad', 'manqué'], ok: [Check, 'bg-good-bg text-good', 'réussi'], none: [Minus, 'text-muted border border-line', 'non évalué'],
};
const SHOWN = 8;

const TrackedWord: React.FC<{ n: number; x: Tracked; openDrill: (id: string) => void }> = ({ n, x, openDrill }) => {
  const { word, next } = wordAt(n, x.at), id = ruleFor(x.kind, word, next), [v, i] = x.at.split('.').map(Number), drill = id && RULES[id].d;
  if (!word) return null;
  return (
    <li className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h4 className="font-semibold" style={id ? { color: FAMILY_COLOR[RULES[id].fam] } : undefined}>{id ? RULES[id].n : x.kind === 'w' ? 'Mot à revoir' : doubtName(x)}</h4>
          <p className="text-sm text-muted">Verset {v}, mot {i + 1}</p>
          {!x.fixed && x.alone === 'ok' && <p className="text-sm text-good">Réussi seul. Récitez le verset pour confirmer.</p>}
        </div>
        <span className="ar text-3xl !leading-[1.6]" dir="rtl" lang="ar"><FaultyWord word={word} rule={id} /></span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ol className="flex gap-1.5" aria-label="De la plus ancienne à la plus récente récitation">
          {x.outcomes.slice(-SHOWN).map((o, k) => {
            const [Icon, tone, label] = MARK[o];
            return <li key={k} className={`w-7 h-7 rounded-full flex items-center justify-center ${tone}`}><Icon className="w-4 h-4" aria-hidden="true" /><span className="sr-only">{label}</span></li>;
          })}
        </ol>
        <span className="flex items-center gap-2">
          {!x.fixed && drill && <button className="btn btn-secondary" onClick={() => openDrill(drill)}>S'exercer</button>}
          <HearWord word={`${n}:${x.at}`} />
        </span>
      </div>
    </li>
  );
};

/** Une récitation passée : le verset avec ses erreurs, puis chaque remarque. */
const PastTake: React.FC<{ n: number; t: CoachTake }> = ({ n, t }) => {
  const [from, to] = versesOf(t), w = t.words;
  if (!w) return <p className="px-4 pb-4 text-sm text-muted">Le mot à mot n'a pas été gardé pour cette récitation.</p>;
  const sure = w.notes.filter(x => x.sure), doubts = w.notes.filter(x => !x.sure);
  const line = (x: WordNote, i: number) => {
    const { word, next } = wordAt(n, x.at), id = ruleFor(x.kind, word, next), { heard, fix } = remark(x);
    return (
      <li key={i} className="py-3 text-[15px] leading-relaxed">
        <span className="float-right ml-4 flex items-center gap-3"><span className="ar text-2xl" dir="rtl" lang="ar">{word && <FaultyWord word={word} rule={id} />}</span><HearWord word={`${n}:${x.at}`} t={t.t} /></span>
        <b style={id ? { color: FAMILY_COLOR[RULES[id].fam] } : undefined}>{id ? RULES[id].n : doubtName(x)}</b>
        <span className="block">{heard}</span><span className="block text-muted">{fix}</span>
      </li>
    );
  };
  return (
    <div className="px-4 pb-4 space-y-3">
      <p className="ar text-[26px] !leading-[2.2] text-center" dir="rtl" lang="ar">
        {verses(n).filter(v => v[0] >= from && v[0] <= to).map(v => (
          <React.Fragment key={v[0]}>
            {toWords(v).map((x, i) => {
              const at = `${v[0]}.${i}`, tone = sure.some(s => s.at === at) ? 'word-fault px-1' : doubts.some(s => s.at === at) ? 'word-doubt px-1' : at in w.ok ? '' : 'opacity-40';
              return <React.Fragment key={i}><span className={tone}>{spelled(x)}</span>{' '}</React.Fragment>;
            })}
            <span className="text-[0.62em] text-gilt">﴿{arabicNumber(v[0])}﴾ </span>
          </React.Fragment>
        ))}
      </p>
      {verses(n).some(v => v[0] >= from && v[0] <= to && toWords(v).some((_, i) => !(`${v[0]}.${i}` in w.ok))) && <p className="text-sm text-muted">En gris : les mots que le coach n'a pas reconnus.</p>}
      {sure.length > 0 && <ul className="divide-y divide-line border-t border-line">{sure.map(line)}</ul>}
      {doubts.length > 0 && <><h5 className="font-semibold text-sm">À vérifier à l'oreille</h5><ul className="divide-y divide-line border-t border-line">{doubts.map(line)}</ul></>}
    </div>
  );
};

const SurahHistory: React.FC<{ n: number; takes: CoachTake[]; retries: CoachTake[]; onBack: () => void; openDrill: (id: string) => void; recite: (n: number, from: number, to: number) => void }> = ({ n, takes, retries, onBack, openDrill, recite }) => {
  const words = track(takes, n, retries), todo = words.filter(x => !x.fixed), fixed = words.filter(x => x.fixed);
  const listened = takes.filter(t => t.words).length, list = [...takes].reverse();
  if (!list.length) return null;
  const [from, to] = versesOf(list[0]);
  return (
    <div className="space-y-6">
      <Chapter title={info(n).tr} back={{ to: 'Carnet', label: 'Toutes les sourates', onClick: onBack }} />
      <div className="!mt-1 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{plural(takes.length, 'récitation')}{listened > 0 && `, ${todo.length} à reprendre, ${plural(fixed.length, 'corrigée')}`}</p>
        </div>
        <button className="btn btn-primary" onClick={() => recite(n, from, to)}><RotateCcw className="w-4 h-4" />Réciter à nouveau</button>
      </div>
      {!listened && <p className="well p-4 text-sm">Touchez « Trouver mes erreurs » après une récitation : vos erreurs seront alors suivies ici d'une fois à l'autre.</p>}
      {listened > 0 && !words.length && <p className="well p-4 text-sm">Aucune erreur entendue pour l'instant sur cette sourate.</p>}
      {todo.length > 0 && <section><h3 className="font-display text-xl mb-3">À reprendre</h3><ul className="surface divide-y divide-line">{todo.map(x => <TrackedWord key={x.at + x.kind} n={n} x={x} openDrill={openDrill} />)}</ul></section>}
      {fixed.length > 0 && <section><h3 className="font-display text-xl mb-3">Corrigées</h3><ul className="surface divide-y divide-line">{fixed.map(x => <TrackedWord key={x.at + x.kind} n={n} x={x} openDrill={openDrill} />)}</ul></section>}
      {words.length > 0 && <p className="text-sm text-muted">Chaque rond est une récitation, la plus récente à droite. Un tiret : le coach n'a pas pu se prononcer. « Corrigée » veut dire que le coach n'entend plus l'erreur ; il peut en laisser passer.</p>}
      <section>
        <h3 className="font-display text-xl mb-3">Mes récitations</h3>
        <div className="surface divide-y divide-line">
          {list.map(t => {
            const [a, b] = versesOf(t), bad = t.words?.notes.filter(x => x.sure).length;
            return (
              <details key={t.t} className="group">
                <summary className="p-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center justify-between gap-3">
                  <span><b className="block">{capital(dayTime(t.t))}</b>
                    <span className="text-sm text-muted">{a === b ? `Verset ${a}` : `Versets ${a} à ${b}`}{t.breath !== undefined && `, souffle ${fr(t.breath)} s`}</span></span>
                  <span className="flex items-center gap-2 text-sm shrink-0">
                    {bad !== undefined && <span className={bad ? 'text-bad' : 'text-good'}>{bad ? plural(bad, 'erreur') : 'Aucune erreur'}</span>}
                    <ChevronDown className="w-4 h-4 text-muted transition-transform group-open:rotate-180" aria-hidden="true" />
                  </span>
                </summary>
                <PastTake n={n} t={t} />
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
};

const bySurah = (takes: CoachTake[]) => {
  const groups = new Map<number, CoachTake[]>();
  [...takes].sort((a, b) => a.t - b.t).forEach(t => { const n = surahOf(t); if (n) groups.set(n, [...(groups.get(n) ?? []), t]); });
  return groups;
};

/** Une sourate du carnet, ouverte sur sa propre page. */
export const SurahPage: React.FC<{ n: number; takes: CoachTake[]; onBack: () => void; openDrill: (id: string) => void; recite: (n: number, from: number, to: number) => void }> = ({ n, takes, ...rest }) => (
  <WithText surahs={[n]} label={`la sourate ${info(n).tr}`}><SurahHistory n={n} takes={bySurah(takes).get(n) ?? []} retries={takes.filter(t => t.kind === 'mot')} {...rest} /></WithText>
);

/** Le carnet : un sceau de cire par jour récité, puis les sourates, la plus récente d'abord. */
export const History: React.FC<{ takes: CoachTake[]; onOpen: (n: number) => void; onBackup: () => void; recite: (n: number, from: number, to: number) => void }> = ({ takes, onOpen, onBackup, recite }) => {
  const groups = bySurah(takes), last = (g: CoachTake[]) => g[g.length - 1].t;
  return (
    <>
      <Chapter title="Mon carnet">Un sceau pour chaque jour récité</Chapter>
      <Weeks times={takes.map(t => t.t)} weeks={groups.size ? 4 : 2} />
      {!groups.size ? (
        <section className="space-y-4">
          <h2>Mes récitations s’écriront ici</h2>
          <p>Récitez une sourate plusieurs fois : vous verrez quels mots vous avez corrigés et lesquels reprendre.</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => recite(1, 1, 7)}>Commencer par Al-Fâtiha</button>
            <button className="btn btn-secondary" onClick={onBackup}>Retrouver mon historique</button>
          </div>
        </section>
      ) : (
        <>
          <h2>Mes récitations</h2>
          <Toc>
            {[...groups].sort((a, b) => last(b[1]) - last(a[1])).map(([n, g]) => {
              const words = track(g, n), todo = words.filter(x => !x.fixed).length, fixed = words.length - todo;
              return <Entry key={n} title={info(n).tr} text={`${plural(g.length, 'récitation')}, ${dayTime(last(g))}`} onClick={() => onOpen(n)}
                side={todo ? <em className="text-bad">{todo} à reprendre</em> : fixed ? <em className="text-good">{plural(fixed, 'corrigée')}</em> : undefined} />;
            })}
          </Toc>
          <p className="zy-sub bk-foot">L'historique reste sur cet appareil, dans ce navigateur. Votre voix n'est gardée que sur les mots manqués : réécoutez-la en touchant le mot dans le mushaf, ou ici, dans une sourate. Pour ne rien perdre, <button className="underline" onClick={onBackup}>gardez-en une copie</button> de temps en temps.</p>
        </>
      )}
    </>
  );
};
