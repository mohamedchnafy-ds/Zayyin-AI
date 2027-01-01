import React, { useMemo } from 'react';
import { ChevronsLeft, ChevronsRight, History as Clock } from 'lucide-react';
import { surahOf } from '../coach/history';
import { info, juzOf, PAGE_COUNT, pageOf } from '../coach/text';
import { Act, PopPart } from '../design/hold';
import type { CoachTake } from '../types/tajweed';

const RECENT = 3;
/** Sous le nom de la sourate : les dernières récitées, et de quoi avancer d'une sourate ou d'un juz. */
export const GoTo: React.FC<{ takes: CoachTake[]; surah: number; page: number; goPage: (p: number) => Promise<boolean>; open: (s: number, n: number) => Promise<void> }> = ({ takes, surah, page, goPage, open }) => {
  const last = useMemo(() => [...new Set([...takes].reverse().map(surahOf).filter(n => n && n !== surah))].slice(0, RECENT) as number[], [takes, surah]);
  const go = (s: number) => void open(s, 1).catch(() => undefined), juz = juzOf(page);
  const start = (j: number) => { let p = 1; while (p < PAGE_COUNT && juzOf(p) < j) p++; return p; };
  return (
    <>
      {surah < 114 && <Act icon={ChevronsLeft} name={info(surah + 1).tr} text={`Sourate suivante, page ${pageOf(surah + 1, 1)}`} onClick={() => go(surah + 1)} />}
      {surah > 1 && <Act icon={ChevronsRight} name={info(surah - 1).tr} text={`Sourate précédente, page ${pageOf(surah - 1, 1)}`} onClick={() => go(surah - 1)} />}
      {juz < 30 && <Act icon={ChevronsLeft} name={`Juz ${juz + 1}`} text={`Page ${start(juz + 1)}`} onClick={() => void goPage(start(juz + 1))} />}
      {last.length > 0 && <PopPart title="Récitées récemment">{last.map(n => <Act key={n} icon={Clock} name={info(n).tr} onClick={() => go(n)} />)}</PopPart>}
    </>
  );
};
