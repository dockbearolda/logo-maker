/* ================================================ LE LOGO REFAIT D'UN CLIC DROIT
   22 décembre 2026 : « ajouter le logo moche du client et pouvoir ultra
   rapidement en faire un logo ultra qualitatif » ; « ça ne doit plus être
   lent » ; « tout doit se passer par le clic droit ». Le BAT envoie un logo,
   une recette, et reçoit son PDF. Pas de réglage : trois étapes, chacune
   gardée en mémoire — changer de police ou retirer une couleur ne refait que
   la dernière.
   1. `redessiner` : le trait d'une capture retiré, l'IA en un seul passage
      (quatre fois plus grand), réduit AUSSITÔT à `COTE` pixels — tout le reste
      travaille dessus, trois fois plus vite qu'à 5 120 —, puis tenu par le
      fichier du client (lib/nettoyage.js).
   2. `lireTextes`, dans un second fil : les lignes lues, les deux polices les
      plus proches de chacune (lib/polices-proches.js).
   3. `composer` : le fond et les couleurs demandées partent, puis
      - UN LOGO À PLAT se trace : des aplats, des courbes, net à toute taille ;
      - UN LOGO À DÉGRADÉS se trace aussi, chaque forme remplie de son dégradé
        (lib/degrades.js). Le mettre à plat cassait ses dorés et ses ombres en
        éclats : c'est là que la qualité se perdait ;
      - UNE PHOTO, UNE GRAVURE, DE LA MATIÈRE gardent leurs pixels redessinés.
      Le choix est automatique, et l'utilisateur peut toujours demander l'autre
      (`format`). */
import { reduire, agrandir as agrandi } from './vectoriser.js'
import { decider } from './graphiste.js'
import { detourer, fondsDuBord, sansTraitDuBord, TOLERANCE, APERCU_MAX } from './detourage.js'
import { recaler, fidele, borner, transparente, JUGE, FLOU } from './nettoyage.js'
import { netAPlat } from './net-a-plat.js'
import { vectoriserLisse } from './vecteur-lisse.js'
import { lignesImage, poseLigne, zonesDe, poserZone, lettresDeZone, milieu } from './texte.js'
import { glyphesDe, imageLigne, largeurDe, epaissir } from './polices.js'
import { policesProches, proximite } from './polices-proches.js'
import { enZones, enFormes, perte, degradeDe, couleurEn } from './degrades.js'
import { svgVersPdf, formesVersPdf } from './pdf-vectoriel.js'
import { imageVersPdf } from './pdf-image.js'

export const COTE = 2400

/* LE LOGO SANS SES MARGES. Un logo sur sa page blanche n'en remplit souvent que
   le tiers : l'IA, le détourage et le tracé calculaient surtout du blanc. Un
   fond uni (ou transparent) se rogne d'abord au dessin, à `MARGE` près — le
   bord reste du fond. Rend le logo rogné et sa place (`place`) dans le fichier. */
export const MARGE = 0.03
export function rogner(f) {
  const { data, largeur: L, hauteur: H } = f, fonds = fondsDuBord(data, L, H)
  const place = { x: 0, y: 0, largeur: L, hauteur: H }
  const dehors = i => data[i + 3] < 16 || fonds.some(c => Math.abs(data[i] - c[0]) < TOLERANCE && Math.abs(data[i + 1] - c[1]) < TOLERANCE && Math.abs(data[i + 2] - c[2]) < TOLERANCE)
  /* Un rang compte s'il a plus que des poussières. */
  const lignes = new Uint32Array(H), colonnes = new Uint32Array(L)
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < L; x++, i += 4) if (!dehors(i)) { lignes[y]++; colonnes[x]++ }
  const bouts = v => { const min = Math.max(1, Math.round(v.length / 1000)); let a = 0, b = v.length - 1; while (a < b && v[a] < min) a++; while (b > a && v[b] < min) b--; return [a, b] }
  const [y0, y1] = bouts(lignes), [x0, x1] = bouts(colonnes), m = Math.max(12, Math.round(MARGE * Math.max(x1 - x0, y1 - y0)))
  const x = Math.max(0, x0 - m), y = Math.max(0, y0 - m), l = Math.min(L, x1 + m + 1) - x, h = Math.min(H, y1 + m + 1) - y
  if (x1 <= x0 || y1 <= y0 || l * h > 0.9 * L * H) return Object.assign({ place }, f)
  const r = new Uint8ClampedArray(l * h * 4)
  for (let k = 0; k < h; k++) r.set(data.subarray(((y + k) * L + x) * 4, ((y + k) * L + x + l) * 4), k * l * 4)
  return { data: r, largeur: l, hauteur: h, place: { x, y, largeur: L, hauteur: H } }
}

/* 1. LE LOGO REDESSINÉ. `fichier` : { data, largeur, hauteur } ; `agrandir(img,
   decision)` : un passage de l'IA, l'image qu'il a vue avec (`vue`, rendue
   nette si le fichier était flou) ; sans lui, les pixels du client tels quels.
   `lu(img)` reçoit l'image de l'IA dès qu'elle est là : le texte s'y lit
   pendant que la suite se fait. À plat, le logo se trace : deux fois la
   finesse du fichier suffit (`FINESSE`) — plus grand, le tracé suit le grain
   du JPEG et prend trois fois plus de temps ; en pixels, il garde ce que l'IA
   a rendu. Rend { data, largeur, hauteur, decision, plat, tolerance, fichier,
   grand } ; `grand()` : le même en pleine taille, pour sortir en image. */
export const FINESSE = 2, COTE_TRACE = 1200, COTE_FIN = 2000, COTE_LU = 2000
/* CE QUE L'IA REGARDE : son temps suit la surface. À 960 pixels, elle rend
   3 840 — ce qu'il faut pour imprimer une image de 30 cm à 300 points par
   pouce (`COTE_IMAGE`). Un petit logo, qui en sort plus petit, repasse une
   fois s'il est assez léger (`REPASSE`), puis s'agrandit. Un grand fichier
   déjà net n'a pas besoin d'elle : il est meilleur que ce qu'elle en voit. */
export const COTE_IA = 960, COTE_IMAGE = 3840, REPASSE = 1.2e6
const finesse = f => Math.round(Math.max(COTE_TRACE, Math.min(COTE_FIN, FINESSE * Math.max(f.largeur, f.hauteur))))
export async function redessiner(fichier, agrandir = null, lu = () => {}) {
  const M = {}; let t = performance.now(); const top = k => { const n = performance.now(); M[k] = Math.round(n - t); t = n }
  sansTraitDuBord(fichier.data, fichier.largeur, fichier.hauteur)
  const f = rogner(fichier); top('rogner')
  const apercu = reduire(f.data, f.largeur, f.hauteur, APERCU_MAX)
  const decision = decider(Object.assign(apercu, { echelle: apercu.largeur / f.largeur }), f); top('decider')
  if (!agrandir) return { data: f.data, largeur: f.largeur, hauteur: f.hauteur, decision, plat: false, tolerance: TOLERANCE, fichier: f, ms: M }
  if (!decision.nettoyer && Math.max(fichier.largeur, fichier.hauteur) >= 1400) {
    const v = regarder(f, f, decision)
    if (v.plat || Math.max(f.largeur, f.hauteur) >= COTE) { lu(reduire(f.data, f.largeur, f.hauteur, COTE_LU)); return Object.assign({ decision, fichier: f, ms: M, grand: async () => f }, v, reduire(f.data, f.largeur, f.hauteur, COTE)) }
  }
  /* L'IA, un passage par dessin. */
  const dessins = transparente(f.data) ? enDeux(f) : [f], vus = dessins.map(d => reduire(d.data, d.largeur, d.hauteur, COTE_IA)), rendus = []
  for (const vu of vus) rendus.push(await agrandir(vu, decision))
  const ia = rendus[1] ? enUn({ data: new Uint8ClampedArray(rendus[0].data), largeur: rendus[0].largeur, hauteur: rendus[0].hauteur }, rendus[1]) : rendus[0]; top('ia')
  lu(reduire(ia.data, ia.largeur, ia.hauteur, COTE_LU)); top('lu')
  const { plat, tolerance } = regarder(ia, f, decision); top('regarder')
  /* Chaque dessin à la taille voulue, tenu par le fichier. */
  const tenir = cote => rendus.map((d, k) => {
    const vu = vus[k], source = dessins[k], r = reduire(d.data, d.largeur, d.hauteur, cote)
    if (r.data === d.data) r.data = new Uint8ClampedArray(d.data)
    const src = d.vue && d.vue.nette ? d.vue : reduire(source.data, source.largeur, source.hauteur, Math.round(JUGE * Math.max(vu.largeur, vu.hauteur)))
    recaler(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur)
    fidele(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur, { flou: FLOU * src.largeur / vu.largeur })
    borner(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur, { rayon: Math.max(1, Math.round(src.largeur / vu.largeur)) })
    return r
  }), un = t => t[1] ? enUn(t[0], t[1]) : t[0]
  /* De la matière sort en image, presque toujours : tout de suite en grand. */
  const cote = plat ? finesse(f) : decision.matiere ? COTE_IMAGE : COTE, r = un(tenir(cote)); top('tenir')
  const grand = Math.max(r.largeur, r.hauteur) >= COTE_IMAGE ? null : async () => {
    let t = tenir(COTE_IMAGE)
    const petit = Math.max(t[0].largeur, t[0].hauteur) < COTE_IMAGE
    if (petit && t[0].largeur * t[0].hauteur <= REPASSE) { const net = Object.assign({}, decision, { net: false }), suite = []; for (const d of t) { const v = await agrandir(d, net); suite.push(reduire(v.data, v.largeur, v.hauteur, COTE_IMAGE)) } t = suite }
    const g = un(t)
    return petit ? agrandi(g.data, g.largeur, g.hauteur, COTE_IMAGE) : g
  }
  return { data: r.data, largeur: r.largeur, hauteur: r.hauteur, decision, plat, tolerance, fichier: f, grand, ms: M }
}

/* UN LOGO SUR FOND TRANSPARENT EST DEUX DESSINS : ses couleurs, prolongées
   au-delà de son bord, et sa forme (l'opacité, en gris). Posé sur du blanc
   comme l'IA le voyait, ses bords s'en mêlaient, et le tracé y trouvait un
   liseré blanc. Une couleur sûre est opaque ; un voile (une ombre) garde la
   sienne, un bord à moitié transparent prend celle d'à côté. */
export function enDeux({ data, largeur: L, hauteur: H }) {
  const n = L * H, de = new Int32Array(n).fill(-1), loin = new Float32Array(n).fill(1e9)
  const semer = bon => { for (let p = 0; p < n; p++) if (bon(p)) { de[p] = p; loin[p] = 0 } }
  const prendre = (p, q, d) => { if (loin[q] + d < loin[p]) { loin[p] = loin[q] + d; de[p] = de[q] } }
  /* Le plus proche, en deux passes. */
  const etendre = () => {
    for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < L; x++, p++) { if (x) prendre(p, p - 1, 1); if (y) { prendre(p, p - L, 1); if (x) prendre(p, p - L - 1, 1.414); if (x < L - 1) prendre(p, p - L + 1, 1.414) } }
    for (let y = H - 1, p = n - 1; y >= 0; y--) for (let x = L - 1; x >= 0; x--, p--) { if (x < L - 1) prendre(p, p + 1, 1); if (y < H - 1) { prendre(p, p + L, 1); if (x < L - 1) prendre(p, p + L + 1, 1.414); if (x) prendre(p, p + L - 1, 1.414) } }
  }
  semer(p => data[p * 4 + 3] >= 200)
  etendre()
  semer(p => data[p * 4 + 3] >= 8 && loin[p] > 2.5)
  etendre()
  const couleurs = new Uint8ClampedArray(n * 4), forme = new Uint8ClampedArray(n * 4)
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const q = (de[p] < 0 ? p : de[p]) * 4
    couleurs[i] = data[q]; couleurs[i + 1] = data[q + 1]; couleurs[i + 2] = data[q + 2]
    forme[i] = forme[i + 1] = forme[i + 2] = data[i + 3]
    couleurs[i + 3] = forme[i + 3] = 255
  }
  return [{ data: couleurs, largeur: L, hauteur: H }, { data: forme, largeur: L, hauteur: H }]
}
const enUn = (couleurs, forme) => { const d = couleurs.data, o = forme.data; for (let i = 0; i < d.length; i += 4) d[i + 3] = o[i]; return couleurs }

/* CE QU'EST LE LOGO, lu en petit :
   - `tolerance` (à `COTE_FOND`) : jusqu'où va le fond. L'IA l'a rendu presque
     uni : le premier vide entre ses teintes et celles du dessin le dit. À 28
     d'office, les vagues beiges d'un logo sur papier crème et les reflets d'un
     anneau argenté partaient avec lui ;
   - `plat` (à `COTE_PLAT`) : à plat, ou des dégradés ? Mis à plat, un logo qui
     l'était ne bouge pas. Sur 22 logos de clients : moins de 4 niveaux, contre
     plus de 6,9. Plus petit encore, deux d'entre eux changent d'avis. */
export const COTE_FOND = 900, COTE_PLAT = 600, PLAT_MOYEN = 5.5, PLAT_PART = 0.06
const PAS = 4, VIDE = 0.0005
function jusquOuVaLeFond({ data: a, largeur: W, hauteur: H }) {
  const fonds = fondsDuBord(a, W, H)
  if (!fonds.length) return TOLERANCE
  const uni = i => { for (const o of [-12, 12, -12 * W, 12 * W]) if (Math.abs(a[i] - a[i + o]) + Math.abs(a[i + 1] - a[i + o + 1]) + Math.abs(a[i + 2] - a[i + o + 2]) > 9) return false; return true }
  const ecart = i => { let e = 255; for (const f of fonds) e = Math.min(e, Math.max(Math.abs(a[i] - f[0]), Math.abs(a[i + 1] - f[1]), Math.abs(a[i + 2] - f[2]))); return e }
  const cases = new Float64Array(64)
  let n = 0
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = (y * W + x) * 4; if (a[i + 3] > 250 && uni(i)) { cases[Math.min(63, Math.floor(ecart(i) / PAS))]++; n++ } }
  let de = 1
  while (de * PAS < TOLERANCE && cases[de] > VIDE * n) de++
  let fin = de
  while (fin < 63 && cases[fin] <= VIDE * n) fin++
  return ombreSurNoir(a, W, H, fonds) || Math.max(10, Math.min(TOLERANCE, Math.round((de + fin) * PAS / 2)))
}
/* L'OMBRE D'UN LOGO CLAIR SUR FOND NOIR : presque noire elle aussi, personne ne la
   voit sur le fichier — le fond parti, elle restait en éclats noirs entre les
   lettres. Elle part avec lui, si un vide franc la sépare du dessin (`CREUX`). Un
   gris foncé voulu tient plus de place, ou a une couleur : il reste. */
const NOIR = 12, OMBRE = 80, CREUX = 112
function ombreSurNoir(a, W, H, fonds) {
  if (fonds.some(f => Math.max(...f) > NOIR)) return 0
  let ombre = 0, teinte = 0, creux = 0, dessin = 0
  for (let i = 0; i < W * H * 4; i += 4) {
    const haut = Math.max(a[i], a[i + 1], a[i + 2])
    if (a[i + 3] < 250 || haut <= TOLERANCE) continue
    if (haut >= CREUX) dessin++
    else if (haut >= OMBRE) creux++
    else if (haut - Math.min(a[i], a[i + 1], a[i + 2]) > 32) teinte++
    else ombre++
  }
  return ombre && ombre < 0.35 * dessin && teinte < 0.03 * dessin && creux < 0.08 * dessin ? OMBRE : 0
}
export function regarder(r, fichier, decision) {
  const tolerance = jusquOuVaLeFond(reduire(r.data, r.largeur, r.hauteur, COTE_FOND))
  /* La matière (du cuir, de l'eau, une photo) n'est jamais à plat ; un petit
     fichier flou s'y confond. */
  if (decision.matiere && !decision.net) return { tolerance, plat: false }
  const { data: a, largeur: W, hauteur: H } = reduire(r.data, r.largeur, r.hauteur, COTE_PLAT)
  const det = detourer(a, W, H, { tolerance, interieur: true, ombre: decision.ombre, aquarelle: decision.aquarelle }, 1).data, b = new Uint8ClampedArray(a)
  netAPlat(b, W, H, { echelle: Math.max(1, W / fichier.largeur), source: fichier })
  const autour = [-3, 3, -3 * W, 3 * W, -2 - 2 * W, 2 + 2 * W, 2 - 2 * W, -2 + 2 * W]
  let n = 0, somme = 0, loin = 0
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) {
    const i = (y * W + x) * 4
    if (det[i + 3] < 250) continue
    /* Le dedans des aplats seulement : un bord bouge toujours. */
    let bord = false
    for (const o of autour) { const j = i + o * 4; if (det[j + 3] < 250 || Math.abs(b[j] - b[i]) + Math.abs(b[j + 1] - b[i + 1]) + Math.abs(b[j + 2] - b[i + 2]) > 24) { bord = true; break } }
    if (bord) continue
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
    n++; somme += d
    if (d > 10) loin++
  }
  return { tolerance, plat: !n || (somme / n < PLAT_MOYEN && loin / n < PLAT_PART) }
}

/* 2. LES TEXTES : chaque ligne bien lue, ses deux polices les plus proches,
   déjà posées. `r` : le logo redessiné ; `lire(images)` : la lecture ;
   `charger(face)` : une police. Rend { f, W, encres, lignes : [{ texte, cadre
   (en part de l'image), choix : [{ nom, face, fidele, pose }] }] }. */
export const LU = 80
export async function lireTextes(r, { lire, charger, catalogue }) {
  const t = lignesImage(r.data, r.largeur, r.hauteur)
  const haute = l => { const v = l.map(x => x.y1 - x.y0 + 1).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(0.9 * v.length))] }
  const lignes = t.lignes.filter(l => l.entiere && haute(l) >= 10)
  const lus = lignes.length ? await lire(lignes.map(l => imageLigne(l, largeurDe(l, t.W)))) : []
  /* Deux lectures d'un même texte (droite, courbe) : la mieux lue reste. */
  const sure = i => Math.min(lus[i].confiance, lus[i].mot) >= LU
  const note = i => (sure(i) ? 1e6 + 1000 * lignes[i].filter(x => !x.ponctuation).length : 0) + Math.min(lus[i].confiance, lus[i].mot) + (lignes[i].courbe ? 0.5 : 0)
  const garde = lignes.map(() => true)
  lignes.forEach((l, i) => {
    for (const o of l.rivales || []) {
      const j = lignes.indexOf(o)
      if (j < 0 || !garde[i] || !garde[j]) continue
      if (note(j) > note(i)) garde[i] = false
      else garde[j] = false
    }
  })
  const vues = lignes.map((ligne, i) => {
    if (!garde[i] || !sure(i) || lus[i].texte.replace(/[^\p{L}\p{N}]/gu, '').length < 3) return null
    const glyphes = glyphesDe(ligne, lus[i].texte, largeurDe(ligne, t.W), lus[i].symboles)
    return glyphes && !glyphes.every(g => g.colle) ? { ligne, glyphes, lu: lus[i] } : null
  }).filter(Boolean)
  const props = vues.length ? await policesProches(vues.map(v => v.glyphes), catalogue, charger) : []
  const sortie = []
  vues.forEach(({ ligne, glyphes, lu }, i) => {
    const choix = props[i].map(p => ({
      nom: p.fichier.nom, face: p.fichier, groupe: p.groupe, fidele: proximite(glyphes, p.police, p.etire).fidele,
      pose: poseLigne(ligne, t.W, t.f, { texte: lu.texte, police: p.police, symboles: lu.symboles, etire: p.etire }),
    })).filter(c => c.pose)
    if (!choix.length) return
    const c = choix[0].pose.cadre
    sortie.push({ texte: lu.texte, cadre: [c[0] / r.largeur, c[1] / r.hauteur, c[2] / r.largeur, c[3] / r.hauteur], choix })
  })
  return { f: t.f, W: t.W, encres: t.encres, largeur: r.largeur, lignes: sortie }
}
/* Des lettres posées sur l'image lue, à la taille du rendu (`k` fois). */
function aLaTaille(p, k) {
  const commandes = c => c.map(o => { const n = { type: o.type }; for (const v of ['x', 'y', 'x1', 'y1', 'x2', 'y2']) if (o[v] !== undefined) n[v] = o[v] * k; return n })
  return Object.assign({}, p, { lettres: p.lettres.map(l => ({ commandes: commandes(l.commandes), pixels: l.pixels })), cadre: p.cadre.map(v => v * k), hauteur: p.hauteur * k, cerne: p.cerne && Object.assign({}, p.cerne, { epaisseur: p.cerne.epaisseur * k }) })
}

/* LA POLICE DE CHAQUE LIGNE : celle que la recette demande (`polices` : le
   rang du choix, -1 pour les lettres d'origine), sinon la plus proche si elle
   suit le dessin du client. Les lignes d'une même police (`groupe`) en changent
   ensemble : un titre refait au-dessus d'un sous-titre d'origine jurerait. */
export const rangs = (textes, polices = []) => {
  const fidele = new Map()
  for (const { choix: [c] } of textes.lignes) fidele.set(c.groupe, c.fidele && fidele.get(c.groupe) !== false)
  return textes.lignes.map(({ choix }, i) => {
    const v = polices[i]
    return v === undefined || v === null ? (fidele.get(choix[0].groupe) ? 0 : -1) : choix[v] ? v : -1
  })
}

/* LE LOGO SANS SON FOND, prêt à rendre : ce qui ne dépend pas des polices, fait
   pendant que le second fil lit le texte. Gardé pour la recette d'après. */
function sansFond(r, recette) {
  const cle = JSON.stringify([recette.fond !== false, recette.points || []])
  if (r.pret && r.pret.cle === cle) return r.pret
  const L = r.largeur, H = r.hauteur, f = r.fichier, reglages = { tolerance: r.tolerance, interieur: true, ombre: r.decision.ombre, aquarelle: r.decision.aquarelle }
  /* La mise à plat, une fois pour toutes. */
  if (r.plat && !r.aplats) { r.aplats = new Uint8ClampedArray(r.data); netAPlat(r.aplats, L, H, { echelle: L / f.largeur, source: f }) }
  const base = r.aplats || r.data
  let det = recette.fond === false ? { data: base, fonds: [] } : detourer(base, L, H, reglages, 1)
  const retirees = (recette.points || []).map(p => couleurAu(r, base, p)).filter(Boolean), entier = retirees.length ? det.data : null
  if (retirees.length) det = { data: detourer(det.data, L, H, { tolerance: COULEUR, interieur: true, fonds: retirees }, 1).data, fonds: (det.fonds || []).concat(retirees) }
  return (r.pret = { cle, base, data: det.data, fonds: det.fonds || [], entier })
}
/* « SUPPRIMER CETTE COULEUR » : celle qui est sous la souris (`point`, en part du
   fichier du client), lue ici, dans l'image d'où elle part — l'écran la montre
   passée par les encres du PDF. La plus présente autour. */
export const COULEUR = 40
function couleurAu(r, d, [x, y]) {
  const L = r.largeur, H = r.hauteur, f = r.fichier, p = f.place, X = Math.round((x * p.largeur - p.x) / f.largeur * L), Y = Math.round((y * p.hauteur - p.y) / f.hauteur * H), cases = new Map()
  for (let v = Math.max(0, Y - 3); v <= Math.min(H - 1, Y + 3); v++) for (let u = Math.max(0, X - 3); u <= Math.min(L - 1, X + 3); u++) {
    const i = (v * L + u) * 4
    if (d[i + 3] < 128) continue
    const k = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4), c = cases.get(k) || [0, 0, 0, 0]
    c[0]++; c[1] += d[i]; c[2] += d[i + 1]; c[3] += d[i + 2]; cases.set(k, c)
  }
  const m = [...cases.values()].sort((a, b) => b[0] - a[0])[0]
  return m ? [m[1] / m[0], m[2] / m[0], m[3] / m[0]].map(Math.round) : null
}
/* Ce que rend le moteur : 'vecteur' ou 'image'. `recette.format` l'emporte ; sans
   l'IA (« Supprimer le fond »), les pixels du client restent les siens. */
const sorteDe = (r, pret, recette) => recette.format === 'vecteur' || r.plat || (recette.hd !== false && tientEnDegrades(r, pret)) ? 'vecteur' : 'image'
/* Une image sort en pleine taille : ses pixels la suivent à l'impression. */
async function enPlace(r, recette) {
  if (recette.format !== 'image') { const pret = sansFond(r, recette); if (sorteDe(r, pret, recette) === 'vecteur') return { r, pret, sorte: 'vecteur' } }
  if (r.grand) { r.image = Object.assign({}, r, await r.grand(), { plat: false, aplats: null, pret: null, grand: null }); r.grand = null }
  const g = r.image || r
  return { r: g, pret: sansFond(g, recette), sorte: 'image' }
}
export async function preparer(r, recette = {}) { const { pret, sorte } = await enPlace(r, recette); if (sorte === 'vecteur' && !r.plat) pret.zones = pret.zones || zonesDuTrace(r, pret.data, pret.fonds) }

/* UN LOGO À DÉGRADÉS TIENT-IL EN TRACÉS ? Jugé en petit (`COTE_PLAT`) sur ce qu'il
   y perdrait. Sur 22 logos de clients : les logos dessinés perdent moins de 13 %
   de leurs pixels, une gravure et un dessin à la craie plus de 40 %. De la matière
   (de l'eau, une photo) n'y gagne que des facettes. */
export const PERTE = 0.22, PERTE_GROS = 0.07, VOILE = 0.04, PERTE_MATIERE = 0.04, FACETTES = 0.008
const pixelDe = (r, W) => W / r.largeur * Math.max(r.largeur, r.hauteur) / Math.max(r.fichier.largeur, r.fichier.hauteur)
function tientEnDegrades(r, pret) {
  if (pret.tient !== undefined) return pret.tient
  const { data, largeur: W, hauteur: H } = reduire(pret.data, r.largeur, r.hauteur, COTE_PLAT), p = perte(data, W, H, enZones(data, W, H, pixelDe(r, W), pret.fonds))
  pret.perte = p
  return (pret.tient = p.voile < VOILE && p.douze < PERTE && p.gros < PERTE_GROS && (!r.decision.matiere || (p.douze < PERTE_MATIERE && p.facettes < FACETTES)))
}
function zonesDuTrace(r, data, fonds) {
  const p = reduire(data, r.largeur, r.hauteur, finesse(r.fichier)), W = p.largeur, H = p.hauteur, pixel = pixelDe(r, W)
  return Object.assign(enZones(p.data, W, H, pixel, fonds), { data: p.data, W, H, pixel })
}

/* LA COULEUR DES LETTRES dont la police change : le dégradé de leur ligne (un
   titre doré le reste), sinon celui de chacune ; `null` : à lire sur ses pixels
   (`poserZone`). Un modèle de dégradé par lettre. */
const LIGNE_JUSTE = 6, LETTRE_JUSTE = 9
function teintesDe(z, toutes, lecture, L) {
  const qui = lettresDeZone(z, toutes, lecture.f, lecture.W), dans = toutes.map(() => [])
  for (let y = 2; y < z.h - 2; y++) for (let x = 2, q = y * z.l + 2; x < z.l - 2; x++, q++) {
    const k = qui[q]
    if (!k || z.data[q * 4 + 3] < 250 || qui[q - 2] !== k || qui[q + 2] !== k || qui[q - 2 * z.l] !== k || qui[q + 2 * z.l] !== k) continue
    dans[k - 1].push(q)
  }
  const modele = ks => {
    const tous = ks.flatMap(k => dans[k]), pas = Math.max(1, Math.floor(tous.length / 1500)), n = Math.floor(tous.length / pas), e = new Float64Array(n * 6)
    if (n < 24) return null
    for (let i = 0; i < n; i++) { const q = tous[i * pas], o = i * 6; e[o] = z.x + q % z.l; e[o + 1] = z.y + ((q / z.l) | 0); e[o + 2] = z.data[q * 4]; e[o + 3] = z.data[q * 4 + 1]; e[o + 4] = z.data[q * 4 + 2]; e[o + 5] = 1 }
    return degradeDe(e, n)
  }
  const rendu = toutes.map(() => null)
  for (const pose of new Set(toutes.map(t => t.pose))) {
    if (pose.cerne && !pose.couleur) continue
    const ks = toutes.map((t, k) => t.pose === pose ? k : -1).filter(k => k >= 0)
    /* La couleur choisie à la main pour cette ligne, dans le studio. */
    if (pose.couleur) { for (const k of ks) rendu[k] = { sorte: 'plat', couleur: pose.couleur }; continue }
    const ligne = modele(ks)
    if (ligne && ligne.manque < LIGNE_JUSTE) { for (const k of ks) rendu[k] = ligne.modele; continue }
    for (const k of ks) { const m = modele([k]); if (m && m.manque < LETTRE_JUSTE) rendu[k] = m.modele }
  }
  return rendu
}
/* UNE COULEUR SUPPRIMÉE EMPORTE SES LETTRES : elles ne se reposent pas dans la
   police, de la couleur du dessin d'à côté. */
function sansLesLettresParties(textes, { entier, data }, L, H, k) {
  const f = textes.f / k, W = textes.W, partie = ({ pixels }) => {
    let n = 0, vides = 0
    for (const p of pixels) {
      const x = Math.min(L - 1, Math.floor((p % W + 0.5) / f)), y = Math.min(H - 1, Math.floor((Math.floor(p / W) + 0.5) / f)), i = (y * L + x) * 4 + 3
      if (entier[i] >= 128) { n++; if (data[i] < 128) vides++ }
    }
    return vides > n / 2
  }
  return Object.assign({}, textes, { lignes: textes.lignes.map(l => Object.assign({}, l, { choix: l.choix.map(c => Object.assign({}, c, { pose: Object.assign({}, c.pose, { lettres: c.pose.lettres.filter(le => !partie(le)) }) })) })) })
}
/* Un chemin de police (en pixels de l'image) en chemin SVG, `k` fois. */
const enChemin = (commandes, k) => commandes.map(c => c.type + ['x1', 'y1', 'x2', 'y2', 'x', 'y'].filter(v => c[v] !== undefined).map(v => Math.round(c[v] * k * 100) / 100).join(' ')).join('')

/* 3. LE FICHIER RENDU. `recette` : { hd : faux sans l'IA, fond : faux pour le
   garder, points : [[x, y]…] des couleurs à retirer, format : 'vecteur' ou
   'image' (sinon le meilleur des deux), polices }. Rend { pdf, sorte : 'vecteur' | 'image', cadre (en part de
   l'image), couleurs, rangs }. */
export async function composer(logo, textes, recette = {}) {
  const { r, pret, sorte } = await enPlace(logo, recette), L = r.largeur, H = r.hauteur, f = r.fichier, { base, data, fonds } = pret
  const rang = textes ? rangs(textes, recette.polices) : [], k = textes ? L / textes.largeur : 1
  if (pret.entier && textes) textes = sansLesLettresParties(textes, pret, L, H, k)
  const poses = rang.map((c, i) => c < 0 ? null : aLaTaille(textes.lignes[i].choix[c].pose, k)).filter(p => p && p.lettres.length)
  /* Un texte dont la couleur est partie n'a plus de police à choisir. */
  if (pret.entier && textes) textes.lignes.forEach((l, i) => { if (!l.choix[0].pose.lettres.length) rang[i] = null })
  const lecture = poses.length ? { f: textes.f / k, W: textes.W, encres: textes.encres } : null
  /* La place du dessin rendu, en part du fichier du client. */
  const p = f.place, part = c => [(p.x + c.x / L * f.largeur) / p.largeur, (p.y + c.y / H * f.hauteur) / p.hauteur, (p.x + (c.x + c.largeur) / L * f.largeur) / p.largeur, (p.y + (c.y + c.hauteur) / H * f.hauteur) / p.hauteur]
  const enDegrades = sorte === 'vecteur' && !r.plat
  if (sorte === 'vecteur' && r.plat) {
    const v = vectoriserLisse(data, L, H, { fonds, source: base, alpha: true, lissage: 70, trouer: false, geometrie: true, miettes: true, origine: Math.max(f.largeur, f.hauteur), nuances: true, texte: lecture, remplacements: poses, aPlat: true, coteTravail: finesse(f) })
    if (!v.formes) throw new Error('vide')
    return { pdf: new TextEncoder().encode(svgVersPdf(v.svg, { titre: 'Logo' })), sorte, cadre: part(v.cadre), couleurs: v.couleurs, rangs: rang }
  }
  const { image, lettres } = poserLettres(data, L, H, poses, lecture, !enDegrades)
  if (enDegrades) {
    const zones = poses.length ? zonesDuTrace(r, image, fonds) : pret.zones || (pret.zones = zonesDuTrace(r, data, fonds)), v = formesDe(zones, lettres, L)
    if (!v) throw new Error('vide')
    return { pdf: new TextEncoder().encode(formesVersPdf(v, { titre: 'Logo' })), sorte, cadre: part(v.cadre), couleurs: [], rangs: rang }
  }
  let x0 = L, y0 = H, x1 = -1, y1 = -1
  for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < L; x++, i += 4) if (image[i] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y }
  if (x1 < 0) throw new Error('vide')
  const l = x1 - x0 + 1, h = y1 - y0 + 1, net = new Uint8ClampedArray(l * h * 4)
  for (let y = 0; y < h; y++) { const o = ((y0 + y) * L + x0) * 4; net.set(image.subarray(o, o + l * 4), y * l * 4) }
  return { pdf: await imageVersPdf(net, l, h, { titre: 'Logo' }), sorte, cadre: part({ x: x0, y: y0, largeur: l, hauteur: h }), couleurs: [], rangs: rang }
}
/* LES LETTRES CHOISIES : les anciennes s'effacent des pixels ; les nouvelles s'y
   peignent (`peindre`, une image), ou se posent en tracés par-dessus. */
function poserLettres(data, L, H, poses, lecture, peindre) {
  const image = poses.length ? new Uint8ClampedArray(data) : data, lettres = []
  for (const z of lecture ? zonesDe(poses, lecture.f, L, H) : []) {
    z.data = new Uint8ClampedArray(z.l * z.h * 4)
    for (let y = 0; y < z.h; y++) { const o = ((z.y + y) * L + z.x) * 4; z.data.set(image.subarray(o, o + z.l * 4), y * z.l * 4) }
    const siennes = z.poses.map(i => poses[i]), toutes = siennes.flatMap(pose => pose.lettres.map(le => ({ pose, le }))), modeles = teintesDe(z, toutes, lecture, L)
    const lues = []
    poserZone(z, siennes, Object.assign({ peindre, lues, teintes: modeles.map(m => m && (m.sorte === 'plat' ? m.couleur : (x, y) => couleurEn(m, x, y))) }, lecture))
    if (!peindre) toutes.forEach(({ pose, le }, i) => {
      const poser = (commandes, modele) => lettres.push({ commandes, modele, milieu: milieu(le) })
      if (pose.cerne && !pose.couleur) { poser(le.commandes, { sorte: 'plat', couleur: pose.cerne.couleur }); poser(epaissir(le.commandes, -pose.cerne.epaisseur), { sorte: 'plat', couleur: pose.cerne.interieur }); return }
      const c = lues[i] || lues.find((v, j) => v && toutes[j].pose === pose)
      if (modeles[i] || c) poser(le.commandes, modeles[i] || { sorte: 'plat', couleur: c })
    })
    for (let y = 0; y < z.h; y++) image.set(z.data.subarray(y * z.l * 4, (y + 1) * z.l * 4), ((z.y + y) * L + z.x) * 4)
  }
  return { image, lettres }
}
/* LES ZONES ET LES LETTRES EN FORMES, prêtes pour `formesVersPdf` et
   `formesVersSvg` ; `cadre` : leur place dans l'image. null : rien à tracer. */
function formesDe(zones, lettres, L) {
  const e = zones.W / L, v = enFormes(zones.data, zones.W, zones.H, zones, zones.pixel), forme = (d, m, milieu, regle) => m.sorte === 'plat' ? { d, regle, couleur: m.couleur.map(Math.round) } : { d, regle, degrade: m, milieu }
  const formes = v.formes.map(o => forme(o.chemin, o.modele, o.milieu, 'evenodd')).concat(lettres.map(o => forme(enChemin(o.commandes, e), aEchelle(o.modele, e), o.milieu.map(x => x * e), 'nonzero')))
  if (!formes.length) return null
  const c = cadreDe(v.cadre, lettres, e, zones.W, zones.H)
  return { boite: [c.x, c.y, c.largeur, c.hauteur], largeur: c.largeur / e, hauteur: c.hauteur / e, formes, cadre: { x: c.x / e, y: c.y / e, largeur: c.largeur / e, hauteur: c.hauteur / e } }
}
/* LE « VECTEUR » DU STUDIO, quand le logo a des dégradés (lib/detourage-travail.js) :
   les mêmes formes, dans les pixels de son image. `data` : le logo détouré ;
   `origine` : le grand côté du fichier reçu ; `poses`, `lecture` : les polices
   choisies. null : ses dégradés n'y tiennent pas (une photo, une gravure). */
export function degradesDe({ data, largeur: L, hauteur: H, fonds = [], origine = 0, matiere = false, poses = [], lecture = null }, garde = {}) {
  const k = (origine || Math.max(L, H)) / Math.max(L, H), r = { data, largeur: L, hauteur: H, fichier: { largeur: L * k, hauteur: H * k }, decision: { matiere } }
  garde.pret = garde.pret || { data, fonds }
  if (!tientEnDegrades(r, garde.pret)) return null
  const { image, lettres } = poserLettres(data, L, H, lecture ? poses : [], lecture, false)
  const v = formesDe(lettres.length ? zonesDuTrace(r, image, fonds) : garde.zones || (garde.zones = zonesDuTrace(r, data, fonds)), lettres, L)
  if (!v) return null
  const u = v.largeur / v.boite[2], n = x => Math.round(x * u * 100) / 100
  return { boite: v.boite.map(n), largeur: v.largeur, hauteur: v.hauteur, formes: v.formes.map(f => Object.assign({}, f, { d: f.d.replace(/-?\d*\.?\d+(?:e-?\d+)?/g, x => n(Number(x)) + '') }, f.degrade ? { degrade: aEchelle(f.degrade, u), milieu: f.milieu.map(x => x * u) } : {})) }
}
/* Un dégradé lu dans l'image, `k` fois. */
const aEchelle = (m, k) => m.sorte === 'plat' ? m : Object.assign({}, m, { points: m.points.map(p => [p[0] * k, p[1], p[2], p[3]]) }, m.sorte === 'rond' ? { x: m.x * k, y: m.y * k } : {})
/* Le cadre des formes, lettres comprises. */
function cadreDe(cadre, lettres, k, W, H) {
  let [x0, y0, x1, y1] = cadre ? [cadre.x, cadre.y, cadre.x + cadre.largeur, cadre.y + cadre.hauteur] : [W, H, 0, 0]
  for (const l of lettres) for (const c of l.commandes) for (const [a, b] of [['x', 'y'], ['x1', 'y1'], ['x2', 'y2']]) if (c[a] !== undefined) { x0 = Math.min(x0, c[a] * k); x1 = Math.max(x1, c[a] * k); y0 = Math.min(y0, c[b] * k); y1 = Math.max(y1, c[b] * k) }
  x0 = Math.floor(x0); y0 = Math.floor(y0)
  return { x: x0, y: y0, largeur: Math.ceil(x1) - x0, hauteur: Math.ceil(y1) - y0 }
}
