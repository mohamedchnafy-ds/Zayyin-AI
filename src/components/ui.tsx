import React from 'react';

/** L'étoile du mushaf (rub el hizb), traversée par la ligne d'une voix. */
export const Logo: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 100 100" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
    <rect pathLength="1" x="22" y="22" width="56" height="56" /><rect pathLength="1" x="22" y="22" width="56" height="56" transform="rotate(45 50 50)" />
    <path pathLength="1" d="M32 54C37 54 38 42 43 42S49 60 54 60S60 46 68 46" />
  </svg>
);
