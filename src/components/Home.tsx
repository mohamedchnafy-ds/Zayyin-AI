import React, { useMemo } from 'react';
import { fr } from '../coach/feedback';
import type { Agenda } from '../coach/review';
import { DRILLS, Drill } from '../coach/rules';
import { summarise } from '../coach/summary';
import { info, pageOf } from '../coach/text';
import { Count, Spark, Weeks } from '../design/alive';
import { Chapter, Entry, Figure, Headpiece, Part, SealButton, Toc } from '../design/components';
import type { CoachTake } from '../types/tajweed';
import { DrillEntry } from './DrillEntry';
import { agendaLine } from './Review';

const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;
const QUIET = { current: 0 };

/** L'ouverture du livre : le frontispice, la récitation, puis le sommaire. */
export const Contents: React.FC<{
  takes: CoachTake[]; agenda: Agenda; onReview: () => void; onSession: () => void; onRecite: () => void; onResume: (surah: number, from: number, to: number) => void;
  onSurahs: () => void; onSettings: () => void; onGo: (id: string) => void; onShut: () => void;
}> = ({ takes, agenda, onReview, onSession, onRecite, onResume, onSurahs, onSettings, onGo, onShut }) => {
  const r = useMemo(() => summarise(takes), [takes]).resume;
  return (
    <>
      <Headpiece><h1>Embellissez votre <em>récitation</em></h1></Headpiece>
      <div className="bk-recite">
        <p><b>Réciter</b>La sourate est reconnue et vos erreurs s’affichent.</p>
        <SealButton state="idle" label="Réciter" level={QUIET} onClick={onRecite} />
      </div>
      <Part n="I" title="Lire et réciter">
        {r ? <Entry title={`Reprendre ${info(r.surah).tr}`} text={`${r.from === r.to ? `Verset ${r.from}` : `Versets ${r.from} à ${r.to}`}, ${r.when}${r.todo ? `, ${plural(r.todo, 'mot')} à reprendre` : ''}`} side={pageOf(r.surah, r.from)} onClick={() => onResume(r.surah, r.from, r.to)} />
          : <Entry title={`Commencer par ${info(1).tr}`} text="7 versets, l’idéal pour un premier essai" side="1" onClick={() => onResume(1, 1, 7)} />}
        <Entry title="Choisir une sourate" side="1 à 604" onClick={onSurahs} />
      </Part>
      <Part n="II" title="Réviser et jouer">
        <Entry title="Ma révision du jour" text={agenda.today.length ? 'Les versets où vous avez hésité' : agendaLine(agenda)} side={agenda.today.length ? <em className="text-gilt">{plural(agenda.today.length, 'verset')}</em> : undefined} onClick={onReview} />
        <Entry title="Mes défis" text="Des cartes à réciter, des questions, des sceaux" side="iii" onClick={() => onGo('defis')} />
        <Entry title="Mes mots difficiles" side="iv" onClick={() => onGo('faibles')} />
      </Part>
      <Part n="III" title="Travailler ma voix">
        <Entry title="Ma séance de 5 minutes" text="La voix, un verset, puis avant et après" onClick={onSession} />
        <Entry title="Embellir la voix" side="v" onClick={() => onGo('voix')} />
        <Entry title="Régler les durées" side="vi" onClick={() => onGo('durees')} />
      </Part>
      <Part n="IV" title="Suivre mon chemin">
        <Entry title="Aujourd’hui" side="ii" onClick={() => onGo('jour')} />
        <Entry title="Mon carnet" text="Toutes mes récitations, sourate par sourate" side="vii" onClick={() => onGo('carnet')} />
        <Entry title="Mes progrès" side="viii" onClick={() => onGo('progres')} />
      </Part>
      <Part n="V" title="Le livre">
        <Entry title="La couverture" onClick={onShut} />
        <Entry title="Réglages" onClick={onSettings} />
      </Part>
    </>
  );
};

/** La page du jour : la semaine en sceaux, ce qu'il faut travailler, ce qui est corrigé. */
export const Today: React.FC<{ takes: CoachTake[]; agenda: Agenda; onReview: () => void; onSession: () => void; onDrill: (id: string) => void }> = ({ takes, agenda, onReview, onSession, onDrill }) => {
  const s = useMemo(() => summarise(takes), [takes]);
  const breaths = useMemo(() => takes.flatMap(t => (t.kind === 'passage' && t.breath !== undefined ? [t.breath] : [])).slice(-20), [takes]);
  // L'exercice conseillé d'abord, puis la voix : c'est elle que l'on travaille chaque jour.
  const drills: Drill[] = [s.drill, ...DRILLS.filter(d => d.g === 'voix' && d.id !== s.drill.id)];
  return (
    <>
      <Chapter title="Aujourd’hui">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}{s.streak > 1 && <>, <Count value={s.streak} /> jours de suite</>}</Chapter>
      <Weeks times={takes.map(t => t.t)} />
      <h2>Ma révision</h2>
      <p>{agendaLine(agenda)}.</p>
      <div className="grid gap-2 my-4">
        {agenda.today.length > 0 && <button className="btn btn-primary w-full !h-[52px]" onClick={onReview}>Réviser {plural(agenda.today.length, 'verset')}</button>}
        <button className={`btn ${agenda.today.length ? 'btn-secondary' : 'btn-primary'} w-full !h-[52px]`} onClick={onSession}>Commencer ma séance de 5 minutes</button>
      </div>
      <h2>À travailler</h2>
      <Toc>{drills.map((d, i) => <DrillEntry key={d.id} drill={d} why={i ? undefined : s.drillWhy} onClick={() => onDrill(d.id)} />)}</Toc>
      {s.tracked > 0 && (
        <>
          <h2>Mes corrections</h2>
          <div className="bk-figures">
            <Figure value={`${s.fixed} sur ${s.tracked}`} legend="mots corrigés" />
            {s.breath !== null && <Figure value={<Count value={s.breath} show={n => `${fr(n)} s`} />} legend="plus long souffle" />}
          </div>
          {breaths.length > 2 && <><Spark values={breaths} /><p className="zy-sub zy-under-spark">Mon souffle, au fil des récitations</p></>}
        </>
      )}
    </>
  );
};
