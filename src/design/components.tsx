import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, LucideIcon, X } from 'lucide-react';
import { Count, SwapIcon, VoiceHalo } from './alive';
import { useDrawer } from './drawer';
import { Motion } from './motion';
import './design.css';
import './livre.css';

/** Une seule famille d'icônes, au trait. */
export const Icon: React.FC<{ of: LucideIcon; size?: number }> = ({ of: Of, size = 21 }) => <Of size={size} strokeWidth={1.7} aria-hidden="true" />;

export const Label: React.FC<React.PropsWithChildren> = ({ children }) => <p className="zy-label">{children}</p>;
export const Card: React.FC<React.PropsWithChildren<{ label: string; wide?: boolean }>> = ({ label, wide, children }) => (
  <section className={`zy-card ${wide ? 'zy-wide' : ''}`} aria-label={label}>{children}</section>
);

export type State = 'doing' | 'review' | 'done' | 'error';
export const GoldPill: React.FC<React.PropsWithChildren> = ({ children }) => <span className="zy-pill zy-pill-gold">{children}</span>;
export const StatePill: React.FC<React.PropsWithChildren<{ state: State }>> = ({ state, children }) => (
  <span className="zy-pill zy-pill-state" style={{ '--zy-tone': `var(--zy-${state})` } as React.CSSProperties}>{children}</span>
);

export const IconButton: React.FC<{ icon: LucideIcon; label: string; onClick: () => void }> = ({ icon, label, onClick }) => (
  <button className="zy-iconbtn zy-press" aria-label={label} onClick={onClick}><Icon of={icon} /></button>
);
/** L'action forte : une seule par écran. */
export const MainButton: React.FC<React.PropsWithChildren<{ icon?: LucideIcon; disabled?: boolean; onClick: () => void }>> = ({ icon, disabled, onClick, children }) => (
  <button className="zy-main zy-press" disabled={disabled} onClick={onClick}>{icon && <Icon of={icon} />}{children}</button>
);
export const RoundButton: React.FC<{ icon: LucideIcon; label: string; onClick: () => void }> = ({ icon, label, onClick }) => (
  <button className="zy-round zy-press" aria-label={label} onClick={onClick}><Icon of={icon} size={25} /></button>
);
/** La grande action centrale, pour l'écran où elle domine. */
export const BigAction: React.FC<{ icon: LucideIcon; label: string; disabled?: boolean; onClick: () => void }> = ({ icon, label, disabled, onClick }) => (
  <button className="zy-big zy-press" aria-label={label} disabled={disabled} onClick={onClick}><Icon of={icon} size={52} /></button>
);

/** La carte principale : un seul mot du titre, entre <em>, est doré. */
export const Hero: React.FC<{ label: string; title: React.ReactNode; text: string; pill?: React.ReactNode; actions?: React.ReactNode; children?: React.ReactNode }> = ({ label, title, text, pill, actions, children }) => (
  <header className="zy-hero zy-desk">
    <div className="zy-hero-top"><Label>{label}</Label><div className="zy-icons">{actions}</div></div>
    <h1 className="zy-hero-title">{title}</h1>
    <p className="zy-hero-text">{text}</p>
    {pill && <div style={{ marginBottom: 20 }}>{pill}</div>}
    {children}
  </header>
);

const R = 57, ROUND = 2 * Math.PI * R;
/** value : de 0 à 1. */
export const Ring: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="zy-ring" role="img" aria-label={`${label} : ${Math.round(value * 100)} %`}>
    <svg viewBox="0 0 128 128" width="128" height="128">
      <circle cx="64" cy="64" r={R} />
      {value > 0 && <circle cx="64" cy="64" r={R} transform="rotate(-90 64 64)" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - value)} style={{ '--from': ROUND } as React.CSSProperties} />}
    </svg>
    <b><Count value={value * 100} show={n => `${Math.round(n)} %`} /></b>
  </div>
);
export const Figure: React.FC<{ value: React.ReactNode; legend: string }> = ({ value, legend }) => (
  <div><p className="zy-key">{value}</p><p className="zy-sub">{legend}</p></div>
);
export const Bar: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="zy-bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ width: `${value ? Math.max(2, value * 100) : 0}%` }} />
  </div>
);

/** side : un complément à droite, avant le chevron. */
export const Shortcut: React.FC<{ icon: LucideIcon; title: string; text: string; name?: string; side?: React.ReactNode; onClick: () => void }> = ({ icon, title, text, name, side, onClick }) => (
  <button className="zy-card zy-shortcut zy-press" aria-label={name} onClick={onClick}>
    <span className="zy-tile"><Icon of={icon} size={22} /></span>
    <span><b>{title}</b><span className="zy-sub">{text}</span></span>
    {side}
    <span className="zy-sub"><Icon of={ChevronRight} size={18} /></span>
  </button>
);

export interface Tab<T extends string> { id: T; label: string; icon: LucideIcon }
/**
 * Quatre onglets au plus. L'indicateur s'étire comme une goutte d'un onglet à l'autre.
 * away : la barre s'efface partout, ou seulement sur téléphone, pour laisser la place à la page.
 */
export function TabBar<T extends string>({ tabs, value, away, onChange }: { tabs: Tab<T>[]; value: T; away?: 'all' | 'phone'; onChange: (id: T) => void }) {
  const bar = useRef<HTMLElement>(null), drop = useRef<HTMLSpanElement>(null), spring = useRef<Motion<'x'>>(null);
  useLayoutEffect(() => {
    const el = drop.current!, nav = bar.current!;
    const goal = () => nav.querySelector<HTMLElement>('[aria-current] span')!.getBoundingClientRect().left - nav.getBoundingClientRect().left - nav.clientLeft;
    // La goutte s'étire selon sa vitesse ; touchée en route, elle repart d'où elle est.
    if (spring.current) spring.current.go({ x: goal() }, { response: 0.36, damping: 0.86 });
    else {
      spring.current = new Motion({ x: goal() }, ({ x }, { x: v }) => {
        const long = Math.min(56, Math.abs(v) * 0.045), thin = long * 0.18;
        Object.assign(el.style, { transform: `translate(${x - long / 2}px, ${thin / 2}px)`, width: `${48 + long}px`, height: `${36 - thin}px` });
      });
      spring.current.set({});
    }
    const place = () => { if (!spring.current!.moving) spring.current!.set({ x: goal() }); };
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [value]);
  return (
    <>
      <div className={`zy-fade ${away ? `zy-away-${away}` : ''}`} aria-hidden="true" />
      <nav ref={bar} className={`zy-tabs ${away ? `zy-away-${away}` : ''}`} aria-label="Écrans">
        <span ref={drop} className="zy-drop" aria-hidden="true" />
        {tabs.map(t => (
          <button key={t.id} className="zy-tab" aria-current={t.id === value ? 'page' : undefined} onClick={() => onChange(t.id)}>
            <span><Icon of={t.icon} size={22} /></span>{t.label}
          </button>
        ))}
      </nav>
    </>
  );
}

/** Le titre d'un écran : grand en haut, il passe dans une barre de verre quand le contenu monte. back : l'écran d'où l'on vient. */
export const ScreenTitle: React.FC<{ title: string; back?: { to: string; label: string; onClick: () => void } }> = ({ title, back }) => {
  const head = useRef<HTMLHeadingElement>(null), [under, setUnder] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setUnder(!e.isIntersecting && e.boundingClientRect.top < 100), { rootMargin: '-52px 0px 0px' });
    io.observe(head.current!);
    return () => io.disconnect();
  }, []);
  return (
    <>
      <div className={`zy-top ${under ? 'zy-top-on' : ''} ${back ? 'zy-top-back' : ''}`}>
        {back && <button className="zy-back zy-press" aria-label={back.label} onClick={back.onClick}><Icon of={ChevronLeft} size={24} />{back.to}</button>}
        <b aria-hidden="true">{title}</b>
      </div>
      <h1 ref={head} className="zy-title">{title}</h1>
    </>
  );
};

/** Une liste groupée : une seule carte, des lignes séparées par un filet. */
export const List: React.FC<React.PropsWithChildren> = ({ children }) => <div className="zy-list">{children}</div>;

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

/** Une carte d'exercice, à faire glisser avec ses voisines. art : le mot travaillé, ou rien. */
export const Tile: React.FC<{ icon: LucideIcon; title: string; text: string; art?: React.ReactNode; onClick: () => void }> = ({ icon, title, text, art, onClick }) => (
  <button className="zy-card zy-press zy-slide" aria-label={`Commencer : ${title}`} onClick={onClick}>
    <span className="zy-slide-art">{art ?? <Icon of={icon} size={44} />}</span>
    <b>{title}</b><span className="zy-sub">{text}</span>
  </button>
);

/** Le logo, sceau doré toujours au même endroit : il lance la récitation, puis l'arrête. */
export const SealButton: React.FC<{ state: 'idle' | 'on' | 'wait'; label: string; level: React.RefObject<number>; onClick: () => void }> = ({ state, label, level, onClick }) => (
  <button className={`zy-seal zy-seal-${state} zy-press`} aria-label={label} disabled={state === 'wait'} onClick={onClick}>
    {state === 'on' && <><VoiceHalo level={level} /><i className="zy-ripple" aria-hidden="true" /></>}
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g className="zy-seal-star"><rect x="17" y="17" width="66" height="66" rx="9" /><rect x="17" y="17" width="66" height="66" rx="9" transform="rotate(45 50 50)" /></g>
      <path pathLength="1" d="M25 55C32 55 33 41 40 41S48 62 55 62S62 46 75 46" />
      <rect className="zy-seal-stop" x="37" y="37" width="26" height="26" rx="5" />
    </svg>
  </button>
);
