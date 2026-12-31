import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, RotateCcw, Search } from 'lucide-react';
import { findSurahs, hasText, info, loadPage, loadText, pageOf } from '../coach/text';
import { Sheet } from '../design/components';
import { SurahTitle } from './MushafPage';
import { Logo } from './ui';

/** Attend le texte de ces sourates avant d'afficher son contenu. label : ce qui se charge, « la page 3 ». */
export const WithText: React.FC<{ surahs: number[]; label: string; children: React.ReactNode }> = ({ surahs, label, children }) => {
  const [, refresh] = useState(0), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0), key = surahs.join();
  useEffect(() => {
    let alive = true;
    setFailed(false);
    Promise.all(surahs.map(loadText)).then(() => { if (alive) refresh(x => x + 1); }, () => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [key, attempt]);
  if (surahs.every(hasText)) return <>{children}</>;
  if (!failed) return <div className="zy-opening" role="status"><Logo className="zy-opening-logo" /><span className="sr-only">Je charge {label}…</span></div>;
  return (
    <div className="well p-5 m-4 space-y-3" role="alert">
      <p><b>Je n'ai pas pu charger {label}.</b> Vérifiez votre connexion, puis réessayez.</p>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => setAttempt(attempt + 1)}><RotateCcw className="w-4 h-4" />Réessayer</button>
        <button className="btn btn-secondary" onClick={() => location.reload()}>Recharger la page</button>
      </div>
    </div>
  );
};

/** Les 114 sourates, par numéro ou par nom. La sourate choisie est chargée avant que la feuille se ferme. */
export const SurahSheet: React.FC<{ value: number; onPick: (n: number) => void; onClose: () => void }> = ({ value, onPick, onClose }) => {
  const [asked, setAsked] = useState(''), [loading, setLoading] = useState<number | null>(null), [failed, setFailed] = useState(false);
  const list = useMemo(() => findSurahs(asked), [asked]);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const pick = async (n: number) => {
    setLoading(n); setFailed(false);
    try { await loadPage(pageOf(n, 1)); if (open.current) { onPick(n); onClose(); } } catch { setLoading(null); setFailed(true); }
  };
  return (
      <Sheet onClose={onClose} title="Choisir une sourate">
        <label className="sticky -top-px z-10 bg-card pt-1 pb-3 block">
          <span className="sr-only">Chercher une sourate</span>
          <span className="field flex items-center gap-2"><Search className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            <input type="search" className="w-full bg-transparent text-base outline-none" placeholder="Nom ou numéro" value={asked} onChange={e => setAsked(e.target.value)} /></span>
        </label>
        {failed && <p role="alert" className="well p-3 mb-3 text-sm">Cette sourate n'a pas pu se charger. Vérifiez votre connexion, puis réessayez.</p>}
        {!list.length && <p className="text-muted py-6 text-center">Aucune sourate à ce nom. Essayez son numéro.</p>}
        <ul className="-mx-2">
          {list.map(s => (
            <li key={s.n}>
              <button className={`row !px-3 !py-2.5 rounded-2xl ${s.n === value ? 'bg-gilt-soft' : ''}`} aria-current={s.n === value || undefined}
                ref={el => { if (s.n === value && !asked) el?.scrollIntoView({ block: 'center' }); }} disabled={loading !== null} onClick={() => void pick(s.n)}>
                <span className="w-7 shrink-0 text-sm tabular-nums text-muted">{s.n}</span>
                <span className="flex-1 min-w-0"><b className="block font-display text-[17px]">{s.tr}</b>
                  <span className="block text-sm text-muted">{loading === s.n ? 'Je charge la sourate…' : `${s.fr === s.tr ? '' : `${s.fr}, `}${s.count} versets`}</span></span>
                <span className="font-ui-ar text-[22px] shrink-0" lang="ar" dir="rtl"><SurahTitle n={s.n} /></span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
  );
};

/** Le nom de la sourate ouverte, en grand au milieu de l'en-tête ; il ouvre la liste. place : ce qui est écrit dessous. */
export const SurahPicker: React.FC<{ value: number; place: React.ReactNode; disabled?: boolean; onPick: (n: number) => void }> = ({ value, place, disabled, onPick }) => {
  const [open, setOpen] = useState(false), now = info(value);
  return (
    <>
      <button disabled={disabled} aria-haspopup="dialog" onClick={() => setOpen(true)} className="zy-surah zy-press">
        <span><b key={`b${value}`} className="zy-arrive">{now.tr}</b><i key={`i${value}`} className="zy-arrive" lang="ar" dir="rtl"><SurahTitle n={value} /></i><ChevronDown className="w-4 h-4 text-muted" strokeWidth={2.4} aria-hidden="true" /></span>
        <small key={typeof place === 'string' ? place.replace(/\d+ %/, '') : ''} className="zy-soft">{place}</small>
      </button>
      {open && <SurahSheet value={value} onPick={onPick} onClose={() => setOpen(false)} />}
    </>
  );
};
