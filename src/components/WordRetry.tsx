import React, { useEffect, useRef, useState } from 'react';
import { Check as Tick, Mic, Minus, Play, Square, X } from 'lucide-react';
import { RULES } from '../coach/rules';
import { LIVE_STEP, Take, useTake } from '../coach/useTake';
import { VoiceLine } from '../coach/VoiceLine';
import type { Check } from '../coach/words/align';
import { remark } from '../coach/words/remarks';
import { around, Verdict } from '../coach/words/retry';
import type { Ear } from '../coach/words/useReading';
import { keepVoice } from '../services/voice';
import type { CoachTake } from '../types/tajweed';
import { FaultyWord } from './CoachHistory';
import { SheikhVerse } from './CoachParts';
import { Hold } from '../design/hold';
import { usePrefs } from '../services/prefs';
import { Glass, GlassTop, Panel } from './Glass';
import { ReplayMenu } from './Menus';
import { DrawnCheck } from '../design/alive';

const LONGEST = 15, QUIET = 1.3, SPOKEN = 0.4; // secondes : durée maximale, silence qui termine, voix attendue avant
const MARK = { ok: [Tick, 'bg-good-bg text-good', 'réussi'], miss: [X, 'bg-bad-bg text-bad', 'manqué'], unclear: [Minus, 'text-muted border border-line', 'non évalué'] } as const;

/** Vrai dès que la voix s'est tue assez longtemps après avoir parlé. */
export function finished(pitches: number[]) {
  const quiet = Math.round(QUIET / LIVE_STEP);
  return pitches.filter(p => !Number.isNaN(p)).length * LIVE_STEP >= SPOKEN && pitches.slice(-quiet).every(Number.isNaN);
}

/** Reprendre un seul mot raté : écouter, redire, savoir tout de suite. */
export const WordRetry: React.FC<{
  c: Check; ear: Ear; surahNumber: number; before: Take; span: [number, number]; panel: Panel; /** Revenir à l'explication du mot. */ onBack: () => void; onClose: () => void; onVerdict: (v: Verdict) => void; save: (t: CoachTake) => void;
}> = ({ c, ear, surahNumber, before, span, panel, onBack, onClose, onVerdict, save }) => {
  const { prefs: { replay } } = usePrefs(), { words, ruleOf, retry } = ear, target = words[c.word], rule = ruleOf(c);
  const [from, to] = around(words.map(w => w.end), c.word);
  const [tries, setTries] = useState<Verdict[]>([]);
  const [last, setLast] = useState<{ verdict: Verdict; check?: Check } | 'failed' | null>(null);
  const alive = useRef(true), turn = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const take = useTake(async r => {
    const sound = take.samples.current, mine = turn.current;
    if (!sound) return;
    try {
      const res = await retry(c, sound, [{ ...r.phrases[0], b: r.phrases[r.phrases.length - 1].b }]);
      if (!alive.current || mine !== turn.current) return;
      setLast(res); setTries(t => [...t, res.verdict]); onVerdict(res.verdict);
      if (res.verdict === 'unclear') return;
      const at = `${target.n}.${target.i}`, k = res.check;
      const t = Date.now(), { a } = r.phrases[0], { b } = r.phrases[r.phrases.length - 1];
      void keepVoice(sound, t, [{ word: `${surahNumber}:${at}`, span: [a, b] }]);
      save({
        t, kind: 'mot', word: `${surahNumber}:${at}`,
        words: k ? { ok: { [at]: '' }, notes: [{ at, kind: k.kind, fault: k.fault, letter: k.letter, ratio: k.ratio, got: k.got, sure: true }] } : { ok: { [at]: c.kind }, notes: [] },
      });
    } catch { if (alive.current && mine === turn.current) setLast('failed'); }
  });
  const recording = take.state === 'recording', waiting = take.state === 'analysing' || (take.state === 'done' && !last);
  useEffect(() => { if (recording && (take.seconds > LONGEST || finished(take.live.current))) take.stop(); }, [take.seconds, recording]);

  const start = () => { turn.current++; before.audio.current?.pause(); setLast(null); void take.start(); };
  const said = last && last !== 'failed' ? last : null;
  const advice = said?.check ? remark(said.check) : remark(c);

  const [tone, head, text] = said?.verdict === 'ok' ? ['text-good', "Cette fois, c'est réussi.", 'Redites-le encore une ou deux fois, puis récitez le verset entier pour confirmer.']
    : said?.verdict === 'miss' ? ['text-bad', 'Pas encore.', <>{advice.heard} <b>{advice.fix}</b></>]
    : said ? ['', "Je n'ai pas pu juger ce mot.", 'Redites tous les mots affichés, sans vous arrêter entre eux.']
    : last === 'failed' ? ['', "L'écoute n'a pas marché.", 'Réessayez. Si cela continue, rechargez la page.'] : [];

  return (
    <Glass label="Reprendre ce mot" onClose={onClose} panel={panel} content={`${take.state} ${tries.length} ${!!last}`}>
      <GlassTop title="Reprendre ce mot" text={rule ? `${RULES[rule].n}, ${RULES[rule].t}` : undefined} back="Revenir à l'explication" onBack={onBack} onClose={onClose} />
      <div className="zy-glass-body" data-scroll>
        <div className="zy-glass-text">
          <p className="ar text-[34px] !leading-[1.8] text-center pb-2" dir="rtl" lang="ar">
            {words.slice(from, to + 1).map((w, k) => (
              <React.Fragment key={k}>
                <span className={from + k === c.word ? 'bk-target' : 'opacity-60'}>{from + k === c.word ? <FaultyWord word={w.word} rule={rule} /> : w.word.parts.map(p => p.t).join('')}</span>{' '}
              </React.Fragment>
            ))}
          </p>
          <div className="min-h-[96px]" aria-live="polite">
            {recording ? <VoiceLine take={take} height={96} />
              : waiting ? <p className="text-center text-muted pt-8">J'écoute…</p>
              : head ? <div className="zy-arrive bk-verdict">{said?.verdict === 'ok' && <DrawnCheck />}<div><b className={tone as string}>{head}</b><p>{text}</p></div></div>
              : <p>{advice.fix} <span className="text-muted">Dites les mots affichés d'une traite ; l'enregistrement s'arrête seul quand vous vous taisez.</span></p>}
          </div>
          {take.error && <p role="alert" className="bk-alert">{take.error}</p>}
          {tries.length > 0 && !recording && (
            <ol className="flex gap-1.5" aria-label="Mes essais, le plus récent à droite">
              {tries.slice(-8).map((v, k) => { const [Icon, tone, label] = MARK[v]; return <li key={k} className={`w-7 h-7 rounded-full flex items-center justify-center ${tone}`}><Icon className="w-4 h-4" aria-hidden="true" /><span className="sr-only">{label}</span></li>; })}
            </ol>
          )}
        </div>
      </div>
      <div className="zy-glass-acts">
        <button className="btn btn-stage" disabled={waiting} onClick={recording ? take.stop : start}>
          {recording ? <Square className="w-5 h-5 fill-current" /> : <Mic className="w-5 h-5" />}{recording ? 'Terminer' : tries.length ? 'Redire' : 'Dire ce mot'}
        </button>
        {!recording && <>
          <Hold title="Me réécouter" menu={<ReplayMenu />}><button className="btn btn-secondary" onClick={() => before.play(Math.max(0, span[0] - 0.4), replay, span[1] + 0.4)}><Play className="w-5 h-5" />Avant</button></Hold>
          {take.result && <Hold title="Me réécouter" menu={<ReplayMenu />}><button className="btn btn-secondary" onClick={() => take.play(0, replay)}><Play className="w-5 h-5" />Après</button></Hold>}
          <SheikhVerse s={surahNumber} v={target.n} short />
        </>}
      </div>
    </Glass>
  );
};
