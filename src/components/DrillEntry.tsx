import React from 'react';
import { Drill, RULES } from '../coach/rules';
import { Entry } from '../design/components';
import { Fragment } from './MushafPage';

/** Le geste de la voix, noté à la plume : une ligne tenue, une fin pleine, trois reprises, une montée. */
const STROKES: Record<string, React.ReactNode> = {
  tenue: <path d="M4 16H76" />,
  souffle: <path d="M4 14.500Q40 12 76 11V21Q40 20 4 17.500Z" fill="currentColor" strokeWidth="1" />,
  ancre: <path d="M4 16H22M31 16H49M58 16H76" />,
  glisse: <path d="M4 26C22 26 26 6 40 6S58 26 76 26" />,
};
export const Stroke: React.FC<{ id: string }> = ({ id }) => STROKES[id] ? <svg className="bk-stroke" viewBox="0 0 80 32" aria-hidden="true">{STROKES[id]}</svg> : null;

/** Un exercice, comme une ligne de chapitre : son nom, son but, et à droite le mot ou le geste travaillé. */
export const DrillEntry: React.FC<{ drill: Drill; why?: string | null; onClick: () => void }> = ({ drill: d, why, onClick }) => (
  <Entry title={d.n} name={`Commencer : ${d.n}`} text={why || d.goal || RULES[d.r!].t} onClick={onClick}
    side={d.w ? <span className="ar" dir="rtl" lang="ar"><Fragment drill={d} /></span> : <Stroke id={d.id} />} />
);
