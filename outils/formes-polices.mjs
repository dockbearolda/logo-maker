/* LES FORMES DES POLICES (vendor/polices/formes/, pour lib/polices-proches.js) :
   chaque lettre de chaque face de l'index (vendor/polices/index.json), posée
   sur une grille de 20 × 20 au ras de son encre, puis réduite à 16 nombres
   (analyse en composantes principales, une base par caractère). Le Logo
   Maker y trouve la police la plus proche d'un texte sans en télécharger
   une seule.
     node --max-old-space-size=4000 outils/formes-polices.mjs [dossier des .woff]
   Les fichiers qui manquent au dossier (par défaut node_modules/.polices-cache/)
   viennent de jsDelivr : 140 Mo la première fois. Environ trois minutes.
   À refaire après `outils/index-polices.mjs`.
   LES FICHIERS : `index.json` { g, k, pas, car, familles : [[id, nom, cat]],
   faces : [[famille, graisse, italique]] }, et par caractère `<code>.bin`
   (gzip) : sa moyenne (g² octets), sa base (k échelles en float32, puis
   k × g² octets signés), puis pour toutes les faces, dimension par dimension,
   leurs k coordonnées (octets signés, au pas `pas`), leur largeur, leur bas et
   leur haut en centièmes de la hauteur de capitale (largeur 0 : la face n'a
   pas ce caractère). */
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { polygones } from '../lib/polices.js'
import { G, K, CARACTERES_FORMES as CAR } from '../lib/polices-proches.js'
import { parse } from '../vendor/opentype.min.mjs'

const RACINE = fileURLToPath(new URL('..', import.meta.url))
const CACHE = process.argv[2] || join(RACINE, 'node_modules/.polices-cache')
const SORTIE = join(RACINE, 'vendor/polices/formes')
const PAS = 0.08, SS = 4, G2 = G * G
/* Ce que l'IA et le JPEG bougent dans chaque dimension (variances mesurées
   sur 307 mots abîmés puis passés par l'IA) : une dimension bruitée compte
   moins. */
const BRUIT = [0.83, 0.56, 0.41, 0.53, 0.42, 0.34, 0.58, 0.28, 0.26, 0.19, 0.18, 0.2, 0.19, 0.14, 0.14, 0.14]
const POIDS = BRUIT.map(v => 1 / (v + 0.15)), SOMME = POIDS.reduce((a, b) => a + b) / K
const RACINES = POIDS.map(p => Math.sqrt(p / SOMME))

const index = JSON.parse(readFileSync(join(RACINE, 'vendor/polices/index.json'), 'utf8'))
const aLire = index.familles.flatMap(f => Object.entries(f.styles).flatMap(([style, d]) => d.fichiers.map(([graisse]) => ({ f, style, graisse, chemin: join(CACHE, f.id + '-' + graisse + '-' + style + '.woff') }))))
mkdirSync(CACHE, { recursive: true })
let suivant = 0
await Promise.all(Array.from({ length: 24 }, async () => {
  while (suivant < aLire.length) {
    const a = aLire[suivant++]
    if (existsSync(a.chemin)) continue
    const r = await fetch('https://cdn.jsdelivr.net/fontsource/fonts/' + a.f.id + '@latest/latin-' + a.graisse + '-' + a.style + '.woff')
    if (r.ok) writeFileSync(a.chemin, Buffer.from(await r.arrayBuffer()))
    else if (r.status !== 404) throw new Error(a.chemin + ' : ' + r.status)
  }
}))

/* Des polygones en gris sur la grille : la part de chaque case couverte par
   chacune de ses quatre rangées. */
function gris(polys, x0, y0, l, h, sortie) {
  const R = G * SS, rangees = Array.from({ length: R }, () => [])
  for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    let ax = (p[j][0] - x0) / l * G, ay = (p[j][1] - y0) / h * R, bx = (p[i][0] - x0) / l * G, by = (p[i][1] - y0) / h * R, s = 1
    if (ay === by) continue
    if (ay > by) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; s = -1 }
    const pente = (bx - ax) / (by - ay)
    for (let r = Math.max(0, Math.ceil(ay - 0.5)); r <= Math.min(R - 1, Math.ceil(by - 0.5) - 1); r++) rangees[r].push([ax + (r + 0.5 - ay) * pente, s])
  }
  const m = new Float32Array(G2)
  rangees.forEach((v, r) => {
    v.sort((a, b) => a[0] - b[0])
    const o = Math.floor(r / SS) * G
    for (let i = 0, w = 0; i < v.length - 1; i++) {
      w += v[i][1]
      const a = Math.max(0, v[i][0]), b = Math.min(G, v[i + 1][0])
      if (!w || b <= a) continue
      for (let c = Math.floor(a); c < Math.min(G, Math.ceil(b)); c++) m[o + c] += (Math.min(b, c + 1) - Math.max(a, c)) / SS
    }
  })
  for (let q = 0; q < G2; q++) sortie[q] = Math.round(255 * Math.min(1, m[q]))
}

const familles = [], faces = [], formes = [], mesures = []
for (const a of aLire) {
  if (!existsSync(a.chemin)) continue
  const b = readFileSync(a.chemin)
  let police
  try { police = parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) } catch { continue }
  const H = police.charToGlyph('H'), bH = H && H.index ? H.getBoundingBox() : null
  const cap = bH && bH.y2 > bH.y1 ? bH.y2 - bH.y1 : police.unitsPerEm * 0.7
  const forme = new Uint8Array(CAR.length * G2), mesure = new Float32Array(CAR.length * 3)
  let n = 0
  ;[...CAR].forEach((c, i) => {
    const g = police.charToGlyph(c)
    if (!g || !g.index) return
    const bo = g.getBoundingBox()
    if (!(bo.x2 > bo.x1) || !(bo.y2 > bo.y1)) return
    const k = 200 / (bo.y2 - bo.y1)
    gris(polygones(g.getPath(0, 0, police.unitsPerEm * k).commands), bo.x1 * k, -bo.y2 * k, (bo.x2 - bo.x1) * k, 200, forme.subarray(i * G2, (i + 1) * G2))
    mesure.set([(bo.x2 - bo.x1) / cap, bo.y1 / cap, bo.y2 / cap], i * 3)
    n++
  })
  if (n < 26) continue
  let f = familles.findIndex(x => x[0] === a.f.id)
  if (f < 0) f = familles.push([a.f.id, a.f.nom, a.f.cat]) - 1
  faces.push([f, a.graisse, a.style === 'italic' ? 1 : 0])
  formes.push(forme)
  mesures.push(mesure)
}

/* Les k directions principales d'une matrice symétrique (itération de
   sous-espace, orthonormée à chaque tour). */
function principales(C) {
  let base = Array.from({ length: K }, (_, k) => Float64Array.from({ length: G2 }, (_, q) => Math.sin((k + 1) * (q + 1) * 0.7) + (q % (k + 2) ? 0 : 1)))
  for (let tour = 0; tour < 80; tour++) {
    base = base.map(v => { const w = new Float64Array(G2); for (let i = 0; i < G2; i++) { let s = 0; for (let j = 0, o = i * G2; j < G2; j++) s += C[o + j] * v[j]; w[i] = s } return w })
    for (let a = 0; a < K; a++) {
      for (let b = 0; b < a; b++) { let s = 0; for (let q = 0; q < G2; q++) s += base[a][q] * base[b][q]; for (let q = 0; q < G2; q++) base[a][q] -= s * base[b][q] }
      const n = Math.sqrt(base[a].reduce((s, v) => s + v * v, 0)) || 1
      for (let q = 0; q < G2; q++) base[a][q] /= n
    }
  }
  return base
}

rmSync(SORTIE, { recursive: true, force: true })
mkdirSync(SORTIE, { recursive: true })
const F = faces.length, octet = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)))
let poids = 0
;[...CAR].forEach((c, i) => {
  const la = mesures.map(m => m[i * 3] > 0), n = la.filter(Boolean).length
  const moyenne = new Float64Array(G2), C = new Float64Array(G2 * G2), v = new Float64Array(G2)
  for (let f = 0; f < F; f++) if (la[f]) for (let q = 0; q < G2; q++) moyenne[q] += formes[f][i * G2 + q] / n
  const M = Uint8Array.from(moyenne, x => Math.round(x))
  for (let f = 0; f < F; f++) {
    if (!la[f]) continue
    for (let q = 0; q < G2; q++) v[q] = (formes[f][i * G2 + q] - M[q]) / 255
    for (let a = 0; a < G2; a++) { const x = v[a]; if (x) for (let b = a, o = a * G2; b < G2; b++) C[o + b] += x * v[b] }
  }
  for (let a = 0; a < G2; a++) for (let b = 0; b < a; b++) C[a * G2 + b] = C[b * G2 + a]
  const base = principales(C).map((r, k) => r.map(x => x * RACINES[k]))
  const echelles = new Float32Array(base.map(r => Math.max(...r.map(Math.abs)) / 127)), B = new Int8Array(K * G2)
  base.forEach((r, k) => r.forEach((x, q) => { B[k * G2 + q] = Math.round(x / echelles[k]) }))
  const coords = new Int8Array(K * F), larg = new Uint8Array(F), bas = new Int8Array(F), haut = new Uint8Array(F)
  for (let f = 0; f < F; f++) {
    if (!la[f]) continue
    for (let k = 0; k < K; k++) {
      let s = 0
      for (let q = 0; q < G2; q++) s += (formes[f][i * G2 + q] - M[q]) * B[k * G2 + q]
      coords[k * F + f] = octet(s / 255 * echelles[k] / PAS, -127, 127)
    }
    larg[f] = octet(100 * mesures[f][i * 3], 1, 255); bas[f] = octet(100 * mesures[f][i * 3 + 1], -128, 127); haut[f] = octet(100 * mesures[f][i * 3 + 2], 0, 255)
  }
  const o = gzipSync(Buffer.concat([M, new Uint8Array(echelles.buffer), B, coords, larg, bas, haut].map(x => Buffer.from(x.buffer, x.byteOffset, x.byteLength))), { level: 9 })
  writeFileSync(join(SORTIE, c.codePointAt(0) + '.bin'), o)
  poids += o.length
})
writeFileSync(join(SORTIE, 'index.json'), JSON.stringify({ g: G, k: K, pas: PAS, car: CAR, familles, faces }))
console.log(F + ' faces, ' + familles.length + ' familles, ' + (poids / 1e6).toFixed(1) + ' Mo')
