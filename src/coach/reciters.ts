import { createContext, useContext } from 'react';

/** Les cheikhs à écouter, verset par verset, chez EveryAyah. Tous récitent selon Hafs. */
export const RECITERS = [
  { id: 'husary', name: 'Mahmoud Khalil Al-Husary', short: 'Al-Husary', folder: 'Husary_128kbps' },
  { id: 'muaiqly', name: 'Maher Al-Muaiqly', short: 'Al-Muaiqly', folder: 'MaherAlMuaiqly128kbps' },
] as const;
export type ReciterId = typeof RECITERS[number]['id'];

export const ReciterContext = createContext<ReciterId>('husary');

/** Le cheikh choisi dans les réglages, Al-Husary à défaut. */
export const useReciter = () => {
  const id = useContext(ReciterContext), { short, folder } = RECITERS.find(r => r.id === id) ?? RECITERS[0];
  const url = (s: number, v: number) => `https://everyayah.com/data/${folder}/${String(s).padStart(3, '0')}${String(v).padStart(3, '0')}.mp3`;
  return { short, url };
};
