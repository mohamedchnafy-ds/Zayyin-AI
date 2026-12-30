import React, { useMemo } from 'react';
import { BookOpen, Ear, Mic, Settings, Timer } from 'lucide-react';
import { fr } from '../coach/feedback';
import { DRILLS, Drill, RULES } from '../coach/rules';
import { summarise } from '../coach/summary';
import { fragment, info } from '../coach/text';
import { Count, Spark, Weeks } from '../design/alive';
import { Bar, Card, Figure, Hero, IconButton, Label, MainButton, Ring, RoundButton, StatePill, Tile } from '../design/components';
import type { CoachTake } from '../types/tajweed';
import { VOICE_ICON } from './drillIcons';
import { Arabic } from './MushafPage';

const STATE = { review: 'À revoir', doing: 'En cours', done: 'Acquis' } as const;
const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;

export const Home: React.FC<{
  takes: CoachTake[]; onRecite: () => void; onResume: (surah: number, from: number, to: number) => void;
  onDrill: (id: string) => void; onSurahs: () => void; onSettings: () => void;
}> = ({ takes, onRecite, onResume, onDrill, onSurahs, onSettings }) => {
  const s = useMemo(() => summarise(takes), [takes]), r = s.resume;
  const breaths = useMemo(() => takes.flatMap(t => (t.kind === 'passage' && t.breath !== undefined ? [t.breath] : [])).slice(-20), [takes]);
  // L'exercice conseillé d'abord, puis la voix : c'est elle que l'on travaille chaque jour.
  const today4: Drill[] = [s.drill, ...DRILLS.filter(d => d.g === 'voix' && d.id !== s.drill.id)];
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <main className="zy-screen zy-grid zy-home">
      <Hero label={today} title={<>Embellissez votre <em>récitation</em></>}
        text="Récitez le passage de votre choix. La sourate est reconnue et vos erreurs s’affichent."
        pill={takes.length > 0 && <><Weeks times={takes.map(t => t.t)} />{s.streak > 1 && <p className="zy-streak"><b><Count value={s.streak} /></b> jours de suite</p>}</>}
        actions={<><IconButton icon={BookOpen} label="Choisir une sourate" onClick={onSurahs} /><IconButton icon={Settings} label="Réglages" onClick={onSettings} /></>}>
        <MainButton icon={Mic} onClick={onRecite}>Réciter</MainButton>
      </Hero>

      {r ? (
        <Card label="Reprendre">
          <div className="zy-resume-head"><Label>Reprendre</Label><StatePill state={r.state}>{STATE[r.state]}</StatePill></div>
          <div className="zy-resume-body">
            <div>
              <h2 className="zy-h zy-both">{info(r.surah).tr}<i lang="ar" dir="rtl">{info(r.surah).ar}</i></h2>
              <p className="zy-sub">{r.from === r.to ? `Verset ${r.from}` : `Versets ${r.from} à ${r.to}`}, {r.when}{r.todo > 0 && <><br />{plural(r.todo, 'mot')} à reprendre</>}</p>
            </div>
            <RoundButton icon={Mic} label={`Reprendre ${info(r.surah).tr}`} onClick={() => onResume(r.surah, r.from, r.to)} />
          </div>
          <Bar value={r.recited / r.count} label="Part de la sourate récitée" />
          <p className="zy-sub" style={{ marginTop: 10 }}>{r.recited} versets récités sur {r.count}</p>
        </Card>
      ) : (
        <Card label="Premier passage" wide>
          <Label>Pour commencer</Label>
          <div className="zy-resume-body" style={{ marginBottom: 0 }}>
            <div><h2 className="zy-h">{info(1).tr}</h2><p className="zy-sub">7 versets, le passage idéal pour un premier essai</p></div>
            <RoundButton icon={Mic} label={`Commencer par ${info(1).tr}`} onClick={() => onResume(1, 1, 7)} />
          </div>
        </Card>
      )}

      {s.tracked > 0 && (
        <Card label="Progrès">
          <Label>Erreurs corrigées</Label>
          <div className="zy-progress" style={{ marginTop: 16 }}>
            <Ring value={s.fixed / s.tracked} label="Erreurs corrigées" />
            <div className="zy-figures">
              <Figure value={`${s.fixed} sur ${s.tracked}`} legend="mots corrigés" />
              {s.breath !== null && <Figure value={<Count value={s.breath} show={n => `${fr(n)} s`} />} legend="plus long souffle" />}
            </div>
          </div>
          {breaths.length > 2 && <><Spark values={breaths} /><p className="zy-sub zy-under-spark">Votre souffle, au fil des récitations</p></>}
        </Card>
      )}

      <section className="zy-wide" aria-label="À travailler aujourd'hui">
        <h2 className="zy-h">À travailler aujourd'hui</h2>
        <div className="zy-rail">
          {today4.map((d, i) => (
            <Tile key={d.id} icon={VOICE_ICON[d.id] ?? (d.ear ? Ear : Timer)} title={d.n} text={(!i && s.drillWhy) || d.goal || RULES[d.r!].t} onClick={() => onDrill(d.id)}
              art={d.w && <span className="ar" dir="rtl" lang="ar">{fragment(d.w).map((w, k) => <React.Fragment key={k}>{k > 0 && ' '}<Arabic word={w} /></React.Fragment>)}</span>} />
          ))}
        </div>
      </section>
    </main>
  );
};
