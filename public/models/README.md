# tajweed-v2-int8-tafkhim.onnx

Modèle [HisnLabs Tajweed v2](https://huggingface.co/Hisnlabs/tajweed-v2), licence
[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0), fichier `onnx/model-int8.onnx` (23 Mo).
Modifié ici : `scripts/add_tafkhim_head.py` y ajoute la sortie tafkhîm / tarqîq, avec les poids d'origine de
`model.safetensors`. Le reste est inchangé. Changer le nom du fichier à chaque version, car le navigateur le garde en cache.
Il écrit ce qu'il entend en phonétique coranique. Il tourne dans le navigateur : aucun son n'est envoyé.

`src/coach/words/align.ts` adapte en TypeScript une partie de son moteur de règles `imam.py` (Apache-2.0). La durée des
madds y est mesurée autrement : comparée aux madds naturels de la même prise. `remarks.ts` sépare ce que le coach affirme
de ce qu'il propose seulement de réécouter.

# muaalem-leger-int8.0 à .4.onnx

Modèle [Quran Muaalem léger](https://huggingface.co/obadx/muaalem-fastconformer-base-v1), licence
[QML 1.1](MUAALEM-LICENSE.txt) ([avis](MUAALEM-NOTICE.txt)). Modifié ici par `scripts/muaalem_leger.py` : converti en ONNX,
poids sur 8 bits, seule la sortie des phonèmes gardée, coupé en cinq morceaux (117 Mo en tout) car Cloudflare refuse les
fichiers de plus de 25 Mio. Il n'entend pas l'emphase. La licence interdit la publicité dans l'app, demande l'avertissement
en français et en arabe affiché dans les réglages, et un accès gratuit pour qui ne peut pas payer si l'app devient payante.
