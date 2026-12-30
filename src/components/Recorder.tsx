import React, { useEffect, useRef, useState } from 'react';
import { Headphones, Mic, Pause, Play, RotateCcw, Snail, Square, Upload } from 'lucide-react';
import { playVerses } from '../coach/player';
import { useReciter } from '../coach/reciters';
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

/** Panneau d'enregistrement d'un exercice. Sous le résultat d'une récitation (dock), une simple barre collée en bas ; pendant la récitation, c'est PageDock. */
export const Recorder: React.FC<{ take: Take; dock?: boolean; /** Une action plus forte est à l'écran : le bouton reste discret. */ quiet?: boolean; beat?: number; slowTail?: boolean; startLabel: string; children?: React.ReactNode }> = ({ take, dock, quiet, beat, slowTail, startLabel, children }) => {
  const { state, result, seconds } = take, recording = state === 'recording', bar = dock;
  const light = `btn btn-stage-quiet ${bar ? 'btn-icon shrink-0' : ''}`;
  const hide = bar ? 'sr-only' : '';
  const clock = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  const tail = () => (result!.phrases[result!.phrases.length - 1]?.b ?? result!.dur) - 1.3;
  return (
    <section
      aria-label="Enregistrement"
      className={`scroll-mt-24 border border-line ${bar ? 'rounded-full p-1.5 bg-[var(--zy-bar)] backdrop-blur-xl' : 'rounded-card bg-card p-5 space-y-4'} ${dock ? 'sticky bottom-[max(12px,env(safe-area-inset-bottom))] z-20 shadow-[var(--zy-float)]' : ''}`}
    >
      {!bar && !result && <div className="relative flex justify-center">{recording && <span className="zy-big-halo"><VoiceHalo level={take.level} /></span>}<BigAction icon={recording ? Square : Mic} label={recording ? 'Terminer' : startLabel} disabled={state === 'analysing'} onClick={recording ? take.stop : () => void take.start()} /></div>}
      {!bar && result && <VoiceLine take={take} height={200} />}
      <p className={`text-center text-sm text-muted ${bar ? 'hidden' : ''}`} aria-live="polite">
        {recording ? clock
          : state === 'analysing' ? 'Analyse en cours…'
          : result ? 'Touchez la ligne pour réécouter un endroit précis. Les zones claires sont les sons tenus.'
          : "La ligne de votre voix se dessinera ici, du grave en bas à l'aigu en haut."}
      </p>
      {!bar && recording && <VoiceLine take={take} height={160} />}
      <div className={`flex ${bar ? '' : 'flex-wrap'} items-center justify-center ${bar ? 'gap-1.5' : 'gap-2'}`}>
        {recording && beat && <span aria-hidden="true" className="w-3.5 h-3.5 rounded-full bg-current" style={{ opacity: seconds % beat < 0.14 ? 1 : 0.25 }} />}
        {(bar || result) && <button className={`btn ${quiet ? 'btn-stage-quiet' : 'btn-stage'} ${bar ? 'mr-auto !px-4' : '!h-[54px] !px-7 !text-[16.5px]'}`} disabled={state === 'analysing'} onClick={recording ? take.stop : () => void take.start()}>
          {recording ? <Square className="w-4 h-4 fill-current" /> : result ? <RotateCcw className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {recording ? 'Terminer' : result ? 'Recommencer' : startLabel}
        </button>}
        {result && <button className={light} onClick={() => take.play()}>{take.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}<span className={hide}>{take.isPlaying ? 'Pause' : 'Tout écouter'}</span></button>}
        {result && <button className={light} onClick={() => take.play(slowTail ? Math.max(0, tail()) : 0, 0.5)}><Snail className="w-4 h-4" /><span className={hide}>Au ralenti</span></button>}
        {!recording && !bar && <ImportButton take={take} className={light} />}
        {children}
      </div>
      {take.error && <p role="alert" className="mt-1.5 rounded-2xl bg-bad-bg text-ink text-sm p-3">{take.error}</p>}
    </section>
  );
};

/** Écoute du cheikh choisi, verset après verset. */
export const Sheikh: React.FC<{ s: number; from: number; to: number; stopWhen: boolean; icon?: boolean; onVerse?: (v: number | null) => void }> = ({ s, from, to, stopWhen, icon, onVerse }) => {
  const { short, clip } = useReciter();
  const halt = useRef<() => void>(undefined);
  const [now, setNow] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const stop = () => halt.current?.();
  useEffect(() => stop, [s, from, to, short]);
  useEffect(() => { if (stopWhen) stop(); }, [stopWhen]);
  useEffect(() => onVerse?.(now), [now]);
  const start = () => { setFailed(false); halt.current = playVerses(v => clip(s, v), from, to, setNow, () => setFailed(true)); };
  if (icon) return (
    <ToolButton icon={now ? Pause : Headphones} text={now ? 'Arrêter' : failed ? 'Réessayer' : 'Écouter'} on={!!now} disabled={stopWhen} onClick={now ? stop : start}
      label={now ? `Arrêter ${short}, verset ${now}` : failed ? 'Écoute indisponible, réessayer' : `Écouter ${short}`} />
  );
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn btn-secondary" disabled={stopWhen} onClick={now ? stop : start}>
        {now ? <Pause className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}{now ? `Verset ${now}` : `Écouter ${short}`}
      </button>
      {failed && <span className="text-sm text-muted">Écoute indisponible sans connexion.</span>}
    </div>
  );
};
