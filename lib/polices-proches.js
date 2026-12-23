/* ===================================================== LES POLICES LES PLUS PROCHES
   22 décembre 2026 : « les polices doivent être automatiquement remplacées par
   l'équivalente la plus proche, on doit avoir le choix entre 2, ça doit être
   ultra rapide et efficace ». `choisirPolices` (lib/polices.js) télécharge et
   essaie cent vingt familles par ligne : une à sept secondes. Ici, chaque
   lettre des 7 500 faces de la réserve est déjà résumée en 16 nombres
   (vendor/polices/formes/, outils/formes-polices.mjs) : les lettres du logo se
   comparent à toutes en quelques millisecondes, et seules les deux polices
   retenues se téléchargent.
   Au banc (307 mots de 12 à 44 pixels de haut, floutés, passés en JPEG puis par
   l'IA) : la bonne famille en tête trois fois sur quatre, dans les dix 95 fois
   sur cent ; et quand ce n'est pas elle, ses lettres recouvrent la vraie à
   97 %. */
import { ajuster, noter, reduireGlyphes, cheminPose, polygones, remplir } from './polices.js'

/* La grille d'une lettre, et ce qu'il en reste. */
export const G = 20, K = 16
export const CARACTERES_FORMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789&'
const G2 = G * G

/* LE CATALOGUE, un caractère à la fois : un mot ne lit que ses lettres (90 Ko
   chacune). `lire(nom)` rend les octets d'un fichier de vendor/polices/formes/. */
export function catalogue(lire) {
  let entete = null
  const lettres = new Map()
  const index = () => entete || (entete = lire('index.json').then(o => JSON.parse(new TextDecoder().decode(o))).catch(e => { entete = null; throw e }))
  const lettre = c => {
    if (!lettres.has(c)) {
      lettres.set(c, Promise.all([index(), lire(c.codePointAt(0) + '.bin')]).then(async ([{ faces, pas }, gz]) => {
        const b = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        const F = faces.length, o = G2 + 4 * K + K * G2, p = o + K * F
        return { pas, moyenne: new Uint8Array(b, 0, G2), echelles: new Float32Array(b.slice(G2, G2 + 4 * K)), base: new Int8Array(b, G2 + 4 * K, K * G2), coords: new Int8Array(b, o, K * F), larg: new Uint8Array(b, p, F), bas: new Int8Array(b, p + F, F), haut: new Uint8Array(b, p + 2 * F, F) }
      }).catch(e => { lettres.delete(c); throw e }))
    }
    return lettres.get(c)
  }
  return { index, lettre }
}

/* LA LETTRE DU LOGO sur la même grille : la part d'encre de chaque case, au ras
   de son cadre. `g` : une lettre de `glyphesDe` (lib/polices.js). */
export function grille(g) {
  const l = g.x1 - g.x0 + 1, h = g.y1 - g.y0 + 1, ox = g.x0 - g.mx0, oy = g.y0 - g.my0
  const lignes = new Float32Array(G * l), m = new Float32Array(G2)
  /* Les rangées d'abord, les colonnes ensuite : chaque pixel se partage entre
     les cases qu'il couvre. */
  for (let y = 0; y < h; y++) {
    const a = y * G / h, b = (y + 1) * G / h, o = (y + oy) * g.ml + ox
    for (let j = Math.floor(a); j < b && j < G; j++) {
      const p = Math.min(b, j + 1) - Math.max(a, j)
      for (let x = 0; x < l; x++) if (g.masque[o + x]) lignes[j * l + x] += p
    }
  }
  for (let x = 0; x < l; x++) {
    const a = x * G / l, b = (x + 1) * G / l
    for (let i = Math.floor(a); i < b && i < G; i++) {
      const p = Math.min(b, i + 1) - Math.max(a, i)
      for (let j = 0; j < G; j++) m[j * G + i] += p * lignes[j * l + x]
    }
  }
  return m
}

/* L'ÉCART DE CHAQUE FACE À UNE LIGNE (plus petit, plus proche) : le dessin de
   ses lettres (une lettre abîmée ne pèse pas plus de trois fois la médiane), la
   place de leurs hauts et de leurs bas, et leurs largeurs — à un étirement
   commun près, que les logos aiment et qui coûte peu : `etire`, le facteur à
   appliquer à la police. null sous trois lettres, ou deux caractères. */
export async function ecarts(glyphes, cat) {
  const vues = glyphes.filter(g => !g.ponctuation && !g.colle && CARACTERES_FORMES.includes(g.c))
  const cars = [...new Set(vues.map(g => g.c))]
  if (vues.length < 3 || cars.length < 2) return null
  const { faces } = await cat.index(), F = faces.length
  const fiches = new Map(await Promise.all(cars.map(async c => [c, await cat.lettre(c)])))
  /* Le même caractère plusieurs fois : son dessin moyen, moins bruité. */
  const n = cars.length, D = new Float32Array(n * F), nb = new Float32Array(n)
  cars.forEach((c, i) => {
    const f = fiches.get(c), siennes = vues.filter(g => g.c === c), m = new Float32Array(G2)
    nb[i] = siennes.length
    for (const g of siennes) { const x = grille(g); for (let q = 0; q < G2; q++) m[q] += x[q] / siennes.length }
    for (let k = 0; k < K; k++) {
      let s = 0
      for (let q = 0, o = k * G2; q < G2; q++) s += (m[q] - f.moyenne[q] / 255) * f.base[o + q]
      s *= f.echelles[k] / f.pas
      for (let a = 0, o = k * F, d = i * F; a < F; a++) { const e = f.coords[o + a] - s; D[d + a] += e * e }
    }
    const ech = f.pas * f.pas / G2
    for (let a = 0, d = i * F; a < F; a++) D[d + a] = f.larg[a] ? D[d + a] * ech : 1
  })
  const E = new Float32Array(F), etire = new Float32Array(F), col = new Float64Array(n), lw = new Float64Array(vues.length)
  const iDe = vues.map(g => cars.indexOf(g.c)), fDe = vues.map(g => fiches.get(g.c)), N = 2 * vues.length
  const hauts = vues.map(g => -g.y0), bas = vues.map(g => -g.y1 - 1), larg = vues.map(g => g.x1 - g.x0 + 1)
  const my = (hauts.reduce((a, b) => a + b) + bas.reduce((a, b) => a + b)) / N
  for (let a = 0; a < F; a++) {
    let mb = 0, sb = 0, sy = 0, manque = 0
    for (const f of fDe) { mb += (f.bas[a] + f.haut[a]) / N; if (!f.larg[a]) manque++ }
    /* Une face sans la moitié des lettres n'est pas la bonne. */
    if (manque * 2 > vues.length) { E[a] = 9; etire[a] = 1; continue }
    for (let i = 0; i < vues.length; i++) {
      const u = fDe[i].bas[a] - mb, v = fDe[i].haut[a] - mb
      sb += u * u + v * v; sy += u * (bas[i] - my) + v * (hauts[i] - my)
    }
    const s = Math.max(1e-6, sy / (sb || 1e-9))
    let rh = 0
    for (let i = 0; i < vues.length; i++) {
      const u = Math.min(30, Math.abs((bas[i] - my) / s - fDe[i].bas[a] + mb)), v = Math.min(30, Math.abs((hauts[i] - my) / s - fDe[i].haut[a] + mb))
      rh += (u * u + v * v) / N
      lw[i] = Math.log(larg[i] / (s * Math.max(1, fDe[i].larg[a])))
    }
    const tri = Float64Array.from(lw).sort(), em = tri[tri.length >> 1]
    let v = 0
    for (const x of lw) v += Math.min(0.3, Math.abs(x - em)) ** 2 / vues.length
    for (let i = 0; i < n; i++) col[i] = D[i * F + a]
    const borne = 3 * Float64Array.from(col).sort()[n >> 1] + 1e-6
    let d = 0, t = 0
    for (let i = 0; i < n; i++) { d += nb[i] * Math.min(borne, col[i]) ** 0.7; t += nb[i] }
    E[a] = (d / t) ** (1 / 0.7) + 0.3 * rh / 1e4 + 0.3 * v + 0.1 * em * em
    etire[a] = Math.exp(em)
  }
  return { E, etire, iDe, vues }
}

/* L'ÉTIREMENT d'une police sur une ligne, lu sur ses vrais contours : la largeur
   de chaque lettre contre la sienne, la médiane. Sous `ETIRE_MIN`, la police
   garde ses proportions. */
export const ETIRE_MIN = 0.03
export function etirement(glyphes, police) {
  const a = ajuster(glyphes, police)
  if (!a) return 1
  const r = []
  glyphes.forEach((g, i) => {
    if (!a.poses[i] || g.colle) return
    const b = a.poses[i].gl.getBoundingBox(), l = a.echelle * (b.x2 - b.x1)
    if (l > 0) r.push(Math.log((g.x1 - g.x0 + 1) / l))
  })
  const m = r.length ? r.sort((x, y) => x - y)[r.length >> 1] : 0
  return Math.abs(m) < ETIRE_MIN ? 1 : Math.exp(m)
}

/* DEUX POLICES POUR CHAQUE LIGNE D'UN LOGO, la plus proche d'abord. Les lignes
   qui vont presque aussi bien dans la même famille la partagent (`COMMUNE` : un
   titre et son sous-titre dans deux cousines, ça se voit). Les `essais`
   premières familles, toutes d'un dessin différent (`JUMELLE`), se départagent
   sur leurs vrais contours.
   `lignes` : les lettres de chaque ligne (`glyphesDe`), ou null. Rend, pour
   chacune, [{ fichier, police, note, pire, etire }] ou []. */
export const COMMUNE = 0.35, JUMELLE = 0.0015
export async function policesProches(lignes, cat, charger, { essais = 8, hauteur = 48 } = {}) {
  const { faces, familles } = await cat.index(), F = faces.length
  const lues = await Promise.all(lignes.map(l => l && ecarts(l, cat)))
  /* Par famille (l'italique à part) : sa face la plus proche, et de combien
     elle est moins bonne que la meilleure de toutes. */
  const NF = 2 * familles.length
  const parFamille = lues.map(r => {
    if (!r) return null
    const m = new Float32Array(NF).fill(Infinity), q = new Int32Array(NF)
    for (let a = 0; a < F; a++) { const k = 2 * faces[a][0] + faces[a][2]; if (r.E[a] < m[k]) { m[k] = r.E[a]; q[k] = a } }
    const mieux = m.reduce((a, b) => Math.min(a, b), Infinity)
    return { q, perte: m.map(e => (e - mieux) / (mieux + 0.004)) }
  })
  let groupes = lues.map((r, i) => r && { lignes: [i], perte: parFamille[i].perte }).filter(Boolean)
  for (;;) {
    let mieux = null
    groupes.forEach((a, i) => groupes.forEach((b, j) => {
      if (j <= i) return
      let c = Infinity
      for (let k = 0; k < NF; k++) c = Math.min(c, Math.max(a.perte[k], b.perte[k]))
      if (c < COMMUNE && (!mieux || c < mieux.c)) mieux = { a, b, c }
    }))
    if (!mieux) break
    const { a, b } = mieux
    groupes = groupes.filter(g => g !== a && g !== b).concat({ lignes: a.lignes.concat(b.lignes), perte: a.perte.map((v, k) => Math.max(v, b.perte[k])) })
  }
  const sortie = lignes.map(() => [])
  await Promise.all(groupes.map(async (g, groupe) => {
    const fiches = await Promise.all([...new Set(g.lignes.flatMap(i => lues[i].vues.map(v => v.c)))].map(c => cat.lettre(c)))
    const ecart = (a, b) => fiches.reduce((s, f) => { let d = 0; for (let k = 0; k < K; k++) d += (f.coords[k * F + a] - f.coords[k * F + b]) ** 2; return s + d * f.pas * f.pas / G2 }, 0) / fiches.length
    /* Le même dessin sous un autre nom n'est pas un choix : une seule des
       jumelles se télécharge et s'essaie. */
    const face = k => parFamille[g.lignes[0]].q[k], ordre = []
    for (const k of Array.from(g.perte.keys()).filter(k => g.perte[k] < Infinity).sort((a, b) => g.perte[a] - g.perte[b]).slice(0, 5 * essais)) {
      if (ordre.length < essais && !ordre.some(o => ecart(face(o), face(k)) < JUMELLE)) ordre.push(k)
    }
    const petits = g.lignes.map(i => reduireGlyphes(lignes[i], Math.min(1, hauteur / mediane(lignes[i].filter(x => !x.ponctuation).map(x => x.y1 - x.y0 + 1)))))
    const props = (await Promise.all(ordre.map(async k => {
      const poses = await Promise.all(g.lignes.map(async (i, j) => {
        const a = parFamille[i].q[k], [f, graisse, italique] = faces[a]
        const fichier = { id: familles[f][0], nom: familles[f][1], graisse, style: italique ? 'italic' : 'normal' }
        const police = await charger(fichier)
        if (!police) return null
        const etire = etirement(petits[j], police), n = noter(petits[j], police, { etire })
        return { fichier, police, note: n.note, pire: n.pire, etire, face: a, groupe }
      }))
      return poses.every(Boolean) ? { poses, note: poses.reduce((s, p) => s + p.note, 0) / poses.length } : null
    }))).filter(Boolean).sort((a, b) => b.note - a.note)
    if (!props.length) return
    const autre = props.slice(1).find(p => p.poses[0].fichier.id !== props[0].poses[0].fichier.id)
    g.lignes.forEach((i, j) => { sortie[i] = [props[0], autre].filter(Boolean).map(p => p.poses[j]) })
  }))
  return sortie
}
const mediane = v => v.slice().sort((a, b) => a - b)[v.length >> 1]

/* LA POLICE REMPLACE-T-ELLE LE DESSIN SANS LE TRAHIR ? À 64 pixels de haut,
   lettre par lettre, de combien ses bords s'écartent de ceux du logo, en part
   de la hauteur (le grain mis à part). Mesuré sur 22 logos de clients : une
   vraie police s'écarte de 1 à 6 %, sa pire lettre de moins de 13 ; un
   lettrage dessiné à la main (AutoMax, Total, Le Cercle des créatrices)
   dépasse l'un ou l'autre — le remplacer changerait le logo, il garde son
   dessin. */
export const FIDELE = 0.065, FIDELE_PIRE = 0.13
export function proximite(glyphes, police, etire = 1, hauteur = 64) {
  const h = Math.min(hauteur, mediane(glyphes.filter(g => !g.ponctuation).map(g => g.y1 - g.y0 + 1)))
  const petits = reduireGlyphes(glyphes, Math.min(1, h / mediane(glyphes.filter(g => !g.ponctuation).map(g => g.y1 - g.y0 + 1))))
  const n = noter(petits, police, { etire }), ecarts = []
  if (!n.poses) return { ecart: 1, pire: 1, fidele: false }
  petits.forEach((g, i) => {
    const pose = n.poses[i]
    if (!pose || g.ponctuation || g.colle) return
    const m = remplir(polygones(cheminPose(pose, n.echelle, n.base, police)), g.mx0, g.my0, g.ml, g.mh)
    const versPolice = distance(m, g.ml, g.mh), versLogo = distance(g.masque, g.ml, g.mh), v = []
    for (let k = 0; k < m.length; k++) if (m[k] !== g.masque[k]) v.push(m[k] ? versLogo[k] : versPolice[k])
    v.sort((a, b) => b - a)
    ecarts.push((v[Math.min(v.length - 1, Math.round((0.04 * h) ** 2))] || 0) / h)
  })
  if (!ecarts.length) return { ecart: 1, pire: 1, fidele: false }
  const ecart = ecarts.reduce((a, b) => a + b) / ecarts.length, pire = Math.max(...ecarts)
  return { ecart, pire, fidele: ecart <= FIDELE && pire <= FIDELE_PIRE }
}
/* La distance de chaque pixel à l'encre la plus proche (chanfrein). */
function distance(m, l, h) {
  const d = new Float32Array(l * h), R = Math.SQRT2
  for (let i = 0; i < d.length; i++) d[i] = m[i] ? 0 : 1e6
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const i = y * l + x
    let v = d[i]
    if (x) v = Math.min(v, d[i - 1] + 1)
    if (y) { v = Math.min(v, d[i - l] + 1); if (x) v = Math.min(v, d[i - l - 1] + R); if (x < l - 1) v = Math.min(v, d[i - l + 1] + R) }
    d[i] = v
  }
  for (let y = h - 1; y >= 0; y--) for (let x = l - 1; x >= 0; x--) {
    const i = y * l + x
    let v = d[i]
    if (x < l - 1) v = Math.min(v, d[i + 1] + 1)
    if (y < h - 1) { v = Math.min(v, d[i + l] + 1); if (x < l - 1) v = Math.min(v, d[i + l + 1] + R); if (x) v = Math.min(v, d[i + l - 1] + R) }
    d[i] = v
  }
  return d
}
