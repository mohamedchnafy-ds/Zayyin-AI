import React, { useMemo } from 'react';
import { BookOpen, Mic, Settings, Timer, Waves } from 'lucide-react';
import { fr } from '../coach/feedback';
import { DRILLS, RULES } from '../coach/rules';
import { summarise } from '../coach/summary';
import { info } from '../coach/text';
import { Bar, Card, Figure, GoldPill, Hero, IconButton, Label, MainButton, Ring, RoundButton, Shortcut, StatePill } from '../design/components';
import type { CoachTake } from '../types/tajweed';

const STATE = { review: 'À revoir', doing: 'En cours', done: 'Acquis' } as const;
const VOICE = DRILLS.find(d => d.id === 'tenue')!;
const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? 's' : ''}`;

export const Home: React.FC<{
  takes: CoachTake[]; onRecite: () => void; onResume: (surah: number, from: number, to: number) => void;
  onDrill: (id: string) => void; onSurahs: () => void; onSettings: () => void;
}> = ({ takes, onRecite, onResume, onDrill, onSurahs, onSettings }) => {
  const s = useMemo(() => summarise(takes), [takes]), r = s.resume;
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <main className="zy-screen zy-grid zy-home">
      <Hero label={today} title={<>Embellissez votre <em>récitation</em></>}
        text="Récitez le passage de votre choix. La sourate est reconnue et vos erreurs s’affichent."
        pill={s.streak > 1 && <GoldPill>{s.streak} jours de suite</GoldPill>}
        actions={<><IconButton icon={BookOpen} label="Choisir une sourate" onClick={onSurahs} /><IconButton icon={Settings} label="Réglages" onClick={onSettings} /></>}>
        <MainButton icon={Mic} onClick={onRecite}>Réciter</MainButton>
      </Hero>

      {r ? (
        <Card label="Reprendre">
          <div className="zy-resume-head"><Label>Reprendre</Label><StatePill state={r.state}>{STATE[r.state]}</StatePill></div>
          <div className="zy-resume-body">
            <div>
              <h2 className="zy-h">{info(r.surah).tr}</h2>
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
              {s.breath !== null && <Figure value={`${fr(s.breath)} s`} legend="plus long souffle" />}
            </div>
          </div>
        </Card>
      )}

      <Shortcut icon={Timer} title={s.drill.n} text={s.drillWhy ?? `${RULES[s.drill.r!]?.t ?? 'Une règle'}, avec un chronomètre`} onClick={() => onDrill(s.drill.id)} />
      <Shortcut icon={Waves} title={VOICE.n} text={VOICE.goal!} onClick={() => onDrill(VOICE.id)} />
    </main>
  );
};
