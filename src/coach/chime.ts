/* Le son qui prévient d'une erreur : deux notes de bois, douces et brèves, comme un doigt posé sur la page. */
const NOTES = [[659, 0], [494, 0.13]] as const; // hauteur en hertz, départ en secondes

/** ac : le contexte ouvert dans le geste de l'utilisateur, sinon Safari le laisse muet. */
export function chime(ac: AudioContext, volume = 0.5) {
  const out = ac.createGain();
  out.gain.value = volume; out.connect(ac.destination);
  for (const [hz, at] of NOTES) for (const [k, part] of [[1, 1], [3.01, 0.12]]) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + 0.01 + at;
    o.frequency.value = hz * k;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(part, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.26 / Math.sqrt(k));
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.3);
  }
  setTimeout(() => out.disconnect(), 800);
}

/** Pour l'entendre depuis les réglages. */
export function previewChime() {
  const ac = new AudioContext();
  void ac.resume().then(() => { chime(ac); setTimeout(() => void ac.close(), 900); });
}
