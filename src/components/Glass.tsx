import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { ChevronLeft, X } from 'lucide-react';
import { useSmoothHeight } from '../design/alive';
import { IconButton } from '../design/components';
import { useDrawer } from '../design/drawer';
import { Trace, useArrival } from '../design/lively';

/** Reçoit la plaque ouverte, ou rien : la page glisse pour que le mot expliqué reste visible au-dessus. */
export type Panel = (el: HTMLElement | null) => void;

/** Une plaque de verre posée sur la page, sans la cacher ni la bloquer. */
export const Glass: React.FC<React.PropsWithChildren<{ label: string; color?: string; onClose: () => void; panel?: Panel; /** Change avec le contenu : la hauteur suit en douceur. */ content?: string }>> = ({ label, color, onClose, panel, content, children }) => {
  const close = useRef(onClose), own = useRef<HTMLElement>(null);
  useDrawer('glass', own, own, onClose);
  useSmoothHeight(own, content);
  useArrival(own);
  close.current = onClose;
  useLayoutEffect(() => { panel?.(own.current); return () => panel?.(null); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[aria-modal="true"]')) close.current(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return <section ref={own} className="zy-glass zy-paper" role="dialog" aria-label={label} style={color ? { '--zy-tone': color } as React.CSSProperties : undefined}><i className="zy-grab" aria-hidden="true" />{children}<Trace /></section>;
};

/** L'en-tête d'une plaque ouverte depuis une autre : la flèche y ramène, la croix ferme tout. */
export const GlassTop: React.FC<React.PropsWithChildren<{ title: string; text?: string; back: string; onBack: () => void; onClose: () => void }>> = ({ title, text, back, onBack, onClose, children }) => (
  <header className="zy-glass-top">
    <IconButton icon={ChevronLeft} label={back} onClick={onBack} />
    <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
    {children}
    <IconButton icon={X} label="Fermer" onClick={onClose} />
  </header>
);
