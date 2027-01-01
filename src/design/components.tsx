import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, LucideIcon, X } from 'lucide-react';
import { SwapIcon, VoiceHalo } from './alive';
import { useDrawer } from './drawer';
import { Hold } from './hold';
import { ink, middle, wave } from './lively';
import './design.css';
import './livre.css';

/** Une seule famille d'icônes, au trait. */
export const Icon: React.FC<{ of: LucideIcon; size?: number }> = ({ of: Of, size = 21 }) => <Of size={size} strokeWidth={1.7} aria-hidden="true" />;

export const IconButton: React.FC<{ icon: LucideIcon; label: string; onClick: () => void }> = ({ icon, label, onClick }) => (
  <button className="zy-iconbtn zy-press" aria-label={label} onClick={onClick}><Icon of={icon} /></button>
);
/** La grande action centrale, pour l'écran où elle domine. */
export const BigAction: React.FC<{ icon: LucideIcon; label: string; disabled?: boolean; onClick: () => void }> = ({ icon, label, disabled, onClick }) => (
  <button className="zy-big zy-press" aria-label={label} disabled={disabled} onClick={onClick}><Icon of={icon} size={52} /></button>
);

export const Figure: React.FC<{ value: React.ReactNode; legend: string }> = ({ value, legend }) => (
  <div><p className="zy-key">{value}</p><p className="zy-sub">{legend}</p></div>
);
/* ---------- Ce qui est écrit dans le livre ---------- */

/** Le frontispice, au-dessus de la première page : lapis et or, couronné de fleurons. */
export const Headpiece: React.FC<React.PropsWithChildren> = ({ children }) => (
  <header className="bk-unwan">
    <svg viewBox="0 0 340 26" preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: 17 }, (_, i) => { const x = i * 20 + 10, tall = i % 2 ? 9 : 1; return <g key={i}><path d={`M${x - 10} 26Q${x - 8} ${tall + 10} ${x} ${tall}Q${x + 8} ${tall + 10} ${x + 10} 26Z`} /><circle cx={x} cy="20" r="2.200" /></g>; })}
    </svg>
    <div>{children}</div>
  </header>
);

/** Le début d'un chapitre. back : la page d'où l'on vient, écrite en tête. */
export const Chapter: React.FC<React.PropsWithChildren<{ title: string; back?: { to: string; label: string; onClick: () => void } }>> = ({ title, back, children }) => (
  <header className="bk-chapter">
    {back && <button className="bk-back zy-press" aria-label={back.label} onClick={back.onClick}><Icon of={ChevronRight} size={20} />{back.to}</button>}
    <h1>{title}</h1>
    {children && <p>{children}</p>}
  </header>
);

/** La fin d'un chapitre. */
export const Fleuron: React.FC = () => (
  <svg className="bk-fleuron" viewBox="0 0 120 40" aria-hidden="true">
    <path d="M60 4Q74 20 60 36Q46 20 60 4Z" /><path d="M78 20Q90 8 116 20Q90 32 78 20Z" /><path d="M42 20Q30 8 4 20Q30 32 42 20Z" />
  </svg>
);

/** Une table des matières : chaque ligne s'ouvre. */
export const Toc: React.FC<React.PropsWithChildren> = ({ children }) => <ul className="bk-toc">{React.Children.map(children, c => c && <li>{c}</li>)}</ul>;
/** Une partie du livre dans la table : son ornement, son titre, puis ses lignes. */
export const Part: React.FC<React.PropsWithChildren<{ n: string; title: string }>> = ({ n, title, children }) => (
  <section className="bk-part" aria-label={title}>
    <h2><svg viewBox="0 0 40 40" aria-hidden="true"><rect x="8" y="8" width="24" height="24" /><rect x="8" y="8" width="24" height="24" transform="rotate(45 20 20)" /><text x="20" y="24.500" textAnchor="middle">{n}</text></svg><span>{title}</span></h2>
    <Toc>{children}</Toc>
  </section>
);
/** Une ligne de la table, des points de conduite, puis le numéro de page ou ce qui est travaillé. */
export const Entry: React.FC<{ title: string; name?: string; text?: string; side?: React.ReactNode; onClick: () => void }> = ({ title, name, text, side, onClick }) => (
  <button aria-label={name} onClick={onClick}>
    <span className="bk-line"><b>{title}</b><i aria-hidden="true" />{side !== undefined && <span>{side}</span>}</span>
    {text && <small>{text}</small>}
  </button>
);

export interface Ribbon<T extends string> { id: T; label: string; /** Ce qui attend dans cette partie. */ badge?: number; /** Ce que propose l'appui long. */ menu?: React.ReactNode }
/**
 * Les rubans cousus au livre : un par partie. Celui de la page ouverte est tiré.
 * away : ils se rangent partout, ou seulement sur téléphone, pour laisser la place à la page.
 */
export function Ribbons<T extends string>({ ribbons, value, away, onChange }: { ribbons: Ribbon<T>[]; value: T; away?: 'all' | 'phone'; onChange: (id: T) => void }) {
  return (
    <nav className={`bk-ribbons ${away ? `zy-away-${away}` : ''}`} aria-label="Parties du livre" style={{ '--n': ribbons.length, '--at': ribbons.findIndex(r => r.id === value) } as React.CSSProperties}>
      {ribbons.map(r => <Hold key={r.id} title={r.label} menu={r.menu} off={!r.menu}><button aria-current={r.id === value ? 'page' : undefined} onClick={() => onChange(r.id)}><span>{r.label}{r.badge ? <i className="bk-wait"><span className="sr-only">, à revoir : </span>{r.badge}</i> : null}</span></button></Hold>)}
      <i className="bk-pearl" aria-hidden="true" />
    </nav>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div className="zy-seg" role="group" aria-label={label} style={{ '--n': options.length, '--at': options.findIndex(o => o.id === value) } as React.CSSProperties}>
      {options.map(o => <button key={o.id} aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}</button>)}
    </div>
  );
}

/** La feuille du bas, commune à tous les dialogues ; au centre sur grand écran. */
export const Sheet: React.FC<React.PropsWithChildren<{ title: string; subtitle?: React.ReactNode; onClose: () => void }>> = ({ title, subtitle, onClose, children }) => {
  const veil = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  useDrawer('sheet', veil, box, onClose);
  close.current = onClose;
  useEffect(() => ink(box.current!.querySelector('[data-scroll]'), { delay: 110 }), []);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    box.current?.focus({ preventScroll: true });
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', key); before?.focus?.({ preventScroll: true }); };
  }, []);
  // Hors de la page : un parent animé ou masqué décalerait la feuille.
  return createPortal(
    <div ref={veil} className="zy-veil" onClick={onClose}>
      <div ref={box} tabIndex={-1} className="zy zy-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <header><i className="zy-grab" aria-hidden="true" /><div><h2 className="zy-h">{title}</h2>{subtitle && <p className="zy-sub">{subtitle}</p>}</div><IconButton icon={X} label="Fermer" onClick={onClose} /></header>
        <div className="zy-sheet-body" data-scroll>{children}</div>
      </div>
    </div>, document.body);
};

export const Toast: React.FC<React.PropsWithChildren> = ({ children }) => <p className="zy-toast" role="status">{children}</p>;

/** Un outil de la barre du bas : une icône et son nom. on : l'outil est en marche. */
export const ToolButton: React.FC<{ icon: LucideIcon; text: string; label: string; on?: boolean; disabled?: boolean; onClick: () => void }> = ({ icon, text, label, on, disabled, onClick }) => (
  <button className={`zy-tool zy-press ${on ? 'zy-tool-on' : ''}`} aria-label={label} disabled={disabled} onClick={onClick}><SwapIcon of={icon} />{text}</button>
);

/** Le sceau de cire et son micro, toujours au même endroit : il lance la récitation, puis l'arrête. */
export const SealButton: React.FC<{ state: 'idle' | 'on' | 'wait'; label: string; level: React.RefObject<number>; onClick: () => void }> = ({ state, label, level, onClick }) => {
  const seal = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (state === 'on' && seal.current) { const at = middle(seal.current); wave(...at, { size: 560 }); wave(...at, { size: 900, delay: 160 }); } }, [state]);
  return (
  <button ref={seal} className={`zy-seal zy-seal-${state} zy-press`} aria-label={label} disabled={state === 'wait'} onClick={onClick}>
    {state === 'on' && <><VoiceHalo level={level} /><i className="zy-ripple" aria-hidden="true" /></>}
    <svg viewBox="0 0 100 100" aria-hidden="true">
      {state === 'idle' && <g className="zy-seal-gleam"><rect pathLength="1" x="17" y="17" width="66" height="66" rx="9" /><rect pathLength="1" x="17" y="17" width="66" height="66" rx="9" transform="rotate(45 50 50)" /></g>}
      <g className="zy-seal-star"><rect x="17" y="17" width="66" height="66" rx="9" /><rect x="17" y="17" width="66" height="66" rx="9" transform="rotate(45 50 50)" /></g>
      <rect className="zy-seal-mic" x="41.5" y="25" width="17" height="31" rx="8.5" />
      <path pathLength="1" d="M33 46.5a17 17 0 0 0 34 0" /><path pathLength="1" d="M50 63.5V74" />
      <rect className="zy-seal-stop" x="37" y="37" width="26" height="26" rx="5" />
    </svg>
  </button>
  );
};
