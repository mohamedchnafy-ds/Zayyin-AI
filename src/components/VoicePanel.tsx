import React, { useMemo, useState } from 'react';
import { ChevronDown, Headphones, Pause, Play, Snail, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { Analysis } from '../coach/dsp';
import { fr, passageFeedback, soundWarning } from '../coach/feedback';
import { cutsIn } from '../coach/melody';
import { modelOf } from '../coach/verse';
import { useReciter } from '../coach/reciters';
import { changeSince } from '../coach/history';
import { DRILLS, FAMILY_COLOR, RULES } from '../coach/rules';
import { info } from '../coach/text';
import type { Take } from '../coach/useTake';
import { around, Beat, ChartWord, Pin, Span, VoiceChart, ZOOM } from '../coach/VoiceChart';
import type { Check } from '../coach/words/align';
import { isFault, shortBeats } from '../coach/words/remarks';
import type { Ear } from '../coach/words/useReading';
import { IconButton } from '../design/components';
import { Hold } from '../design/hold';
import { usePrefs } from '../services/prefs';
import { ReplayMenu, SheikhMenu } from './Menus';
import type { CoachTake } from '../types/tajweed';
import { SinceLast } from './CoachHistory';
import { SelfCheck, Stats } from './CoachParts';
import { Glass, Panel } from './Glass';
import { colorIn, momentIn, nameIn, ReadingNotes, spelled } from './ResultBoard';

/** Sa voix, dans le même panneau que les mots : la page corrigée reste dessous, et le mot entendu s'y allume. */
export const VoicePanel: React.FC<{
  take: Take; result: Analysis; ear: Ear; surahNumber: number; current: CoachTake; takes: CoachTake[]; rules: { id: string; verses: number[] }[]; panel: Panel;
  onClose: () => void; /** Une erreur touchée sur la ligne s'explique comme sur la page. */ onPin: (c: Check) => void; onSelf: (rule: string, ok: boolean) => void; openDrill: (id: string) => void; /** Poser sa mélodie sur celle du cheikh. */ onDuo: () => void;
}> = ({ take, result, ear, surahNumber, current, takes, rules, panel, onClose, onPin, onSelf, openDrill, onDuo }) => {
  const { prefs } = usePrefs(), { words, faults, doubts, known } = ear, [view, setView] = useState<Span | null>(null), [more, setMore] = useState(false);
  const [first, last] = current.passage!.split(':')[1].split('-').map(Number);
  const sheikh = modelOf(useReciter(), surahNumber), feedback = passageFeedback(result, known ? cutsIn(ear.said, words, result.phrases) : 0), warning = soundWarning(result);
  const change = useMemo(() => (current.words ? changeSince(takes, current) : null), [takes, current]);
  const previous = [...takes].reverse().find(x => x.t < current.t && x.passage === current.passage);

  const order = [...faults, ...doubts].sort((x, y) => x.t - y.t), colors = new Map<number, string>();
  [...faults, ...doubts].forEach(c => { if (!colors.has(c.word)) colors.set(c.word, colorIn(ear, c)); });
  let n = 0;
  const pins: Pin[] = order.map(c => {
    const sure = isFault(c), label = sure ? String(++n) : '?';
    return { t: c.t, span: momentIn(ear, c), color: colorIn(ear, c), label, name: `${sure ? `Erreur ${label}` : 'À vérifier'} : ${nameIn(ear, c)}, verset ${words[c.word].n}` };
  });
  const chartWords: ChartWord[] = ear.said.map(s => ({ span: [s.a, s.b], text: spelled(words[s.word].word), verse: words[s.word].n, color: colors.get(s.word) }));
  // Les temps ne sont écrits que sur un madd trop court : au-dessus, la mesure est trop large pour être donnée en temps.
  const beats: Beat[] = [
    ...faults.filter(c => 'stz'.includes(c.kind) && c.ratio).map(c => { const [a, b] = momentIn(ear, c); return { t: (a + b) / 2, text: `≈ ${shortBeats(c)} temps`, color: colorIn(ear, c) }; }),
    ...result.holds.filter(h => h.dur >= 0.6).map(h => ({ t: (h.a + h.b) / 2, text: `${fr(h.dur)} s` })),
  ];
  const heard = rules.map(r => ({ ...r, verses: r.verses.filter(v => v >= first && v <= last) })).filter(r => r.id !== 'madd_2' && r.verses.length);
  /** Reprendre où l'on s'est arrêté, ou au début une fois la fin atteinte. */
  const from = () => { const t = take.audio.current?.currentTime ?? 0; return t < result.dur - 0.2 ? t : 0; };

  return (
    <Glass label="Ma voix" onClose={onClose} panel={panel} content={`${more}`}>
      <header>
        <div><h2>Ma voix</h2><p>{info(surahNumber).tr}, {first === last ? `verset ${first}` : `versets ${first} à ${last}`}</p></div>
        {result.dur > ZOOM && <IconButton icon={view ? ZoomOut : ZoomIn} label={view ? 'Voir toute la récitation' : 'Agrandir la ligne'} onClick={() => setView(view ? null : around(take.audio.current?.currentTime ?? 0, result.dur))} />}
        <IconButton icon={X} label="Fermer" onClick={onClose} />
      </header>
      <div className="zy-glass-body" data-scroll>
        <div className="zy-glass-text bk-voice">
          <VoiceChart take={take} result={result} pins={pins} words={chartWords} beats={beats} height={150} active={null} onPin={k => onPin(order[k])} focus={null} view={view} setView={setView} />
          <p className="text-muted">Touchez la ligne pour vous réécouter{pins.length > 0 && ', un rond pour voir l’erreur'}.</p>
          {warning && <p className="text-muted">{warning}</p>}
          <h3>{feedback.title}</h3>
          <p>{feedback.advice}</p>
          {feedback.drill && <button className="btn btn-secondary justify-self-start" onClick={() => openDrill(feedback.drill!)}>S'exercer : {DRILLS.find(d => d.id === feedback.drill)!.n.toLowerCase()}</button>}
          <button className="zy-glass-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Moins' : 'Toutes les mesures'}<ChevronDown className="w-4 h-4" /></button>
          {more && <>
            <Stats stats={feedback.stats} />
            {previous?.breath !== undefined && previous.range !== undefined && <p className="text-muted">Dernière fois sur ce passage : souffle {fr(previous.breath)} s, étendue {fr(previous.range)} demi-tons.</p>}
            {change && <SinceLast surahNumber={surahNumber} change={change} />}
            {known && <ReadingNotes ear={ear} />}
            {heard.length > 0 && <section>
              <h3>Mon tajwīd, à l'oreille</h3>
              <p className="text-muted">Votre oreille reste le meilleur juge : réécoutez-vous et notez chaque règle.</p>
              <ul>
                {heard.map(r => (
                  <li key={r.id}>
                    <span><b style={{ color: FAMILY_COLOR[RULES[r.id].fam] }}>{RULES[r.id].n}</b><small>Verset{r.verses.length > 1 ? 's' : ''} {r.verses.join(', ')}</small></span>
                    <SelfCheck label={RULES[r.id].n} value={current.self?.[r.id]} onChange={ok => onSelf(r.id, ok)} />
                  </li>
                ))}
              </ul>
            </section>}
          </>}
        </div>
      </div>
      <div className="zy-glass-acts">
        <Hold title="Me réécouter" menu={<ReplayMenu />}><button className="btn btn-primary" onClick={() => { if (take.isPlaying) take.audio.current?.pause(); else take.play(from(), prefs.replay); }}>{take.isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}{take.isPlaying ? 'Pause' : 'Réécouter'}</button></Hold>
        <button className="btn btn-secondary" onClick={() => take.play(from(), 0.5)}><Snail className="w-5 h-5" />Au ralenti</button>
        {ear.said.length > 0 && <Hold title="Comparer ma voix à" menu={<SheikhMenu compare />}><button className="btn btn-secondary" aria-label={`Comparer ma mélodie à celle d’${sheikh.short}`} onClick={onDuo}><Headphones className="w-5 h-5" />{sheikh.short}</button></Hold>}
      </div>
    </Glass>
  );
};
