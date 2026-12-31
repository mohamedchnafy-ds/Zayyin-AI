import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { still } from '../design/motion';

const OPEN = 850; // millisecondes : la couverture tourne, puis s'efface
const star = (n: number, R: number, r: number, cx: number, cy: number) => Array.from({ length: n * 2 }, (_, i) => {
  const a = ((i * 180) / n - 90) * (Math.PI / 180), q = i % 2 ? r : R;
  return `${(cx + q * Math.cos(a)).toFixed(1)},${(cy + q * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const GOLD = '#d9ae4a', RED = '#a51d2a', X = 170, Y = 250;

/**
 * La couverture : lapis, or et rouge, comme une reliure ancienne. Au lancement elle s'ouvre seule, ou dès qu'on la touche.
 * shut : on a refermé le livre ; il reste alors fermé jusqu'à ce qu'on le touche.
 */
export const Cover: React.FC<{ shut: boolean; onOpened: () => void }> = ({ shut, onOpened }) => {
  const [state, setState] = useState<'shut' | 'opening' | 'gone' | 'closing'>('shut');
  useEffect(() => {
    if (state === 'gone' || (state === 'shut' && shut)) return;
    const wait = state === 'closing' ? 30 : state === 'shut' ? (still() ? 300 : 900) : still() ? 250 : OPEN;
    const t = setTimeout(() => { if (state === 'opening') { setState('gone'); onOpened(); } else setState(state === 'closing' ? 'shut' : 'opening'); }, wait);
    return () => clearTimeout(t);
  }, [state, shut]);
  // Refermer : la couverture part ouverte, puis se rabat.
  useLayoutEffect(() => { if (shut) setState('closing'); }, [shut]);
  const open = () => { if (state === 'shut') setState('opening'); };
  const art = useMemo(() => (
    <>
      <svg viewBox="0 0 340 500" preserveAspectRatio="none" fill="none" stroke={GOLD}>
        <rect x="10" y="12" width="304" height="476" strokeWidth="2.5" /><rect x="16" y="19" width="292" height="462" />
        {[[22, 26, 0], [302, 26, 90], [302, 474, 180], [22, 474, 270]].map(([x, y, a]) => (
          <g key={a} transform={`translate(${x} ${y}) rotate(${a})`} fill={GOLD} stroke="none"><path d="M0 0H62Q58 10 46 13Q50 26 32 28Q28 50 13 46Q10 58 0 62Z" /><path d="M6 6H36Q32 20 20 20Q20 32 6 36Z" fill={RED} /></g>
        ))}
      </svg>
      <svg viewBox="0 0 340 500"><g transform="translate(15 27) scale(.88)">
        {([[128, 0.86, RED], [116, 0.7, '#1f49a8'], [96, 0.76, '#0c1d4d']] as const).map(([r, k, c]) => <polygon key={r} points={star(16, r, r * k, X, Y)} fill={c} stroke={GOLD} strokeWidth="1.6" />)}
        {Array.from({ length: 16 }, (_, i) => <g key={i} transform={`rotate(${i * 22.5} ${X} ${Y})`}><path d={`M${X} ${Y - 122}q13 -20 0 -44q-13 24 0 44z`} fill={GOLD} /><circle cx={X} cy={Y - 103} r="2.6" fill="#f4d98c" /></g>)}
        <circle cx={X} cy={Y} r="72" fill="#0c1d4d" stroke={GOLD} strokeWidth="1.5" />
        {/* L'étoile du mushaf, traversée par la ligne d'une voix : le logo */}
        <g transform={`translate(${X - 52} ${Y - 52}) scale(1.04)`} fill="none" stroke="#f4d98c" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
          <rect x="22" y="22" width="56" height="56" /><rect x="22" y="22" width="56" height="56" transform="rotate(45 50 50)" /><path d="M32 54C37 54 38 42 43 42S49 60 54 60S60 46 68 46" />
        </g>
      </g></svg>
    </>
  ), []);
  if (state === 'gone') return null;
  return (
    <div className={`bk-cover ${state === 'opening' ? 'bk-opening' : state === 'closing' ? 'bk-opening bk-closing' : ''}`} aria-hidden={!shut} onClick={open}>
      <div className="bk-vol"><span className="bk-in" /><span className="bk-ribbon" /><div className="bk-front">{art}</div></div>
      {shut && <button autoFocus className="bk-open">Touchez le livre pour l’ouvrir</button>}
    </div>
  );
};
