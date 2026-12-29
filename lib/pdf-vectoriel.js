/* ========================================================== LE PDF VECTORIEL
   25 septembre 2026 : « ce que je souhaite est un PDF vectoriel en
   finalité ». Le logo redessiné (lib/vectoriser.js) sort en PDF : de vrais
   tracés PDF, pas une image posée dans une page. Il s'ouvre dans Illustrator,
   s'agrandit sans flou, et passe tel quel au RIP de la presse DTF.
   UN PDF ÉCRIT À LA MAIN, sans bibliothèque : une page à la taille du logo,
   un flux de dessin, et chaque forme du SVG y devient un chemin rempli.
   Le SVG d'imagetracer ne parle que quatre mots — M, L, Q, Z, en
   coordonnées absolues — ; le PDF ne connaît pas la courbe quadratique, elle
   s'y écrit en cubique (même courbe, points de contrôle aux deux tiers).
   Les trous des lettres sont des sous-chemins de leur forme : remplis en
   pair-impair (`f*`), ils restent vides quel que soit leur sens — sauf
   les lettres des polices (`fill-rule="nonzero"`, lib/vecteur-lisse.js) :
   épaissies (« Gras »), deux lettres qui se touchent se fondent au lieu
   de se trouer.
   EN CMJN (30 septembre 2026 : « tout ce qui sort en PDF doit être en
   CMJN ») : chaque couleur s'écrit en encres (l'opérateur « k »), comme
   Illustrator la convertit (lib/cmjn.js).
   LA TAILLE : 300 dpi, celle d'un transfert DTF net — un logo de 3 543 px
   fait 30 cm —, ou la largeur qu'on demande (`largeurCm`) : un tracé
   s'agrandit sans rien perdre. */

import { document as documentIllustrator, objetsPdf } from './illustrator.js'
import { cmjn as versCmjn } from './cmjn.js'

export const DPI = 300
const PT_PAR_PX = 72 / DPI

const nombre = v => {
  const r = Math.round(v * 1000) / 1000
  return Object.is(r, -0) ? '0' : String(r)
}

/* LES FORMES D'UN SVG : leur couleur, leur chemin et leur règle de
   remplissage (`regle` : 'evenodd' d'office, 'nonzero' pour les lettres),
   et la boîte du dessin. */
export function lireSvg(svg) {
  const vb = /viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)\s*"/.exec(svg)
  const l = /\swidth="([\d.]+)"/.exec(svg)
  const h = /\sheight="([\d.]+)"/.exec(svg)
  const boite = vb ? vb.slice(1).map(Number) : [0, 0, Number(l && l[1]) || 0, Number(h && h[1]) || 0]
  const formes = [], degrades = new Map()
  for (const m of svg.matchAll(/<(linear|radial)Gradient id="([^"]*)"([^>]*)>([\s\S]*?)<\/\1Gradient>/g)) degrades.set(m[2], degradeLu(m[1], m[3], m[4]))
  for (const m of svg.matchAll(/<path\b([^>]*)\/?>/g)) {
    const attrs = m[1]
    const d = /\sd="([^"]*)"/.exec(attrs)
    const fill = /\sfill="rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)"/.exec(attrs)
    const opacite = /\sopacity="([\d.]+)"/.exec(attrs)
    const motif = /\sfill="url\(#([^)]*)\)"/.exec(attrs), degrade = motif && degrades.get(motif[1])
    if (!d || !(fill || degrade) || (opacite && Number(opacite[1]) === 0)) continue
    formes.push(Object.assign(degrade || { couleur: fill.slice(1).map(Number) }, { d: d[1], regle: /\sfill-rule="nonzero"/.test(attrs) ? 'nonzero' : 'evenodd' }))
  }
  return {
    boite,
    largeur: Number(l && l[1]) || boite[2],
    hauteur: Number(h && h[1]) || boite[3],
    formes,
  }
}

/* LES DÉGRADÉS D'UN SVG (lib/degrades.js) : un par forme, en pixels du dessin. Écrits
   ici, relus par `lireSvg` : { degrade, milieu }. */
const bout = m => { const p = m.points; return [p[0][0], p[p.length - 1][0]] }
export function formesVersSvg({ boite, largeur, hauteur, formes }) {
  const defs = [], arret = (p, de, a) => '<stop offset="' + encreDit((p[0] - de) / (a - de || 1)) + '" stop-color="#' + p.slice(1).map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('') + '"/>'
  const remplir = fo => {
    if (!fo.degrade) return 'rgb(' + fo.couleur.join(',') + ')'
    const m = fo.degrade, id = 'd' + defs.length, [a, b] = bout(m), rond = m.sorte === 'rond', de = rond ? 0 : a
    const c = Math.cos(m.angle), s = Math.sin(m.angle), t = rond ? 0 : fo.milieu[0] * c + fo.milieu[1] * s, en = v => [fo.milieu[0] + (v - t) * c, fo.milieu[1] + (v - t) * s].map(nombre)
    const ou = rond ? 'cx="' + nombre(m.x) + '" cy="' + nombre(m.y) + '" r="' + nombre(b) + '"' : 'x1="' + en(a)[0] + '" y1="' + en(a)[1] + '" x2="' + en(b)[0] + '" y2="' + en(b)[1] + '"', mot = rond ? 'radialGradient' : 'linearGradient'
    defs.push('<' + mot + ' id="' + id + '" gradientUnits="userSpaceOnUse" ' + ou + '>' + m.points.map(p => arret(p, de, b)).join('') + '</' + mot + '>')
    return 'url(#' + id + ')'
  }
  const traces = formes.map(fo => '<path fill="' + remplir(fo) + '" fill-rule="' + fo.regle + '" d="' + fo.d + '"/>').join('')
  return '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="' + nombre(largeur) + '" height="' + nombre(hauteur) + '" viewBox="' + boite.map(nombre).join(' ') + '"><title>Logo</title>' + (defs.length ? '<defs>' + defs.join('') + '</defs>' : '') + traces + '</svg>'
}
function degradeLu(sorte, attrs, dedans) {
  const v = k => Number((new RegExp('\\s' + k + '="([^"]*)"').exec(attrs) || [])[1]) || 0
  const arrets = [...dedans.matchAll(/offset="([^"]*)" stop-color="#(\w\w)(\w\w)(\w\w)"/g)].map(m => [Number(m[1]), ...m.slice(2).map(h => parseInt(h, 16))])
  if (sorte === 'radial') return { degrade: { sorte: 'rond', x: v('cx'), y: v('cy'), points: arrets.map(p => [p[0] * v('r'), ...p.slice(1)]) }, milieu: [v('cx'), v('cy')] }
  const x = v('x1'), y = v('y1'), dx = v('x2') - x, dy = v('y2') - y, angle = Math.atan2(dy, dx), t = x * Math.cos(angle) + y * Math.sin(angle)
  return { degrade: { sorte: 'droit', angle, points: arrets.map(p => [t + p[0] * Math.hypot(dx, dy), ...p.slice(1)]) }, milieu: [x, y] }
}

/* UN CHEMIN SVG (M L Q C Z absolus) EN OPÉRATEURS PDF. `f` passe du repère du
   SVG à celui de la page. `ops` : les mots de l'opérateur — ceux du
   PostScript pour un EPS (lib/export-logo.js). */
const OPS_PDF = { m: 'm', l: 'l', c: 'c', h: 'h' }
export function cheminPdf(d, f, ops = OPS_PDF) {
  const jetons = d.match(/[MLQCZmlqcz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) || []
  const sortie = []
  let i = 0
  let cmd = null
  let x = 0, y = 0, x0 = 0, y0 = 0
  const lire = () => Number(jetons[i++])
  const point = (a, b) => { const [u, v] = f(a, b); return nombre(u) + ' ' + nombre(v) }
  while (i < jetons.length) {
    if (/[A-Za-z]/.test(jetons[i])) cmd = jetons[i++].toUpperCase()
    if (cmd === 'M') {
      x = x0 = lire(); y = y0 = lire()
      sortie.push(point(x, y) + ' ' + ops.m)
      cmd = 'L'
    } else if (cmd === 'L') {
      x = lire(); y = lire()
      sortie.push(point(x, y) + ' ' + ops.l)
    } else if (cmd === 'Q') {
      const qx = lire(), qy = lire(), ex = lire(), ey = lire()
      const c1x = x + 2 / 3 * (qx - x), c1y = y + 2 / 3 * (qy - y)
      const c2x = ex + 2 / 3 * (qx - ex), c2y = ey + 2 / 3 * (qy - ey)
      sortie.push(point(c1x, c1y) + ' ' + point(c2x, c2y) + ' ' + point(ex, ey) + ' ' + ops.c)
      x = ex; y = ey
    } else if (cmd === 'C') {
      const a = lire(), b = lire(), c = lire(), e = lire()
      x = lire(); y = lire()
      sortie.push(point(a, b) + ' ' + point(c, e) + ' ' + point(x, y) + ' ' + ops.c)
    } else if (cmd === 'Z') {
      sortie.push(ops.h)
      x = x0; y = y0
      cmd = null
    } else {
      i++
    }
  }
  return sortie.join('\n')
}

/* UNE ENCRE, au dix-millième : celles du nuancier sortent telles quelles
   (le M 81,21 du Rouge, pas 81,2). */
export const encreDit = v => {
  const r = Math.round(v * 10000) / 10000
  return Object.is(r, -0) ? '0' : String(r)
}

/* LA COULEUR D'UNE FORME EN ENCRES (« c m j n k ») ; SON REMPLISSAGE, en
   pair-impair ou non. */
export const encrePdf = rvb => versCmjn(rvb).map(encreDit).join(' ') + ' k'
export const remplirPdf = forme => forme.regle === 'nonzero' ? 'f' : 'f*'

/* LES FORMES D'UN SVG PEINTES DE LEUR COULEUR, sur une page de W × H
   points : les lettres des polices, posées sur l'image d'un dégradé
   (lib/pdf-image.js, `dessus`). */
export function dessinPdf(svg, W, H) {
  const { boite, formes } = lireSvg(svg)
  const sx = W / (boite[2] || 1), sy = H / (boite[3] || 1)
  const f = (a, b) => [(a - boite[0]) * sx, H - (b - boite[1]) * sy]
  return formes.map(fo => encrePdf(fo.couleur) + '\n' + cheminPdf(fo.d, f) + '\n' + remplirPdf(fo)).join('\n')
}

/* PLUS DE COUCHE DE BLANC (17 novembre 2026, « c'est désormais mon RIP qui
   gère cette partie : le fichier ne doit plus comporter cette couche ») :
   le Spot_1 de la sous-couche blanche DTF n'est plus jamais écrit. */

/* LE PDF ENTIER, en texte (tout y est ASCII : un caractère, un octet — les
   positions de la table des objets se comptent donc en caractères). */
export const svgVersPdf = (svg, reglages) => formesVersPdf(lireSvg(svg), reglages)

/* UN DÉGRADÉ (lib/degrades.js) EN MOTIF PDF : droit ou rond, ses arrêts en
   encres. Illustrator le relit en dégradé de la forme, pas en image. */
function degradePdf(m, milieu, f, echelle) {
  const p = m.points, a = p[0][0], b = p[p.length - 1][0], encres = p.map(q => versCmjn(q.slice(1)).map(encreDit).join(' '))
  const c = Math.cos(m.angle), s = Math.sin(m.angle), t = milieu[0] * c + milieu[1] * s
  const place = m.sorte === 'droit' ? [a, b].flatMap(v => f(milieu[0] + (v - t) * c, milieu[1] + (v - t) * s)) : [a, b].flatMap(v => [...f(m.x, m.y), v * echelle])
  /* Le même pour Illustrator (lib/illustrator.js). */
  const natif = { rond: m.sorte !== 'droit', de: place.slice(0, 2), a: m.sorte === 'droit' ? place.slice(2) : null, rayon: b * echelle, arrets: p.map((q, i) => [m.sorte === 'droit' ? (q[0] - a) / (b - a || 1) : q[0] / (b || 1), encres[i]]) }
  const pas = encres.slice(1).map((e, i) => '<< /FunctionType 2 /Domain [0 1] /C0 [' + encres[i] + '] /C1 [' + e + '] /N 1 >>')
  const fonction = pas.length === 1 ? pas[0] : '<< /FunctionType 3 /Domain [0 1] /Functions [' + pas.join(' ') + '] /Bounds [' + p.slice(1, -1).map(q => encreDit((q[0] - a) / (b - a))).join(' ') + '] /Encode [' + pas.map(() => '0 1').join(' ') + '] >>'
  return { natif, pdf: '<< /Type /Pattern /PatternType 2 /Shading << /ShadingType ' + (m.sorte === 'droit' ? 2 : 3) + ' /ColorSpace /DeviceCMYK /Coords [' + place.map(nombre).join(' ') + '] /Function ' + fonction + ' /Extend [true true] >> >>' }
}

/* `formes` : { d, regle, couleur } ou { d, regle, degrade, milieu }. */
export function formesVersPdf({ boite, largeur, hauteur, formes }, { titre = 'Logo vectorise - OLDA Print Studio', largeurCm = 0, cmjn = null } = {}) {
  const W = largeurCm > 0 ? largeurCm / 2.54 * 72 : largeur * PT_PAR_PX
  const H = W * hauteur / (largeur || 1)
  const sx = W / (boite[2] || 1)
  const sy = H / (boite[3] || 1)
  /* Le SVG descend, le PDF monte. */
  const f = (a, b) => [(a - boite[0]) * sx, H - (b - boite[1]) * sy]
  /* Chaque forme dans ses encres ; `cmjn` (quatre valeurs de 0 à 100) :
     toutes dans celles-là, écrites telles quelles pour l'imprimeur. */
  const encre = cmjn ? cmjn.map(v => encreDit(Math.max(0, Math.min(100, v)) / 100)).join(' ') + ' k' : null
  const motifs = []
  const remplissage = fo => fo.degrade ? '/Pattern cs /D' + (motifs.push(degradePdf(fo.degrade, fo.milieu, f, sx)) - 1) + ' scn' : encrePdf(fo.couleur)
  const dessin = formes.map(fo => (encre || remplissage(fo)) + '\n' + cheminPdf(fo.d, f) + '\n' + remplirPdf(fo)).join('\n')
  const titrePdf = String(titre).replace(/[^\x20-\x7e]/g, '').replace(/[()\\]/g, '\\$&')
  /* Des dégradés : le dessin aussi dans la langue d'Illustrator, qui en fait
     sinon des « objets non natifs ». Des aplats seuls s'y ouvrent bien. */
  const illustrator = motifs.length ? objetsPdf(documentIllustrator({ W, H, dessin, motifs: motifs.map(m => m.natif) }), 6 + motifs.length) : { page: '', objets: [] }
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + nombre(W) + ' ' + nombre(H) + '] /Resources << ' + (motifs.length ? '/Pattern << ' + motifs.map((_, i) => '/D' + i + ' ' + (6 + i) + ' 0 R').join(' ') + ' >> ' : '') + '>> /Contents 4 0 R ' + illustrator.page + '>>',
    '<< /Length ' + dessin.length + ' >>\nstream\n' + dessin + '\nendstream',
    '<< /Title (' + titrePdf + ') /Producer (OLDA Print Studio) >>',
    ...motifs.map(m => m.pdf), ...illustrator.objets,
  ]
  let pdf = '%PDF-1.4\n'
  const positions = []
  objets.forEach((o, k) => {
    positions.push(pdf.length)
    pdf += (k + 1) + ' 0 obj\n' + o + '\nendobj\n'
  })
  const xref = pdf.length
  pdf += 'xref\n0 ' + (objets.length + 1) + '\n0000000000 65535 f \n'
    + positions.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')
    + 'trailer\n<< /Size ' + (objets.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'
  return pdf
}

/* La taille imprimée, en centimètres, d'une page de `px` pixels. */
export const centimetres = px => Math.round(px / DPI * 2.54 * 10) / 10
