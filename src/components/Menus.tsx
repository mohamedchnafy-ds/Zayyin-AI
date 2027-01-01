import React from 'react';
import { ArrowLeftRight, AudioLines, Eye, Minus, Plus, Settings2 as GearMark } from 'lucide-react';
import { previewChime } from '../coach/chime';
import { RECITERS } from '../coach/reciters';
import { Act, Choices, Flip, PopPart } from '../design/hold';
import { Segmented } from '../design/components';
import { type Gloss, LISTENING, type Prefs, usePrefs, type Veil } from '../services/prefs';
import { BEATS, nearBeat } from './HoldMadd';

/* Ce que chaque bouton garde sous l'appui long. Tout se trouve aussi dans les réglages. */

export const SPEEDS = [{ id: '0.6', label: '0,6' }, { id: '0.8', label: '0,8' }, { id: '1', label: '1' }, { id: '1.25', label: '1,25' }];
export const TIMES = [{ id: '1', label: '1 fois' }, { id: '2', label: '2' }, { id: '3', label: '3' }, { id: '0', label: 'Sans fin' }];
export const REPLAYS = [{ id: '0.5', label: 'Lente' }, { id: '0.75', label: 'Posée' }, { id: '1', label: 'Normale' }];
export const GLOSSES: { id: Gloss; name: string; text: string }[] = [
  { id: 'deux', name: 'Les mots et le verset', text: 'Chaque mot, puis la traduction entière' },
  { id: 'mots', name: 'Mot à mot seulement', text: 'Pour apprendre le vocabulaire' },
  { id: 'verset', name: 'Le verset seulement', text: 'Pour lire le sens d’une traite' },
];
export const VEILS: { id: Veil; name: string; text: string }[] = [
  { id: 'tout', name: 'Tout le texte', text: 'Entièrement de mémoire' },
  { id: 'alterne', name: 'Un mot sur deux', text: 'Le reste vous guide' },
  { id: 'fin', name: 'La fin des versets', text: 'Les premiers mots restent' },
  { id: 'lettre', name: 'Tout sauf la première lettre', text: 'Un indice sur chaque mot' },
  { id: 'flou', name: 'Texte flou', text: 'On le devine sans le lire' },
];
/** Quatre mots en miniature : ce que cette façon de cacher laisse voir. */
export const VeilPicture: React.FC<{ veil: Veil }> = ({ veil }) => <span className="bk-mini" data-veil={veil} dir="rtl" aria-hidden="true"><i /><i /><i /><i /></span>;

const AllOf: React.FC<{ onAll?: () => void }> = ({ onAll }) => (onAll ? <div className="bk-pop-foot"><Act icon={GearMark} name="Tous les réglages" onClick={onAll} /></div> : null);

const SheikhChoice: React.FC<{ onPicked?: () => void }> = ({ onPicked }) => {
  const { prefs, setPrefs } = usePrefs();
  return <Choices label="Cheikh" options={RECITERS.map(r => ({ id: r.id, name: r.name }))} value={prefs.reciter} onPick={reciter => { setPrefs({ reciter }); onPicked?.(); }} />;
};
const Speed: React.FC = () => { const { prefs, setPrefs } = usePrefs(); return <PopPart title="Vitesse du cheikh"><Segmented label="Vitesse du cheikh" options={SPEEDS} value={String(prefs.speed)} onChange={v => setPrefs({ speed: +v })} /></PopPart>; };

/** Un verset par le cheikh : qui, et à quelle vitesse. compare : on s'y mesure, la vitesse ne change rien. */
export const SheikhMenu: React.FC<{ compare?: boolean }> = ({ compare }) => <><SheikhChoice />{!compare && <Speed />}</>;

/** Écouter la page : qui, à quelle vitesse, et comment répéter. */
export const ListenMenu: React.FC<{ onAll?: () => void }> = ({ onAll }) => {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <SheikhChoice />
      <Speed />
      <PopPart title="Chaque verset"><Segmented label="Combien de fois chaque verset" options={TIMES} value={String(prefs.repeat)} onChange={v => setPrefs({ repeat: +v })} /></PopPart>
      <Flip name="Me laisser répéter" text="Il se tait après chaque verset" on={prefs.gap} set={gap => setPrefs({ gap })} />
      <AllOf onAll={onAll} />
    </>
  );
};

/** Cacher : quoi, et que faire quand on se trompe. on, set : le texte de cet écran. */
export const HideMenu: React.FC<{ on: boolean; set: (on: boolean) => void; /** L'écran sait s'arrêter sur une erreur. */ live?: boolean; /** Ce qui est caché ici, si ce n'est pas le réglage. */ now?: Veil; onAll?: () => void }> = ({ on, set, live, now, onAll }) => {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <Choices label="Ce qu'on cache" options={VEILS.map(v => ({ ...v, show: <VeilPicture veil={v.id} /> }))} value={on ? now ?? prefs.veil : null} onPick={veil => { setPrefs({ veil }); set(true); }} />
      {on && (now ?? prefs.veil) === 'alterne' && <Act icon={ArrowLeftRight} name="Échanger les mots cachés" onClick={() => { setPrefs({ veil: 'alterne', odd: !prefs.odd }); set(true); }} />}
      {on && <Act icon={Eye} name="Montrer le texte" onClick={() => set(false)} />}
      {live && <Stopping />}
      <AllOf onAll={onAll} />
    </>
  );
};
const Stopping: React.FC = () => {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <Flip name="M'arrêter si je me trompe" text="Jusqu'à ce que le mot soit repris" on={prefs.strict} set={strict => setPrefs(strict ? { strict, ...LISTENING } : { strict })} />
      {prefs.strict && <Flip name="Me prévenir par un son" on={prefs.chime} set={chime => { setPrefs({ chime }); if (chime) previewChime(); }} />}
    </>
  );
};

export const SenseMenu: React.FC<{ onAll?: () => void }> = ({ onAll }) => {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <Choices label="Ce que montre le sens" options={GLOSSES} value={prefs.gloss} onPick={gloss => setPrefs({ gloss })} />
      <Flip name="Couleurs du tajwid" text="Sur la page" on={prefs.colors} set={colors => setPrefs({ colors })} />
      <Flip name="Expliquer chaque règle" text="Depuis le début, quand on touche un mot" on={prefs.beginner} set={beginner => setPrefs({ beginner })} />
      <AllOf onAll={onAll} />
    </>
  );
};

const Step: React.FC<{ name: string; value: number; min: number; max: number; set: (n: number) => void }> = ({ name, value, min, max, set }) => (
  <div className="bk-pop-step" role="group" aria-label={name}>
    <span>{name}</span>
    <button aria-label={`${name} : un verset avant`} disabled={value <= min} onClick={() => set(value - 1)}><Minus size={18} /></button><b aria-live="polite">{value}</b>
    <button aria-label={`${name} : un verset après`} disabled={value >= max} onClick={() => set(value + 1)}><Plus size={18} /></button>
  </div>
);
/** Le micro : quoi réciter, et ce que l'app fait pendant ce temps. range : le passage, quand on peut le changer. */
export const MicMenu: React.FC<{ range?: { from: number; to: number; first: number; last: number; set: (p: { from?: number; to?: number }) => void }; live?: boolean; /** Dans un défi, la lecture est toujours corrigée. */ quiz?: boolean; onAll?: () => void; children?: React.ReactNode }> = ({ range, live, quiz, onAll, children }) => {
  const { prefs, setPrefs } = usePrefs(), { tajwid, misread, count } = prefs;
  return (
    <>
      {range && <PopPart title="Ce que je récite"><div className="bk-pop-steps"><Step name="Du" value={range.from} min={range.first} max={range.to} set={from => range.set({ from })} /><Step name="au" value={range.to} min={range.from} max={range.last} set={to => range.set({ to })} /></div></PopPart>}
      {range && <Flip name="De mémoire" text="Le texte se montre quand vous le dites" on={prefs.hide} set={hide => setPrefs(hide ? { hide, ...LISTENING } : { hide })} />}
      {live && <Stopping />}
      <PopPart title="Ce que l'app corrige">
        {!quiz && <Flip name="La lecture" on={misread} set={on => setPrefs(on ? { misread: on } : { misread: on, hide: false, strict: false })} />}
        <Flip name="Le tajwid" on={tajwid} set={on => setPrefs({ tajwid: on })} />
      </PopPart>
      {range && <Flip name="Compter les temps" text="Pour tenir les madds" on={count} set={on => setPrefs({ count: on })} />}
      {range && count && <PopPart title="Mon rythme"><Segmented label="Mon rythme" options={BEATS} value={nearBeat(prefs.beat)} onChange={b => setPrefs({ beat: +b })} /></PopPart>}
      {children}
      <AllOf onAll={onAll} />
    </>
  );
};

/** Se réécouter. */
export const ReplayMenu: React.FC = () => {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <PopPart title="Vitesse de ma voix"><Segmented label="Vitesse de ma voix" options={REPLAYS} value={String(prefs.replay)} onChange={v => setPrefs({ replay: +v })} /></PopPart>
      <Flip name="Garder ma voix sur mes erreurs" text="Sur cet appareil seulement" on={prefs.voice} set={voice => setPrefs({ voice })} />
    </>
  );
};
/** Ma voix : à qui la comparer. */
export const VoiceMenu: React.FC<{ onDuo?: () => void }> = ({ onDuo }) => <><PopPart title="Comparer à"><SheikhChoice /></PopPart>{onDuo && <Act icon={AudioLines} name="Poser ma mélodie sur la sienne" onClick={onDuo} />}<ReplayMenu /></>;

const PAPERS = [{ id: 'auto', label: 'Auto' }, { id: 'jour', label: 'Jour' }, { id: 'nuit', label: 'Nuit' }] as { id: Prefs['paper']; label: string }[];
/** L'engrenage : ce qu'on change le plus souvent, sans ouvrir les réglages. */
export const LookMenu: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { prefs, setPrefs } = usePrefs();
  return (
    <>
      <PopPart title="Papier"><Segmented label="Papier" options={PAPERS} value={prefs.paper} onChange={paper => setPrefs({ paper })} /></PopPart>
      <Flip name="Couleurs du tajwid" on={prefs.colors} set={colors => setPrefs({ colors })} />
      <Flip name="Agrandir le verset récité" on={prefs.lens} set={lens => setPrefs({ lens })} />
      {children}
    </>
  );
};
