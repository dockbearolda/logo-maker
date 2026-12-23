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
      - UN LOGO À DÉGRADÉS garde ses pixels redessinés, dans un contour
        vectoriel. Le mettre à plat cassait ses dorés et ses ombres en éclats :
        c'est là que la qualité se perdait. */
import { reduire } from './vectoriser.js'
import { decider } from './graphiste.js'
import { detourer, fondsDuBord, sansTraitDuBord, TOLERANCE, APERCU_MAX } from './detourage.js'
import { recaler, fidele, borner, transparente, JUGE, FLOU } from './nettoyage.js'
import { netAPlat } from './net-a-plat.js'
import { vectoriserLisse } from './vecteur-lisse.js'
import { lignesImage, poseLigne, zonesDe, poserZone } from './texte.js'
import { glyphesDe, imageLigne, largeurDe } from './polices.js'
import { policesProches, proximite } from './polices-proches.js'
import { svgVersPdf } from './pdf-vectoriel.js'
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
   a rendu. Rend { data, largeur, hauteur, decision, plat, tolerance, fichier }. */
export const FINESSE = 2, COTE_TRACE = 1200, COTE_FIN = 2000, COTE_LU = 2000
/* CE QUE L'IA REGARDE : son temps suit la surface. À 960 pixels, elle rend
   3 840, plus que les 2 400 gardés. Un grand logo à plat déjà net n'en a pas
   besoin : il se trace tel quel. */
export const COTE_IA = 960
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
    if (v.plat) { lu(reduire(f.data, f.largeur, f.hauteur, COTE_LU)); return Object.assign({ decision, fichier: f, ms: M }, v, reduire(f.data, f.largeur, f.hauteur, COTE)) }
  }
  /* L'IA, un passage par dessin. */
  const dessins = transparente(f.data) ? enDeux(f) : [f], vus = dessins.map(d => reduire(d.data, d.largeur, d.hauteur, COTE_IA)), rendus = []
  for (const vu of vus) rendus.push(await agrandir(vu, decision))
  const ia = rendus[1] ? enUn({ data: new Uint8ClampedArray(rendus[0].data), largeur: rendus[0].largeur, hauteur: rendus[0].hauteur }, rendus[1]) : rendus[0]; top('ia')
  lu(reduire(ia.data, ia.largeur, ia.hauteur, COTE_LU)); top('lu')
  const { plat, tolerance } = regarder(ia, f, decision); top('regarder')
  /* Chaque dessin à sa taille, tenu par le fichier. */
  const tenus = rendus.map((d, k) => {
    const vu = vus[k], source = dessins[k], r = reduire(d.data, d.largeur, d.hauteur, plat ? finesse(f) : COTE)
    const src = d.vue && d.vue.nette ? d.vue : reduire(source.data, source.largeur, source.hauteur, Math.round(JUGE * Math.max(vu.largeur, vu.hauteur)))
    recaler(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur)
    fidele(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur, { flou: FLOU * src.largeur / vu.largeur })
    borner(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur, { rayon: Math.max(1, Math.round(src.largeur / vu.largeur)) })
    return r
  })
  const r = tenus[1] ? enUn(tenus[0], tenus[1]) : tenus[0]; top('tenir')
  return { data: r.data, largeur: r.largeur, hauteur: r.hauteur, decision, plat, tolerance, fichier: f, ms: M }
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

/* CE QU'EST LE LOGO, lu en petit (`COTE_VU`) :
   - `tolerance` : jusqu'où va le fond. L'IA l'a rendu presque uni : le premier
     vide entre ses teintes et celles du dessin le dit. À 28 d'office, les
     vagues beiges d'un logo sur papier crème et les reflets d'un anneau argenté
     partaient avec lui ;
   - `plat` : à plat, ou des dégradés ? Mis à plat, un logo qui l'était ne bouge
     pas. Sur 22 logos de clients : moins de 4 niveaux, contre plus de 7. */
export const COTE_VU = 900, PLAT_MOYEN = 5.5, PLAT_PART = 0.06
const PAS = 4, VIDE = 0.0005
export function regarder(r, fichier, decision) {
  const p = reduire(r.data, r.largeur, r.hauteur, COTE_VU), W = p.largeur, H = p.hauteur, a = p.data
  const uni = (i, m) => { for (const o of [-12, 12, -12 * W, 12 * W]) if (Math.abs(a[i] - a[i + o]) + Math.abs(a[i + 1] - a[i + o + 1]) + Math.abs(a[i + 2] - a[i + o + 2]) > m) return false; return true }
  const fonds = fondsDuBord(a, W, H), ecart = i => { let e = 255; for (const f of fonds) e = Math.min(e, Math.max(Math.abs(a[i] - f[0]), Math.abs(a[i + 1] - f[1]), Math.abs(a[i + 2] - f[2]))); return e }
  let tolerance = TOLERANCE
  if (fonds.length) {
    const cases = new Float64Array(64)
    let n = 0
    for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = (y * W + x) * 4; if (a[i + 3] > 250 && uni(i, 9)) { cases[Math.min(63, Math.floor(ecart(i) / PAS))]++; n++ } }
    let de = 1
    while (de * PAS < TOLERANCE && cases[de] > VIDE * n) de++
    let a2 = de
    while (a2 < 63 && cases[a2] <= VIDE * n) a2++
    tolerance = Math.max(10, Math.min(TOLERANCE, Math.round((de + a2) * PAS / 2)))
  }
  /* La matière (du cuir, de l'eau, une photo) n'est jamais à plat ; un petit
     fichier flou s'y confond. */
  if (decision.matiere && !decision.net) return { tolerance, plat: false }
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
  const cle = JSON.stringify([recette.fond !== false, recette.couleurs || []])
  if (r.pret && r.pret.cle === cle) return r.pret
  const L = r.largeur, H = r.hauteur, f = r.fichier, reglages = { tolerance: r.tolerance, interieur: true, ombre: r.decision.ombre, aquarelle: r.decision.aquarelle }
  /* La mise à plat, une fois pour toutes. */
  if (r.plat && !r.aplats) { r.aplats = new Uint8ClampedArray(r.data); netAPlat(r.aplats, L, H, { echelle: L / f.largeur, source: f }) }
  const base = r.aplats || r.data
  let det = recette.fond === false ? { data: base, fonds: [] } : detourer(base, L, H, reglages, 1)
  if (recette.couleurs && recette.couleurs.length) det = { data: detourer(det.data, L, H, { tolerance: COULEUR, interieur: true, fonds: recette.couleurs }, 1).data, fonds: (det.fonds || []).concat(recette.couleurs) }
  return (r.pret = { cle, base, data: det.data, fonds: det.fonds || [] })
}
/* Jusqu'où va « Supprimer cette couleur ». */
export const COULEUR = 40
export const preparer = (r, recette = {}) => { sansFond(r, recette) }

/* 3. LE FICHIER RENDU. `recette` : { fond : faux pour le garder, couleurs :
   [[r, v, b]…] à retirer, vecteur : tracer même un dégradé, polices }. Rend
   { pdf, sorte : 'vecteur' | 'image', cadre (en part de l'image), couleurs,
   rangs }. */
export async function composer(r, textes, recette = {}) {
  const L = r.largeur, H = r.hauteur, f = r.fichier, { base, data, fonds } = sansFond(r, recette)
  const rang = textes ? rangs(textes, recette.polices) : [], k = textes ? L / textes.largeur : 1
  const poses = rang.map((c, i) => c < 0 ? null : aLaTaille(textes.lignes[i].choix[c].pose, k)).filter(Boolean)
  const lecture = poses.length ? { f: textes.f / k, W: textes.W, encres: textes.encres } : null
  /* La place du dessin rendu, en part du fichier du client. */
  const p = f.place, part = c => [(p.x + c.x / L * f.largeur) / p.largeur, (p.y + c.y / H * f.hauteur) / p.hauteur, (p.x + (c.x + c.largeur) / L * f.largeur) / p.largeur, (p.y + (c.y + c.hauteur) / H * f.hauteur) / p.hauteur]
  if (r.plat || recette.vecteur) {
    const v = vectoriserLisse(data, L, H, { fonds, source: base, alpha: true, lissage: 70, trouer: false, geometrie: true, miettes: true, origine: Math.max(f.largeur, f.hauteur), nuances: true, texte: lecture, remplacements: poses, aPlat: r.plat, coteTravail: finesse(f) })
    if (!v.formes) throw new Error('vide')
    return { pdf: new TextEncoder().encode(svgVersPdf(v.svg, { titre: 'Logo' })), sorte: 'vecteur', cadre: part(v.cadre), couleurs: v.couleurs, rangs: rang }
  }
  /* L'image : les lettres choisies repeintes dans les pixels (les anciennes
     s'effacent), puis le dessin au ras de son contour. */
  const image = poses.length ? new Uint8ClampedArray(data) : data
  for (const z of lecture ? zonesDe(poses, lecture.f, L, H) : []) {
    z.data = new Uint8ClampedArray(z.l * z.h * 4)
    for (let y = 0; y < z.h; y++) { const o = ((z.y + y) * L + z.x) * 4; z.data.set(image.subarray(o, o + z.l * 4), y * z.l * 4) }
    poserZone(z, z.poses.map(i => poses[i]), lecture)
    for (let y = 0; y < z.h; y++) image.set(z.data.subarray(y * z.l * 4, (y + 1) * z.l * 4), ((z.y + y) * L + z.x) * 4)
  }
  let x0 = L, y0 = H, x1 = -1, y1 = -1
  for (let y = 0, i = 3; y < H; y++) for (let x = 0; x < L; x++, i += 4) if (image[i] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y }
  if (x1 < 0) throw new Error('vide')
  const l = x1 - x0 + 1, h = y1 - y0 + 1, net = new Uint8ClampedArray(l * h * 4)
  for (let y = 0; y < h; y++) { const o = ((y0 + y) * L + x0) * 4; net.set(image.subarray(o, o + l * 4), y * l * 4) }
  return { pdf: await imageVersPdf(net, l, h, { titre: 'Logo' }), sorte: 'image', cadre: part({ x: x0, y: y0, largeur: l, hauteur: h }), couleurs: [], rangs: rang }
}
