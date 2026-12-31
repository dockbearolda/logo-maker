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

- Adresse : `logo.myolda.com` (route du Worker) ; service lié : BAT (bat-studio).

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

## Les règles détaillées : `docs/regles.md`
L'ancien CLAUDE.md (77 Ko), gardé tel quel : tout ce qui a été décidé, fonction par fonction. Ne jamais le lire en entier : avant de toucher à une partie, y chercher son nom ou le sujet (grep), puis lire seulement la section trouvée. Ce qui y est tranché ne se défait pas sans la demande de Charlie.
Ses parties : Ce qui est tranché (ne pas défaire) · Avec le comptoir · Plus de couche de blanc DTF · Piloté par le BAT · Comme « Analyser » dans le BAT · Logo Maker simplifié.

## Tenir ce fichier
Il est lu à chaque session : il reste sous 6 Ko. Une règle = une ligne, sans date ni citation. On remplace une règle au lieu d'en empiler une nouvelle. Le détail et l'historique vont dans `docs/regles.md`.
