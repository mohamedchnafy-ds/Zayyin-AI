/** Le son d'un verset. from, to : ses bornes en secondes, quand le fichier contient toute la sourate. */
export interface Clip { src: string; from?: number; to?: number }

/** Un seul son à la fois : quand celui-ci part, le précédent se tait. */
let sounding: HTMLAudioElement | null = null;
export function solo(a: HTMLAudioElement) {
  a.addEventListener('play', () => { if (sounding !== a) sounding?.pause(); sounding = a; });
  return a;
}

/** Comment le cheikh récite ; relu à chaque instant, pour qu'un réglage changé s'entende aussitôt. */
export interface How { speed: number; /** Combien de fois chaque verset ; 0 : sans fin. */ repeat: number; /** Se taire après chaque verset, le temps de le redire. */ gap: boolean }
const PLAIN = (): How => ({ speed: 1, repeat: 1, gap: false });
const ROOM = 1.15, SPARE = 500; // le silence laissé pour répéter : un peu plus long que le verset

/** Lit les versets first à last. onVerse reçoit le verset en cours, puis null à la fin ou à l'arrêt. Rend de quoi arrêter. */
export function playVerses(clip: (v: number) => Clip, first: number, last: number, onVerse: (v: number | null) => void, onFail: () => void, /** Le moment de la lecture, dans le fichier en cours. */ onTime?: (t: number) => void, how: () => How = PLAIN): () => void {
  const audio = solo(new Audio());
  let v = first, now = clip(v), over = false, moving = false, times = 1, waiting = false, hush = 0;
  const pace = () => { const { speed } = how(); audio.defaultPlaybackRate = speed; if (audio.playbackRate !== speed) audio.playbackRate = speed; };
  const stop = () => {
    if (over) return;
    over = true; clearInterval(watch); clearTimeout(hush); audio.pause(); onVerse(null);
  };
  const play = () => { audio.play().catch(() => { if (!over) { stop(); onFail(); } }); };
  const load = () => {
    // « #t » place la lecture avant le premier son ; onloadedmetadata s'en assure.
    moving = true; audio.src = now.from ? `${now.src}#t=${now.from}` : now.src;
    pace(); play();
  };
  /** Le verset est fini : le redire, ou passer au suivant. */
  const go = (again: boolean) => {
    if (over) return;
    // Un autre son est parti pendant le silence : on lui laisse la place.
    if (waiting && sounding !== audio && sounding && !sounding.paused) return stop();
    const still = waiting || audio.paused;
    waiting = false;
    if (again) { times++; audio.currentTime = now.from ?? 0; if (still) { moving = true; play(); } return; }
    const before = now; times = 1; now = clip(++v); onVerse(v);
    if (now.src !== before.src) return load();
    // Même fichier : la récitation continue, sauf si un long passage (une reprise) sépare les deux versets.
    if (still || Math.abs(now.from! - before.to!) > 1.5) audio.currentTime = now.from!;
    if (still) { moving = true; play(); }
  };
  const next = () => {
    if (over || waiting) return;
    const { repeat, gap, speed } = how(), again = !repeat || times < repeat;
    if (!again && v >= last) return stop();
    if (!gap) return go(again);
    const long = ((now.to ?? audio.duration) - (now.from ?? 0)) / speed;
    waiting = moving = true; audio.pause();
    hush = window.setTimeout(() => go(again), (Number.isFinite(long) ? long : 4) * ROOM * 1000 + SPARE);
  };
  audio.onloadedmetadata = () => { if (now.from && Math.abs(audio.currentTime - now.from) > 0.3) audio.currentTime = now.from; };
  audio.onended = next;
  // Passer d'une voix à l'autre met le son en pause un instant : ce n'est pas un arrêt.
  audio.onplaying = () => { moving = false; };
  audio.onpause = () => { if (!audio.ended && !moving) stop(); };
  const watch = setInterval(() => { if (!audio.paused) pace(); if (!audio.seeking && !audio.paused) onTime?.(audio.currentTime); if (now.to && !audio.seeking && !waiting && audio.currentTime >= now.to) next(); }, 40);
  onVerse(v); load();
  return stop;
}
