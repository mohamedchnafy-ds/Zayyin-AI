import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Mic, Pause, Play, RotateCcw, Snail, Square, Upload } from 'lucide-react';
import { playVerses } from '../coach/player';
import { useReciter } from '../coach/reciters';
import { Hold } from '../design/hold';
import { usePrefs } from '../services/prefs';
import { ListenMenu, ReplayMenu } from './Menus';
import type { Take } from '../coach/useTake';
import { VoiceLine } from '../coach/VoiceLine';
import { VoiceHalo } from '../design/alive';
import { BigAction, ToolButton } from '../design/components';

export const ImportButton: React.FC<{ take: Take; className: string; onPicked?: () => void }> = ({ take, className, onPicked }) => {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className={className} onClick={() => file.current?.click()}><Upload className="w-4 h-4" />Importer</button>
      <input ref={file} type="file" accept="audio/*,video/mp4,video/quicktime" className="hidden" aria-label="Importer un enregistrement"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { take.importFile(f); onPicked?.(); } }} />
    </>
  );
};

/** Le dernier mot de la prise, à réécouter au ralenti. */
export const endOf = ({ result }: Take) => (result ? Math.max(0, (result.phrases[result.phrases.length - 1]?.b ?? result.dur) - 1.3) : 0);

/** Panneau d'enregistrement d'un exercice. bare : les boutons sont ailleurs, au bas de la note. */
export const Recorder: React.FC<{ take: Take; beat?: number; slowTail?: boolean; bare?: boolean; startLabel: string }> = ({ take, beat, slowTail, bare, startLabel }) => {
  const { prefs: { replay } } = usePrefs(), { state, result, seconds } = take, recording = state === 'recording';
  const light = 'btn btn-stage-quiet';
  const clock = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  return (
    <section
      aria-label="Enregistrement"
      className="scroll-mt-24 border border-line rounded-card bg-card p-5 space-y-4"
    >
      {!result && !bare && <div className="relative flex justify-center">{recording && <span className="zy-big-halo"><VoiceHalo level={take.level} /></span>}<BigAction icon={recording ? Square : Mic} label={recording ? 'Terminer' : startLabel} disabled={state === 'analysing'} onClick={recording ? take.stop : () => void take.start()} /></div>}
      {result && <VoiceLine take={take} height={200} />}
      <p className="text-center text-sm text-muted" aria-live="polite">
        {recording ? clock
          : state === 'analysing' ? 'Analyse en cours…'
          : result ? 'Touchez la ligne pour réécouter un endroit précis. Les zones claires sont les sons tenus.'
          : "La ligne de votre voix se dessinera ici, du grave en bas à l'aigu en haut."}
      </p>
      {recording && <VoiceLine take={take} height={160} />}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {recording && beat && <span aria-hidden="true" className="w-3.5 h-3.5 rounded-full bg-current" style={{ opacity: seconds % beat < 0.14 ? 1 : 0.25 }} />}
        {result && !bare && <button className="btn btn-stage !h-[54px] !px-7 !text-[16.5px]" disabled={state === 'analysing'} onClick={recording ? take.stop : () => void take.start()}>
          {recording ? <Square className="w-4 h-4 fill-current" /> : result ? <RotateCcw className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {recording ? 'Terminer' : result ? 'Recommencer' : startLabel}
        </button>}
        {result && !bare && <Hold title="Me réécouter" menu={<ReplayMenu />}><button className={light} onClick={() => take.play(undefined, replay)}>{take.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}{take.isPlaying ? 'Pause' : 'Tout écouter'}</button></Hold>}
        {result && !bare && <button className={light} onClick={() => take.play(slowTail ? endOf(take) : 0, 0.5)}><Snail className="w-4 h-4" />Au ralenti</button>}
        {!recording && !bare && <ImportButton take={take} className={light} />}
      </div>
      {take.error && <p role="alert" className="bk-alert">{take.error}</p>}
    </section>
  );
};

/** Écoute du cheikh choisi, verset après verset. */
export const Sheikh: React.FC<{ s: number; from: number; to: number; stopWhen: boolean; icon?: boolean; onVerse?: (v: number | null) => void; /** Pour lancer l'écoute d'ailleurs, à partir d'un verset. */ play?: React.RefObject<((from: number, to: number) => void) | null>; onAll?: () => void }> = ({ s, from, to, stopWhen, icon, onVerse, play, onAll }) => {
  const { short, clip } = useReciter(), { prefs } = usePrefs(), how = useRef(prefs);
  how.current = prefs;
  const halt = useRef<() => void>(undefined);
  const [now, setNow] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const stop = () => halt.current?.();
  useEffect(() => stop, [s, from, to, short]);
  useEffect(() => { if (stopWhen) stop(); }, [stopWhen]);
  useEffect(() => onVerse?.(now), [now]);
  const start = (a = from, b = to) => { stop(); setFailed(false); halt.current = playVerses(v => clip(s, v), a, b, setNow, () => setFailed(true), undefined, () => how.current); };
  if (play) play.current = start;
  if (icon) return (
    <Hold title="Écouter" menu={<ListenMenu onAll={onAll} />} off={stopWhen}><ToolButton icon={now ? Pause : Headphones} text={now ? 'Arrêter' : failed ? 'Réessayer' : 'Écouter'} on={!!now} disabled={stopWhen} onClick={now ? stop : () => start()}
      label={now ? `Arrêter ${short}, verset ${now}` : failed ? 'Écoute indisponible, réessayer' : `Écouter ${short}`} /></Hold>
  );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Hold title="Écouter" menu={<ListenMenu />} off={stopWhen}><button className="btn btn-secondary" disabled={stopWhen} onClick={now ? stop : () => start()}>
        {now ? <Pause className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}{now ? `Verset ${now}` : `Écouter ${short}`}
      </button></Hold>
      {failed && <span className="text-sm text-muted">Écoute indisponible sans connexion.</span>}
    </div>
  );
};
