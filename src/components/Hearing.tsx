import React from 'react';
import type { Take } from '../coach/useTake';
import type { Spoken } from '../coach/words/live';

const BARS = [0.45, 0.75, 1, 0.6]; // des barres inégales, pour qu'on y reconnaisse une voix

/** Pendant la prise : le signe que le micro capte, le temps, et les sons que l'app vient d'entendre. */
export const Hearing: React.FC<{ take: Take; spoken: Spoken[]; note: string; color: (word: number) => string | undefined }> = ({ take, spoken, note, color }) => {
  const s = Math.floor(take.seconds);
  return (
    <div className="zy-hearing">
      <p>
        <span className="zy-level" aria-hidden="true">{BARS.map((b, i) => <i key={i} style={{ transform: `scaleY(${Math.max(0.14, Math.min(1, take.level.current * 1.3) * b)})` }} />)}</span>
        {spoken.length ? "J'entends" : note}<time>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</time>
      </p>
      <div className="ar" dir="rtl" lang="ar" aria-label="Ce que l'app entend">
        <span>{spoken.map((x, i) => <React.Fragment key={i}><span className="zy-word-in" style={{ color: color(x.word) }}>{x.text}</span>{' '}</React.Fragment>)}</span>
      </div>
    </div>
  );
};
