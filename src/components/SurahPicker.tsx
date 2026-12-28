import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RotateCcw, Search } from 'lucide-react';
import { findSurahs, hasText, info, loadPage, loadText, pageOf } from '../coach/text';
import { Modal } from './ui';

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
  if (!failed) return <p className="text-center text-muted py-16" role="status">Je charge {label}…</p>;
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

/** Les 114 sourates, par numéro ou par nom. La sourate choisie est chargée avant que la liste se ferme. */
export const SurahPicker: React.FC<{ value: number; disabled?: boolean; onPick: (n: number) => void }> = ({ value, disabled, onPick }) => {
  const [open, setOpen] = useState(false), [asked, setAsked] = useState('');
  const [loading, setLoading] = useState<number | null>(null), [failed, setFailed] = useState(false);
  const list = useMemo(() => findSurahs(asked), [asked]);
  const close = () => { setOpen(false); setAsked(''); setLoading(null); setFailed(false); };
  const pick = async (n: number) => {
    setLoading(n); setFailed(false);
    try { await loadPage(pageOf(n, 1)); onPick(n); close(); } catch { setLoading(null); setFailed(true); }
  };
  const now = info(value);
  return (
    <>
      <button disabled={disabled} aria-haspopup="dialog" onClick={() => setOpen(true)}
        className="h-11 -ml-2 px-2 rounded-xl font-display text-lg flex items-center gap-1.5 min-w-0 disabled:opacity-50">
        <span className="truncate">{now.n}. {now.tr}</span><ChevronDown className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
      </button>
      <Modal isOpen={open} onClose={close} title="Choisir une sourate" maxWidth="max-w-lg">
        <label className="sticky top-0 z-10 bg-card pb-3 block">
          <span className="sr-only">Chercher une sourate</span>
          <span className="flex items-center gap-2 h-11 rounded-xl border border-line px-3"><Search className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            <input type="search" className="w-full bg-transparent text-base outline-none" placeholder="Nom ou numéro" value={asked} onChange={e => setAsked(e.target.value)} /></span>
        </label>
        {failed && <p role="alert" className="well p-3 mb-3 text-sm">Cette sourate n'a pas pu se charger. Vérifiez votre connexion, puis réessayez.</p>}
        {!list.length && <p className="text-muted py-6 text-center">Aucune sourate à ce nom. Essayez son numéro.</p>}
        <ul className="divide-y divide-line">
          {list.map(s => (
            <li key={s.n}>
              <button className={`w-full py-3 px-2 flex items-center gap-3 text-left rounded-lg ${s.n === value ? 'bg-lapis-bg' : ''}`} aria-current={s.n === value || undefined}
                ref={el => { if (s.n === value && !asked) el?.scrollIntoView({ block: 'center' }); }} disabled={loading !== null} onClick={() => void pick(s.n)}>
                <span className="w-8 shrink-0 text-right tabular-nums text-muted">{s.n}</span>
                <span className="flex-1 min-w-0"><b className="block font-display text-[17px] font-normal">{s.tr}</b>
                  <span className="block text-sm text-muted">{loading === s.n ? 'Je charge la sourate…' : `${s.fr}, ${s.count} versets`}</span></span>
                <span className="font-ui-ar text-xl shrink-0" lang="ar" dir="rtl">{s.ar}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
};
