# vendor — React, les lecteurs de logos et l'IA du Détourage

Le Comptoir n'installe rien : ces fichiers sont copiés tels quels depuis les
paquets npm et servis par `server.mjs`. React se charge au démarrage de la
page (le moteur `support.js` le prenait sur unpkg.com : la page renvoie aux
copies d'ici par `window.__resources`). Les lecteurs de logos, eux, sont
chargés par `lib/logo.js` **seulement quand un logo en a besoin** : un PNG
déposé n'en tire aucun. L'IA du Détourage (le moteur ONNX et le modèle) ne
se charge qu'à la première photo dont le fond n'est pas uni
(`lib/detourage-travail.js`) : ni la page ni un logo sur fond blanc n'en
tirent un octet — BiRefNet (115 Mo) pour une vraie photo sur une carte
graphique qui calcule en demi-précision, ISNet (44 Mo) sinon. Les modèles de « Améliorer l'image » — « anime » (2,5 Mo),
« general » (4,9 Mo : la matière, et l'Ultra — d'un logo à plat ou d'une matière — quand le
poste a une carte graphique) —, qu'à la première amélioration (d'office
pour un logo de moins de 1 300 px, une matière de moins de 1 800).

| Fichier | Paquet | Version | Licence | Sert à |
|---|---|---|---|---|
| `react.production.min.js`, `react-dom.production.min.js` | react, react-dom | 18.3.1 | MIT | le moteur de rendu de la page (`support.js`) |
| `pdf.min.mjs`, `pdf.worker.min.mjs` | pdfjs-dist | 6.2.108 | Apache-2.0 | logo PDF vectoriel et `.ai` |
| `libheif-bundle.mjs` | libheif-js | 1.19.8 | LGPL-3.0 | photo d'iPhone (HEIC/HEIF) |
| `UTIF.js` | utif2 | 4.1.0 | MIT | TIFF de scanner |
| `pako.mjs` | pako | 3.0.1 | MIT et Zlib | décompression dont UTIF a besoin |
| `ort.webgpu.min.mjs`, `ort-wasm-simd-threaded.asyncify.mjs`, `ort-wasm-simd-threaded.asyncify.wasm` | onnxruntime-web (`dist/`) | 1.30.0 | MIT | faire tourner le modèle du Détourage, sur la carte graphique (WebGPU) ou le processeur (WebAssembly) |
| `isnet-general-int8.onnx` | ISNet « general use » (DIS), poids int8 de `xrds/isnet-general-onnx-int8` sur Hugging Face | — | Apache-2.0 et MIT | trouver le sujet d'une photo (`lib/sujet.js`) |
| `birefnet-lite-fp16.1.onnx`, `birefnet-lite-fp16.2.onnx` | BiRefNet « lite » (ZhengPeng7/BiRefNet, swin-tiny), `onnx/model_fp16.onnx` de `onnx-community/BiRefNet_lite-ONNX` sur Hugging Face (sha256 `d39b897c…`), passé par `outils/birefnet-webgpu.py` — ses `Sum` en `Add`, ses `Split` et `Concat` trop larges en arbres, pour la carte graphique du navigateur — puis coupé en deux (GitHub refuse plus de 100 Mo) ; recollé, sha256 `472e724f…` ; entrée `input_image` 1 × 3 × 1 024 × 1 024 (ImageNet), sortie `output_image` en logits | — | MIT | trouver le sujet d'une vraie photo (`lib/sujet.js`), sur une carte graphique qui calcule en demi-précision (`shader-f16`) — ailleurs, et pour les logos, ISNet |
| `imagetracer.js` | imagetracerjs (`imagetracer_v1.2.6.js`) | 1.2.6 | Unlicense (domaine public) | le PDF vectoriel du Détourage (`lib/vectoriser.js`) |
| `ppocrv5-latin-rec.onnx`, `ppocrv5-latin-dict.txt` | PP-OCRv5 « latin » (PaddleOCR, `latin_PP-OCRv5_mobile_rec`, reconnaissance d'une ligne), export ONNX de `monkt/paddleocr-onnx` sur Hugging Face (`languages/latin/rec.onnx` et `dict.txt`) — entrée `x` en 1 × 3 × 48 × W, sortie 1 × W/8 × 504 en probabilités (0 : le blanc du CTC ; 1 à 502 : les lignes du dictionnaire ; 503 : l'espace) ; sha256 `614ffc2d…` (le modèle) et `3c0a8a79…` (le dictionnaire) | PP-OCRv5 | Apache-2.0 | lire le texte d'un logo, sur le poste (`lib/lecture.js`) : le français, l'anglais et une quarantaine de langues latines, accents compris |
| `opentype.min.mjs` | opentype.js (`dist/`), **retouché** le 1er octobre 2026 pour les polices Apple que Chrome prête (`queryLocalFonts`) : la `cmap` au format 6 se lit, une table Unicode passe devant une table Mac Roman, une table Mac d'un encodage inconnu ne plante plus — trois remplacements dans la lecture de la `cmap` (`qo`, `_o`), les polices de Google lues à l'identique (600 vérifiées) | 2.0.0 | MIT | lire les polices de la réserve (`lib/polices.js`) et celles du poste (`lib/polices-poste.js`) |
| `polices/index.json` | construit par `outils/index-polices.mjs` depuis le catalogue de Fontsource (Google Fonts, OFL et Apache) | — | celle de chaque police (OFL-1.1 ou Apache-2.0) | reconnaître la police d'un texte sans la télécharger ; les fichiers eux-mêmes viennent à la demande par `serveur/polices.mjs` |
| `polices/formes/` | construit par `outils/formes-polices.mjs` depuis les mêmes polices | — | celle de chaque police (OFL-1.1 ou Apache-2.0) | trouver les deux polices les plus proches d'un texte (`lib/polices-proches.js`) : la forme de chaque lettre, réduite à 16 nombres |
| `lexique/mots.txt` | construit par `outils/lexique.mjs` depuis FrequencyWords (Hermit Dave, 2018 : fr, en) | — | CC BY-SA 4.0 | relire un texte manuscrit que l'OCR lit mal, mot par mot (`lib/ecriture.js`) |
| `realesr-animevideov3.onnx` | Real-ESRGAN « anime video v3 » (SRVGGNetCompact, ×4), export ONNX de `skillsafe-ai/realesr-animevideov3` sur Hugging Face — ses 53 tenseurs sont identiques, octet pour octet, à ceux de `realesr-animevideov3.pth` (release v0.2.5.0 de xinntao/Real-ESRGAN, sha256 `b8a83768…`) | v0.2.5.0 | BSD-3-Clause | « Améliorer l'image » du Logo Maker : un logo flou redessiné net, ×4 (`lib/nettoyage.js`) |
| `realesr-general-x4v3.onnx` | Real-ESRGAN « general x4v3 » (SRVGGNetCompact, ×4), appris sur des photos : export ONNX (opset 17, mêmes entrée `input` et sortie `output` que le modèle anime) du fondu à 0,5 de `realesr-general-x4v3.pth` (sha256 `8dc7edb9…`) et de `realesr-general-wdn-x4v3.pth` (sha256 `1641f8c4…`), release v0.2.5.0 de xinntao/Real-ESRGAN — le « denoise strength » de 0,5 que Real-ESRGAN prend d'office ; sha256 de l'ONNX `5be1d686…` | v0.2.5.0 | BSD-3-Clause | « Améliorer l'image » d'un fichier qui a de la matière — broderie, cuir, eau, feu, paillettes, photo (`lib/detourage.js`, `aDeLaMatiere`) : ses fils et son grain gardés, ×4 ; et l'Ultra d'un logo à plat ou d'une matière, passé jusqu'à huit fois retourné et pivoté, ses dessins moyennés (`lib/nettoyage.js`) |
| `migan-512.onnx` | MI-GAN (Picsart AI Research, ICCV 2023, « A Simple Baseline for Image Inpainting on Mobile Devices »), la pipeline ONNX `migan_pipeline_v2.onnx` de `andraniksargsyan/migan` sur Hugging Face (le modèle 512 appris sur Places2, le recadrage, la mise à 512 et le recollage compris) — entrées `image` (uint8, 1 × 3 × H × W) et `mask` (uint8, 1 × 1 × H × W : 255 connu, 0 à reboucher), sortie `result` (uint8, 1 × 3 × H × W) ; sha256 `6f1f3530…` | — | MIT (code et poids) | les calques (12 octobre 2026) : reboucher le fond d'une photo sous un objet effacé au lasso ou sous des lettres remplacées (`lib/detourage-travail.js`, `comblerIA`) — sur la carte graphique (~0,4 s par recadrage de 512), sinon le processeur ; un logo à plat se rebouche sans lui (`lib/combler.js`) |
| `olda-logo-x4.onnx`, `olda-logo-x4-fp16.onnx` | LE MODÈLE OLDA (12 octobre 2026) : `realesr-general-x4v3.pth` (SRVGGNetCompact ×4, 1,2 M de paramètres, release v0.2.5.0 de xinntao/Real-ESRGAN) réentraîné 20 000 itérations sur 3 000 logos synthétiques (`outils/logos-synthetiques.py` : du texte dans les polices du poste, des formes, des cernes, des ombres) dégradés comme les fichiers des clients (`outils/entrainer-olda.py` : flou, réduction ×4, JPEG 28–95, bruit, rééchantillonnage ; perte de Charbonnier pondérée ×4 sur les bords), le meilleur sur les vrais logos du banc gardé (18 000 itérations) ; export `outils/convertir-onnx.py` (opset 17, entrée `input`, sortie `output`), fp16 par onnxconverter-common ; sha256 `ffeefba3…` et `87a9c17c…` ; les poids PyTorch dans `outils/olda-logo-x4.pth` | — | BSD-3-Clause (dérivé de Real-ESRGAN) | « Améliorer l'image » et l'Ultra d'un logo à plat ou d'une illustration (pas la matière : le general), sur la carte graphique — au banc de six logos réduits ×4 et passés en JPEG (`outils/banc-modeles.mjs`), sur les bords : +0,1 à +2,1 dB sur chaque logo contre l'Ultra ×8 du general, en quatre orientations (la moitié du temps) ; en un passage, +0,6 à +2,5 dB sur « anime » ; le processeur garde « anime », deux fois plus léger |
| `realesr-animevideov3-fp16.onnx`, `realesr-general-x4v3-fp16.onnx` | les deux Real-ESRGAN ci-dessus en demi-précision : poids et couches en float16, entrée, sortie et `Resize` en float32 — faits par `outils/realesr-fp16.py` (onnxconverter-common, `keep_io_types`) ; sha256 `15223d8e…` (anime) et `6f1ee550…` (general) | v0.2.5.0 | BSD-3-Clause | les mêmes, sur une carte graphique qui calcule en demi-précision (`shader-f16`) : l'Ultra 1,4 fois plus vite, son dessin à ±0,02 dB de celui en float32 (1er octobre 2026) — le processeur garde les float32 |

Le modèle de la lecture et son dictionnaire ne se chargent qu'au premier
logo qui a du texte (dans le fil du texte, sur le processeur — quatre cœurs
quand la page est isolée : `serveur.mjs`), les polices
qu'une à une, quand la recherche en veut une. Pour refaire l'index des polices (une
nouvelle famille chez Google Fonts) : `node outils/index-polices.mjs` —
il télécharge chaque police une fois dans un dossier temporaire.

Les textes des licences sont dans `licences/` (pour ONNX Runtime, ses
composants tiers aussi : `onnxruntime-ThirdPartyNotices.txt`). libheif-js
est sous LGPL : il est livré tel quel, non modifié, et chargé comme un
module séparé — on peut le remplacer par une autre version en changeant ce
seul fichier.

Pour changer de version : reprendre le fichier du paquet (`build/` pour
pdfjs-dist, `libheif-wasm/` pour libheif-js, la racine pour utif2,
`dist/` pour pako et onnxruntime-web, `umd/` pour react et react-dom),
mettre ce tableau à jour, puis déposer un PDF, un HEIC et un TIFF sur
`bat.html`, et une photo dans le Détourage, pour vérifier. Un modèle du
sujet se remplace par un autre au format ONNX (entrée en 1 × 3 × 1024 ×
1024, sortie en probabilités ou en logits : `ISNET` et `BIREFNET` dans
`lib/sujet.js`) : sa licence doit permettre l'usage commercial — ce n'est
le cas ni de RMBG de Bria (BiRefNet réentraîné, CC BY-NC), ni de
`@imgly/background-removal` (AGPL). Essayé le 30 septembre 2026 sur seize
images de clients et laissé de côté : BiRefNet « swin-L » (490 Mo, dix fois
plus lent, à peine meilleur) et BEN2 (223 Mo, il efface des lettres).

React doit rester à la version que `support.js` épingle (`REACT_URL`,
`REACT_SRI`) : les deux fichiers d'ici sont vérifiés contre ces empreintes
SHA-384 (`openssl dgst -sha384 -binary … | base64`) — un octet d'écart, et
c'est un autre React que celui pour lequel le moteur a été bâti.
