import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

/** L'étoile du mushaf (rub el hizb), traversée par la ligne d'une voix. */
export const Logo: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
    <rect x="22" y="22" width="56" height="56" /><rect x="22" y="22" width="56" height="56" transform="rotate(45 50 50)" />
    <path d="M32 54C37 54 38 42 43 42S49 60 54 60S60 46 68 46" />
  </svg>
);

/** Fenêtre modale sobre, commune aux dialogues. */
export const Modal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  maxWidth?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ isOpen, onClose, title, subtitle, maxWidth = 'max-w-2xl', children, footer }) => {
  // La page derrière ne défile pas tant que la fenêtre est ouverte.
  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);
  if (!isOpen) return null;
  // Hors de la page : un parent animé ou masqué décalerait la fenêtre.
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/45 animate-fade"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : undefined}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col bg-card text-ink rounded-t-[30px] sm:rounded-[30px] overflow-hidden animate-enter`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 pt-6 pb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl leading-tight">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="btn btn-secondary !w-9 !h-9 !p-0 shrink-0" aria-label="Fermer">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="px-5 sm:px-6 pb-[max(24px,env(safe-area-inset-bottom))] overflow-y-auto flex-1">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-line flex justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
};
