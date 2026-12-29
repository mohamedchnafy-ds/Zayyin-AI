import { createContext, useContext } from 'react';
import type { Clip } from './player';
import abkar from './abkar.json';

const pad = (n: number) => String(n).padStart(3, '0');
/** EveryAyah : un fichier par verset. */
const everyAyah = (folder: string) => (s: number, v: number): Clip => ({ src: `https://everyayah.com/data/${folder}/${pad(s)}${pad(v)}.mp3` });
/** MP3Quran : un fichier par sourate, et les bornes de chaque verset en centièmes de seconde (scripts/build_abkar.py). */
const inSurah = (folder: string, times: number[][]) => (s: number, v: number): Clip =>
  ({ src: `https://cdn.mp3quran.net/audio/${folder}/${pad(s)}.mp3`, from: times[s - 1][2 * v - 2] / 100, to: times[s - 1][2 * v - 1] / 100 });

/** Les cheikhs à écouter, verset par verset. Tous récitent selon Hafs. */
export const RECITERS = [
  { id: 'husary', name: 'Mahmoud Khalil Al-Husary', short: 'Al-Husary', clip: everyAyah('Husary_128kbps') },
  { id: 'muaiqly', name: 'Maher Al-Muaiqly', short: 'Al-Muaiqly', clip: everyAyah('MaherAlMuaiqly128kbps') },
  { id: 'dossari', name: 'Yasser Ad-Dossari', short: 'Ad-Dossari', clip: everyAyah('Yasser_Ad-Dussary_128kbps') },
  { id: 'abkar', name: 'Idriss Abkar', short: 'Abkar', clip: inSurah('idrees-abkar/r1', abkar) },
] as const;
export type ReciterId = typeof RECITERS[number]['id'];

export const ReciterContext = createContext<ReciterId>('husary');

/** Le cheikh choisi dans les réglages, Al-Husary à défaut. */
export const useReciter = () => {
  const id = useContext(ReciterContext);
  return RECITERS.find(r => r.id === id) ?? RECITERS[0];
};
