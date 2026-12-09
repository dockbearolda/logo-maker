TABLETTE: non
CHARTE: Montagne

# Logo Maker · OLDA

Le Logo Maker du comptoir OLDA Print Studio, sorti seul le 29 septembre 2026
(voir README.md). Pages statiques, EN LIGNE SUR CLOUDFLARE WORKERS :
https://logo-maker.dockbear.workers.dev/ (`wrangler.jsonc`, `worker/`, les
gros modèles dans le R2 `logo-maker-modeles`). **Railway, c'est terminé pour
toujours** (22 novembre 2026) : ne plus y déployer ni s'y référer. Toujours
aussi sur GitHub Pages (https://dockbearolda.github.io/logo-maker/, sans
COOP/COEP : un seul cœur). Pas de déploiement automatique sur Workers :
après le merge sur `main`, `npm run cf:build && npx wrangler deploy`, puis
vérifier que le site sert le nouveau code. En local, `serveur.mjs` ne fait
que servir les fichiers. On modifie les fichiers, on vérifie dans l'aperçu
`logo-maker`, `npm test` (`node --test 'lib/*.test.mjs' serveur.test.mjs`,
pas `dist-cf/`, la copie de build ; la CI GitHub le refait à chaque PR et
sur `main`), on pousse, on déploie. Un changement du calcul (détourage,
tracé, graphiste, bords nets) : `npm run banc` (outils/banc-octets.mjs) —
chaque logo de ~/Downloads passé par le `lib/` de `main` et par celui de
l'arbre de travail, comparés en SHA-1 étape par étape (~5 min pour 109
logos) ; un écart dit ce que le changement touche, à juger à l'œil. Un
changement qui ne devait rien toucher : zéro écart.

## Ce qui est tranché (ne pas défaire)

- **PC + Chrome seulement**, souris et clavier. Pas de mise en page mobile
  ni tablette à prévoir. Vérifier à la largeur du volet de Charlie (lire
  `innerWidth`, souvent 1 024–1 270 px ; le panneau reste à droite et
  défile seul, le plan ne bouge pas) et au bureau (1 440 / 1 920).
- **« Détouré » d'abord et d'office** : le fond autour part, les pixels du
  fichier restent, rien ne se trace. Aucun nouveau réglage ne doit forcer la
  vectorisation ni vider les creux dans Détouré. Seule exception (30
  septembre 2026, « les polices sont censées s'ajouter seules, en Détouré et
  Image aussi ») : les lignes dont la police est choisie y sont repeintes
  dans leur police (`lib/texte.js`, `poserZone`), le reste ne bouge pas.
  « Améliorer l'image » y passe d'office comme ailleurs (l'Ultra d'un logo à
  plat, l'IA des photos pour la matière) : ses pixels agrandis, jamais
  tracés ; « Améliorer l'image » décochée ramène le fichier reçu.
- **« Améliorer l'image » (ex-« Amélioration IA ») reste vérifiable contre
  le fichier d'origine** (garde-fou `fidele`, aucune couleur inventée
  `borner`) : jamais d'IA qui réinvente des lettres sans ce contrôle.
- **La matière passe à l'IA des photos, jamais à celle des logos** : une
  broderie, du cuir, de l'eau, du feu, des paillettes, une photo
  (`aDeLaMatiere`, `lib/detourage.js`) s'agrandit ×4 avec Real-ESRGAN
  « general », d'office jusqu'à 1 800 px et même dans Détouré (ses pixels
  agrandis, jamais tracés) — en Ultra comme un logo à plat quand le poste
  la tient (1er octobre 2026 : + 0,17 à + 0,53 dB sur sept matières et
  photos réduites ×4 et passées en JPEG, jamais pire, ses fils et son
  grain gardés à l'œil). Dans le doute, c'est à plat : les logos pourris
  sont nettoyés — par « anime », ou par l'Ultra ci-dessous —, jamais
  agrandis d'une seule passe par l'IA des photos.
- **L'Ultra d'un logo à plat** (et d'une matière) : le « general » passé
  jusqu'à huit fois (retourné, pivoté), les dessins moyennés, ses teintes
  recalées sur le fichier (`recaler`) puis `fidele` et `borner`. D'office
  si le poste la fait en moins de 60 s (`ULTRA_AUTO`, 40 s jusqu'au 1er
  octobre 2026), sinon proposée avec son temps ;
  sans carte graphique, rien. Un modèle plus gros n'est pas forcément
  meilleur : « x4plus anime 6B » détourait les lettres d'un trait noir —
  mesurer sur des logos réduits ×4 et passés en JPEG avant d'en changer.
- **Un logo à plat sort avec des bords nets** (23-24 novembre 2026, « les
  lignes du logo refait sont floues et pixelisées : il faut de belles
  lignes ») : après `borner`, `netAPlat` (lib/net-a-plat.js) relit chaque
  pixel comme le mélange de deux teintes franches (`sansMelanges` écarte
  les teintes qui ne sont que des mélanges), lisse leurs parts et
  redessine le bord à sa place, anticrénelé sur un pixel. Les liserés que
  l'IA laisse entre deux aplats (une bande plus fine que 0,8 pixel du
  fichier reçu, `LISERE`) deviennent le fondu des deux voisines ; un vrai
  contour (≥ 1 pixel reçu) et un trait fin sur un seul fond restent.
  Seulement `genre === 'logo'` sans matière, ≤ 8 teintes, < 6 % de pixels
  hors mélanges : une illustration, un dégradé, une photo n'y passent pas.
  **Des contours parfaitement lisses** (27 novembre 2026, « les contours
  ne sont pas parfaits, on fait du haut de gamme », le logo AVI) :
  - LE BORD DU VIDE (un logo détouré) : l'opacité sortait de l'IA en dents
    de scie, la couleur (vue posée sur du blanc) avec un liseré clair, et
    rien ne les reprenait. L'opacité se redessine comme une teinte, les
    pixels du bord prennent les parts de l'encre voisine (`remplir`) ;
    un voile, une ombre douce gardent la leur (`voileOuVide`).
  - L'anticrénelage est la part de la surface du pixel de chaque côté
    (`couverture`, seize points) — la pente décalait chaque bord d'un
    quart de pixel ; le cœur d'un trait plus fin qu'un pixel reste plein.
  - UN FICHIER AGRANDI AU PLUS PROCHE (chaque pixel en bloc : AVI, 547 px,
    l'agrandissement ×2 d'un plus petit) a des marches que l'IA recopie.
    Son pas se mesure (`pasDuFichier` : AVI 1,47, ×2 exact 2,04, les 80
    autres fichiers de ~/Downloads ≤ 1,14) ; à partir de `PAS_MIN` (1,25),
    les parts se moyennent LE LONG du bord (`leLong` : la ligne de courant
    du tenseur de structure, `LONG` 3 et `LARGE` 2 vrais pixels), arrêtée
    dans un coin (cohérence basse, virage de 10°, plus de bord à 1,5 vrai
    pixel, les deux moitiés en désaccord — `ASYMETRIE`). Jamais sur un
    fichier net : la moyenne y arrondissait les empattements (−3 à −6 dB).
  Jugé au banc (scratchpad : logos nets réduits ×4, le Ultra OLDA en Node
  par onnxruntime-node, PSNR des bords contre l'original) : AVI détouré
  24,1 → 36,4 dB, Proof Studio 27,4 → 37,1, AVI sur blanc 28,1 → 30,4,
  en JPEG 27,9 → 30,2, AVI ×2 au plus proche 14,6 → 17,3 ; Brazier
  inchangé. Essayé et écarté : reprendre les bords du fichier reçu agrandi
  en bicubique (−3 à −6 dB : l'IA place mieux le bord) ; la moyenne le
  long du bord sur tout fichier.
  **Une vraie encre grise n'est pas un mélange** (27 novembre 2026, trouvé
  par le banc de bout en bout) : un contour gris sur fond crème, un texte
  gris sur un aplat vert disparaissaient — le gris est sur le segment du
  noir (l'étoile, ailleurs) et du crème, `sansMelanges` le retirait et
  chaque pixel de bord se lisait « crème + noir » (un liseré noir autour
  des lettres grises). Désormais une teinte n'est un mélange que si ses
  pixels touchent ses deux parents (la moitié d'entre eux à 1,5 pixel du
  fichier, `MELANGE_RAYON`, `MELANGE_PART`), et chaque pixel ne se lit
  qu'entre les teintes dont un CŒUR d'aplat est autour de lui
  (`presentes` : une seule présente, les paires qui la contiennent ; à
  égalité, le segment le plus court). Un trait plus fin que 1,5 pixel du
  fichier entre deux aplats reste indiscernable d'un mélange (comme
  avant). Au banc (29 logos × 3 abîmes, avec l'IA) : forme 0,939 → 0,957,
  ΔE 1,22 → 1,07, l'écu gris 0,85 → 0,99, Instant Floral (ses roses
  pâles) ΔE 11 → 4,5 ; aucun logo ne recule.
  **Un trait fin et pâle ne se casse plus** (27 novembre 2026) : « SAINT-
  MARTIN » en petites lettres bleues, flouté, sortait en miettes — ses
  fûts n'avaient que 45 à 55 % d'encre, coupés à la moitié. Le bord d'un
  TRAIT (sa part retombe sous la moitié de sa crête à 1,5 pixel du fichier)
  se pose à 80 % de sa crête (`pales`, `PALE_SEUIL`), entre un quart
  d'encre (`PALE_MIN`, le bruit du JPEG en dessous) et 62,5 % ; un voile,
  un lavis, une lueur, larges, gardent la moitié. Au banc : ce texte forme
  0,76 → 0,81, bord 0,89 → 0,97 ; Clear Ice flou bord 0,78 → 0,90.
  Instant Floral (une aquarelle) n'est PAS une cible du tracé (« c'est un
  logo très compliqué pour tout le monde ») : ses chiffres ne tranchent
  rien ; il se traite en Image ou en Détouré.
- **Le banc de bout en bout** (27 novembre 2026, « transformer un logo de
  merde en un logo parfaitement exploitable ») : `outils/corpus-bout.py`
  dessine des logos à plat dont on connaît la vérité (emblème, mot,
  badge, symbole ; l'encre vraie, les couleurs vraies, l'AMBIGU — un grand
  intérieur couleur du fond, que l'app peut garder exprès comme la marge
  d'un autocollant, hors du jugement) et les abîme comme les clients
  (`petit` ×4 JPEG 60, `flou`, `whatsapp` double JPEG) ; `--vrais <png…>`
  ajoute de vrais logos propres. `npm run banc:bout -- <corpus> --ia
  --avant=main` les passe par la chaîne de l'app — l'Ultra OLDA en Node
  (onnxruntime-node installé à part dans ~/.cache/logo-maker-banc, sa
  sortie brute gardée là), `garder`, le détourage, le tracé — et compare
  au rendu de la vérité : forme, bords à 2 px, ΔE, teintes, îles, nœuds.
  Sans `--ia`, la part en JavaScript seule (les petits textes y cassent :
  c'est l'IA qui les sauve). Juger un changement du calcul avec lui, en
  plus du banc des mêmes octets. Mesuré le jour même : les couleurs sont
  déjà franches (ΔE 0,67, teintes justes à 0,13 près sur le synthétique) ;
  rapprocher les teintes du nuancier n'y gagne rien de mesurable.
- **« Améliorer la netteté » (ex-« Rendre net », 30 septembre 2026, « la
  feature de PicWish ») : le flou se retire avant l'IA, jamais en
  l'inventant.** Le flou se mesure sur les bords (`flouDe`,
  `lib/nettete.js`) ; au-delà de `FLOU_NET` — 1 px de flou *vu*, aux
  trois quarts des bords, sur l'aperçu (`lib/graphiste.js`) ; 1,2 px de
  médiane jusqu'au 1er octobre 2026, qui laissait passer les logos fins
  floutés — il part d'office, à toutes les tailles, dans les trois
  versions. Il se retire à la médiane (× `SOUS`) : plus fort (les trois
  quarts, 24 pas, une variation totale de 0,03 à 0,05), le t-shirt
  reprend son néon. Une déconvolution (Richardson–Lucy accélérée, sa
  variation totale contre l'écho des bords, ses couleurs bornées à celles
  du fichier) — tenue par le fichier par construction —, puis l'IA habituelle,
  gardée contre l'image défloutée (`garder`, `lib/detourage-travail.js`).
  Pas de modèle « qui défloute » : Real-ESRGAN réduit jusqu'à son flou
  réinventait les petites lettres (6e3) et le garde-fou re-flouté ne le
  voyait pas ; NAFNet (OpenCV, 92 Mo) rend n'importe quoi sur la carte
  graphique du navigateur et met 12 s par tuile sur le processeur.
  Changer `TV`, `SOUS` ou `FLOU_NET` : juger à l'œil sur le t-shirt « I'M
  HIS FAVORITE EX » (un contour de néon autour des lettres = trop), AUTOMAX
  et 6e3 floutés, pas au PSNR seul.
- **« Autour » vide les lettres posées dehors** (leurs creux, même pâles)
  sans toucher la marge blanche d'un sticker ni les grandes îles.
- **« Partout » reconnaît les éléments** (30 septembre 2026, le 6e3 AME :
  « il est primordial que tout intérieur de lettre, sans exception, soit
  parfaitement vidé ; que le logiciel reconnaisse les éléments pour éviter
  de retirer ce qui ne doit pas l'être ») : le dessin se lit en formes et
  en lignes de texte (`lib/elements.js`, les `lignes` de lib/polices.js).
  Le jour d'une lettre — un creux qui touche une lettre d'une ligne — part
  sans exception, même de deux pixels, même sans bord net. Dans une
  ILLUSTRATION (`estIllustration` : plus de 10 % des pixels loin de douze
  teintes), un creux net qui n'est ni grand (`GRAND`, 1 % de l'image) ni
  une bonne part de l'élément qui l'enferme (`PART`, 8 % de son cadre : le
  jour d'un anneau, d'un monogramme) est le blanc peint d'un élément —
  l'aigrette, le ventre de la baleine, la bouteille, l'écume — et reste.
  Un logo à plat se creuse comme avant. Essayé et écarté : relier un
  creux au fond à travers un filet d'un ou deux pixels (il traversait les
  contours noirs anticrénelés de l'illustration et rongeait l'écume) ;
  l'épaisseur du corps autour du creux ou la couleur dominante au-delà
  (un même critère tue l'aigrette ou garde les poches entre les
  racines). Juger sur `_essais/banc-elements.mjs` (avant/après, magenta =
  gardé en plus, cyan = retiré en plus).
- **Le graphiste choisit la version** (30 septembre 2026, « que l'app
  devine le meilleur réglage : une photo, une image ou parfaitement
  vectoriel ») : à l'ouverture de chaque fichier, une photo (vrai décor,
  sujet par l'IA) s'ouvre en Détouré, une image (de la matière, une
  illustration collée ou aux couleurs sans nombre) en Image, un logo à
  plat en Vecteur (`decider`, `genre` et `version`) ; le tracé peut encore
  passer d'Image à Vecteur selon le modelé qu'il mesure. Un clic de la
  vendeuse sur une version l'emporte pour ce fichier ; rien n'est plus
  retenu d'une visite à l'autre (ce qui remplace le « Détouré d'abord et
  d'office » du 29 septembre pour le choix de la version — Détouré reste
  la version des photos, et garde ses pixels intacts).
- **La police se choisit depuis le plan, dans l'inspecteur — pas dans
  une barre latérale qui s'allonge** (30 septembre 2026, onze lignes lues
  sur le 6e3 : « on clique sur la police et on choisit directement, pour
  éviter une barre latérale trop grande » ; 12 octobre 2026, la bulle
  posée sur le texte même « c'est insupportable » : voir « L'inspecteur »
  plus bas). Le bloc « Calques » n'a qu'une ligne par texte lu (point
  vert : reconnue et posée ; bleu : choisie ; gris : le dessin). Chaque
  texte du logo se signale sous la souris ; un clic — là ou sur sa ligne
  du bloc — l'ouvre dans l'inspecteur (`ouvrirLigne`,
  `lib/studio-detourage.js`) : le texte à corriger, les polices proposées
  chacune rendue dans son propre dessin (`apercuPolice`, la police chargée
  dans la page depuis Fontsource), le dessin d'origine, le gras autour.
  Un bout de dessin lu de travers (confiance sous 50, une écriture à moins
  de 60 %) ne fait pas de ligne.
- **Le choix de la police se juge au banc** (30 septembre 2026, « les
  polices doivent réellement correspondre de façon très précise ») :
  `node --max-old-space-size=8000 outils/banc-polices.mjs 30 1` écrit des
  mots dans 30 familles tirées au sort, les rend en pixels et les
  reconnaît — la famille en tête (ou une jumelle : le même dessin latin,
  Noto Sans Balinese = Noto Sans), dans les cinq, la graisse juste. Les
  réglages de `choisirPolices` (200 familles au tri de l'index, une
  graisse, lettres à 48 px, la graisse affinée en pleine taille) y font
  99 % / 100 % / 61 sur 69, contre 89 % / 93 % / 45 avant ; sur les lignes
  du 6e3, chaque police « reconnue » l'est encore (note ≥ 0,9, pire ≥
  0,75). Changer un réglage : le banc avant et après, même tirage.
  1er octobre 2026 : le banc comptait en « jumelle » une vraie police
  mieux notée que la première (donc manquée) — une jumelle est désormais à
  0,005 près, ni au-dessus ni absente de la réserve ; mesure honnête des
  mêmes réglages : 89 % (graine 1). La chasse d'une graisse de Google
  s'ajoute à chaque lettre au tri de l'index (le trait gras élargit un
  « l » autant qu'un « m »), au lieu de la multiplier : 89 → 96 %
  (graine 1), 89 → 90 % (graine 7) ; le 6e3, DIB, La Piscine inchangés,
  « SEA VIEW » de Sea View Villas reconnue en Bebas Neue. Ce tri plus
  juste laisse passer 120 familles au lieu de 200 sans rien perdre (138
  lignes justes sur 149 aux deux graines, 99 % au poste) : 40 % de
  polices en moins à télécharger la première fois.
- **Les polices de Google se gardent sur le poste** (Cache Storage,
  `octetsGoogle`, lib/detourage-travail.js) : un premier logo en essaie
  des centaines (750 fichiers, 17 Mo pour quatre lignes) ; le cache du
  navigateur les revalide chaque jour et les oublie quand la place
  manque. Le fil du texte se prépare à l'ouverture de la page
  (`prechauffer` : la lecture, l'index des polices) — le premier logo
  ne les attend plus.
- **Les polices du poste et les polices déposées se reconnaissent comme
  celles de Google** (1er octobre 2026, « le meilleur détecteur de
  police au monde ») : Google n'a aucune police commerciale (Helvetica,
  Futura, Avenir, Gill Sans, Century Gothic, Cooper…), le poste si. Chrome
  les prête sur un clic (« Polices du poste », bloc Police ;
  `queryLocalFonts`, la permission « Polices » du site, gardée), on peut en
  déposer (TTF, OTF, WOFF, TTC ; « Ajouter », ou le fichier lâché sur le
  plan). Chaque face est mesurée une fois comme l'index mesure Google
  (`lib/polices-poste.js`) — ses propres cadres par graisse — et la mesure
  se garde sur le poste (`lib/coffre.js`, IndexedDB ; `MESURE` la
  refait). Les octets ne se lisent qu'à la demande du fil (ceux d'un Mac
  pèsent 1,2 Go). opentype.js a été retouché pour les polices Apple que
  Chrome reconstruit (`cmap` format 6, table Unicode d'abord :
  vendor/LISEZMOI.md). Au banc (`POSTE=1 TIRAGE=poste`), 40 familles du
  Mac : 0 % → 99 % en tête, graisse juste 111 sur 112 ; Google inchangé
  avec le poste ajouté. La bulle cherche aussi une police par son nom
  (Google, poste, déposées) et dit la jumelle commerciale d'une police
  libre (« ≈ Futura », `lib/equivalents.js` : seulement des paires
  connues) ; chercher « Gotham » trouve Montserrat.
- **Des outils d'Illustrator** (1er octobre 2026, « ajouter des features
  tirées d'Illustrator ») :
  - LE CONTOUR (Objet › Tracé › Décalage, `lib/contour.js`) : un liseré
    autour du logo, en mm imprimés (la taille DTF compte le contour : la
    largeur choisie est celle du film), d'une couleur du nuancier (ses
    encres officielles en PDF et EPS). Le dessin du vecteur peint dans une
    toile, l'encre élargie (distance exacte), tracée comme le reste, sous
    tout le dessin ; un petit creux se comble, un grand garde son jour. En
    Vecteur seulement (Détouré garde ses pixels).
  - RETIRER (sélectionner, Suppr, `lib/effacer.js`) : un clic sur un
    élément du logo propose « Retirer cet élément » (la forme d'un seul
    tenant) ; l'inspecteur d'une ligne de texte, « Retirer cette ligne »
    (ses lettres, dans son cadre — son tour, en rond). Écrit dans les réglages
    du fond (`effaces`, en fractions de l'image) : les trois versions, les
    exports, l'image refaite par l'IA, l'historique (Ctrl Z le remet).
- **Pas de police posée d'office sur des lettres à ombre portée** (1er
  octobre 2026, « SEA VIEW » de Sea View Villas reconnue en Bebas Neue :
  la police posée effaçait son ombre à 40 %, il en restait des miettes) :
  `ombrePortee` (`lib/texte.js`) — les lettres décalées d'un même pas
  recouvrent une autre teinte, et pas au pas contraire ; un cerne, un fond
  uni, un dessin à côté n'en sont pas. La police reste proposée. Le 6e3,
  DIB inchangés.
- **Une image collée sur une toile transparente** (le PNG de Canva : un
  rectangle à angles vifs, fond blanc, au milieu d'une toile vide) : son
  fond se lit sur son bord à elle (`cadreDuFond`, `lib/detourage.js`).
  Seulement un fond clair : un badge sombre déjà détouré reste un dessin,
  un autocollant aux coins arrondis garde sa marge blanche. Le même
  jugement à toutes les tailles : son retrait compte en pixels d'aperçu
  (`APERCU_MAX`) — sinon l'image pleine agrandie par l'IA, ses coins
  adoucis, gardait la carte au zoom et à l'export (30 septembre 2026).
- **Un anneau dessiné irrégulier garde son dessin** (« c'est le logo qui est
  fait comme ça ») : au compas seulement s'il est vraiment un cercle abîmé.
- **Les écritures (scripts) sont proposées, jamais imposées** ; une police
  n'est posée d'office que « reconnue », sur une ligne entière (pas une
  lettre collée au dessin) et assez grande pour en juger — dans les trois
  versions. Le texte se lit sur l'image en pleine taille (`lib/texte.js`),
  une fois par image, jamais sur le tracé.
- **Piloté par le BAT** (`ecouterPilote`, 18 novembre 2026, « c'est
  vraiment trop long ») : l'Ultra n'y avait que 15 s de budget — revenu à
  `ULTRA_AUTO` (60 s) le 22 novembre 2026 (« il y a encore quelques jours
  Logo Maker me mettait les logos en Ultra HD, je veux que ça revienne ») ;
  au-delà, « Passer en Ultra HD · temps » est visible dans « Retoucher le
  logo » (il était resté caché dans les anciens réglages) ; `version: 'auto'` prend la version du graphiste
  (vecteur pour un logo à plat, détouré sinon) ; chaque réponse emporte la
  fiche du logo (`analysePilote` : texte lu sûr, police, arc, ombre,
  couleurs, genre) qui fait le prompt ChatGPT du BAT. Une ligne mal lue n'y
  entre jamais.
- **L'entre-deux cerné part** (18 novembre 2026, « Gipsy Lioness — Bad
  Girl » : « tous les blancs doivent disparaître, au-dessus de Bad et de
  Girl ») : un logo « autocollant », chaque élément cerné d'un même gros
  trait ; le fond enfermé entre deux éléments qui se touchent part, dans
  « Autour » comme dans « Partout », même d'un bord adouci (`cerneDu`,
  `lib/detourage.js`). Le cerne se lit au dehors du logo : une couleur
  qui tient 90 % du pourtour sur au moins 2 `s`, puis S'ARRÊTE (un aplat
  plein, un badge rouge, n'est pas un cerne : ses trous restent dans
  « Autour »). Le morceau doit en être bordé sur 60 % de cette épaisseur.
  Sur les 42 logos de ~/Downloads, seul Bad Girl change (6 728 → 123
  pixels blancs, les reflets des yeux) ; le 6e3 (île cernée à 80 %) ne
  bouge pas.
- **Piloté par le BAT, un logo à plat en dégradé sort en Image** (18
  novembre 2026, « Clear Ice SXM », un flocon translucide sur noir : « les
  dégradés doivent rester parfaits ») : `auto` ne force plus Vecteur, le
  tracé tranche (`vueChoisie` à faux) — ses pixels dans le contour, le
  fond vidé jusque dans les creux.
- **Le sujet d'une vraie photo passe à BiRefNet**, jamais celui d'un logo
  (il remplit les jours d'un dessin au trait) : une photo, c'est moins de
  la moitié du pourtour à la couleur du fond (`PHOTO`, `lib/sujet.js`), et
  seulement sur une carte graphique qui calcule en demi-précision — ISNet
  partout ailleurs, et quand BiRefNet échoue. Ce qui a de la matière
  (`aDeLaMatiere`) passe aussi à BiRefNet quand on demande le sujet ; ses
  creux restent vides (pas de `recoudre`, fait pour ISNet sur les logos).
- **Une illustration peinte collée sur sa carte** (« Strong Together », 30
  septembre 2026 : de la matière, `imageCollee`) part d'office au sujet,
  par BiRefNet seulement (`birefnet`, `lib/graphiste.js`) — sans lui, à la
  couleur. Le modèle ne voit que la carte (`rogner`/`replacer`,
  `lib/sujet.js`) et le blanc de la carte part toujours avec : le sujet
  n'y garde jamais plus que la couleur.
- **Un creux ombré est un creux** (la boucle d'un ruban, 30 septembre
  2026) : le fond vu à travers avec son ombre grise douce part avec elle
  dans « Partout » (`creux`, `lib/detourage.js`) — seulement une vraie
  ombre (un demi-`s` de large en moyenne) sur un fond clair, bordée d'une
  vraie couleur. Le reflet blanc de la bouteille du logo 6e3 AME reste.
- **Le texte se lit avec PP-OCRv5** (`lib/lecture.js`) ; ses seuils (`LUE`,
  `LUE_SURE`, `LUE_CERTAINE`, `lib/studio-detourage.js`) ont été mesurés
  contre ceux de Tesseract sur 24 logos passés à toute la chaîne : chaque
  police posée d'office l'est encore.
- **Tout ce qui sort en PDF (et l'EPS) est en CMJN** (30 septembre 2026) :
  Coated FOGRA39, relatif colorimétrique, point noir compensé — ce
  qu'Illustrator fait en Europe (`lib/cmjn.js`, table refaite par
  `outils/table-cmjn.mjs`). Le noir pur sort en noir riche, le blanc sans
  encre ; le Spot_1 reste un ton direct. Le SVG et le PNG restent en RVB.
- **Le nuancier OLDA ne se convertit pas** (30 septembre 2026, « le
  choix de ces couleurs full CMJN, voici mon nuancier officiel ») : ses 17
  couleurs (`lib/nuancier.js`, refait depuis le .ase d'Illustrator par
  `outils/nuancier.mjs`) sont les pastilles de « Une couleur » et de la
  bulle d'une teinte ; une forme peinte de l'une d'elles sort en PDF et en
  EPS dans ses encres officielles, telles quelles (`cmjn`, `lib/cmjn.js`)
  — son Noir en N100 seul, pas en noir riche. À l'écran, leur rendu
  FOGRA39 ; au survol d'une pastille, son nom et ses quatre encres.
- **« Gras autour » : chaque ligne dont la police est choisie s'épaissit à
  la main** (0 à 100 ; à fond, 6 % de la hauteur de ses lettres tout
  autour), dans les trois versions et tous les exports. Les lettres
  gardent les courbes de la police (`epaissir`, `lib/polices.js`) et se
  remplissent au nombre d'enroulements : deux lettres épaissies qui se
  touchent se fondent. Rien n'est épaissi d'office.
- **Un voile se trace plein, de la couleur qu'il a sur la page blanche**
  (30 septembre 2026, l'ombre à 40 % de « Sea View Villas », un PNG de
  Canva) : en Vecteur et en Image seulement ; Détouré garde le fichier. Un
  voile se lit sur le fichier reçu, jamais sur un masque d'IA : une
  opacité égale, entre 6 et 88 %, sur une vraie surface (`voiles`,
  `lib/detourage.js`).
- **Rien ne sort sans l'IA en cours** : un export demandé pendant
  « Améliorer l'image » l'attend, et part sur l'image nette.
- **Le calcul se lit étape par étape** (30 septembre 2026, « le calcul
  lisible ») : plus de pastille qui tourne ; le panneau « Préparation », en
  bas à gauche du plan (`dessinerPrep`, `lib/studio-detourage.js`), liste
  seulement les étapes qui tournent pour ce fichier, leur état et leur
  durée mesurée dans les fils (`etape`, `lib/detourage-travail.js`). Une
  préparation s'ouvre avec un fichier, l'IA, « Améliorer la netteté », l'Ultra, le
  fond ou la version — jamais avec un curseur. Il paraît au premier calcul
  de plus de 400 ms et part dès que la dernière étape a fini, sans fondu ;
  un échec y reste en rouge, à la place du toast. L'état d'une étape se lit
  sur le studio (`etatEtape`) — un fil fermé ne laisse rien « en cours » —,
  les fils n'apportent que les durées ; « encore ~14 s » ne se dit que
  quand on le sait (le temps jaugé de l'Ultra, l'allure régulière de l'IA).
  Le panneau suit le calcul, il ne le fait jamais attendre.
- **La vitesse** (1er octobre 2026, « encore plus puissante » : le 6e3
  ouvert de bout en bout 72 → 44 s, LOGO DIB 27 → 14 s, Logo SSV 8 → 3 s).
  La page est isolée (`serveur.mjs`, COOP `same-origin`, COEP
  `credentialless`) : ONNX calcule sur 4 cœurs — la lecture ×2 à ×3, l'IA
  sans carte graphique ×3,6 ; ne pas retirer ces en-têtes (GitHub Pages
  ne peut pas les poser : un cœur là-bas). Au-delà de 4 cœurs, presque
  rien. Sur la carte graphique, Real-ESRGAN est limité par le calcul
  (~1,5 s par mégapixel en float32, Apple M) : regrouper les passages en
  lots n'y gagne rien ; ce qui gagne, c'est moins de pixels — tuiles de
  384 (`TUILE`), une tuile toute d'une couleur calculée une fois
  (`cleUnie`, la carte rend toujours le même dessin d'une même entrée) —
  et la demi-précision (`-fp16.onnx`, `outils/realesr-fp16.py`) sur une
  carte `shader-f16`, ses « NaN » repassant en float32. Jugé sur six
  logos réduits ×4 et passés en JPEG (`outils/banc-ultra.mjs`, dans le
  navigateur) : ±0,02 dB. Une optimisation du calcul en JS doit rendre les
  mêmes octets : SVG, image, détourage, lignes, comparés avant/après sur
  les logos de `~/Downloads` (empreintes sha1), pas « à l'œil ». Mesurer
  la vitesse dans un Chromium visible (Playwright), jamais dans le volet
  caché : ses fils y vont ~8 fois moins vite.
- **La vitesse, deuxième passe** (1er octobre 2026, « optimise au maximum
  mon app ») : les mêmes octets partout, jugés au banc de rejeu (les vrais
  messages du studio à ses fils, rejoués avec l'ancien `lib/` et le
  nouveau, chaque réponse en SHA-1 : 12 logos, 0 écart).
  - La carte graphique ne calcule qu'un passage à la fois (deux
    `session.run` ensemble sur une session bloquent ONNX) ; le suivant part
    dès que le précédent a rendu, et le processeur range celui-ci pendant
    que la carte calcule (`ceder`, `enOrientations`, `nettoyerParTuiles`).
    Les « NaN » se cherchent par une boucle (`aDesNaN`), pas
    `some(Number.isNaN)` — le cinquième de l'Ultra. La jauge de l'Ultra se
    garde par session et taille de tuile. L'Ultra −19 à −24 % (le 6e3
    22,6 → 18,3 s ; DIB 7,4 → 5,6 s), l'ouverture d'un logo −9 à −19 %.
  - Le tracé final (polices posées) reprend le travail du premier quand
    le détourage venu du studio est octet pour octet le sien, mêmes fonds
    (`memeDetourage`) ; un fond lu à un niveau près (celui de l'aperçu,
    DIB) change le tracé : tout se refait, comme avant.
  - Des fils de réserve déjà chargés (`nouveauFil`) : en ligne, un fil
    neuf mettait 0,5 s à revalider ses modules, à chaque fichier. La page
    précharge ses 34 modules (`modulepreload`, la liste vérifiée par
    serveur.test.mjs). À 150 ms de latence, l'ouverture d'un logo −10 à
    −19 %.
  - À note égale, une écriture proposée se départage par le rang du tri
    (`choisirEcriture`), comme les polices : l'ordre d'arrivée des
    fichiers en décidait.
  - Mesurer dans un Chrome Playwright SANS fenêtre (`headless`, WebGPU
    compris) : une fenêtre de test au premier plan reçoit la frappe de
    Charlie.
- **Changer un seuil du tracé ou du texte : juger sur de vrais logos**
  clients avant et après (petits textes, puces, anneaux, en gros plan et sur
  fond noir), pas sur un seul. Le contrôle presse (`lib/controle.js`) le
  mesure : `node outils/banc-controle.mjs <logo.png>` trace un PNG en Node, donne
  l'accord, les îles perdues ou ajoutées et dessine la carte des
  désaccords. Essayé et écarté ainsi le 30 septembre 2026 : le lissage de
  Taubin (sans rétrécissement) à la place du laplacien de `lisser` — même
  fidélité (99,08 % → 99,08 % sur 6e3), 19 à 37 % de nœuds en plus.
- **Pas de bloc « Contrôle » dans le panneau** (30 septembre 2026, « le
  contrôle à droite ne sert à rien ») : pas de verdict. `lib/controle.js`
  reste la mesure du banc (`outils/banc-controle.mjs`, juger un changement
  du tracé) et de la teinte du nuancier la plus proche (la bulle d'une
  teinte).
- **La taille DTF se choisit** (1er octobre 2026, « pouvoir choisir la
  taille du DTF ») : dans le pied du panneau, au-dessus du blanc DTF —
  pas un bloc de contrôle. TOUT EN MILLIMÈTRES (« toutes les tailles
  doivent être en mm ») : un préréglage du tableau d'OLDA (les largeurs
  par emplacement : cœur et poitrine 55–80 mm, dos 200–340, bébé
  110–140, tote bag 205 ou 250 ; `lib/tailles-dtf.js`), ou la largeur ou
  la hauteur tapée, l'autre côté suit (au millimètre). Sans choix, 300 dpi
  des pixels (« Taille du fichier »). Elle reste d'un fichier à l'autre
  (une commande), n'est pas un geste de l'historique, et le nom des
  exports la dit (« -280x322mm »). Le tracé sort à cette taille ; Détouré garde ses
  pixels (le PNG dit la résolution qui l'y met). Une seule ligne
  ambre quand une image (Détouré, Image) y tombe sous 200 dpi. Ses
  cotes se lisent sur le plan (R).
- **Les textes en rond se sélectionnent** (30 septembre 2026, le t-shirt
  « SAINT MARTIN » : « s'il y a des mots écrits en rond, ou comme THE
  FRIENDLY ISLAND, ils doivent pouvoir être sélectionnés ; toutes les
  polices de cette image doivent être disponibles »). Les lettres
  s'enchaînent de proche en proche (`chainer`, `lib/courbes.js` : même
  taille au double près, même couleur, virage doux, les trous rebouchés),
  une courbe passe par le milieu de leurs cadres (arc de cercle ou
  polynôme), chaque lettre est remise à plat dans une toile à elle — sa
  part tournée mesurée sur ses jambages (`alpha` : 1 l'arc de « SAINT
  MARTIN », 0,5 le ruban, 0 un « drapeau ») —, et la lecture, la police
  et la pose y marchent comme sur une ligne droite ; chaque lettre posée
  revient sur la courbe par sa transformation. Une ligne courbe n'est
  jamais posée d'office (proposée), 4 lettres au moins ; elle passe devant
  la ligne droite qui a pris ses lettres penchées si elle a autant de
  lettres ; une chaîne aux pieds alignés et aux jambages droits reste une
  ligne droite (« Réserve Naturelle »). Une grande lettre à paraphe juste
  avant la ligne (le A d'« ANTILLES ») est sa lettrine : lue avec elle,
  gardée dessinée. Une lettre cerclée (turquoise cerclé de marine) se lit
  dans sa silhouette pleine (`pleine`, `lib/texte.js`) et sa police se
  pose avec son cerne (`cerneDe` : la lettre de la couleur du cerne, puis
  amincie de son épaisseur de celle du cœur). Juger sur
  `node outils/banc-lignes.mjs --avant=<ref> <png…>` (les lignes avant/après,
  sur les PNG de ~/Downloads) : « CERCLE DES CRÉATEURS » (1600w…webp) s'y
  lit en entier, « La gourde de Mélina » et les lignes du 6e3 restent
  droites.
- **Sous une police posée, le fond est remis uni** (30 septembre 2026,
  « avec une police il faut modifier le fond pour qu'il soit uni, sinon ça
  devient illisible ») : à `UNI` (12 %) de la hauteur des lettres autour
  d'elles, le mélange de l'ancienne lettre et du fond, et l'ombre du fond
  (sa teinte, plus sombre), prennent la couleur du fond — la plus
  fréquente juste au-delà — d'un aplat (`poserZone`, `lib/texte.js`) ;
  dans le vecteur, les débris de calque restés dans cette marge
  rejoignent la forme autour (`nettoyerAutour`, `lib/vecteur-lisse.js`)
  et la version Image y peint la teinte de la couche. Ce qui déborde de
  la marge (la région voisine, un contour) reste ; un fond en dégradé se
  comble de proche en proche, comme avant.
- **Un imprimé photographié sur un tissu (ou un papier) ombré se détoure à
  la couleur** (30 septembre 2026, « les fonds en couleurs doivent être
  propres ; l'app doit faire la différence entre une couleur unie et une
  texture ») : le fond est une teinte dont la clarté varie en douceur
  (`fondOmbre`, `lib/detourage.js`), l'image est éclairée à plat
  (`sansOmbre`), les plis contre le bord partent avec lui (`tissu`). Le
  graphiste ne le décide (`ombre`) que sur un fond clair, si le dessin est
  cerné d'un trait foncé (`cerne`, la moitié de son pourtour) et ne touche
  pas le bord ; l'éclairage à plat ne sert qu'à trouver le fond, le
  dessin garde les couleurs du fichier —
  mesuré sur les 70 fichiers de ~/Downloads : seul le t-shirt change ;
  des gens devant un mur restent une photo. Alors : à la couleur,
  « Partout », version Image, et l'IA des logos jusqu'à 1 800 px — c'est
  elle qui remet les aplats à plat (le grain du tissu, la trame) sans
  toucher au trait. Une poche peinte de la couleur du fond, à plus de
  ΔE 5 de lui (le ruban crème, plus jaune que le tissu), reste.
- **Une droite presque à 45° l'est tout à fait** (30 septembre 2026), à
  2° près et si ses points tiennent encore, comme l'horizontale et la
  verticale (`redresser`, `lib/geometrie.js`) ; pas d'autre angle.
- **Le studio ne s'écrit qu'avec ses jetons** (30 septembre 2026) : ni
  dégradé ni violet, aucune ombre aux boutons, `--ombre-flottant` pour ce
  qui flotte (menus, bulles, barres du plan, badges), trois tailles
  (`--t-*`), les rayons `--arrondi`, `--arrondi-carte`, `--arrondi-fenetre`,
  `--pilule` ou 50 %, un seul anneau de focus (`--anneau`). Restent écrits :
  les points ambre `#d97706`, le rose du Spot_1, le damier et les fonds du
  plan.
- **« Comparer » montre le fichier reçu en pleine taille au zoom**
  (`E.sourcePleine`), pas l'aperçu de 1 400 px agrandi.
- **Une barre fine au-dessus du studio, et l'historique des gestes** (30
  septembre 2026). La barre (`.o-studio-barre`, posée dans `index.html`,
  remplie par `gabaritBarre`) porte la marque, le fichier et ses
  dimensions (sortis du panneau), Annuler, Rétablir, Historique, Changer.
  L'historique (`lib/historique.js`) est une pile de **photos des
  réglages, jamais des pixels** : Annuler repose la photo d'avant et
  relance le calcul comme si on avait touché le réglage (`remettre`) — l'IA
  repart, les teintes et les polices d'une autre image s'y reportent par
  leur couleur et leur place. Un curseur glissé = une entrée, au
  relâchement ; 50 entrées au plus, l'ouverture (« Ouvert · décision du
  graphiste ») reste ; vidé à l'ouverture d'un autre fichier. Le point
  qu'on quitte reprend l'état vivant : ce que le graphiste décide après
  coup (la version après l'IA, les polices lues) y entre. Ctrl Z, Ctrl
  Maj Z, Ctrl Y — pas dans un champ texte. Annuler pendant « Améliorer
  l'image » l'arrête d'abord quand la photo en veut une autre (le geste annulé
  l'avait lancée) ; un autre geste fait pendant l'IA s'annule sans la
  relancer de zéro. Le fond de l'aperçu, le zoom, « Comparer » et les
  exports ne sont pas des gestes.
- **L'audit du 1er octobre 2026** (« tous les bugs, problèmes,
  ralentissements ») : ce qu'il a tranché.
  - L'export part sur le tracé des réglages du moment (`vecteurFrais`),
    jamais sur celui encore en vol ; un tracé devenu inutile se coupe net.
  - Le serveur : l'ETag est l'empreinte du contenu, pas la date (Railway
    date chaque fichier du dernier commit — les modèles repartaient à
    chaque mise en ligne). Ne pas revenir à la date.
  - Un SVG se rend à 2 400 px de grand côté, comme un PDF (`COTE_MAX`).
  - Un mot seul recadré (lettres à plus de 45 % de la hauteur) se relit
    avec ses formes hautes, seulement quand l'image n'a donné aucune
    ligne : une photo qui a ses lignes ne change pas (banc des lignes,
    70 fichiers, aucun ne change).
  - La géométrie parfaite perdue quand une boucle finit par une droite
    (`lib/geometrie.js`, `ji[0]`) : tranché le 27 novembre 2026 (« on
    corrige seulement sur les logos à plat ») — `finDroite`, seulement
    `genre === 'logo'` sans matière (`aPlat`), et seulement sur une
    boucle de droites (60 % du tour, aucune courbe au-delà de 30 %, pas
    de droite d'inflexion entre deux arrondis contraires). Le graphiste
    classe le phénix en « logo » : sans ces deux gardes, ses plumes se
    facettaient et le « s » de Bacchus cassait. Au banc (APLAT=1) :
    AUTOMAX −9 % de nœuds, ses filets droits ; Bacchus identique ; le
    phénix ne change que son « A ».

- **Les calques** (12 octobre 2026, « un système de calques : prendre
  l'écriture et la modifier, supprimer un objet qui me plaît pas ») : un
  calque est un élément que le graphiste a lu, jamais un calque dessiné —
  une LIGNE DE TEXTE, ou une FORME d'un seul tenant de l'image détourée de
  l'aperçu (`lib/calques.js`, `formesDe` : huit voisins, l'encre à un
  huitième d'opacité comme `effacer` ; 0,05 % de l'image au moins, 40 au
  plus ; les lettres d'une ligne ne se listent pas à part, `estLettre`).
  Le bloc « Calques » du panneau (ex-« Police ») les liste, chacun avec
  son œil (retiré = un retrait d'`effaces`, remis = ce retrait ôté) ; une
  forme se signale sous la souris et s'ouvre d'un clic — sur le plan ou
  dans le bloc — dans l'inspecteur : Retirer, sa couleur (les pastilles
  du nuancier, `reglages.teintesElements`, appliquées au détourage par
  `recolorer`, lib/effacer.js : les trois versions et les exports
  suivent). L'inspecteur d'une ligne a aussi sa couleur (`l.couleur`,
  posée avec la police : `poserZone`, `teinteDe`). Tout est dans les réglages :
  l'historique les photographie (« Élément : Kaki », « Couleur du texte :
  Beige », « Élément retiré/remis »). Rien ne change sur un logo qu'on ne
  touche pas (banc des mêmes octets : détourage, SVG, image, lignes
  identiques sur 8 logos).
- **Les calques déplacés** (12 octobre 2026, « déplacer ou redimensionner
  un calque, au niveau de Photoshop : démonter un logo comme je le
  souhaite ») : un élément (une forme, une ligne de texte) se sélectionne
  d'un clic (Maj : plusieurs), se DÉPLACE en le glissant (les guides
  magenta l'aimantent aux bords et centres de l'image et des autres
  éléments à 5 px, Ctrl les coupe), se REDIMENSIONNE par ses huit poignées
  (un coin : en proportion ; Maj : librement ; Alt : autour du centre ; un
  côté : ce côté seul), se TOURNE juste au-delà d'un coin (Maj : par 15°),
  se RETOURNE et se REPLACE dans son inspecteur, où sa géométrie se tape
  en mm (X, Y, L, H, ∠) ; les flèches le poussent (Maj : dix pixels),
  Suppr le retire, Échap désélectionne. Sa transformation est dans les réglages
  (`transformations`, lib/transformer.js : pivot, d, angle, s, en LARGEURS
  D'IMAGE — isotrope, le même nombre pour l'aperçu, l'image pleine et
  l'image agrandie par l'IA ; p' = pivot + d + R(angle)·S(s)·(p − pivot),
  le modèle de Photoshop, fermé sous tous les gestes, jamais de
  cisaillement), relative à sa PLACE D'ORIGINE (son adresse est celle
  d'`effaces`). Le fil l'applique au détourage après `effacer` et
  `recolorer` (`transformer` : les sélections d'abord — `selection`,
  lib/effacer.js, partagée —, chaque sprite coupé, son trou rebouché par
  lib/combler.js si la moitié de l'anneau est opaque, sinon transparent,
  puis chaque sprite reposé bicubique, le dernier dessus) ; une ligne dont
  la POLICE est posée n'y passe pas : ses lettres de police passent par la
  matrice dans la pose (`transformerPose`, `choixPolices` → `m`), ses
  anciennes lettres s'effacent sur place. Le studio ne lit ses éléments
  qu'à leur place d'origine (`E.calques`, les boîtes des lignes) et passe
  par la matrice pour tout ce qui se voit ou se clique (`coinsElement`,
  `elementSous`, `cadreLigneEcran`) ; pendant le geste, un aperçu bâti
  une fois (`batirApercuPrise` : le fond sans la sélection, rebouché comme
  le fera le fil, un sprite par élément) se dessine transformé à 60 fps
  (0,1 ms par pointermove) et reste jusqu'à l'image calculée qui le
  contient. LE PLAN EST L'IMAGE : un élément poussé au-delà de son bord
  serait coupé — les entrées se bornent (`bornerEntrees`), le bord se
  dessine pendant le geste. L'historique le dit (« Élément déplacé /
  agrandi / réduit / tourné / retourné / replacé », « Ligne déplacée »,
  « 2 éléments déplacés »), Ctrl Z le défait ; les mêmes octets sur un
  logo qu'on ne touche pas (banc de rejeu, 8 logos, 0 écart). Jugé au
  banc Playwright sans fenêtre (scratchpad `calques-deplaces.mjs`, 32
  contrôles : DIB déplacé, coin ×1,5, 30°, retourné, replacé au même
  octet, Ctrl Z, flèches, Suppr, « DIB » en Montserrat déplacé, le PNG
  exporté ; le t-shirt, « I'M HIS » en police déplacé). Pas fait : le
  rebouchage par MI-GAN sous un élément déplacé d'une PHOTO (à la
  couleur : il faudrait une session du modèle dans chacun des trois fils
  de détourage — la gomme reste là pour finir le fond à l'IA), la
  duplication (Alt + glisser), le cisaillement, l'ordre des calques à la
  main, un canevas qui s'agrandit au-delà de l'image. Une ligne SANS
  police dont les lettres tiennent au dessin (un texte sur un badge, une
  seule forme) ne se déplace pas seule : on le dit, une police la rend
  mobile.
- **La gomme** (12 octobre 2026) : un lasso tracé sur le plan (G ; un
  simple glissé tend un rectangle), puis Retirer (l'encre dedans part,
  pixel par pixel : `effaces` avec `coupe`) ou Combler (le fond se
  rebouche dessous). Le rebouchage transforme l'IMAGE DE TRAVAIL comme
  « Améliorer l'image » : ses polygones (`E.comble.liste`, en fractions)
  sont dans la photo de l'historique, Annuler les rejoue depuis l'image
  d'avant (`E.comble.base`), et l'IA qui repart les rejoue en finissant.
  Sur une photo ou une image, MI-GAN (vendor/migan-512.onnx, Picsart, MIT,
  28 Mo ; `comblerIA`, lib/detourage-travail.js : un recadrage de 2,5 fois
  le trou, 512 px au moins, seuls les pixels du trou repris ; ~0,4 s par
  recadrage sur la carte graphique, déterministe) ; sur un logo à plat,
  à la couleur (`lib/combler.js` : l'aplat de l'anneau à ΔE 5, sinon de
  proche en proche puis détendu — un dégradé traverse sans marche). Sur
  une PHOTO, les lettres remplacées par une police se reposent sur un
  fond rebouché par MI-GAN (`poser`, `z.comble`) ; une image ou un logo
  gardent l'aplat uni sous les lettres. Un grand trou dans le sujet même
  (l'oreille du lapin) ressort flou : le modèle travaille à 512 px — la
  gomme est faite pour un objet, un texte, pas pour redessiner le sujet.
- **Le modèle OLDA** (12 octobre 2026, « l'amélioration IA des logos de
  basse qualité, ce qui se fait de mieux au monde ») : aucun modèle public
  n'est appris sur des logos (aplats, lettres, filets, JPEG) — les
  diffusions en une étape (OSEDiff…) réinventent les lettres et pèsent des
  gigaoctets, SPAN (`4xNomosUni_span_multijpg`) plante à `run` sur WebGPU
  (ORT Web 1.30), les ESRGAN communautaires visent les photos ou
  l'animation. Le Compact « general » a donc été RÉENTRAÎNÉ sur 3 000
  logos synthétiques dégradés comme les fichiers des clients
  (`outils/logos-synthetiques.py`, `outils/entrainer-olda.py`,
  `outils/convertir-onnx.py` ; `vendor/olda-logo-x4.onnx`, la même
  architecture, la même vitesse). Au banc de six logos réduits ×4 et passés
  en JPEG 75 (`outils/banc-modeles.mjs`), PSNR sur les bords, dB :

  | Logo | general ×1 | general Ultra ×8 (avant) | OLDA ×1 | OLDA ×4 (après) | OLDA ×8 |
  |---|---|---|---|---|---|
  | Logo SSV | 21,05 | 21,77 | 22,41 | 22,49 | 22,50 |
  | LOGO DIB | 16,57 | 17,27 | 19,07 | 19,27 | 19,33 |
  | CERCLE DES CRÉATEURS | 19,25 | 20,71 | 20,68 | 20,90 | 20,91 |
  | 6e3 AME (illustration) | 15,19 | 15,75 | 15,64 | 15,80 | 15,84 |
  | CD44 (illustration) | 19,83 | 20,70 | 21,05 | 21,28 | 21,35 |
  | Strong Together (matière) | 18,32 | 18,80 | 18,14 | 18,40 | 18,44 |

  Tranché : un LOGO À PLAT ou une ILLUSTRATION passe au modèle OLDA —
  l'Ultra en QUATRE orientations (meilleure que les huit du general sur
  chaque logo, pour la moitié du temps ; huit n'apportent que 0,07 dB), et
  le passage simple quand l'Ultra ne tient pas dans son temps (+0,6 à
  +2,5 dB sur « anime ») — sur la carte graphique seulement (en fp16 :
  même dessin à 0,01 dB, 25 % plus vite) ; le PROCESSEUR garde « anime »
  (deux fois plus léger : 4,9 s contre 9,5 s par tuile de 416 en wasm) ;
  la MATIÈRE garde le general ×8 (le modèle OLDA y perd 0,4 dB). Les
  garde-fous (`recaler`, `fidele`, `borner`), « Améliorer la netteté »
  et le reste de la chaîne ne changent pas. Un ensemble general + OLDA
  (quatre orientations chacun) : 19,74 dB en moyenne contre 19,73, mais
  −0,7 sur DIB — écarté. Pour réentraîner (une autre dégradation, plus de
  polices) : les trois scripts d'outils/ dans un venv (torch, spandrel,
  Pillow), ~1 h sur un M5, puis le banc avant de remplacer.
- **La version Image ne se calcule que montrée ou exportée** (12 octobre
  2026, la vitesse) : un logo ouvert en Vecteur n'en a pas besoin
  (`m.image`, `besoinImage`) ; la demander après coup reprend le tracé
  final gardé dans son fil (`memo.multi`, mêmes réglages), seule l'image
  par couches se fait (3 à 16 % du tracé : 0,2 à 1,2 s). Les mêmes
  octets, plus tard. Mesuré dos à dos contre `main` (Chrome sans
  fenêtre, même profil, polices en cache, le poste chargé par ailleurs) :
  le 6e3 ouvert de bout en bout 55,5 → 43,4 s (l'IA 29,1 → 16,1 s : l'Ultra
  ×4 du modèle OLDA), LOGO DIB 18,8 → 14,7 s (10,4 → 6,4), AUTOMAX 4,8 →
  4,1 s ; les logos sans IA (SSV, CERCLE) inchangés à 3,6 s, leur tracé
  −20 % (2,2 → 1,8 s, 1,7 → 1,3 s).
- **L'inspecteur** (12 octobre 2026, « la bulle de modification s'ouvre
  directement sur l'objet que je souhaite modifier, c'est insupportable ;
  du haut de gamme, tout doit être fluide ») : RIEN NE FLOTTE SUR LE LOGO.
  Le plan montre la sélection (cadre, poignées, survol) ; le panneau de
  droite montre ses propriétés — l'inspecteur (`majInspecteur`,
  `lib/studio-detourage.js`), qui remplace les réglages du logo tant qu'un
  élément est choisi (le panneau glisse, 200 ms) et s'efface quand on
  désélectionne (Échap, « ← », un clic sur le vide du plan ; les réglages
  reviennent où ils en étaient). Il SE DÉDUIT de la sélection
  (`ligneInspectee`, `elementInspecte` ; plusieurs : le groupe ; l'encre
  cliquée hors de toute forme listée : `E.point`) — plus d'état de bulle
  à côté de `E.choix`. Une ligne : son texte en tête, Police (chaque
  police dans son dessin, la recherche par nom, le poste), Gras autour,
  Couleur, Géométrie, Retirer ; une forme : Couleur, Géométrie, Retirer ;
  un groupe : retourner, replacer, retirer ; « ‹ › » passe à l'élément
  voisin. Il RESTE pendant un déplacement, un changement de police, de
  version, de fond ; seuls la gomme, Comparer et un autre fichier le
  ferment ; une sélection qui n'existe plus (forme retirée, formes
  recalculées sous un autre seuil) sort d'elle-même. Un élément choisi
  depuis le bloc « Calques » vient à l'écran par un glissement de la vue
  (`cadrerVue`, 220 ms ; un banc qui lit les coins juste après un clic
  attend 300 ms). Le pied du panneau (taille DTF, PDF) reste dans les deux
  vues. La bulle du lasso se pose hors de son cadre (`placerHors`). Le
  calcul, les fils, les réglages, l'historique, les exports : pas un
  octet. Spec : docs/superpowers/specs/2026-10-12-inspecteur-design.md.
- **Le fond gardé, « Entier »** (12 octobre 2026, « j'ai des images avec
  fond parfois : une pochette d'album, une affiche de film — juste les
  améliorer en gardant le rectangle ») : le quatrième choix du bloc Fond
  (`methode: 'entier'`). Rien ne part — les pixels du fichier et son alpha
  tels quels (`detourage`, lib/detourage-travail.js) ; l'IA, la netteté,
  les calques, la gomme, les couleurs, les déplacements, l'historique
  (« Fond : Entier ») et les exports (le rectangle entier, le blanc DTF
  dessus) passent comme ailleurs. Un rectangle opaque est une seule forme
  d'alpha : pas de « Retirer cet élément » dessus (la gomme), et une
  forme de 90 % de l'image et plus ne se liste pas. Choisi, il ouvre en
  Détouré tant que la version n'est pas choisie ; le seuil se cache ; le
  bloc dit « Gardé ». D'office seulement quand le sujet trouvé par l'IA
  est toute l'image (`ENTIER_AUTO`, 95 % des pixels : rien à retirer,
  les bords restent) — une affiche se choisit d'un clic : rien ne
  distingue sûrement une affiche d'une photo à détourer, et l'erreur se
  rattrape d'un clic dans les deux sens. Spec :
  docs/superpowers/specs/2026-10-12-fond-entier-et-arcs-design.md.
- **Les arcs aux lettres reprises** (12 octobre 2026, « il y a encore des
  logos où toute la police n'est pas reconnue » : « LE CERCLE DES
  CRÉATRICES », 447 px, lu « LE CERCL » et « CRÉATR » à 50 %). Trois
  causes, trois règles, jugées au banc des lignes sur les 71 fichiers de
  ~/Downloads (outils/banc-lignes.mjs, avant/après, chaque règle éteinte
  à son tour dans une copie de lib/) : 8 fichiers changent, des courbes
  seulement (du bruit sur des photos ; jamais une ligne droite ni une
  chaîne d'un vrai texte) ; le 6e3, DIB, SSV inchangés dans l'app.
  - UNE LIGNE BANCALE REND SES PRISES (`rendre`, lib/texte.js) : les deux
    branches de feuilles autour du cercle faisaient une « ligne » de deux
    formes géantes (lib/polices.js, `lignes`), qui prenait le dernier E
    pour son accent (2a) et « DES » pour sa ponctuation (2b). Une ligne
    droite de deux formes au plus, non entière, dont les formes font trois
    fois la hauteur typique d'une lettre — lue sur les lignes entières de
    trois lettres lisibles au moins ; sans elles rien ne bouge — rend ce
    qu'elle a pris, à la taille d'une lettre (0,6 de cette hauteur), avant
    que les courbes ne se cherchent. Jugées toutes sur l'état de départ.
  - DEUX LETTRES SOUDÉES, EN DERNIER RECOURS (`soudee`, lib/courbes.js) :
    le « TR » agrandi par l'IA ne faisait qu'une forme, un pixel au-delà
    du double (`TAILLES`). Au bout d'une chaîne de quatre lettres lisibles
    (24 px de lecture), faute de lettre ordinaire qui la continue : une
    forme de 1,6 à 2,6 lettres (`DOUBLE`), de leur couleur (ΔE ≤ 12), de
    leur hauteur en travers du pas (0,6 à 1,3 : ni tiret ni feuille), son
    pas mesuré à son bord. Elle termine la chaîne ; seul le recollage à
    une autre chaîne la prolonge ; jamais pour reboucher un trou. La
    lecture sépare ses caractères (`lettresLues`), hors note de police.
  - UN BOUT D'UNE AUTRE COULEUR ET D'UNE AUTRE FORME PART (`BOUT_COULEUR`
    8 en ΔE2000, `BOUT_MIN` 6) : les feuilles dorées au bout de l'arc,
    sous les 25 de la chaîne. Sur une courbe de six lettres au moins
    (un mot de quatre garde ses bouts : l'étiquette du 6e3), à plus de 8
    de la couleur médiane — ou du double de l'écart entre voisines — ET
    plus bas que les lettres (¾) ou bien plus large (1,5). Jamais au
    milieu.
  - Essayé et écarté, au banc : lire les courbes avant les lignes droites
    sur toutes les lettres (43/71 changeaient, de vraies lignes perdues) ;
    des « lettres secondaires » reprises dans la chaîne (28, puis 26 : une
    courbe volait sa ponctuation à une vraie ligne, une courbe de dix
    lettres du 6e3 se perdait) ; comparer les tailles chaîne à chaîne au
    recollage, ou à la référence de la chaîne au lieu de la lettre du bout
    (un W passait pour une paire, une forme de 2,6 lettres pour une
    lettre) ; une paire dont le centre est à un pas et demi l'emportait sur
    la vraie lettre suivante. Les deux `ecartLab` ne sont pas les mêmes :
    ΔE2000 dans lib/lab.js (texte.js), euclidien dans courbes.js.
  - Résultat : les deux arcs lus en entier (8 et 12 formes), la police
    proposée à 78 % (Kameron) au lieu de 50 — proposée, pas reconnue :
    des lettres de 30 px dans un JPEG de 447, agrandies par l'IA, ne
    disent pas la police à coup sûr.

## Avec le comptoir

Le même studio vit dans `OLDA-Print-Studio` (lib/ identique au départ). Une
amélioration faite ici n'y remonte pas toute seule, ni l'inverse :
`outils/logo-maker-statique.mjs` du comptoir ramène ici sa version et
remplace `index.html`, `favicon.svg`, `lib/`, `vendor/`. Avant de le relancer,
regarder ce qui a changé ici (git) pour ne rien perdre.

## Plus de couche de blanc DTF (17 novembre 2026)

« Suppression définitive de la couche de blanc : c'est désormais mon RIP qui
gère cette partie, le fichier ne doit plus comporter cette couche. » Aucun
export (PDF vectoriel, PDF image, EPS) n'écrit plus de Spot_1 ni de
surimpression ; l'interrupteur « Blanc DTF » est parti. Les mentions du
Spot_1 plus haut sont historiques. Vers le BAT, un seul PDF repart (plus de
PDF « RIP » à part).

## Piloté par le BAT (17 novembre 2026)

`?pilote=<adresse du BAT>` : le BAT charge Logo Maker dans un cadre invisible
et lui envoie le logo par messages (`ecouterPilote`, lib/studio-detourage.js ;
`piloteDepuis`, lib/pont-bat.js). « Améliorer l'image » et « Améliorer la
netteté » toujours ensemble ; `vecteur` = tout le fond (creux compris),
`detoure` = le fond autour seulement. Le liseré d'une capture (un trait d'un
pixel autour de l'image) n'est plus pris pour le fond (`lisere`,
lib/detourage.js).

## Comme « Analyser » dans le BAT (20 novembre 2026)

« Le logo maker qui s'ouvre dans le BAT doit être la référence » ; « ça doit
être exactement la même app, la même side bar à droite ». La référence :
bat-studio, `src/js/vuereelle.js` et `src/css/logos.css` (classes `vr-*`).
- **Plein écran sombre** (jetons de `index.html` passés en sombre, bloc
  « Comme Analyser » en fin de style) : la barre en haut, le plan, le
  panneau de 340 px à droite.
- **La presse** (`dessinerPresse`, lib/studio-detourage.js) : 500 × 600 mm,
  la laize de 430 mm en pointillé, la règle en mm, cadrée à l'écran ; le
  zoom ne bouge que le logo (`E.vue`). « Tout voir » remplit la presse
  (`ajuster`). La taille imprimée en pastille sous le logo, rouge au-delà
  de la laize ou de la presse.
- **Le panneau, rien d'autre** : RETOUCHER LE LOGO (Logo Maker : la main
  rendue au graphiste et « Améliorer l'image » d'office, `logoMaker` ;
  ChatGPT : le prompt sur mesure du BAT, copié dans `lib/prompt-chatgpt.js`
  — une retouche là-bas se reporte ici ; Fiverr), COULEUR en menu déroulant
  (D'origine ou le nuancier ; une couleur sur Détouré passe en Vecteur),
  FOND (Film, Textile, Blanc, Noir, Couleur — le fond de la presse). Les
  anciens réglages (interrupteurs, version, détourage, tracé, contour,
  calques) restent dans la page, cachés (`.o-studio-reglages`) : leurs
  raccourcis marchent, le calcul n'a pas changé d'un octet. L'inspecteur
  d'un élément cliqué remplace encore le panneau. En bas : le PDF (ou
  « Renvoyer au BAT »), la disquette -04_MAKER, « Plus » (la taille DTF en
  tête, puis les autres formats).
- **Le chargement : la barre seule** (`dessinerPrep`), comme Logo Maker
  dans le BAT — surtitre, nom du fichier, grand pourcentage, barre (la
  moyenne des étapes, sans jamais reculer) ; plus de liste d'étapes ni de
  durées (remplace « Le calcul se lit étape par étape »). Un échec y reste
  en rouge jusqu'à sa croix.
- **Aucun code couleur à l'écran** : une teinte hors nuancier se dit par
  sa famille (`H.nomTeinte`, « Rouge foncé »).

## Logo Maker simplifié (21 novembre 2026)

« À l'ouverture, garde le logo en un seul bloc exploitable sans forcer la
vectorisation d'une image raster » ; « EVJF vectorisé, c'est inexploitable,
ça doit être de l'image ».
- **Un logo en pixels ne se vectorise jamais d'office** (`versionDOffice`,
  lib/studio-detourage.js) : JPEG, PNG, WebP… s'ouvrent en Détouré AVEC le
  fond vidé partout, lettres comprises (`pixelsVides` ; « le résultat
  parfait : la qualité de Brut, le fond vidé » — l'Image découpée au
  contour n'était pas exploitable). Une photo reste en Détouré autour. Le
  BAT (Analyser, `piloter` en 'auto') reçoit exactement ce résultat ; SVG, PDF et AI gardent le choix du graphiste. Le pilote du
  BAT (`E.pilote`) n'est pas touché. Une couleur du nuancier sur un logo en
  pixels reteint ses pixels (Image), elle ne le fait plus passer en Vecteur ;
  le PDF reste une image.
- **Sauf un LOGO À PLAT : il se trace d'office** (24 novembre 2026, « en
  partant du même logo ça ne donne jamais le même résultat : un beau logo
  bien vectorisé ; on refait la même chose, les contours sont flous et en
  escalier — ça marchait avant, il faut que ça marche ») : le même logo
  sortait tracé quand le BAT renvoyait son PDF déjà refait, en pixels quand
  il renvoyait le PNG reçu. Un logo en pixels que le graphiste lit à plat
  (`genre` 'logo', `logoAPlat`) s'ouvre en Vecteur, tracé sur l'image de
  l'Ultra HD — dans le studio et dans le BAT (`piloter` 'auto'). Une
  illustration (EVJF : `genre` 'image'), une matière, une photo restent en
  Détouré vidé ; un tracé qui lit du modelé rend le logo à Détouré, jamais à
  Image. Le même fichier donne le même PDF, octet pour octet. Côté BAT,
  Analyser et Améliorer renvoient toujours la même source (le fichier reçu),
  jamais le PDF déjà refait (bat-studio, `sourceMaker`).
- **Logo Maker ne se lance plus tout seul : le logo s'ouvre TEL QUEL**
  (24 novembre 2026, « Logo Maker ne doit plus se lancer tout seul » ;
  « j'ai un logo vecto que je veux mettre en HD, je n'ai pas besoin de
  mettre Logo Maker »). À l'ouverture (studio et Analyser) : fond
  « Entier » (rien ne part), aucune IA, aucune netteté, AUCUN TRACÉ : tout
  fichier en Détouré, un SVG, PDF, AI compris (27 novembre 2026, « j'ouvre
  mon logo pour seulement le passer en HD et ça me le vectorise
  automatiquement » : le Vecteur du studio est un tracé refait, jamais les
  courbes du fichier) ; tenu comme un choix
  (`vueChoisie`, `fondChoisi`, `creuxChoisi`) : ni le tracé, ni l'IA, ni
  Annuler ne le redécident. Le graphiste lit le fichier (`decision`), mais
  sa décision — version, fond, creux, IA, et le tracé d'office d'un logo à
  plat ci-dessus — ne s'applique qu'au clic sur « Logo Maker »
  (`logoMaker`). « Passer en Ultra HD » n'agrandit que l'image. Piloté par
  le BAT (« Améliorer », `E.pilote`), la décision s'applique d'office. Ce
  qui précède sur « le graphiste choisit la version à l'ouverture » et
  « un petit fichier se nettoie seul » vaut désormais pour le clic sur
  « Logo Maker ». Côté BAT, le survol d'un logo ne lance plus Logo Maker en
  arrière-plan.
- **L'export sort la décision finale du tracé** (24 novembre 2026) : un
  export demandé avant la fin du tracé partait tracé, demandé après il
  partait Détouré (Clear Ice SXM, son modelé lu par le tracé final). Il
  attend le tracé final (`vecteurFrais`) et sort Détouré si le tracé l'y a
  rendu : le même PDF à 0,3 s comme à 20 s.
- **Le bouton « Passer en Ultra HD » est toujours là** (24 novembre 2026,
  « j'ai un logo vectorisé qui me convient, je veux pouvoir le passer en HD
  rapidement ; un coup de Logo Maker et il ne ressemble plus à rien ») :
  sous « Retoucher le logo », dès qu'un logo est ouvert. Il ne change QUE
  l'image (l'Ultra forcée, `nettoyerImage(true, { garder })`) : la version,
  le fond et les creux de l'écran sont figés (`vueChoisie`, `fondChoisi`,
  `creuxChoisi`), rien ne se redécide sur l'image HD — un PDF vectoriel
  ressort vectoriel. En cours : « Ultra HD · 42 % » ; faite : « Ultra HD
  faite », grisé. Le bouton « Logo Maker », lui, redécide tout.
  Un logo FLOU en sort NET (27 novembre 2026, « passer un logo flou en
  HD, net, sans mettre de Logo Maker avant ») : le flou que le graphiste
  mesure (`decision.net`) se retire avant l'Ultra, comme avec Logo Maker ;
  un fichier net n'y passe pas. Les deux s'enchaînent dans les deux sens :
  Logo Maker après l'Ultra HD relit l'image HD sans relancer l'IA ; cliqué
  pendant l'Ultra HD, il relit l'image HD à son arrivée.
  SON TEMPS AVANT LE CLIC (27 novembre 2026, « qu'on sache si ça vaut le
  coup d'attendre ») : à l'ouverture, le fil de l'IA jauge l'Ultra sur la
  première tuile sans rien montrer (`jaugerUltra`, lib/detourage-travail.js :
  toutes ses orientations, plus ce que prend `garder`, mesuré à la
  dernière Ultra) ; le bouton dit « Passer en Ultra HD · ~12 s » ~1,5 s
  après l'ouverture. Annoncé 8/36/5/20 s, vrai 10/34/6/16 s (AVI, Bad
  Girl, Bacchus, Proof Studio). Sans carte graphique, pas de temps.
- **À l'ouverture, rien ne se montre** (27 novembre 2026, « à l'ouverture
  ça me met automatiquement un coup de Logo Maker, je veux qu'il ne se
  passe rien ») : la carte « Logo Maker · % » courait pendant la lecture
  du texte (pour le prompt ChatGPT) et passait pour Logo Maker. À
  l'ouverture (`prevue`, `p.fichier`), seul le fichier lu fait une
  barre, sous le surtitre « Ouverture » ; le
  reste se lit sans rien montrer. L'Ultra HD seule se dit « Ultra HD »,
  Logo Maker « Logo Maker ». Piloté par le BAT : inchangé.
- **Nouveau logo / Supprimer** (22 novembre 2026, « on doit pouvoir
  supprimer le logo en cours et facilement en ajouter un nouveau ») : dans
  la barre dès qu'un logo est ouvert. Nouveau ouvre le sélecteur (le
  fichier remplace le logo) ; Supprimer (`supprimerLogo`) arrête l'IA et le
  tracé et ramène le plan vide, « Choisir un fichier ».
- **Les couleurs du logo se changent une à une** (22 novembre 2026, « sur
  un logo vectoriel, on doit pouvoir sélectionner les couleurs et les
  modifier : passer le bleu en vert, le blanc en transparent ») : dans le
  menu Couleur, sous « D'origine », les teintes lues sur le détourage de
  l'aperçu (`paletteAuto`, une fois, avant tout changement ;
  `lirePaletteLogo`) ; un clic en choisit une : une couleur du nuancier,
  « Autre », « Transparent », ou d'origine. Écrit dans les réglages
  (`couleurs` : { palette, vers }) ; le fil reteint les PIXELS du
  détourage (`reteindre`, lib/reteindre.js : chaque pixel lu comme le
  mélange de ses deux teintes proches — le bord reste doux, le grain
  suit), après `recolorer` : rien n'est vectorisé, les trois versions,
  les exports et l'historique (« Couleur Bleu : Vert ») suivent. Sans
  changement, les mêmes octets. Pas pour une photo.
- **Ajouter un logo : un seul endroit, un seul clic** (22 novembre 2026,
  « je ne veux pas plusieurs endroits pour ajouter un logo, c'est le
  bordel » ; « on doit ajouter un logo très rapidement ») : le plan vide
  n'a qu'une carte « Ajouter un logo » ; un logo ouvert, seul « Ouvrir un
  logo » de la barre (à côté de la croix qui le ferme). Les deux, et
  Ctrl O, ouvrent tout de suite le sélecteur de Chrome dans
  Téléchargements (`ouvrirFichier`, lib/recents.js) ; glisser ou coller
  (Ctrl V) marchent aussi. Plus de volet « Derniers logos » ni de dossier
  relié (Chrome refusait Téléchargements, dossier système), plus de
  « Rouvrir » dans les réglages Maker, plus d'ouverture par le bouton
  Logo Maker sans logo. Ne pas rajouter d'autre entrée.
- **Le texte se recouvre et se réécrit** (22 novembre 2026, « quand l'app
  n'arrive pas à repérer les polices, je dois pouvoir les recouvrir pour
  les effacer et réécrire à cet endroit ») : l'outil Texte (T, la barre du
  plan, ou « Recouvrir et réécrire un texte » dans le panneau) — un cadre
  tiré sur le plan. Son bord dit ce qui recouvre l'ancien texte
  (`lireCadre` : transparent, ou la couleur du bandeau), l'encre la
  couleur du nouveau ; le texte et la police lus par l'OCR dessous sont
  repris (`ligneSousCadre`), sinon Montserrat Gras. Le panneau : le texte,
  la police (recherche dans tout le catalogue, chaque police dans son
  dessin ; les graisses de la famille), la couleur, « Sous le texte »
  (Vide, Couleur, Garder), Retirer ; un clic sur le cadre le rouvre.
  Écrit dans les réglages (`textesMain`) ; le fil le pose
  (lib/texte-main.js, `poserTextes`, après `reteindre` : les courbes de la
  police par opentype.js, suréchantillonnées, au plus grand dans le cadre,
  centré) — les trois versions, les exports, l'historique suivent.
- **La version se choisit dans le panneau** (27 novembre 2026, « il faut
  remettre la possibilité d'Image dans Logo Maker : c'est une image, on
  doit pouvoir parfaitement la détourer, vecteur et image ») : le bloc
  VERSION (Détouré, Vecteur, Image) est sorti des anciens réglages cachés,
  sous « Retoucher le logo ». Un clic l'emporte (`vueChoisie`) ; « Logo
  maker » la redécide. Côté BAT, la fenêtre « Améliorer » garde ses deux
  choix (bat-studio, `VERSIONS` d'ameliorer.js) ; le calcul est le même.
- **Une aquarelle n'est pas un logo à plat** (27 novembre 2026, Instant
  Floral, « j'ai besoin que l'app sache gérer Instant Floral ») : le
  graphiste la reconnaît (`estAquarelle`, lib/graphiste.js : des tons
  hors de ses teintes au milieu de ses surfaces, loin des bords, lisses,
  qui s'écartent doucement — 10 % du dessin au moins, `LAVIS`) et la lit
  en `genre` 'image' : Logo Maker la rend en Détouré vidé (l'Ultra HD, ses
  pixels, aucun tracé, pas de bords nets), Vecteur et Image à un clic.
  Mesuré sur ~/Downloads : seuls changent Instant Floral, sa version
  « Logo floral », le flocon translucide de Clear Ice, des captures de
  maquettes et la photo d'un document ; Aimé Leon Dore et New Balance
  (des imprimés photographiés, au grain fort) restent des logos. Une
  aquarelle se lit sur le fichier reçu (`redecider` : l'IA a pu adoucir
  ses lavis). SON BLANC EST LE PAPIER (« il reste du blanc entre les deux
  fleurs, il doit être enlevé ») : `aquarelle` passe aux réglages du
  détourage, et une poche couleur du fond enfermée par un lavis qui y fond
  doucement part, même sans bord net (`creux`, `doux` ; une vraie poche,
  (4 `s`)² pixels au moins : le liseré presque blanc au ras d'une lettre
  posée sur un lavis reste). Sur tout autre dessin, le reflet pâle d'un
  dégradé reste comme avant.
  SA VERSION IMAGE GARDE SES PIXELS (« un liseré blanc autour de la
  vectorisation, ça doit vraiment être net et pas flou ») : tracé EN TONS
  (un dégradé, une aquarelle : `multi.nuances`), les couches ne sont que des
  bandes de tons — `imageParCouches` (lib/image-nette.js, `enTons`) y
  prenait leurs frontières pour des rampes de bord et repeignait le cerne
  rouge foncé d'une feuille du rose de l'intérieur, en rayures : un liseré
  pâle tout autour. Désormais chaque pixel opaque du fichier fait foi et
  ils se lisent ensemble : l'image du fichier, découpée au bord du vecteur.
  Un tracé d'aplats garde sa règle (la rampe se refait, le halo d'un JPEG
  prend la couleur). Mesuré : les logos à plat ne bougent pas d'un pixel ;
  l'emblème de la Gendarmerie, Bad Girl, EVJF (des illustrations) perdent
  leurs barbouillages (fleur de lys rayée, yeux du lion, cheveux en
  aplats) — l'image redevient celle du fichier.
- **L'image est fixe** (21 novembre 2026, « on oublie les calques, ultra
  simple à utiliser, on finira avec ChatGPT ») : sur le plan, glisser
  déplace la vue, la molette zoome, rien d'autre — plus de sélection, de
  survol des textes, d'inspecteur, de gomme ni de raccourcis D/V/I/G ; plus
  de variantes ni d'épaisseur. Aucune police n'est posée d'office (la
  lecture reste, pour la fiche du prompt ChatGPT). Le code des calques reste
  dans la page, débranché ; ne pas le rebrancher sans demande.
- **Le texte réécrit, en tous sens** (22 novembre 2026, « plus facilement
  navigable dans la side bar, ultra épuré ; les textes en horizontal,
  vertical, etc. parfaitement adaptés ») : chaque texte a son `sens`
  (horizontal ; vertical qui se lit de bas en haut `monte` ou de haut en
  bas `descend` ; lettres `empile`es), une inclinaison (`angle`, degrés),
  l'alignement de ses lignes (`aligner`) et son interlettrage (`espace`,
  millièmes de corps) — lib/texte-main.js, `disposer` : le bloc mesuré à
  plat, tourné, au plus grand dans son cadre. Un cadre tiré bien plus haut
  que large (1,6) sans texte lu dessous s'ouvre vertical (`monte`). Le
  panneau : la liste (chaque texte dans sa police, sa pastille) ; un texte
  ouvert prend le bloc — « ‹ Textes », ‹ 2 / 3 ›, la corbeille, puis le
  champ, la police repliée sur une ligne (un clic la déplie : recherche et
  polices), graisse, sens, incliner, espace, couleur (le logo, noir,
  blanc, « Autre » ; le nuancier se déplie), dessous. Échap revient à la
  liste, Alt ← / → passe au voisin. Sur le plan, le cadre du texte ouvert
  se glisse et s'étire (dans l'image : le plan est l'image). Une frappe
  retardée vise le texte où on l'a tapée (`changerTm(…, k)`).
  Un clic sur le plan hors de tout texte (à côté du logo, dans son vide)
  valide le texte ouvert et revient à la liste, comme Échap (24 novembre
  2026, « cliquer à gauche ou à droite du logo pour valider »).
  Le texte écrit SE DÉPLACE SEUL (24 novembre 2026, « le fond blanc posé
  sur l'ancien texte doit rester, on doit déplacer le nouveau texte ») :
  glisser son cadre écrit le texte à sa `place` (lib/texte-main.js), le
  cache reste sur `cadre` (contour gris pointillé sur le plan). Tant que
  le texte n'a jamais bougé, les poignées étirent le cache avec lui ;
  ensuite, le texte seul. Tous les caches se posent avant tous les textes.
  Pendant le glissé, le centre du texte s'aimante au centre de l'image et
  à celui du logo (son encre, `cadreLogo`), horizontal et vertical, une
  ligne magenta le montre (Ctrl/Cmd : sans aimant).
- **Plus de bouton « Logo Maker » : Ultra HD, version, fond transparent**
  (28 novembre 2026, « Logo Maker en haut ne sert plus à rien puisqu'on
  peut choisir entre vectorisé et image ; une fois le logo ajouté on doit
  pouvoir le passer en Ultra, puis choisir vecteur ou image, puis passer
  très vite la couleur du fond, souvent blanc, en transparent — il peut
  avoir d'autres couleurs » ; « simplification et efficacité ») : le
  panneau se lit de haut en bas — « Passer en Ultra HD » (toujours visible,
  grisé sans logo), VERSION (Détouré, Vecteur, Image), et juste dessous
  « Fond blanc → transparent » : la teinte de la palette du logo qui tient
  60 % du bord de l'image (`couleurDuBord`, lib/vectoriser.js ; n'importe
  quelle couleur, « Fond bleu foncé → transparent ») passe transparente
  d'un clic, comme « Transparent » du menu Couleur (`reglages.couleurs`,
  ses pixels reteints partout, même dans les lettres) ; un second clic la
  remet, Ctrl Z aussi. Les autres teintes suivent en pastilles (« Une autre
  couleur »), chacune transparente d'un clic. Un bord déjà transparent :
  pas de bouton, les pastilles seules ; une photo : rien. ChatGPT et Fiverr
  descendent en bas (« Retoucher ailleurs »). La décision du graphiste ne
  s'applique plus que piloté par le BAT (« Améliorer ») ; ce qui précède
  sur « le clic sur Logo Maker » ne vaut plus que pour ce pilote.
- **Le panneau défile toujours, un menu ouvert se voit en entier** (28
  novembre 2026, « pas accès au fond transparent, la side bar ne scrolle
  pas ; ça ne doit plus arriver ») : les déroulants Couleur et Fond
  flottent sans défilement à eux (le `overscroll-behavior: contain` de
  leur corps avalait la molette : ni le menu ni le panneau ne bougeaient,
  la pastille Transparent restait sous « Télécharger »). À l'ouverture et
  quand il grandit (le nuancier déplié), le panneau seul défile pour le
  montrer (`montrerDeroulant`) ; le studio n'a plus de hauteur minimale
  (le cadre bas du dashboard : la page ne défile jamais, le panneau si).
  Ne pas redonner de défilement propre à un menu du panneau.
  1er décembre 2026 (« la bulle des couleurs ne fonctionne pas, je veux un
  truc ultra fluide et stylé ») : flottante, la bulle d'un logo aux
  nombreuses teintes passait encore sous « Télécharger » — le panneau ne
  défile pas jusqu'à ce qui flotte. Couleur et Fond SE DÉPLIENT DANS LE
  PANNEAU (la hauteur animée, `::details-content`, 260 ms), le panneau
  défile jusqu'à eux ; un seul ouvert, Échap les replie, un clic ailleurs
  non (le panneau bougerait sous la souris). Les teintes du logo en grille,
  le nuancier qui glisse en place quand une teinte s'ouvre (`data-neuf`).
  Ne pas les refaire flotter.
  LA BRODERIE EST DANS LE VOLET COULEUR (1er décembre 2026, « la broderie
  doit être dans les couleurs, absolument ») : son interrupteur au pied du
  volet, sous les teintes ; fermé, le volet dit « · Brodé ».
- **Le zoom ne zoome que le logo** (24 novembre 2026, « ça ne doit jamais
  bouger la fenêtre ou zoomer la fenêtre, c'est le logo qui zoome ») : la
  molette zoome le logo sous la souris PARTOUT sur le plan (la scène, sa
  barre, le chargement, la pastille de taille ; un menu qui défile garde
  sa molette sans Ctrl). Ctrl/Cmd + / − / 0 (et le pavé numérique)
  zooment le logo ou le remettent en « Tout voir », jamais la page, même
  dans un champ. Ctrl + molette (le pincement) hors du plan ne fait rien.
- **Deux colonnes, comme l'écran du BAT** (1er décembre 2026, « ça doit
  fonctionner comme BAT Studio, une barre à gauche, une barre à droite,
  pour uniformiser au maximum ») : à GAUCHE le logo, comme la commande du
  BAT (`.o-studio-gauche`) — sa fiche (vignette, nom, tailles), Texte,
  Retoucher ailleurs, et en pied « Ouvrir un logo » (le trait pointillé)
  et « Fermer le logo », sortis de la barre du haut (toujours une seule
  entrée pour ajouter un logo : la carte du plan vide, puis ce bouton) ;
  au CENTRE le plan ; à DROITE les réglages de l'image (Ultra HD,
  Version, Couleur, Fond), l'inspecteur, le PDF. Les largeurs du BAT :
  264 et 340 px, 232 et 292 sous 1 280 px. Dans Analyser, le pied de
  gauche se cache (le BAT ouvre et ferme ses logos).
- **Plusieurs logos ouverts** (1er décembre 2026, « supprime ça ici, on
  doit permettre simplement d'ouvrir plusieurs logos ») : la colonne de
  gauche liste les LOGOS (vignette, nom, tailles ; l'actif encadré), plus de
  bloc Texte ni de « Fermer le logo » — chaque fiche a sa croix (le voisin
  s'ouvre ; le dernier fermé, le plan vide). Le sélecteur (plusieurs
  fichiers), le glissé, le collé AJOUTENT à la liste ; plusieurs d'un coup :
  le premier s'ouvre. Passer à un autre logo garde celui qu'on quitte
  (`garderLogo` : la photo de ses réglages, son historique, l'image de son
  Ultra HD déjà faite, `hd`) ; au retour il est relu depuis son fichier puis
  sa photo reposée (`restaurer`, `remettre`) — l'Ultra faite ne se refait
  pas, une IA coupée en route repart. Un recadrage ou un fichier du BAT
  remplace le fichier du logo actif. Le texte réécrit (l'outil Texte du
  plan, T) a son bloc « Textes » à droite, montré dès qu'il y en a un.

## Charte Montagne (obligatoire)
La référence : https://claude.ai/artifact/3pKXa9Tkvxy4V4fUgwd3Cu

- Charger olda.css, olda-composants.css, barre.js et messages.js depuis le Dashboard. Mettre `montagne` sur le body. Ne jamais redéclarer un jeton partagé.
- Écran à 3 zones, colonnes égales (`--cote`). « Nouveau » en haut à gauche. L'action finale en bas à droite, au pied de la colonne de droite, et son résultat (`.m-resultat`) au-dessus. Le résultat reste à l'écran.
- Un seul bouton plein par écran. L'inspecteur ne défile pas, jamais d'accordéon. Dans une fenêtre longue, des volets qui se déplient sont permis (une carte par partie, son résumé, une seule ouverte, jamais `<details>` : charte.html du Dashboard).
- 5 tailles, 3 graisses, 7 arrondis, 3 ombres : toujours par variable. Une couleur propre à l'appli se déclare une fois en jeton, avec un nom en mots.
- Toujours `oldaMessages` (6 s), jamais `alert`, `confirm` ou `prompt`. Des mots, pas des codes. Aucun texte coupé. Jamais de mode sombre.
- `npm test` (contrôle `--montagne`) doit passer avant le déploiement. `npm run charte:maj` met le contrôle à jour.

## Enregistrer sur le poste (depuis le 9 décembre 2026)
Le bouton « Enregistrer » (PDF, SVG, PNG, EPS, kit) passe par la fenêtre commune `oldaEnregistrer` du Dashboard (`telecharger` dans `lib/studio-detourage.js`) : on choisit le dossier, le dernier revient, Annuler = rien ne part. Jamais de `a.download` direct. Ouvert depuis le BAT, le PDF repart au BAT comme avant.
