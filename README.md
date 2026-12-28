# Zayyin AI

Corriger son tajwid et embellir sa voix, en français. Lecture de Hafs, tout le Coran.

- **Réciter** : les erreurs se colorent dans le verset pendant la récitation, puis un écran réunit le verset, la ligne de la voix et le conseil.
- **Reprendre un mot** : on redit le mot raté avec ses voisins et le coach répond tout de suite.
- **Exercices** : note droite, souffle, ancrage, montée douce, durées des madds et de la ghunna.
- **Historique** : chaque mot raté est suivi jusqu'à sa correction.

Le son est analysé sur l'appareil. Il n'est ni envoyé ni gardé. Le coach peut se tromper : il ne remplace pas un professeur.

## Développer

```bash
npm ci
npm run dev
npm run build
```

- `src/coach/dsp.ts` mesure la voix ; `src/coach/words/` écoute le mot à mot (voir `public/models/README.md`).
- `src/coach/words/retry.ts` juge un mot repris seul, avec le madd naturel mesuré dans la récitation entière.
- `src/services/storage.ts` : le carnet est partagé avec Tajwīd Mastery, publiée à la même adresse. Ne pas changer sa clé.
- `src/coach/quran/` (texte) et `src/coach/words/refs/` (prononciation attendue), une sourate par fichier, chargés à la demande, se reconstruisent avec `scripts/build_coach_data.py` et `scripts/build_word_refs.py`.

## Mettre en ligne

Chaque envoi sur `main` publie le site. Dans Settings > Pages, la source doit être « GitHub Actions ».

## Sources

Texte : [Tanzil](https://tanzil.net). Règles : [quran-tajweed](https://github.com/cpfair/quran-tajweed) (CC BY 4.0).
Modèle : [HisnLabs Tajweed v2](https://huggingface.co/Hisnlabs/tajweed-v2) (Apache-2.0). Récitation : Al-Husary, par [EveryAyah](https://everyayah.com).
