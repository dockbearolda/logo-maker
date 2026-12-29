/* LE FIL DE CALCUL DU STUDIO DE DÉTOURAGE (lib/studio-detourage.js).
   Le détourage d'une grande image prend une seconde, l'IA de une à quinze :
   ici, hors de la page, les curseurs restent fluides pendant que ça
   calcule. Un Worker de module ; sans Worker, le studio appelle `traiter`
   lui-même, dans la page.
   L'IA (le moteur ONNX et le modèle, vendor/) ne se charge qu'au premier
   message `ia` : un logo sur fond blanc n'en tire pas un octet. Elle tourne
   sur la carte graphique quand le navigateur en donne une (WebGPU : une
   seconde), sinon sur le processeur (WebAssembly : quinze). */
import { netAPlat } from './net-a-plat.js'
import { detourer, creux, bordDuFond, imageCollee, voiles, aplatirVoiles, TOLERANCE, APERCU_MAX } from './detourage.js'
import { entreeModele, masqueEnOctets, affinerMasque, poserSujet, rogner, replacer, COTE_MODELE, BIREFNET, PHOTO } from './sujet.js'
import { vectoriserLisse, fondsLus } from './vecteur-lisse.js'
import { nettoyerParTuiles, entreeTuile, enOrientations, aireACalculer, fidele, borner, recaler, COTE_NETTOYAGE, COTE_PROCESSEUR, ORIENTATIONS, TUILE, MARGE, FLOU, JUGE, FACTEUR } from './nettoyage.js'
import { reduire, agrandir } from './vectoriser.js'
import { rendreNet } from './nettete.js'
import { imageParCouches } from './image-nette.js'
import { famillesDe, choisirPolices, essayerFamille, imageLigne, glyphesDe, ligneDe, harmoniser, boiteDe, largeurDe } from './polices.js'
import { decrireFace, famillesPoste, lireFace } from './polices-poste.js'
import { effacer, recolorer } from './effacer.js'
import { reteindre } from './reteindre.js'
import { poserTextes, cleFace } from './texte-main.js'
import { formesDe } from './calques.js'
import { transformer, transformerPose } from './transformer.js'
import { elargir } from './contour.js'
import { lignesImage, poseLigne, zonesDe, poserZone, grasPx, ombrePortee, masqueLettres, margeEffacement } from './texte.js'
import { combler, masquePolygone, elargirMasque } from './combler.js'
import { choisirEcriture, ligneUnie } from './ecriture.js'
import { lireLignes, lireDictionnaire, HAUT } from './lecture.js'
import { redessiner, lireTextes, preparer, composer, degradesDe, regarder } from './express.js'
import { formesVersSvg } from './pdf-vectoriel.js'
import { catalogue } from './polices-proches.js'

const VENDOR = new URL('../vendor/', import.meta.url)
const MODELE = 'isnet-general-int8.onnx'
/* Sa taille, pour l'avancement du téléchargement : compressé en route, le
   fichier n'annonce que sa taille compressée. */
const TAILLE_MODELE = 44229662
/* LE MODÈLE DU NETTOYAGE (lib/nettoyage.js) : Real-ESRGAN, 2,5 Mo. */
const MODELE_NETTOYAGE = 'realesr-animevideov3.onnx'
const TAILLE_NETTOYAGE = 2492908
/* CELUI DE LA MATIÈRE (lib/detourage.js, `aDeLaMatiere`) : Real-ESRGAN
   appris sur des photos, 4,9 Mo — les fils d'une broderie, le grain d'un
   cuir, l'eau restent ce qu'ils sont, là où celui des logos en fait des
   aplats. Il fait aussi l'ULTRA d'un logo à plat (lib/nettoyage.js) :
   passé jusqu'à huit fois, retourné et pivoté, ses dessins moyennés, il
   nettoie mieux que celui des logos (30 septembre 2026). */
const MODELE_MATIERE = 'realesr-general-x4v3.onnx'
const TAILLE_MATIERE = 4866428
/* LES MÊMES EN DEMI-PRÉCISION (outils/realesr-fp16.py, 1er octobre 2026) :
   sur une carte graphique qui calcule en float16, l'Ultra va 1,4 fois plus
   vite, son dessin à ±0,02 dB de celui en float32. */
const DEMI_NETTOYAGE = ['realesr-animevideov3-fp16.onnx', 1253359]
const DEMI_MATIERE = ['realesr-general-x4v3-fp16.onnx', 2445360]
/* LE MODÈLE OLDA (12 octobre 2026, « l'amélioration IA des logos de
   basse qualité, ce qui se fait de mieux au monde ») : le Compact
   « general » réentraîné sur des logos synthétiques dégradés comme les
   fichiers des clients (outils/entrainer-olda.py). Pour un logo à plat
   ou une illustration — pas la matière, qui garde l'IA des photos —, sur
   la carte graphique seulement (deux fois le calcul d'« anime » : le
   processeur garde « anime »). Au banc (outils/banc-modeles.mjs), voir
   CLAUDE.md. */
const MODELE_LOGO = 'olda-logo-x4.onnx'
const TAILLE_LOGO = 4866396
const DEMI_LOGO = ['olda-logo-x4-fp16.onnx', 2444998]
/* L'Ultra d'un logo avec le modèle OLDA : quatre orientations (la matière
   garde les huit du general). Au banc, quatre valent huit à 0,07 dB près
   et battent les huit du general sur chaque logo, pour la moitié du
   temps. */
const ORIENTATIONS_LOGO = 4
/* CELUI DE LA LECTURE (lib/lecture.js) : PP-OCRv5 latin, 7,9 Mo, et ses
   caractères. Sur le processeur : ses lignes changent toutes de largeur,
   la carte graphique recompilerait ses calculs à chacune. */
const MODELE_LECTURE = 'ppocrv5-latin-rec.onnx'
const TAILLE_LECTURE = 7862832
const CARACTERES = 'ppocrv5-latin-dict.txt'
/* CELUI DU SUJET D'UNE PHOTO (lib/sujet.js) : BiRefNet « lite », 115 Mo, en
   deux morceaux (GitHub refuse un fichier de plus de 100 Mo), recollés au
   téléchargement. */
/* MI-GAN (vendor/, 12 octobre 2026, les calques) : le fond d'une photo
   rebouché sous un objet effacé au lasso, sous des lettres remplacées. */
const MODELE_COMBLER = 'migan-512.onnx'
const TAILLE_COMBLER = 28079181
const MODELE_PHOTO = ['birefnet-lite-fp16.1.onnx', 'birefnet-lite-fp16.2.onnx']
const TAILLE_PHOTO = 114652036

/* LES ÉTAPES DE LA PRÉPARATION (lib/studio-detourage.js, `evenement`) :
   au milieu des messages d'avancement, chaque étape dit son début, sa fin
   — sa durée, mesurée ici — ou son échec : { etape, etat, part, ms }.
   `fin(r, ms)` y ajoute ce qu'elle a fait. Rien du calcul ne change. */
const duree = t0 => Math.round(performance.now() - t0)
async function etape(nom, progres, calcul, fin = () => ({})) {
  const t0 = performance.now()
  progres({ etape: nom, etat: 'debut', part: 0 })
  try {
    const r = await calcul()
    progres(Object.assign({ etape: nom, etat: 'fin', part: 1, ms: duree(t0) }, fin(r, performance.now() - t0)))
    return r
  } catch (e) {
    progres({ etape: nom, etat: 'echec', ms: duree(t0), message: (e && e.message) || String(e) })
    throw e
  }
}

/* LA CARTE GRAPHIQUE, s'il y en a une vraie. Une carte « de secours »
   (SwiftShader, dessinée par le processeur) mettrait des minutes : le
   WebAssembly va plus vite. `f16` : elle doit aussi calculer en
   demi-précision (« shader-f16 »). */
const cartes = {}
function carteGraphique({ f16 = false } = {}) {
  cartes[f16] = cartes[f16] || jauger(f16)
  return cartes[f16]
}
async function jauger(f16) {
  try {
    if (typeof navigator === 'undefined' || !navigator.gpu) return false
    const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
    if (!a) return false
    const info = a.info || {}
    if (a.isFallbackAdapter || info.isFallbackAdapter) return false
    if (f16 && !a.features.has('shader-f16')) return false
    return !/swiftshader|llvmpipe|software/i.test([info.vendor, info.architecture, info.description, info.device].join(' '))
  } catch {
    return false
  }
}

/* LE MODÈLE TÉLÉCHARGÉ — en un ou plusieurs morceaux (`url` : une adresse,
   ou leur liste), recollés —, l'avancement sur `taille` octets en tout. */
async function telecharger(url, progres, taille = TAILLE_MODELE) {
  const morceaux = []
  let recu = 0
  for (const u of [].concat(url)) {
    const rep = await fetch(u, { credentials: 'same-origin' })
    if (!rep.ok) throw new Error('Le modèle de l\'IA ne se télécharge pas (' + rep.status + ').')
    if (!rep.body) {
      const o = new Uint8Array(await rep.arrayBuffer())
      morceaux.push(o)
      recu += o.length
      continue
    }
    const annonce = rep.headers.get('Content-Encoding') || Array.isArray(url) ? 0 : Number(rep.headers.get('Content-Length')) || 0
    const attendu = annonce || taille
    const lecteur = rep.body.getReader()
    for (;;) {
      const { done, value } = await lecteur.read()
      if (done) break
      morceaux.push(value)
      recu += value.length
      progres({ etape: 'telechargement', part: Math.min(1, recu / attendu) })
    }
  }
  const octets = new Uint8Array(recu)
  let o = 0
  for (const m of morceaux) { octets.set(m, o); o += m.length }
  return octets
}

/* LE MOTEUR ONNX, chargé une fois par fil pour les deux modèles. */
let moteurOnnx = null
function onnx() {
  if (!moteurOnnx) {
    moteurOnnx = import(new URL('ort.webgpu.min.mjs', VENDOR).href).then(ort => {
      ort.env.wasm.wasmPaths = VENDOR.href
      /* Sans isolement de l'origine, le navigateur refuse les fils
         multiples : un seul, dit franchement (sinon un avertissement). */
      ort.env.wasm.numThreads = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
      ort.env.logLevel = 'error'
      /* La carte graphique que `carteGraphique` a jaugée, pas une autre. */
      ort.env.webgpu.powerPreference = 'high-performance'
      return ort
    }).catch(e => { moteurOnnx = null; throw e })
  }
  return moteurOnnx
}

/* UN MODÈLE, chargé une fois par fil : sur la carte graphique quand il y en
   a une vraie (et que `carte` le permet) — en demi-précision quand elle
   sait (`demi` : [fichier, taille] du même modèle en float16) —, sinon sur
   le processeur. Un échec (réseau coupé) se rejoue au message suivant.
   `entier` : la carte graphique en float32 (la demi-précision a rendu des
   « NaN ») ; `processeur` : le processeur. `demi` vrai dans la réponse :
   la session calcule en float16. */
/* `sansProcesseur` : la carte graphique seulement — sans elle, ou si
   elle lâche, une erreur (le modèle d'à côté prend la suite). */
function chargeur(nom, taille, { carte = true, demi = null, sansProcesseur = false } = {}) {
  let chargement = null
  return (progres, { processeur = false, entier = false } = {}) => {
    if (!chargement || processeur || entier) {
      /* La session remplacée (la carte graphique en demi-précision, celle
         qui a lâché) rend sa mémoire tout de suite, pas à la fermeture du
         fil : les calculs passent un par un (`fileIA`), elle ne sert plus. */
      if (chargement) chargement.then(c => c && c.session && c.session.release && c.session.release()).catch(() => {})
      chargement = (async () => {
        const ort = await onnx()
        const essais = []
        if (carte && !processeur && await carteGraphique()) {
          if (demi && !entier && await carteGraphique({ f16: true })) essais.push(['webgpu', demi])
          essais.push(['webgpu', [nom, taille]])
        }
        if (!sansProcesseur) essais.push(['wasm', [nom, taille]])
        if (!essais.length) throw new Error('Pas de carte graphique pour ' + nom)
        const octets = {}
        for (const [moteur, [fichier, poids]] of essais) {
          octets[fichier] = octets[fichier] || await telecharger(new URL(fichier, VENDOR), progres, poids)
          progres({ etape: 'preparation' })
          try {
            const session = await ort.InferenceSession.create(octets[fichier], { executionProviders: [moteur], graphOptimizationLevel: 'all', logSeverityLevel: 3 })
            return { ort, session, moteur, demi: fichier !== nom }
          } catch (e) {
            if (moteur === 'wasm' || sansProcesseur) throw e
          }
        }
      })().catch(e => { chargement = null; throw e })
    }
    return chargement
  }
}
const modele = chargeur(MODELE, TAILLE_MODELE)
const modeleNettoyage = chargeur(MODELE_NETTOYAGE, TAILLE_NETTOYAGE, { demi: DEMI_NETTOYAGE })
const modeleMatiere = chargeur(MODELE_MATIERE, TAILLE_MATIERE, { demi: DEMI_MATIERE })
const modeleLogo = chargeur(MODELE_LOGO, TAILLE_LOGO, { demi: DEMI_LOGO, sansProcesseur: true })
const modeleLecture = chargeur(MODELE_LECTURE, TAILLE_LECTURE, { carte: false })
const modeleCombler = chargeur(MODELE_COMBLER, TAILLE_COMBLER)

/* ================================================================ COMBLER
   12 octobre 2026 (les calques : « supprimer un objet qui me plaît pas »
   sur une photo). Le trou (`masque`, 1 à reboucher) d'une image RVBA
   (`img`) se rebouche par MI-GAN : un recadrage autour du trou — le trou
   et son contexte, deux fois et demie sa taille, 512 px au moins —, la
   pipeline du modèle (qui ramène le recadrage à 512 et recolle), puis
   seuls les pixels du trou sont repris ; le reste de l'image ne bouge pas
   d'un octet. Sur la carte graphique, le même dessin d'une même entrée
   (vérifié) ; sinon le processeur. Un pixel transparent du trou le reste
   (le vide d'un PNG ne se rebouche pas). */
const CONTEXTE = 2.5
async function comblerIA(img, masque, progres) {
  const { largeur: l, hauteur: h, data } = img
  let x0 = l, y0 = h, x1 = -1, y1 = -1, k = 0
  for (let p = 0; p < l * h; p++) {
    if (!masque[p]) continue
    const x = p % l, y = (p - x) / l
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
    k++
  }
  if (!k) return img
  const { ort, session } = await modeleCombler(progres)
  const cote = Math.max(512, Math.ceil(Math.max(x1 - x0 + 1, y1 - y0 + 1) * CONTEXTE))
  const cl = Math.min(cote, l), ch = Math.min(cote, h)
  const cx0 = Math.max(0, Math.min(l - cl, Math.round((x0 + x1 + 1) / 2 - cl / 2))), cy0 = Math.max(0, Math.min(h - ch, Math.round((y0 + y1 + 1) / 2 - ch / 2)))
  const n = cl * ch
  const image = new Uint8Array(3 * n), trou = new Uint8Array(n).fill(255)
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cl; x++) {
      const p = (cy0 + y) * l + cx0 + x, i = p * 4, q = y * cl + x, a = data[i + 3] / 255
      image[q] = data[i] * a + 255 * (1 - a)
      image[n + q] = data[i + 1] * a + 255 * (1 - a)
      image[2 * n + q] = data[i + 2] * a + 255 * (1 - a)
      if (masque[p]) trou[q] = 0
    }
  }
  const sortie = await session.run({ image: new ort.Tensor('uint8', image, [1, 3, ch, cl]), mask: new ort.Tensor('uint8', trou, [1, 1, ch, cl]) })
  const t = sortie[session.outputNames[0]]
  const d = await t.getData()
  if (t.dispose) t.dispose()
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cl; x++) {
      const p = (cy0 + y) * l + cx0 + x
      if (!masque[p]) continue
      const i = p * 4, q = y * cl + x
      if (data[i + 3] === 0) continue
      data[i] = d[q]; data[i + 1] = d[n + q]; data[i + 2] = d[2 * n + q]
    }
  }
  return img
}

/* LES LIGNES LUES (lib/lecture.js), dans ce fil : le modèle et ses
   caractères chargés une fois. */
let caracteres = null
async function lire(images, progres) {
  const { ort, session } = await modeleLecture(progres)
  caracteres = caracteres || fetch(new URL(CARACTERES, VENDOR)).then(r => {
    if (!r.ok) throw new Error('les caractères de la lecture : ' + r.status)
    return r.text()
  }).then(lireDictionnaire).catch(e => { caracteres = null; throw e })
  const dict = await caracteres
  const entree = session.inputNames[0], nom = session.outputNames[0]
  return lireLignes(images, async (e, W) => {
    const sortie = await session.run({ [entree]: new ort.Tensor('float32', e, [1, 3, HAUT, W]) }, [nom])
    const [, T, C] = sortie[nom].dims
    const probs = await sortie[nom].getData()
    if (sortie[nom].dispose) sortie[nom].dispose()
    return { probs, T, C }
  }, dict)
}

/* LE SUJET D'UNE PHOTO par BiRefNet (lib/sujet.js), sur une carte
   graphique qui calcule en demi-précision, seulement : sinon null, et
   ISNet s'en charge — comme si la carte rend n'importe quoi (des « NaN »,
   ou partout la même valeur). Ses octets se gardent ; sa session, non :
   ses 400 Mo sur la carte graphique se rendent aussitôt (« Améliorer
   l'image » en a besoin après). */
let octetsPhoto = null
async function sujetPhoto(m, progres) {
  if (!await carteGraphique({ f16: true })) return null
  const ort = await onnx()
  octetsPhoto = octetsPhoto || telecharger(MODELE_PHOTO.map(n => new URL(n, VENDOR)), progres, TAILLE_PHOTO).catch(e => { octetsPhoto = null; throw e })
  const octets = await octetsPhoto
  progres({ etape: 'preparation' })
  const session = await ort.InferenceSession.create(octets, { executionProviders: ['webgpu'], graphOptimizationLevel: 'all', logSeverityLevel: 3 })
  try {
    progres({ etape: 'calcul', moteur: 'webgpu', modele: 'birefnet' })
    const entree = new ort.Tensor('float32', entreeModele(m.data, m.largeur, m.hauteur, COTE_MODELE, BIREFNET), [1, 3, COTE_MODELE, COTE_MODELE])
    const nom = session.outputNames[0]
    const sortie = await session.run({ [session.inputNames[0]]: entree }, [nom])
    const logits = await sortie[nom].getData()
    if (sortie[nom].dispose) sortie[nom].dispose()
    let bas = Infinity, haut = -Infinity
    for (const v of logits) { if (v < bas) bas = v; if (v > haut) haut = v }
    if (!(haut - bas >= 1)) return null
    return { masque: masqueEnOctets(logits, BIREFNET), cote: COTE_MODELE, moteur: 'webgpu', modele: 'birefnet' }
  } finally {
    await session.release()
  }
}

/* LE SUJET D'UNE IMAGE : ses probabilités, en octets, en `cote` × `cote`
   (1 024 : la taille où le modèle a appris ; les tests le font tourner
   plus petit). Une image collée sur une toile transparente se cherche sur
   elle seule (lib/sujet.js, `rogner`). */
async function trouverSujet(m, progres) {
  const colle = imageCollee(m.data, m.largeur, m.hauteur)
  if (!colle) return sujetDe(m, progres)
  const r = await sujetDe(Object.assign({}, m, { data: rogner(m.data, m.largeur, colle), largeur: colle.largeur, hauteur: colle.hauteur }), progres)
  return r.masque ? Object.assign(r, { masque: replacer(r.masque, r.cote, colle, m.largeur, m.hauteur) }) : r
}

/* Une photo passe d'abord à BiRefNet (`sujetPhoto`) — et ce qui a de la
   MATIÈRE (`m.matiere`, lib/detourage.js, `aDeLaMatiere`) : une
   illustration peinte, un ruban de tissu (30 septembre 2026 : ISNet y
   perdait le ruban de « Strong Together », BiRefNet trouve la femme, ses
   fleurs, son ruban, et la boucle vide). Un logo à plat, ou ce que
   BiRefNet n'a pas pu faire, passe à ISNet. BiRefNet en échec (la mémoire
   de la carte graphique, son délai) a pu emporter la carte : ISNet passe
   alors au processeur, et BiRefNet ne se retente plus dans ce fil
   (`photoKo`). La carte graphique qui rendrait n'importe quoi (des « NaN »)
   ou qui lâche laisse aussi la place au processeur. */
let photoKo = false
async function sujetDe(m, progres) {
  let processeur = false
  if (!m.cote && !photoKo && (m.matiere || bordDuFond(m.data, m.largeur, m.hauteur).part < PHOTO)) {
    try {
      const r = await sujetPhoto(m, progres)
      if (r) return r
    } catch (e) {
      console.warn('BiRefNet :', e)
      photoKo = processeur = true
    }
  }
  /* `exiger` : BiRefNet ou rien (lib/graphiste.js, `birefnet`). */
  if (m.exiger) return { masque: null, cote: 0, moteur: '', modele: '' }
  let { ort, session, moteur } = await modele(progres, { processeur })
  const cote = m.cote || COTE_MODELE
  const entree = entreeModele(m.data, m.largeur, m.hauteur, cote)
  for (;;) {
    progres({ etape: 'calcul', moteur, modele: 'isnet' })
    const tenseur = new ort.Tensor('float32', entree, [1, 3, cote, cote])
    const nom = session.outputNames[0]
    let probabilites
    try {
      const sortie = await session.run({ [session.inputNames[0]]: tenseur }, [nom])
      probabilites = await sortie[nom].getData()
      if (sortie[nom].dispose) sortie[nom].dispose()
    } catch (e) {
      if (moteur !== 'webgpu') throw e
      probabilites = [NaN]
    }
    if (moteur === 'webgpu' && aDesNaN(probabilites)) {
      ({ ort, session, moteur } = await modele(progres, { processeur: true }))
      continue
    }
    return { masque: masqueEnOctets(probabilites), cote, moteur, modele: 'isnet' }
  }
}

/* UN PASSAGE DU MODÈLE sur une tuile : sa sortie, en plans. La carte
   graphique qui rendrait n'importe quoi (des « NaN »), ou qui lâche (sa
   mémoire, un autre modèle qui l'a emportée), se dit. */
const passage = (ort, session, moteur) => async (entree, l, h) => {
  const nom = session.outputNames[0]
  let d
  try {
    const sortie = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', entree, [1, 3, h, l]) }, [nom])
    d = await sortie[nom].getData()
    if (sortie[nom].dispose) sortie[nom].dispose()
  } catch (e) {
    if (moteur !== 'webgpu') throw e
    throw Object.assign(e, { nan: true })
  }
  if (moteur === 'webgpu' && aDesNaN(d)) throw Object.assign(new Error('NaN'), { nan: true })
  return d
}
/* Des NaN dans une sortie, par une boucle simple (1er octobre 2026 :
   `some(Number.isNaN)` coûtait 60 ms par passage de l'Ultra, le cinquième
   de son calcul ; celle-ci, 7). */
export function aDesNaN(d) {
  for (let i = 0; i < d.length; i++) if (d[i] !== d[i]) return true
  return false
}

/* L'IMAGE QUE VOIT LE MODÈLE : le fichier réduit à `cote` pixels au plus —
   et, avec « Améliorer la netteté » (`m.flou` : le flou mesuré, en
   pixels du fichier ; lib/nettete.js), défloutée d'abord (`nette`).
   Jamais si petite que le dessin ×4 sortirait plus petit que le fichier.
   Gardée sur le message : l'Ultra jugée trop lente laisse la place au
   nettoyage, sur la même image. « Améliorer la netteté » est une étape de
   la préparation : sa durée (`m.msNet`) ne compte pas dans celle de
   l'IA. */
function imageDuModele(m, cote, progres) {
  if (m.vue && m.vue.cote === cote) return m.vue.img
  let img = reduire(m.data, m.largeur, m.hauteur, cote)
  if (m.flou > 0) {
    const t0 = performance.now()
    progres({ etape: 'net', etat: 'debut', part: 0 })
    progres({ etape: 'nettete', part: 0 })
    let n
    try {
      n = rendreNet(img, m.flou * img.largeur / m.largeur, { min: Math.ceil(Math.max(m.largeur, m.hauteur) / FACTEUR), progres: part => progres({ etape: 'nettete', part }) })
    } catch (e) {
      progres({ etape: 'net', etat: 'echec', ms: duree(t0), message: (e && e.message) || String(e) })
      throw e
    }
    if (n.sigma) img = Object.assign(n, { nette: true })
    m.msNet = (m.msNet || 0) + performance.now() - t0
    progres({ etape: 'net', etat: 'fin', part: 1, ms: duree(t0), nette: !!n.sigma })
  }
  m.vue = { cote, img }
  return img
}

/* LE DESSIN GARDÉ, jugé contre le fichier reçu — jusqu'à une fois et demie
   l'image du modèle, adouci au niveau de détail qu'elle avait : ses
   teintes ramenées à celles du fichier (`recaler`), ses lettres qui
   gardent leur forme (`fidele`), aucune couleur inventée — ni liseré
   sombre, ni cœur noirci (`borner`). `img` : l'image qu'a vue le modèle.
   Rendue nette, c'est contre elle qu'il se juge : adoucis de moins d'un
   pixel, un bord franc et un bord flou de trois ne se superposent pas —
   jugé contre le fichier flou, le garde-fou y ramènerait le flou. Elle,
   défloutée, reste tenue par le fichier (lib/nettete.js). */
function tenir(r, src, flou, rayon) {
  recaler(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur)
  fidele(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur, { flou })
  borner(r.data, r.largeur, r.hauteur, src.data, src.largeur, src.hauteur, { rayon })
}
async function garder(r, img, m, calculer = null) {
  const src = img.nette ? img : reduire(m.data, m.largeur, m.hauteur, Math.round(JUGE * Math.max(img.largeur, img.hauteur)))
  tenir(r, src, FLOU * src.largeur / img.largeur, Math.max(1, Math.round(src.largeur / img.largeur)))
  /* Un logo à plat : ses bords redessinés nets entre ses teintes
     (lib/net-a-plat.js, 23 novembre 2026, « de belles lignes »). Un logo à
     dégradés garde les siens : à plat, le phénix perdait son bleu et ses
     ombres (`regarder` : ce que la mise à plat y ferait perdre). */
  const fichier = { data: m.data, largeur: m.largeur, hauteur: m.hauteur }
  const plat = m.aPlat && !m.matiere && regarder(r, fichier, {}).plat
  if (!m.matiere) r = await enGrand(r, plat ? null : calculer)
  if (plat) netAPlat(r.data, r.largeur, r.hauteur, { echelle: r.largeur / m.largeur, source: fichier })
  return Object.assign(r, { entree: Math.max(img.largeur, img.hauteur), nette: !!img.nette })
}

/* L'ULTRA HD SORT À LA TAILLE D'IMPRESSION (29 décembre 2026, « des logos encore
   plus haut de gamme ») : 3 840 pixels, 32 cm à 300 points par pouce, même d'un
   fichier de 300 pixels — il en sortait 1 200, dix centimètres, et la presse
   étirait le reste.
   - Un logo à plat s'agrandit AVANT que ses bords se redessinent : ils se posent
     à leur place dans la grille finale.
   - Un logo à dégradés repasse par l'IA (`calculer`), une orientation.
   Mesuré (outils/banc-hd.mjs) contre l'original peint à 3 840 pixels, les bords en
   dB, avant → après : HD Factory 15,5 → 16,9 (d'un JPEG de 320 px) et 19,7 → 21,9
   (de 640), OLDA 18,7 → 20,8, Cap Juluca 13,7 → 14,7, un logo à dégradés 15,6 →
   16,3. Repasser un logo à plat par l'IA valait moins, pour trois fois le temps.
   La matière garde sa taille : l'IA y inventerait du grain. */
export const COTE_SORTIE = 3840
async function enGrand(r, calculer) {
  if (Math.max(r.largeur, r.hauteur) >= COTE_SORTIE) return r
  if (calculer) {
    const g = await nettoyerParTuiles(r.data, r.largeur, r.hauteur, calculer)
    r = reduire(g.data, g.largeur, g.hauteur, COTE_SORTIE)
  }
  return agrandir(r.data, r.largeur, r.hauteur, COTE_SORTIE)
}

/* L'ULTRA (lib/nettoyage.js), sur la carte graphique seulement : le
   processeur y passerait des minutes. Le poste se jauge sur la première
   tuile — deux passages : le premier prépare la carte, le second se
   chronomètre — et l'Ultra prend le plus d'orientations qui tiennent dans
   `budget` millisecondes : huit, quatre ou deux. Aucune : `{ lent }`, et
   le temps qu'il faudrait en huit (`estime`), pour que la vendeuse
   choisisse. `budget` nul : huit, sans jauger. Sans carte graphique, ou
   si elle rend des « NaN » : null. Le temps jaugé part avec l'avancement
   (`estime`) : le temps qui reste, dans le panneau de la préparation.
   Une tuile toute d'une couleur ne passe qu'une fois (lib/nettoyage.js,
   `aireACalculer`) : le fond d'un PNG transparent ne compte pas dans le
   temps jaugé. La demi-précision qui rend des « NaN » laisse la place au
   float32 (`entier`).
   La jauge se garde (1er octobre 2026) : la même session, une tuile de la
   même taille, le même temps par pixel — le fichier suivant ne la refait
   pas (deux passages, 0,6 s). */
const PASSES_ULTRA = [8, 4, 2]
const jauges = new WeakMap()
async function ultra(m, progres, entier = false) {
  if (!await carteGraphique()) return null
  /* Un logo à plat, une illustration : le modèle OLDA ; la matière, le
     general (lib/nettoyage.js, l'Ultra du 1er octobre 2026). */
  const { ort, session, moteur, demi } = await (m.matiere ? modeleMatiere : modeleLogo)(progres, { entier })
  if (moteur !== 'webgpu') return null
  const maxOrientations = m.matiere ? ORIENTATIONS.length : ORIENTATIONS_LOGO
  const img = imageDuModele(m, COTE_NETTOYAGE, progres)
  const calculer = passage(ort, session, moteur)
  try {
    let n = maxOrientations
    let une = 0
    if (m.budget) {
      une = await uneOrientation(session, calculer, img, progres)
      n = PASSES_ULTRA.filter(k => k <= maxOrientations).find(k => k * une <= m.budget)
      if (!n) return { lent: true, estime: maxOrientations * une }
    }
    progres({ etape: 'calcul', moteur, part: 0, ultra: n, estime: Math.round(n * une) })
    let r = await nettoyerParTuiles(img.data, img.largeur, img.hauteur, enOrientations(calculer, ORIENTATIONS.slice(0, n)), part => progres({ etape: 'calcul', moteur, part, ultra: n }))
    const t0 = performance.now()
    r = await garder(r, img, m, calculer)
    gardeParMp = (performance.now() - t0) / (r.largeur * r.hauteur / 1e6)
    return Object.assign(r, { moteur, ultra: n })
  } catch (e) {
    if (e.nan) return demi ? ultra(m, progres, true) : null
    throw e
  }
}

/* LE TEMPS D'UNE ORIENTATION sur toute l'image (l'opacité, s'il y en a
   une, passe à son tour), au temps par pixel jaugé sur la première tuile
   et gardé (`jauges`). */
async function uneOrientation(session, calculer, img, progres) {
  const l = Math.min(TUILE, img.largeur) + 2 * MARGE, h = Math.min(TUILE, img.hauteur) + 2 * MARGE
  if (!jauges.has(session)) jauges.set(session, new Map())
  const deja = jauges.get(session), cle = l + 'x' + h
  let parPixel = deja.get(cle)
  if (parPixel === undefined) {
    const tuile = entreeTuile(img.data, img.largeur, img.hauteur, -MARGE, -MARGE, l, h)
    progres({ etape: 'preparation' })
    await calculer(tuile, l, h)
    const t0 = performance.now()
    await calculer(tuile, l, h)
    parPixel = (performance.now() - t0) / (l * h)
    deja.set(cle, parPixel)
  }
  return parPixel * aireACalculer(img.data, img.largeur, img.hauteur)
}

/* LE TEMPS DE L'ULTRA HD, AVANT LE CLIC (27 novembre 2026, « qu'on sache
   si ça vaut le coup d'attendre ») : ce que prendrait « Passer en Ultra
   HD » sur ce fichier — toutes ses orientations, et ce qui la garde
   (`garder`, mesuré sur ce poste à la dernière Ultra : `GARDE`, par
   mégapixel rendu ; avant la première, `GARDE_PAR_MP`). Jaugée sur la
   première tuile, sans rien calculer d'autre ; sans carte graphique, 0 :
   on ne sait pas. Le flou retiré avant n'y compte pas : l'image vue par
   le modèle garde sa taille. */
const GARDE_PAR_MP = 350
let gardeParMp = GARDE_PAR_MP
async function jaugerUltra(m) {
  if (!await carteGraphique()) return { estime: 0 }
  const { ort, session, moteur } = await (m.matiere ? modeleMatiere : modeleLogo)(() => {}, {})
  if (moteur !== 'webgpu') return { estime: 0 }
  const img = reduire(m.data, m.largeur, m.hauteur, COTE_NETTOYAGE)
  const une = await uneOrientation(session, passage(ort, session, moteur), img, () => {})
  const n = m.matiere ? ORIENTATIONS.length : ORIENTATIONS_LOGO
  /* Ce qu'elle rend : quatre fois l'image, ou la taille d'impression (`enGrand`). */
  const f = Math.max(FACTEUR, m.matiere ? 0 : COTE_SORTIE / Math.max(img.largeur, img.hauteur))
  const mp = img.largeur * img.hauteur * f * f / 1e6
  return { estime: Math.round(n * une + gardeParMp * mp) }
}

/* LE LOGO NETTOYÉ (lib/nettoyage.js) : redessiné quatre fois plus grand,
   entier jusqu'à 1 280 px sur la carte graphique, réduit à 768 px sur le
   processeur, puis gardé (`garder`). La carte graphique qui rendrait
   n'importe quoi laisse la place au processeur. `m.matiere` : l'IA des
   photos, pas celle des logos. `m.ultra` : l'Ultra d'abord — un logo à
   plat comme une matière, qui y passe aussi depuis le 1er octobre 2026
   (c'est déjà l'IA des photos, huit fois) —, si le poste la tient dans
   `m.budget` — sinon le nettoyage, et le temps qu'il aurait fallu à
   l'Ultra, son contrôle compris (`estimeUltra`). Une Ultra en échec
   laisse aussi la place au nettoyage.
   `entree` : le grand côté de l'image qu'a vue le modèle ; `ultra` : les
   orientations de l'Ultra (0 : pas d'Ultra). */
async function nettoyer(m, progres) {
  let estime = 0
  if (m.ultra) {
    const u = await ultra(m, progres).catch(e => { console.warn('Ultra :', e); return null })
    if (u && !u.lent) return u
    if (u) estime = u.estime
  }
  /* Un logo à plat sur la carte graphique : le modèle OLDA ; sur le
     processeur (pas de carte, ou une carte qui rend des « NaN » même en
     float32) : « anime », deux fois plus léger. La matière : le general. */
  let charger = m.matiere ? modeleMatiere : (await carteGraphique()) ? modeleLogo : modeleNettoyage
  /* La carte graphique, en demi-précision si elle sait ; ses « NaN » : en
     float32 ; encore : le processeur. */
  for (let essai = {}; ;) {
    if (essai.processeur && charger === modeleLogo) charger = modeleNettoyage
    let c
    try { c = await charger(progres, essai) } catch (e) {
      if (charger !== modeleLogo) throw e
      charger = modeleNettoyage
      c = await charger(progres, essai)
    }
    const { ort, session, moteur, demi } = c
    const img = imageDuModele(m, moteur === 'webgpu' ? COTE_NETTOYAGE : COTE_PROCESSEUR, progres)
    progres({ etape: 'calcul', moteur, part: 0, ultra: 0 })
    try {
      const calculer = passage(ort, session, moteur)
      let r = await nettoyerParTuiles(img.data, img.largeur, img.hauteur, calculer, part => progres({ etape: 'calcul', moteur, part, ultra: 0 }))
      /* `brut` : l'IA seule, l'image qu'elle a vue avec (lib/express.js). */
      if (m.brut) return Object.assign(r, { moteur, vue: img })
      const t0 = performance.now()
      r = await garder(r, img, m, moteur === 'webgpu' ? calculer : null)
      return Object.assign(r, { moteur, ultra: 0, estimeUltra: estime && Math.round(estime + performance.now() - t0) })
    } catch (e) {
      if (!e.nan || essai.processeur) throw e
      essai = demi ? { entier: true } : { processeur: true }
    }
  }
}

/* LA RÉSERVE DE POLICES (lib/polices.js) : l'index (vendor/polices/), puis
   chaque fichier demandé au serveur (serveur/polices.mjs), lu une fois par
   opentype.js et gardé. Une police qui ne vient pas (pas de réseau) vaut
   null : on fait sans elle. */
let famillesPolices = null
function familles() {
  famillesPolices = famillesPolices || fetch(new URL('index.json', new URL('polices/', VENDOR))).then(r => {
    if (!r.ok) throw new Error('index des polices : ' + r.status)
    return r.json()
  }).then(famillesDe).catch(e => { famillesPolices = null; throw e })
  return famillesPolices
}
/* LA RÉSERVE DU POSTE (lib/polices-poste.js, 1er octobre 2026) : les
   familles des polices installées sur le poste (`poste`) et des polices
   déposées (`ajout`), ajoutées à celles de Google — elles se
   reconnaissent pareil. Leurs octets ne sont pas ici : le fil les demande
   à la page quand il lui en faut une (`fournir`, lib/reserve-polices.js,
   `octets`). */
const reserve = { poste: [], ajout: [], liste: null }
async function toutes() {
  const g = await familles()
  return reserve.liste || (reserve.liste = g.concat(reserve.poste, reserve.ajout))
}
/* LES OCTETS D'UNE FACE DE LA RÉSERVE : dans un fil, demandés à la page
   (`besoin`, `fourni`) ; dans la page, à `fournisseur` (`fournirPolices`). */
let fournisseur = null
export function fournirPolices(f) { fournisseur = f }
const attenteOctets = new Map()
let nOctets = 0
const dansUnFil = typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope
function fournir(source, cle) {
  if (!dansUnFil) return fournisseur ? fournisseur(source, cle) : Promise.resolve(null)
  return new Promise(ok => {
    const n = ++nOctets
    attenteOctets.set(n, ok)
    self.postMessage({ besoin: { source, cle }, n })
  })
}
/* Le nom d'une police proposée, sa graisse, son style, sa note — et sa
   face, pour une police de la réserve. */
const millieme = v => Math.round((v || 0) * 1000) / 1000
function propDe(p, pire = p.pire) {
  const f = p.fichier
  return Object.assign({ id: f.id, nom: f.nom, graisse: f.graisse, style: f.style, note: millieme(p.note), pire: millieme(pire) }, f.local ? { local: f.local, source: f.source, styleNom: f.styleNom } : {})
}

/* LE LEXIQUE (vendor/lexique/) : relire une écriture que l'OCR lit mal
   (lib/ecriture.js). Chargé à la première écriture ; sans lui, on fait
   avec ce qui a été lu. */
let lexique = null
function lireLexique() {
  /* Un échec (le réseau) se rejoue à l'écriture suivante. */
  lexique = lexique || fetch(new URL('lexique/mots.txt', VENDOR)).then(r => {
    if (!r.ok) throw new Error('lexique ' + r.status)
    return r.text()
  }).then(t => t.split('\n').filter(Boolean)).catch(() => { lexique = null; return [] })
  return lexique
}
/* Sous cette note, une écriture posée sur une ligne n'est pas proposée :
   ce n'était pas du texte (un morceau de dessin lu « of w »). */
const ECRITURE_MIN = 0.4
let opentype = null
const polices = new Map()
export function chargerPolice(f) {
  const cle = f.local ? f.source + ':' + f.local : f.id + '/' + f.graisse + f.style
  /* Le fil du texte vit d'une image à l'autre : au-delà de 600 polices
     lues, il oublie les plus anciennes (une police lue pèse son poids
     d'objets) — pas toutes d'un coup, en pleine recherche ; une police
     reprise repasse en fin de liste. */
  const deja = polices.get(cle)
  if (deja) {
    polices.delete(cle)
    polices.set(cle, deja)
    return deja
  }
  if (polices.size >= 600) polices.delete(polices.keys().next().value)
  const lue = (async () => {
    opentype = opentype || import(new URL('opentype.min.mjs', VENDOR).href)
    const { parse } = await opentype
    if (f.local) {
      const o = await fournir(f.source, f.local)
      return o ? lireFace(o, f.source === 'poste' ? f.local : null, parse) : null
    }
    let o
    try {
      o = await octetsGoogle('https://cdn.jsdelivr.net/fontsource/fonts/' + f.id + '@latest/latin-' + f.graisse + '-' + f.style + '.woff')
    } catch {
      /* Le réseau coupé, le CDN qui sature : elle se redemandera — elle
         manquait sinon jusqu'à la fermeture du fil, logo après logo. */
      if (polices.get(cle) === lue) polices.delete(cle)
      return null
    }
    return o ? parse(o) : null
  })().catch(() => null)
  polices.set(cle, lue)
  return lue
}
/* LES POLICES DE GOOGLE GARDÉES SUR LE POSTE (1er octobre 2026) : la
   première fois, une ligne en essaie deux cents (les 4 lignes d'un logo :
   750 fichiers, 17 Mo) ; le cache du navigateur les revalide chaque jour
   et les oublie quand la place manque. Gardées ici (Cache Storage), elles
   ne repassent plus par le réseau. Sans lui, le réseau. */
const RESERVE_GOOGLE = 'olda-polices-google-1'
let cacheGoogle = null
/* null : la police n'existe pas (404, pour de bon) ; une erreur : le
   réseau ou le serveur, à rejouer. Un seul appel au réseau. */
async function octetsGoogle(url) {
  let cache = null
  try {
    cacheGoogle = cacheGoogle || caches.open(RESERVE_GOOGLE)
    cache = await cacheGoogle
    const deja = await cache.match(url)
    if (deja) return await deja.arrayBuffer()
  } catch {
    cache = null
  }
  const r = await fetch(url)
  if (r.status === 404) return null
  if (!r.ok) throw new Error('police ' + r.status)
  if (cache) cache.put(url, r.clone()).catch(() => {})
  return await r.arrayBuffer()
}

/* Une lecture sûre : la ligne et son mot le moins sûr au-dessus de `seuil`. */
const lue = (l, seuil) => l.confiance >= seuil && l.mot >= seuil
/* LE TEXTE CORRIGÉ, recousu sur celui qu'a lu l'OCR : ses espaces gardés,
   ses caractères remplacés un à un (sinon, les lettres corrigées seules). */
export function recoudreTexte(texte, lu) {
  let k = 0, sortie = ''
  for (const c of String(texte)) sortie += /\s/.test(c) ? c : k < lu.length ? lu[k++] : c
  return k === lu.length && [...String(texte).replace(/\s+/g, '')].length === lu.length ? sortie : lu
}

/* Les demandes au modèle passent l'une après l'autre : une session ne
   calcule qu'une image à la fois. */
let fileIA = Promise.resolve()

/* LE DÉTOURAGE D'UNE IMAGE, par la couleur ou par le sujet. `memoire`
   garde les coefficients du sujet (lib/sujet.js) d'un curseur à l'autre —
   ils ne dépendent que de l'image et du masque —, et le fond d'une image
   collée, à la couleur. */
/* LES ÉLÉMENTS RETIRÉS À LA MAIN (lib/effacer.js, `effaces` des
   réglages) partent ensuite, à la couleur comme au sujet. */
/* LES CALQUES (12 octobre 2026, lib/calques.js) : sur l'aperçu (`m.calques`),
   les formes de l'image détourée AVANT les retraits à la main — une forme
   retirée reste listée, l'œil fermé —, et la forme que touche chaque
   consigne (`m.consignes` : les points des retraits et des
   recolorations). `carte` : la forme listée de chaque pixel (-1 : aucune),
   pour la souris sur le plan. Puis chaque élément recoloré (`recolorer`),
   dans les trois versions et les exports comme les retraits ; puis
   chaque élément DÉPLACÉ, redimensionné, tourné (lib/transformer.js,
   `transformations` des réglages — les lignes dont la police est posée
   n'y sont pas : leurs lettres de police se transforment dans `poses`). */
function calques(r, img, m) {
  if (!m.calques) return
  const { formes, touchees, carte } = formesDe(r.data, img.largeur, img.hauteur, m.consignes || [])
  r.formes = formes
  r.touchees = touchees
  r.carte = carte
}
function detourage(img, m, memoire) {
  /* LE FOND GARDÉ (12 octobre 2026, « j'ai des images avec fond : une
     pochette d'album, une affiche de film — juste les améliorer en gardant
     le rectangle ») : rien ne part. Les pixels du fichier et son alpha,
     tels quels ; les calques, les retraits, les couleurs et les
     déplacements s'appliquent comme ailleurs. */
  if (m.methode === 'entier') {
    const r = { data: new Uint8ClampedArray(img.data), fonds: [] }
    calques(r, img, m)
    effacer(r.data, img.largeur, img.hauteur, m.reglages.effaces)
    recolorer(r.data, img.largeur, img.hauteur, m.reglages.teintesElements)
    reteindre(r.data, img.largeur, img.hauteur, m.reglages.couleurs)
    poserTextes(r.data, img.largeur, img.hauteur, m.reglages.textesMain, policesPretes)
    transformer(r.data, img.largeur, img.hauteur, m.reglages.transformations)
    return r
  }
  if (m.methode !== 'ia') {
    const r = detourer(img.data, img.largeur, img.hauteur, m.reglages, m.echelle || 1)
    calques(r, img, m)
    effacer(r.data, img.largeur, img.hauteur, m.reglages.effaces)
    recolorer(r.data, img.largeur, img.hauteur, m.reglages.teintesElements)
    reteindre(r.data, img.largeur, img.hauteur, m.reglages.couleurs)
    poserTextes(r.data, img.largeur, img.hauteur, m.reglages.textesMain, policesPretes)
    transformer(r.data, img.largeur, img.hauteur, m.reglages.transformations)
    return r
  }
  if (!m.masque) throw new Error('Le sujet n\'est pas encore trouvé.')
  if (!memoire.affine || memoire.affine.image !== img || memoire.affine.cle !== m.cle) {
    memoire.affine = { image: img, cle: m.cle, coefficients: affinerMasque(img.data, img.largeur, img.hauteur, m.masque, m.cote || COTE_MODELE) }
  }
  const data = poserSujet(img.data, img.largeur, img.hauteur, memoire.affine.coefficients, { seuil: m.reglages.seuil })
  if (m.modele !== 'birefnet') recoudre(data, img.data, img.largeur, img.hauteur, m.reglages.interieur !== false)
  /* LE FOND CLAIR D'UNE IMAGE COLLÉE part aussi, comme à la couleur
     (30 septembre 2026, « Strong Together » : le modèle gardait le blanc
     de la carte sous le texte, relié à son bord). Seulement là : sur une
     vraie photo, le fond lu au bord mordrait une chemise blanche. Là où
     il part, ses pixels (le liseré fondu) remplacent ceux du sujet. */
  if (imageCollee(img.data, img.largeur, img.hauteur)) {
    const cle = [m.reglages.tolerance || TOLERANCE, m.echelle || 1].join()
    if (!memoire.autour || memoire.autour.image !== img || memoire.autour.cle !== cle) {
      memoire.autour = { image: img, cle, data: detourer(img.data, img.largeur, img.hauteur, { tolerance: m.reglages.tolerance || TOLERANCE, interieur: false }, m.echelle || 1).data }
    }
    const autour = memoire.autour.data
    for (let i = 0; i < data.length; i += 4) {
      if (autour[i + 3] < data[i + 3]) { data[i] = autour[i]; data[i + 1] = autour[i + 1]; data[i + 2] = autour[i + 2]; data[i + 3] = autour[i + 3] }
    }
  }
  const r = { data, fonds: [] }
  calques(r, img, m)
  effacer(data, img.largeur, img.hauteur, m.reglages.effaces)
  recolorer(data, img.largeur, img.hauteur, m.reglages.teintesElements)
  reteindre(data, img.largeur, img.hauteur, m.reglages.couleurs)
  poserTextes(data, img.largeur, img.hauteur, m.reglages.textesMain, policesPretes)
  transformer(data, img.largeur, img.hauteur, m.reglages.transformations)
  return r
}

/* L'INTÉRIEUR DU SUJET REVIENT (27 septembre 2026 : « ça enlève toujours
   l'intérieur du logo »). L'IA prend le creux d'un O pour du décor : la
   pastille jaune d'un O, le triangle bleu d'un A partaient avec. Seul le
   fond qui touche le bord de l'image est du décor sûr ; ce qu'il enferme
   revient tel quel — ou, avec « Intérieur du logo aussi », tout sauf les
   creux couleur de ce décor (le blanc du creux part, la pastille reste, le
   reflet pâle d'un dégradé aussi : lib/detourage.js, `creux`).
   C'est l'erreur d'ISNet sur un logo. BiRefNet, qui ne voit que des
   photos et de la matière, ne se trompe pas de creux : la boucle d'un
   ruban, le jour entre un bras et le corps sont du décor (30 septembre
   2026) — son masque se garde tel quel. */
export function recoudre(data, source, largeur, hauteur, interieur, tolerance = 28) {
  const n = largeur * hauteur
  const dehors = new Uint8Array(n)
  const pile = []
  const semer = p => { if (!dehors[p] && data[p * 4 + 3] < 128) { dehors[p] = 1; pile.push(p) } }
  for (let x = 0; x < largeur; x++) { semer(x); semer((hauteur - 1) * largeur + x) }
  for (let y = 0; y < hauteur; y++) { semer(y * largeur); semer(y * largeur + largeur - 1) }
  while (pile.length) {
    const p = pile.pop(), x = p % largeur
    if (x > 0) semer(p - 1)
    if (x < largeur - 1) semer(p + 1)
    if (p >= largeur) semer(p - largeur)
    if (p < n - largeur) semer(p + largeur)
  }
  /* LE BORD DU SUJET : le liseré doux que le modèle a rendu autour (alpha
     128 à 249), qui touche le décor, reste tel quel (`dehors` = 2) — compté
     « enfermé », il repassait opaque à la couleur brute du fichier, un fil
     du décor avec (l'herbe verte autour d'un sujet rouge). Quelques pixels
     au plus : le jour d'une lettre garde le sien et revient. */
  let rang = []
  const bord = p => { const a = data[p * 4 + 3]; if (!dehors[p] && a >= 128 && a < 250) { dehors[p] = 2; rang.push(p) } }
  for (let p = 0; p < n; p++) {
    if (dehors[p] !== 1) continue
    const x = p % largeur
    if (x > 0) bord(p - 1)
    if (x < largeur - 1) bord(p + 1)
    if (p >= largeur) bord(p - largeur)
    if (p < n - largeur) bord(p + largeur)
  }
  const largeurBord = Math.max(BORD_SUJET, Math.round(BORD_SUJET * Math.max(largeur, hauteur) / APERCU_MAX))
  for (let k = 1; k < largeurBord && rang.length; k++) {
    const avant = rang
    rang = []
    for (const p of avant) {
      const x = p % largeur
      if (x > 0) bord(p - 1)
      if (x < largeur - 1) bord(p + 1)
      if (p >= largeur) bord(p - largeur)
      if (p < n - largeur) bord(p + largeur)
    }
  }
  const fonds = interieur ? fondsLus(source, data) : []
  const enfermes = []
  const candidat = new Uint8Array(n)
  for (let p = 0; p < n; p++) {
    const i = p * 4
    if (dehors[p] || data[i + 3] >= 250) continue
    enfermes.push(p)
    if (fonds.some(f => Math.max(Math.abs(source[i] - f[0]), Math.abs(source[i + 1] - f[1]), Math.abs(source[i + 2] - f[2])) < tolerance)) candidat[p] = 1
  }
  /* Un creux et son ombre (lib/detourage.js, `creux`) restent vides ; le
     reste revient. */
  const trous = fonds.length ? creux(source, largeur, hauteur, candidat, fonds, { hors: dehors, tolerance }) : null
  /* Il revient tel qu'il est dans le fichier — un creux transparent d'un
     PNG reste transparent (il revenait opaque, du noir caché dessous). */
  for (const p of enfermes) {
    if (trous && trous[p]) continue
    const i = p * 4
    data[i] = source[i]; data[i + 1] = source[i + 1]; data[i + 2] = source[i + 2]; data[i + 3] = source[i + 3]
  }
}
/* LE MÊME DÉTOURAGE (le message `vecteur`) : `v`, le tracé gardé par ce
   fil, a détouré lui-même (`brut`) exactement ce que `m` apporte — les
   mêmes octets, la même image reçue, les mêmes fonds, le même fichier
   d'origine. */
export function memeDetourage(v, m) {
  const b = v && v.brut
  return !!(b && b.largeur === m.largeur && b.hauteur === m.hauteur && b.origine === (m.origine || 0)
    && b.fonds === JSON.stringify(m.fonds || []) && memesOctets(v.r.data, m.data) && memesOctets(v.r.source, m.source))
}
function memesOctets(a, b) {
  if (!a || !b || a.byteLength !== b.byteLength) return false
  const quatre = a.byteOffset % 4 === 0 && b.byteOffset % 4 === 0 && a.byteLength % 4 === 0
  const u = quatre ? new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength)
  const w = quatre ? new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
  for (let i = 0; i < u.length; i++) if (u[i] !== w[i]) return false
  return true
}

/* La largeur du liseré doux d'un sujet, en pixels de l'aperçu — à
   proportion en pleine taille (le détourage fin, l'export). */
const BORD_SUJET = 6

/* UN MESSAGE, UNE RÉPONSE. `memoire` garde l'image d'un message à l'autre :
   elle ne traverse qu'une fois, les réglages seuls passent ensuite.
   `progres` reçoit l'avancement d'un long calcul (l'IA), et les étapes de
   la préparation (`etape`) : le détourage, l'IA — sans le temps de
   « Améliorer la netteté » —, le sujet, le texte (lu, ses polices
   cherchées, ses lettres posées), le tracé final et son contrôle. L'IA
   et le sujet commencent quand leur tour vient dans la file. */
const ETAPE_DU_MESSAGE = { calcul: 'detourage', texte: 'texte', polices: 'texte', poses: 'texte' }
/* LES POLICES DU TEXTE RÉÉCRIT (lib/texte-main.js) : lues avant le
   détourage, qui reste synchrone ; une police qui ne vient pas (le réseau)
   laisse le cadre effacé, sans lettres. */
const policesPretes = new Map()
async function preparerTextes(textes) {
  for (const t of textes) {
    if (!t.police) continue
    const cle = cleFace(t.police)
    if (policesPretes.get(cle)) continue
    const f = await chargerPolice(Object.assign({ style: 'normal' }, t.police))
    if (f) policesPretes.set(cle, f)
  }
}
export async function traiter(m, memoire, progres = () => {}) {
  if (m && m.reglages && m.reglages.textesMain && m.reglages.textesMain.length) await preparerTextes(m.reglages.textesMain)
  const nom = ETAPE_DU_MESSAGE[m.type]
  return nom ? etape(nom, progres, () => repondre(m, memoire, progres)) : repondre(m, memoire, progres)
}

async function repondre(m, memoire, progres) {
  if (m.type === 'source') {
    memoire.apercu = m
    memoire.affine = null
    /* Le tracé gardé de l'image d'avant (son détourage et son image en
       pleine taille, des centaines de Mo) part avec elle. */
    memoire.vecteur = null
    return {}
  }
  if (m.type === 'oublier') {
    memoire.vecteur = null
    return {}
  }
  if (m.type === 'calcul') {
    const r = detourage(memoire.apercu, m, memoire)
    const reponse = { data: r.data, fonds: r.fonds }
    const transfert = [r.data.buffer]
    if (r.formes) { Object.assign(reponse, { formes: r.formes, touchees: r.touchees, carte: r.carte }); transfert.push(r.carte.buffer) }
    return { reponse, transfert }
  }
  if (m.type === 'jaugerUltra') {
    const tache = fileIA.then(() => jaugerUltra(m))
    fileIA = tache.catch(() => {})
    return { reponse: await tache.catch(e => { console.warn('Jauge de l\'Ultra :', e); return { estime: 0 } }) }
  }
  if (m.type === 'nettoyer') {
    const tache = fileIA.then(() => etape('ia', progres, () => nettoyer(m, progres), (r, ms) => ({ ms: Math.round(ms - (m.msNet || 0)), ultra: r.ultra })))
    fileIA = tache.catch(() => {})
    const r = await tache
    return { reponse: r, transfert: [r.data.buffer] }
  }
  /* COMBLER (les calques) : chaque lasso de `comblements` (un polygone en
     fractions), élargi d'un pixel, rebouché sur l'image de travail — par
     MI-GAN sur une photo ou une image (`m.ia`), à la couleur sur un logo
     à plat (lib/combler.js). L'image rendue est celle reçue, modifiée. */
  if (m.type === 'combler') {
    const tache = fileIA.then(() => etape('combler', progres, async () => {
      const { data, largeur: l, hauteur: h } = m
      const liste = m.comblements || []
      for (let k = 0; k < liste.length; k++) {
        const masque = elargirMasque(masquePolygone(liste[k].poly, l, h), l, h, 1)
        if (m.ia) await comblerIA({ data, largeur: l, hauteur: h }, masque, progres)
        else combler(data, l, h, masque)
        progres({ etape: 'combler', part: (k + 1) / liste.length })
      }
      return { data, largeur: l, hauteur: h }
    }))
    fileIA = tache.catch(() => {})
    const r = await tache
    return { reponse: r, transfert: [r.data.buffer] }
  }
  if (m.type === 'ia') {
    const tache = fileIA.then(() => etape('sujet', progres, () => trouverSujet(m, progres), r => ({ modele: r.modele })))
    fileIA = tache.catch(() => {})
    const r = await tache
    return { reponse: r, transfert: r.masque ? [r.masque.buffer] : [] }
  }
  /* LE TEXTE DE L'IMAGE (lib/texte.js) : ses lignes, trouvées une fois par
     image, en pleine taille, quelle que soit la version, et lues ici
     (lib/lecture.js). Seules passent à la lecture celles qu'on pourrait
     remplacer : entières, et d'au moins dix pixels de lecture. `petite` :
     trop petite pour qu'une police s'y pose d'office (sous 14 pixels de
     lecture, ou 7 du fichier reçu — `origine`, son grand côté avant
     l'IA). */
  if (m.type === 'texte') {
    const t = lignesImage(m.data, m.largeur, m.hauteur)
    const cote = Math.max(m.largeur, m.hauteur)
    const haute = l => { const v = l.map(x => x.y1 - x.y0 + 1).sort((a, b) => a - b); return v[Math.min(v.length - 1, Math.floor(0.9 * v.length))] }
    t.lignes = t.lignes.filter(l => l.entiere && haute(l) >= 10)
    memoire.texte = Object.assign(t, { cle: m.cle, source: { data: m.data, largeur: m.largeur, hauteur: m.hauteur }, symboles: [] })
    let images = t.lignes.map(l => imageLigne(l, largeurDe(l, t.W)))
    let lus = images.length ? await lire(images, progres) : []
    /* Deux lectures d'un même texte (droite et courbe, lib/texte.js
       `rivales`) : la mieux lue reste — sûre d'abord ; sûres toutes deux,
       celle qui a le plus de lettres (« Réserve Naturelle de Saint-Martin »
       plutôt que « Réserve »), puis la courbe ; sinon la plus confiante. */
    const note = i => {
      const sure = lue(lus[i], 80), c = Math.min(lus[i].confiance, lus[i].mot)
      return (sure ? 1e6 + 1000 * t.lignes[i].filter(x => !x.ponctuation).length : 0) + c + (t.lignes[i].courbe ? 0.5 : 0)
    }
    const garder = t.lignes.map(() => true)
    t.lignes.forEach((l, i) => {
      for (const o of l.rivales || []) {
        const j = t.lignes.indexOf(o)
        if (j < 0 || !garder[i] || !garder[j]) continue
        if (note(j) > note(i)) garder[i] = false
        else garder[j] = false
      }
    })
    if (garder.includes(false)) {
      t.lignes = t.lignes.filter((_, i) => garder[i])
      images = images.filter((_, i) => garder[i])
      lus = lus.filter((_, i) => garder[i])
    }
    /* `grasMax` : le gras que son curseur à fond ajoute autour de ses
       lettres, en pixels de l'image (lib/texte.js, `grasPx`). */
    /* `contour` : le tour d'une ligne courbe sur le plan (lib/courbes.js),
       en pixels de lecture — le studio y dessine sa bande et y cherche la
       souris ; `chaine` : une ligne refaite d'une chaîne de lettres
       (lib/texte.js), proposée comme une courbe. */
    /* `ombre` : ses lettres ont une ombre portée (lib/texte.js) — sa police
       n'est pas posée d'office : elle l'effacerait. */
    const image = { data: m.data, largeur: m.largeur, hauteur: m.hauteur, f: t.f }
    const lignes = t.lignes.map((l, i) => {
      const petite = haute(l) < 14 || haute(l) / t.f * (m.origine || cote) / cote < 7
      /* L'ombre ne se cherche que là où une police pourrait se poser
         d'office : ni une petite ligne, ni une courbe, ni une chaîne. */
      return { boite: images[i].boite, contour: l.courbe ? l.courbe.contour.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]) : null, chaine: !!l.chaine, petite, grasMax: grasPx(100, l.hauteur, t.f), ombre: !petite && !l.courbe && !l.chaine && ombrePortee(l, t.W, t.H, image) }
    })
    return { reponse: { lignes, lus, f: t.f } }
  }
  /* LES POLICES DES LIGNES LUES (lib/polices.js) : pour chaque ligne du
     texte de l'image dont on a la lecture, la police et ses équivalents. */
  if (m.type === 'polices') {
    const t = memoire.texte && memoire.texte.cle === m.cle ? memoire.texte : null
    if (!t) throw new Error('sans-texte')
    const garde = { lignes: t.lignes, largeur: t.W, r: t.source, image: { largeur: t.source.largeur, hauteur: t.source.hauteur } }
    const fams = await toutes()
    const lignes = []
    const n = Math.max(garde.lignes.length, (m.textes || []).length)
    for (let i = 0; i < n; i++) {
      const ligne = garde.lignes[i] || null
      if (!ligne) { lignes.push(null); continue }
      /* Les caractères lus et leurs cadres (lib/lecture.js), gardés pour
         poser leurs lettres (`poses`). */
      if (m.symboles) t.symboles[i] = m.symboles[i] || null
      /* Des lettres dont aucune ne tient seule (toutes coupées dans une
         forme qui en porte plusieurs) : une écriture liée, bien lue (« St
         Martin ») — pas des lettres à découper. */
      let glyphes = m.textes[i] ? glyphesDe(ligne, m.textes[i], largeurDe(ligne, garde.largeur), t.symboles[i]) : null
      if (glyphes && glyphes.every(g => g.colle)) glyphes = null
      /* UNE ÉCRITURE (lib/ecriture.js) : ses lettres ne se découpent pas
         (liées), ou l'OCR l'a mal lue — la ligne entière, parmi les
         écritures de la réserve, sur ce qu'on en a lu. */
      /* Ce qu'on en a lu : sa lecture peu sûre, ou sa lecture sûre (des
         lettres liées, bien lues, que la découpe lettre à lettre ne suit
         pas). */
      const lectures = m.lectures && m.lectures[i] && m.lectures[i].length ? m.lectures[i] : m.textes[i] ? [{ texte: m.textes[i], confiance: 90 }] : []
      /* D'une seule couleur (un dessin multicolore lu comme du texte n'a
         pas d'écriture), sauf si le texte a été tapé. */
      const unie = lectures.some(l => l.impose) || !garde.image || ligneUnie(ligne.courbe ? ligne.map(l => ({ pixels: l.image })) : ligne, garde.largeur, garde.r.data, garde.image.largeur, garde.image.hauteur)
      if (!glyphes && lectures.length && unie) {
        const r = await choisirEcriture(ligne, largeurDe(ligne, garde.largeur), lectures, fams.filter(f => f.avance), chargerPolice, await lireLexique())
        /* Un texte tapé à la main a toujours ses écritures : on les a
           demandées. */
        if (r && r.props[0] && (r.props[0].note >= ECRITURE_MIN || lectures.some(l => l.impose))) {
          lignes.push({
            texte: r.texte, ecriture: true,
            props: r.props.map(p => propDe(p, p.note)),
          })
        } else lignes.push(null)
        progres({ etape: 'polices', part: (i + 1) / n })
        continue
      }
      if (!glyphes) { lignes.push(null); continue }
      /* Une lecture sûre (`sures` : chaque mot à 95 et plus) ne se corrige
         pas par la police : le « fi » lié d'un « financier » bien lu n'y
         devient pas « hi ». */
      const props = await choisirPolices(glyphes, fams, chargerPolice, { relu: !!(m.sures && m.sures[i]) })
      lignes.push(props.length ? { brut: { cadre: boiteDe(ligne), courbe: !!ligne.courbe, polarite: ligne.polarite || 0, glyphes, props }, lu: m.textes[i] } : null)
      progres({ etape: 'polices', part: (i + 1) / n })
    }
    /* Une famille par bloc de texte (lib/polices.js, `harmoniser`). */
    const bruts = lignes.filter(l => l && l.brut)
    if (bruts.length > 1) await harmoniser(bruts.map(l => l.brut), fams, chargerPolice)
    for (let i = 0; i < lignes.length; i++) {
      const l = lignes[i]
      if (!l || !l.brut) continue
      const props = l.brut.props
      /* Le texte, corrigé par la police s'il le faut (un « J » lu pour un
         « d »), ses espaces gardés. */
      const lu = props[0] && props[0].lu
      lignes[i] = {
        texte: lu ? recoudreTexte(l.lu, lu) : l.lu,
        props: props.map(p => propDe(p)),
      }
    }
    return { reponse: { lignes } }
  }
  /* LE FIL DU TEXTE SE PRÉPARE (1er octobre 2026), à l'ouverture de la
     page, pendant qu'on choisit le fichier : le modèle de la lecture,
     ses caractères et l'index des polices — le premier logo ne les attend
     plus. */
  if (m.type === 'prechauffer') {
    await Promise.all([modeleLecture(() => {}).catch(() => null), familles().catch(() => null)])
    return { reponse: { pret: true } }
  }
  /* LA RÉSERVE DU POSTE : des faces lues et mesurées (`decrire` : leurs
     octets → leurs descriptions, null pour une face qui n'est pas une
     police de texte latin), puis leurs familles posées à côté de celles
     de Google (`reserve`, sans rien attendre : la recherche qui suit les
     trouve). */
  if (m.type === 'decrire') {
    opentype = opentype || import(new URL('opentype.min.mjs', VENDOR).href)
    const { parse } = await opentype
    const faces = m.faces.map(f => {
      try { return decrireFace(lireFace(f.octets, f.cle, parse), { cle: f.cle, famille: f.famille, style: f.style }) } catch { return null }
    })
    return { reponse: { faces } }
  }
  if (m.type === 'reserve') {
    reserve[m.source === 'ajout' ? 'ajout' : 'poste'] = famillesPoste(m.faces || [], m.source === 'ajout' ? 'ajout' : 'poste')
    reserve.liste = null
    return { reponse: { familles: reserve[m.source === 'ajout' ? 'ajout' : 'poste'].length } }
  }
  /* LE CATALOGUE, pour la recherche d'une police par son nom : chaque
     famille (Google, le poste, les déposées), et la face qui la montre
     (la plus proche du Regular). */
  if (m.type === 'catalogue') {
    const fams = await toutes()
    return {
      reponse: {
        familles: fams.map(f => {
          const fi = f.fichiers.slice().sort((a, b) => Math.abs(a.graisse - 400) - Math.abs(b.graisse - 400))[0]
          return { id: f.id, nom: f.nom, style: f.style, cat: f.cat, source: f.source || 'google', graisses: f.source ? undefined : [...new Set(f.fichiers.filter(x => x.style === fi.style && !x.local).map(x => x.graisse))].sort((a, b) => a - b), face: Object.assign({ id: f.id, nom: f.nom, graisse: fi.graisse, style: fi.style }, fi.local ? { local: fi.local, source: fi.source } : {}) }
        }),
      },
    }
  }
  /* UNE FAMILLE CHOISIE À LA MAIN (la recherche de la bulle) : `famille`
     (son id — pas `id`, le numéro de la demande) et son `style`, sa
     meilleure graisse sur la ligne `ligne`, notée — une écriture, posée
     sur la ligne entière. null : elle ne s'y pose pas. */
  if (m.type === 'essayer') {
    const t = memoire.texte && memoire.texte.cle === m.cle ? memoire.texte : null
    if (!t) throw new Error('sans-texte')
    const fams = await toutes()
    const fam = fams.find(f => f.id === m.famille && (f.style || 'normal') === (m.style || 'normal')) || fams.find(f => f.id === m.famille)
    const ligne = t.lignes[m.ligne]
    if (!fam || !ligne) return { reponse: { prop: null } }
    let glyphes = m.ecriture ? null : glyphesDe(ligne, m.texte, largeurDe(ligne, t.W), t.symboles[m.ligne])
    if (glyphes && glyphes.every(g => g.colle)) glyphes = null
    if (glyphes) {
      const p = await essayerFamille(glyphes, fam, chargerPolice)
      return { reponse: { prop: p ? propDe(p) : null, ecriture: false } }
    }
    if (!fam.avance) return { reponse: { prop: null } }
    const r = await choisirEcriture(ligne, largeurDe(ligne, t.W), [{ texte: m.texte, confiance: 100, impose: true }], [fam], chargerPolice, await lireLexique())
    const p = r && r.props[0]
    return { reponse: { prop: p ? propDe(p, p.note) : null, ecriture: true } }
  }
  /* LE CONTOUR (lib/contour.js) : l'encre du dessin (`encre`, peinte par
     le studio dans une toile qui a sa marge) élargie de `px` pixels, puis
     tracée comme le reste — rend ses chemins et son cadre, en pixels de la
     toile. */
  if (m.type === 'contour') {
    const rgba = elargir(m.encre, m.largeur, m.hauteur, m.px)
    const v = vectoriserLisse(rgba, m.largeur, m.hauteur, { mono: true, alpha: true, lissage: m.lissage, miettes: false })
    const d = (v.svg.match(/ d="[^"]*"/g) || []).map(x => x.slice(4, -1)).join('')
    return { reponse: { d, cadre: v.cadre } }
  }
  /* LES LETTRES POSÉES (lib/texte.js) : pour chaque ligne dont la police
     est choisie (`polices` : { boite, texte, ecriture, id, graisse, style,
     gras }), le chemin de ses lettres — épaissies de son « Gras » — et ce
     qu'elles remplacent ; et les zones
     de l'image à repeindre pour le Détouré. */
  if (m.type === 'poses') {
    const t = memoire.texte && memoire.texte.cle === m.cle ? memoire.texte : null
    if (!t) throw new Error('sans-texte')
    const poses = []
    for (const c of m.polices || []) {
      const police = await chargerPolice(c)
      const ligne = police && ligneDe(t.lignes, c.boite)
      const p = ligne && poseLigne(ligne, t.W, t.f, { texte: c.texte, police, ecriture: c.ecriture, symboles: t.symboles[t.lignes.indexOf(ligne)], gras: grasPx(c.gras, ligne.hauteur, t.f), couleur: c.couleur || null })
      /* LA LIGNE DÉPLACÉE (lib/transformer.js) : ses lettres de police
         passent par sa matrice ; ses anciennes lettres s'effacent à leur
         place. */
      if (p) poses.push(c.m ? transformerPose(p, c.m, t.source.largeur) : p)
    }
    return { reponse: { poses, texte: { f: t.f, W: t.W, encres: t.encres }, zones: zonesDe(poses, t.f, t.source.largeur, t.source.hauteur) } }
  }
  /* LE DÉTOURÉ REPEINT (lib/texte.js) : chaque zone de l'image détourée
     (`zones` : { x, y, l, h, data, poses }), ses lettres en police. */
  if (m.type === 'poser') {
    const t = memoire.texte && memoire.texte.cle === m.cle ? memoire.texte : null
    if (!t) throw new Error('sans-texte')
    /* Sur une photo (`z.comble`), le fond se rebouche d'abord sous les
       anciennes lettres (MI-GAN), puis celles de la police se peignent. */
    const zones = []
    for (const z of m.zones) {
      const poses = z.poses.map(i => m.poses[i])
      if (z.comble) {
        const masque = elargirMasque(masqueLettres(z, poses, { f: t.f, W: t.W }), z.l, z.h, margeEffacement(t.f))
        await comblerIA({ data: z.data, largeur: z.l, hauteur: z.h }, masque, progres)
      }
      zones.push(poserZone(z, poses, { f: t.f, W: t.W, encres: t.encres, comble: !!z.comble }))
    }
    return { reponse: { zones }, transfert: zones.map(z => z.data.buffer) }
  }
  if (m.type === 'vecteur') {
    /* `detoure` : l'image arrive déjà détourée (le plan zoomé du studio
       l'a calculée en pleine taille) — rien à refaire. `source` : l'image
       reçue, dont les bords nets guident le contour (lib/vecteur-lisse.js). */
    /* `memo` : le même détourage qu'au message d'avant (seul le lissage a
       bougé) — détourage et couvertures sont repris, seul le tracé se refait. */
    /* LE MÊME DÉTOURAGE, ARRIVÉ D'AILLEURS (1er octobre 2026) : le tracé
       final, polices posées, reçoit le détourage pleine taille que le
       studio a calculé à part (`detoure`) — octet pour octet celui que ce
       fil avait fait pour le premier tracé. Mêmes pixels, même image
       reçue, mêmes fonds, même fichier d'origine : ses couvertures et ses
       teintes sont reprises (IMG_1124, 19 lignes de polices : 3,2 → 1,7 s,
       le même tracé). Un fond lu à un niveau près (celui de l'aperçu)
       refait tout, comme avant : le tracé en dépend. */
    let garde = m.memo && memoire.vecteur && memoire.vecteur.cle === m.memo ? memoire.vecteur : null
    if (!garde && m.memo && m.detoure && m.data && m.source && memeDetourage(memoire.vecteur, m)) garde = memoire.vecteur
    /* Le studio n'envoie l'image qu'une fois par détourage : un fil qui ne
       l'a plus (il a redémarré) la redemande. */
    if (!garde && !m.data) throw new Error('sans-image')
    /* LE TRACÉ FINAL : une étape de la préparation (`etape`) — pas
       l'aperçu du curseur. */
    const suivi = !m.apercu ? progres : () => {}
    const t0 = performance.now()
    suivi({ etape: 'trace', etat: 'debut', part: 0 })
    /* Les voiles du fichier (une ombre à 40 % de Canva : lib/detourage.js,
       `voiles`) se tracent pleins, de la couleur qu'ils avaient sur la page
       blanche — le détourage comme l'image reçue qui guide le contour. */
    const voile = !garde && m.source ? voiles(m.source, m.largeur, m.hauteur) : null
    let r = garde ? garde.r : m.detoure ? { data: m.data, fonds: m.fonds || [] } : detourage({ data: m.data, largeur: m.largeur, hauteur: m.hauteur }, m, {})
    if (voile) r = Object.assign({}, r, { data: aplatirVoiles(r.data, voile), source: aplatirVoiles(m.source, voile) })
    /* L'image reçue se garde avec le détourage : repris (« Nuances », le
       lissage), le tracé se refaisait sans elle — sans ses fonds ni ses
       bords nets, d'autres formes et d'autres couleurs. */
    else if (!garde && m.source) r = Object.assign({}, r, { source: m.source })
    const memo = garde ? garde.memo : {}
    /* `brut` : ce que ce fil a détouré lui-même, sans voile — de quoi
       reconnaître le même détourage venu du studio (`memeDetourage`). */
    const brut = garde ? garde.brut : !m.detoure && !voile ? { fonds: JSON.stringify(r.fonds || []), origine: m.origine || 0, largeur: m.largeur, hauteur: m.hauteur } : null
    if (m.memo) memoire.vecteur = { cle: m.memo, r, memo, brut }
    /* L'aperçu du curseur se trace sur 800 px : il suit la main. */
    /* Le tracé ne perce rien de ce que le détourage a gardé : c'est lui
       qui fait les creux, et lui seul — il sait les distinguer d'un reflet
       (lib/detourage.js, `creux`). Percé par la couleur, le reflet d'un
       phénix sortait en cibles (27 septembre 2026). */
    /* La géométrie parfaite, les miettes, les teintes retirées à la main, et
       le grand côté du fichier d'origine (avant le nettoyage IA) : voir
       lib/vecteur-lisse.js. */
    /* Un dégradé se trace en tons, de vraies formes nettes à tous les zooms
       (lib/vecteur-lisse.js, `tons`) — le sujet trouvé par l'IA aussi ;
       seule une vraie photo garde son image dans le contour. */
    /* Les lettres des polices choisies, déjà posées (lib/texte.js), à la
       place des lettres tracées. */
    const remplacements = m.apercu || !m.texte ? [] : m.polices || []
    const options = { fonds: r.fonds || [], source: r.source || m.source || null, alpha: true, lissage: m.lissage, coteTravail: m.apercu ? 800 : 0, trouer: false, geometrie: m.geometrie !== false, miettes: m.miettes !== false, origine: m.origine || 0, sans: m.sans || [], nuances: m.nuances !== false, fusion: m.fusion ?? 1, texte: m.texte || null, remplacements, aPlat: !!m.aPlat }
    /* Les couleurs à plat, et la silhouette de tout le dessin (le DTF
       d'une couleur, la découpe de la version image). */
    /* LE MÊME TRACÉ, REDEMANDÉ (12 octobre 2026, la vitesse) : la version
       Image, demandée après coup (`m.image`), reprend le tracé final
       gardé pour ces mêmes réglages — seule son image par couches se
       fait. Pas pour l'aperçu du curseur. */
    const cleMulti = m.apercu ? '' : JSON.stringify([m.memo, m.lissage, m.fusion ?? 1, m.sans || [], m.origine || 0, m.nuances !== false, m.geometrie !== false, m.miettes !== false, m.unie, !!m.texte, m.clePoses || '', !!m.aPlat])
    const cleImageDe = x => JSON.stringify([x.cadre, x.couleurs, x.formes, x.noeuds, x.lettres || ''])
    /* Le tracé gardé sert tel quel au vecteur ; à l'image aussi, s'il a
       encore ses couches ou si son image est déjà faite. */
    const garde2 = cleMulti && memo.multi && memo.multi.cle === cleMulti ? memo.multi.multi : null
    const multi = garde2 && (garde2.couches || m.image === false || memo.image?.cle === cleImageDe(garde2)) ? garde2 : vectoriserLisse(r.data, m.largeur, m.hauteur, Object.assign({ mono: false, memo }, options))
    if (cleMulti) memo.multi = { cle: cleMulti, multi }
    if (!multi.formes) {
      const message = 'Tout est parti avec le fond : il ne reste rien à vectoriser.'
      suivi({ etape: 'trace', etat: 'echec', ms: duree(t0), message })
      throw new Error(message)
    }
    /* La silhouette : tout le dessin d'une pièce (lib/vecteur-lisse.js). */
    const v = { svg: multi.silhouette ? multi.svg.replace(/<path[\s\S]*<\/svg>$/, multi.silhouette + '</svg>') : multi.svg.replace(/(<path[^>]*\/>)[\s\S]*<\/svg>$/, '$1</svg>'), cadre: multi.cadre }
    /* Les lettres des polices seules, au même cadre : la version image les
       pose par-dessus son image. */
    const lettres = multi.lettres ? multi.svg.replace(/<path[\s\S]*<\/svg>$/, multi.lettres + '</svg>') : ''
    const c = v.cadre
    /* LA VERSION IMAGE, toujours (27 septembre 2026 : « les dégradés or, je
       les obtiens avec une image — ils ne doivent jamais être tronqués ») :
       les pixels du fichier dans le contour vectoriel. */
    const image = new Uint8ClampedArray(c.largeur * c.hauteur * 4)
    for (let y = 0; y < c.hauteur; y++) {
      const de = ((c.y + y) * m.largeur + c.x) * 4
      image.set(r.data.subarray(de, de + c.largeur * 4), y * c.largeur * 4)
    }
    const tete = /width="[^"]*" height="[^"]*" viewBox="[^"]*"/
    /* Le DTF d'une couleur : sans le blanc enfermé dans un logo foncé (le
       tissu le fait). Un dégradé (un doré qui brille jusqu'au blanc) n'a
       pas de jour : ses reflets sont du dessin, toute sa silhouette prend
       la couleur. Tracé seulement quand on le demande (`unie`) : en
       couleurs d'origine, il ne sert à rien. */
    const clair = !multi.degrade && multi.couleurs.some(c => Math.min(...c) > 215) && multi.couleurs.some(c => Math.min(...c) <= 215)
    const unie = !clair ? v.svg : m.unie ? vectoriserLisse(r.data, m.largeur, m.hauteur, Object.assign({ mono: 'fonce', memo }, options)).svg.replace(tete, v.svg.match(tete)[0]) : null
    /* NETTE (lib/image-nette.js) : deux fois plus fine — jusqu'à 4 096
       px —, découpée sur les couches du vecteur (ses bords sont les siens,
       au demi-pixel), les couleurs et les dégradés du fichier dedans.
       D'une teinte retirée à l'autre, elle ne change que si le vecteur
       bouge. L'aperçu du curseur n'en a pas besoin. */
    /* Les lettres posées en sont (ce qu'elles effacent change l'image),
       même quand formes et nœuds tombent juste. */
    const cleImage = cleImageDe(multi)
    /* Pas demandée (la version Vecteur à l'écran, `m.image` faux) : elle se
       fera quand on la montrera ou l'exportera — le tracé, gardé, ne se
       refait pas (`cleMulti`). */
    if (m.apercu || m.image === false) memo.image = { cle: m.apercu ? '' : memo.image?.cle === cleImage ? cleImage : '', nette: memo.image?.cle === cleImage ? memo.image.nette : null }
    else if (memo.image?.cle !== cleImage) {
      const f = Math.min(2, Math.max(1, 4096 / Math.max(c.largeur, c.hauteur)))
      const cote = Math.max(m.largeur, m.hauteur)
      memo.image = { cle: cleImage, nette: imageParCouches(image, c.largeur, c.hauteur, c, multi.couches, f, cote / (m.origine || cote), r.fonds || [], multi.efface, !!multi.nuances) }
    }
    /* L'image faite, les couches du tracé gardé ne servent plus : elles
       partent (des dizaines de Mo sur un grand logo) — la clé de l'image
       suffit à la rendre encore. */
    if (cleMulti && memo.image.nette) memo.multi = { cle: cleMulti, multi: Object.assign({}, multi, { couches: null, efface: null }) }
    /* LA VERSION VECTEUR D'UN LOGO À DÉGRADÉS (23 décembre 2026) : une forme par
       dégradé, comme au clic droit du BAT, à la place des bandes de tons.
       '' : ils n'y tiennent pas, les aplats restent. */
    let degrades = null
    if (m.degrades && !m.apercu) {
      const cle = m.clePoses || ''
      if (!memo.degrades || memo.degrades.cle !== cle) {
        const garde = memo.degrades ? memo.degrades.garde : {}
        let x = null
        /* Une panne ici n'arrête pas le tracé : ses aplats restent. */
        try { x = multi.degrade || multi.nuances ? degradesDe({ data: r.data, largeur: m.largeur, hauteur: m.hauteur, fonds: r.fonds || [], origine: m.origine, matiere: !!m.matiere, poses: remplacements, lecture: m.texte }, garde) : null } catch (e) { console.warn('Dégradés :', e) }
        memo.degrades = { cle, garde, svg: x ? formesVersSvg(x) : '' }
      }
      degrades = memo.degrades.svg
    }
    const n = memo.image.nette
    const plein = n ? n.data.slice() : null
    suivi({ etape: 'trace', etat: 'fin', part: 1, ms: duree(t0) })
    return { reponse: { svg: v.svg, lettres, unie, multi: multi.svg, degrades, degrade: multi.degrade, nuances: multi.nuances, cadre: c, couleurs: multi.couleurs, image: plein, imageLargeur: n ? n.largeur : 0, imageHauteur: n ? n.hauteur : 0, formes: multi.formes, noeuds: multi.noeuds }, transfert: plein ? [plein.buffer] : [] }
  }
  /* LE LOGO REFAIT D'UN CLIC DROIT (lib/express.js, demandé par
     lib/express-page.js) : un fil redessine et compose, un autre lit. Les
     trois derniers logos restent en mémoire : changer de police ou retirer une
     couleur ne refait que le rendu. */
  if (m.type === 'express-dessin') {
    const gardes = memoire.express = memoire.express || new Map()
    const { data, largeur, hauteur } = m, flou = d => d.net ? d.flou : 0
    const r = await redessiner({ data, largeur, hauteur }, m.ia ? (vu, d) => nettoyer({ data: vu.data, largeur: vu.largeur, hauteur: vu.hauteur, matiere: d.matiere, flou: flou(d) * vu.largeur / largeur, brut: true }, progres) : null, img => progres({ lu: img }))
    gardes.set(m.cle, r)
    while (gardes.size > 3) gardes.delete(gardes.keys().next().value)
    return { reponse: { place: Object.assign({}, r.fichier.place, { l: r.fichier.largeur, h: r.fichier.hauteur }), ms: r.ms } }
  }
  if (m.type === 'express-preparer' || m.type === 'express-composer') {
    const r = memoire.express && memoire.express.get(m.cle)
    if (!r) throw new Error('oublie')
    memoire.express.delete(m.cle)
    memoire.express.set(m.cle, r)
    if (m.type === 'express-preparer') { await preparer(r, m.recette); return { reponse: { pret: true } } }
    if (m.textes) r.textes = m.textes
    const s = await composer(r, r.textes || null, m.recette)
    return { reponse: s, transfert: [s.pdf.buffer] }
  }
  if (m.type === 'express-textes') {
    memoire.formes = memoire.formes || catalogue(nom => fetch(new URL('polices/formes/' + nom, VENDOR)).then(r => { if (!r.ok) throw new Error('formes ' + r.status); return r.arrayBuffer() }).then(b => new Uint8Array(b)))
    const t = await lireTextes(m, { lire: images => lire(images, progres), charger: chargerPolice, catalogue: memoire.formes })
    return { reponse: { textes: t }, transfert: t.encres.map(e => e.buffer) }
  }
  /* L'IA prête avant le clic : le modèle chargé, la carte graphique rodée. */
  if (m.type === 'express-chauffer') {
    const l = TUILE + 2 * MARGE
    await nettoyer({ data: new Uint8ClampedArray(l * l * 4).map((_, i) => i % 7 * 36 | (i % 4 === 3 ? 255 : 0)), largeur: l, hauteur: l, matiere: false, flou: 0, brut: true }, () => {})
    return { reponse: { pret: true } }
  }
  throw new Error('Message inconnu : ' + m.type)
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const memoire = {}
  self.onmessage = async e => {
    /* Les octets d'une face de la réserve, que la page apporte. */
    if (e.data && e.data.type === 'fourni') {
      const ok = attenteOctets.get(e.data.n)
      attenteOctets.delete(e.data.n)
      if (ok) ok(e.data.octets || null)
      return
    }
    try {
      const progres = p => self.postMessage({ id: e.data.id, progression: p })
      const { reponse, transfert } = await traiter(e.data, memoire, progres)
      if (reponse) self.postMessage(Object.assign({ id: e.data.id }, reponse), transfert || [])
    } catch (err) {
      self.postMessage({ id: e.data.id, erreur: (err && err.message) || String(err) })
    }
  }
}
