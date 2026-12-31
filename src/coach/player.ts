/** Le son d'un verset. from, to : ses bornes en secondes, quand le fichier contient toute la sourate. */
export interface Clip { src: string; from?: number; to?: number }

/** Un seul son à la fois : quand celui-ci part, le précédent se tait. */
let sounding: HTMLAudioElement | null = null;
export function solo(a: HTMLAudioElement) {
  a.addEventListener('play', () => { if (sounding !== a) sounding?.pause(); sounding = a; });
  return a;
}

/** Lit les versets first à last. onVerse reçoit le verset en cours, puis null à la fin ou à l'arrêt. Rend de quoi arrêter. */
export function playVerses(clip: (v: number) => Clip, first: number, last: number, onVerse: (v: number | null) => void, onFail: () => void): () => void {
  const audio = solo(new Audio());
  let v = first, now = clip(v), over = false;
  const stop = () => {
    if (over) return;
    over = true; clearInterval(watch); audio.pause(); onVerse(null);
  };
  const load = () => {
    // « #t » place la lecture avant le premier son ; onloadedmetadata s'en assure.
    audio.src = now.from ? `${now.src}#t=${now.from}` : now.src;
    audio.play().catch(() => { if (!over) { stop(); onFail(); } });
  };
  const next = () => {
    if (over) return;
    if (v >= last) return stop();
    const before = now; now = clip(++v); onVerse(v);
    if (now.src !== before.src) load();
    // Même fichier : la récitation continue, sauf si un long passage (une reprise) sépare les deux versets.
    else if (Math.abs(now.from! - before.to!) > 1.5) audio.currentTime = now.from!;
  };
  audio.onloadedmetadata = () => { if (now.from && Math.abs(audio.currentTime - now.from) > 0.3) audio.currentTime = now.from; };
  audio.onended = next;
  audio.onpause = () => { if (!audio.ended) stop(); };
  const watch = setInterval(() => { if (now.to && !audio.seeking && audio.currentTime >= now.to) next(); }, 40);
  onVerse(v); load();
  return stop;
}
