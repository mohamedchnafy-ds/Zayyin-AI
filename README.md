# Zayyin AI

Corriger son tajwid et embellir sa voix, en français. Lecture de Hafs, tout le Coran.

- **La page** : l'app s'ouvre sur une page du mushaf de Médine (604 pages, mêmes lignes que l'imprimé), qui tient à l'écran. On l'agrandit en écartant deux doigts : le texte se recompose à la largeur et suit la récitation. Les réglages sont dans l'engrenage ; l'accueil, les exercices et le suivi sont des onglets.
- **Le style** : sombre et doré. Couleurs, textes et formes dans `src/design/tokens.css`, composants communs dans `src/design/components.tsx`.
- **Réciter** : les erreurs se colorent sur la page pendant la récitation, et la barre du bas écrit les sons que l'app entend vraiment, sans les corriger. Ensuite on reste sur la page : un mot coloré touché ouvre un panneau qui explique l'erreur et mène au mot suivant. La ligne de la voix et les mesures sont dans « Ma voix ».
- **Retrouver la récitation** : on peut réciter sans choisir la sourate, l'app trouve l'endroit et ouvre la page.
- **Reprendre un mot** : on redit le mot raté avec ses voisins et le coach répond tout de suite.
- **Écouter un cheikh** : Al-Husary, Maher Al-Muaiqly, Yasser Ad-Dossari ou Idriss Abkar, au choix dans l'engrenage (`src/coach/reciters.ts`).
- **Exercices** : note droite, souffle, ancrage, montée douce, durées des madds et de la ghunna.
- **Historique** : chaque mot raté est suivi jusqu'à sa correction.

Le son est analysé sur l'appareil. Il n'est jamais envoyé ; seuls de courts extraits, sur les mots manqués, sont gardés sur l'appareil (réglage « Garder ma voix »). Le coach peut se tromper : il ne remplace pas un professeur.

## Avertissement

Cet Enseignant du Coran est un modèle d'intelligence artificielle qui peut commettre des erreurs. Il n'est destiné qu'à l'assistance et ne doit pas être considéré comme fiable. Il ne remplace pas un enseignant compétent et dûment autorisé, car le Coran n'est reçu que par transmission orale (mushafahah).

هذا المعلّم القرآني نموذج ذكاء اصطناعي قد يخطئ؛ فهو للإعانة فقط ولا يُعتمد عليه، وليس بديلاً عن معلّمٍ مُتقِنٍ مُجاز؛ لأنّ القرآن لا يُؤخذ إلا بالمشافهة.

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
- `src/coach/words/find.ts` retrouve l'endroit récité avec `search.txt`, qui se reconstruit avec `scripts/build_search.py` (à relancer si `refs/` change).
- `src/coach/quran/pages.json` donne les mots de chaque ligne ; il se reconstruit avec `scripts/build_pages.py`. `src/components/MushafPage.tsx` ajuste la page à l'écran.

## Mettre en ligne

Chaque envoi sur `main` publie le site. Dans Settings > Pages, la source doit être « GitHub Actions ».

## Sources

Texte : [Tanzil](https://tanzil.net). Pages et lignes : [quran-qcf4](https://github.com/MohamadHajjRabee/quran-qcf4) (MIT), vérifiées avec [quran-text](https://www.npmjs.com/package/@quran.ws/text) (CC BY 4.0). Règles : [quran-tajweed](https://github.com/cpfair/quran-tajweed) (CC BY 4.0).
Modèle : [HisnLabs Tajweed v2](https://huggingface.co/Hisnlabs/tajweed-v2) (Apache-2.0) ; au choix, [Quran Muaalem léger](https://huggingface.co/obadx/muaalem-fastconformer-base-v1) (QML 1.1). Récitations : [EveryAyah](https://everyayah.com), et [MP3Quran](https://www.mp3quran.net) pour Idriss Abkar.
