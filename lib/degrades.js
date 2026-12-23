/* ================================================ LES DÉGRADÉS EN VRAIS TRACÉS
   22 décembre 2026 : « quelque chose de parfaitement transparent, vectorisé
   comme avec un professionnel ». Un logo à dégradés sortait en image : dans
   Illustrator, un carré transparent autour du logo. Un graphiste, lui, dessine
   chaque forme une fois et la remplit d'un dégradé. Ici pareil :
   1. LES ZONES : l'image se découpe là où la couleur casse (une ligne de
      partage des eaux), puis deux zones voisines n'en font qu'une tant qu'un
      seul dégradé les explique toutes les deux ;
   2. LES DÉGRADÉS : chaque zone reçoit un aplat, un dégradé droit ou un dégradé
      rond, avec les arrêts qu'il lui faut, au plus près de l'image ;
   3. LES CONTOURS : le traceur des logos à plat (lib/vecteur-lisse.js), zone
      par zone, la plus grande dessous ; chacune passe un peu sous ses voisines,
      pas de jour entre deux.
   `perte` dit ce que le tracé perd : une photo, une gravure, un cuir ne tiennent
   pas en dégradés, et gardent leurs pixels. Aucun DOM, aucun aléa. */

import { flou, contours, renforcer, boucleEnCourbes, cheminSvg, aire } from './vecteur-lisse.js'

/* Les niveaux d'écart, d'un pixel au suivant, où l'eau monte. */
const PALIERS = [2, 4, 6, 9, 13, 19, 28, 42, 64, 100, 256]
/* Ce qu'un dégradé peut manquer, en niveaux (moyenne quadratique). */
const JUSTE = 3.2, PIRE = 5
/* Deux zones dont les couleurs se rejoignent à leur frontière. */
const CONTINU = 9
/* La largeur d'un halo de netteté, en pixels du fichier. */
const HALO = 2.2

/* ------------------------------------------------------------------ 1. LES ZONES */

/* L'écart de couleur autour de chaque pixel ; le vide ne compte pas. */
function pentes(d, W, H) {
  const g = new Uint8Array(W * H)
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
    const i = p * 4
    if (d[i + 3] < 128) continue
    const a = x > 0 && d[i - 1] > 127 ? i - 4 : i, b = x < W - 1 && d[i + 7] > 127 ? i + 4 : i
    const h = y > 0 && d[i - 4 * W + 3] > 127 ? i - 4 * W : i, k = y < H - 1 && d[i + 4 * W + 3] > 127 ? i + 4 * W : i
    let m = 0
    for (let c = 0; c < 3; c++) { const u = Math.abs(d[a + c] - d[b + c]), v = Math.abs(d[h + c] - d[k + c]), s = u > v ? u + v * 0.4 : v + u * 0.4; if (s > m) m = s }
    g[p] = m > 255 ? 255 : m
  }
  /* LES FILETS : un trait d'un ou deux pixels (une mèche, un reflet) n'a pas de
     plage calme, il n'est fait que de bords. Sa crête, plus claire ou plus foncée
     que ses deux côtés, en tient lieu : l'eau y trouve un creux. */
  const crete = 18
  for (let y = 2; y < H - 2; y++) for (let x = 2, p = y * W + 2; x < W - 2; x++, p++) {
    if (g[p] < 6) continue
    const i = p * 4
    for (const o of [4, 4 * W, 4 * W + 4, 4 * W - 4]) {
      if (d[i - 2 * o + 3] < 128 || d[i + 2 * o + 3] < 128) continue
      let oui = false
      for (let c = i; c < i + 3 && !oui; c++) {
        const v = d[c], a = v - d[c - 2 * o], b = v - d[c + 2 * o]
        oui = (a > crete && b > crete && v >= d[c - o] - 2 && v >= d[c + o] - 2) || (a < -crete && b < -crete && v <= d[c - o] + 2 && v <= d[c + o] + 2)
      }
      if (oui) { g[p] = 4; break }
    }
  }
  return g
}

/* LA LIGNE DE PARTAGE DES EAUX : l'eau monte palier par palier ; chaque creux
   (une plage calme) garde son nom, et s'étend jusqu'à rencontrer un voisin —
   sur la crête, là où la couleur casse. Rend une étiquette par pixel (0 : le
   vide) et leur nombre. */
function bassins(d, g, W, H, aireMin) {
  const n = W * H, nom = new Int32Array(n), file = new Int32Array(n), vu = new Int32Array(n)
  const parPalier = PALIERS.map(() => 0), palier = new Uint8Array(256)
  for (let v = 0, k = 0; v < 256; v++) { while (v >= PALIERS[k]) k++; palier[v] = k }
  let dedans = 0
  for (let p = 0; p < n; p++) if (d[p * 4 + 3] > 127) { parPalier[palier[g[p]]]++; dedans++ }
  const debut = [0]
  for (const c of parPalier) debut.push(debut[debut.length - 1] + c)
  const ordre = new Int32Array(dedans), ou = debut.slice()
  for (let p = 0; p < n; p++) if (d[p * 4 + 3] > 127) ordre[ou[palier[g[p]]]++] = p
  let nb = 0, reste = []
  const voisins = (p, f) => { const x = p % W; if (x) f(p - 1); if (x < W - 1) f(p + 1); if (p >= W) f(p - W); if (p < n - W) f(p + W) }
  for (let k = 0; k < PALIERS.length; k++) {
    const ici = reste.concat(Array.from(ordre.subarray(debut[k], debut[k + 1]))), haut = PALIERS[k]
    /* L'eau ne passe pas d'une crête claire au creux foncé d'à côté. */
    const pres = (p, q) => { if (k === PALIERS.length - 1) return true; const i = p * 4, j = q * 4, m = haut + 8; return Math.abs(d[i] - d[j]) < m && Math.abs(d[i + 1] - d[j + 1]) < m && Math.abs(d[i + 2] - d[j + 2]) < m }
    const libre = (q, p) => !nom[q] && d[q * 4 + 3] > 127 && g[q] < haut && pres(p, q)
    /* Les creux déjà nommés d'abord, au plus proche. */
    let a = 0, b = 0
    for (const p of ici) { let v = 0; voisins(p, q => { if (!v && nom[q] > 0 && pres(p, q)) v = nom[q] }); if (v) { nom[p] = -v; file[b++] = p } }
    for (let i = 0; i < b; i++) nom[file[i]] = -nom[file[i]]
    while (a < b) { const p = file[a++]; voisins(p, q => { if (libre(q, p)) { nom[q] = nom[p]; file[b++] = q } }) }
    /* Puis les nouveaux. */
    reste = []
    for (const p of ici) {
      if (nom[p] || vu[p] === k + 1) continue
      a = 0; b = 0
      file[b++] = p; vu[p] = k + 1
      while (a < b) { const o = file[a++]; voisins(o, q => { if (vu[q] !== k + 1 && libre(q, o)) { vu[q] = k + 1; file[b++] = q } }) }
      if (b < aireMin && k < PALIERS.length - 1) { for (let i = 0; i < b; i++) reste.push(file[i]); continue }
      nb++
      for (let i = 0; i < b; i++) nom[file[i]] = nb
    }
  }
  return { nom, nb }
}

/* LES SOMMES D'UNE ZONE : ce qu'il faut pour ajuster un dégradé droit simple
   (une couleur qui change au même pas) et connaître son écart, sans relire les
   pixels. Un pixel de bord, mêlé, pèse peu. */
const M = 18
const poids = g => 1 / (1 + (g / 9) * (g / 9))
function sommes(d, g, nom, nb, W) {
  const s = new Float64Array((nb + 1) * M), aires = new Int32Array(nb + 1)
  for (let p = 0; p < nom.length; p++) {
    const z = nom[p]
    if (!z) continue
    aires[z]++
    const w = poids(g[p]), x = (p % W) / 100, y = ((p / W) | 0) / 100, o = z * M, i = p * 4
    s[o] += w; s[o + 1] += w * x; s[o + 2] += w * y; s[o + 3] += w * x * x; s[o + 4] += w * x * y; s[o + 5] += w * y * y
    for (let c = 0; c < 3; c++) { const v = d[i + c], q = o + 6 + c * 4; s[q] += w * v; s[q + 1] += w * x * v; s[q + 2] += w * y * v; s[q + 3] += w * v * v }
  }
  return { s, aires }
}
/* Le meilleur dégradé simple de ces sommes : [n, x, y, puis par canal : la
   moyenne et la pente en x et en y] ; son écart (somme des carrés) en `e`. */
function droit(s, o, r = null) {
  const n = s[o] || 1e-9, mx = s[o + 1] / n, my = s[o + 2] / n
  /* Une zone minuscule n'invente pas de pente. */
  const cal = n * 0.0004
  const xx = s[o + 3] - n * mx * mx + cal, xy = s[o + 4] - n * mx * my, yy = s[o + 5] - n * my * my + cal, det = xx * yy - xy * xy || 1e-12
  let e = 0
  if (r) { r[0] = n; r[1] = mx; r[2] = my }
  for (let c = 0; c < 3; c++) {
    const q = o + 6 + c * 4, m = s[q] / n, xc = s[q + 1] - mx * s[q], yc = s[q + 2] - my * s[q], cc = s[q + 3] - m * s[q]
    const a = (yy * xc - xy * yc) / det, b = (xx * yc - xy * xc) / det
    e += Math.max(0, cc - a * xc - b * yc)
    if (r) { r[3 + c * 3] = m; r[4 + c * 3] = a; r[5 + c * 3] = b }
  }
  return e
}

/* Un tas : la fusion la moins chère d'abord. */
class Tas {
  constructor() { this.t = [] }
  mettre(v) { const t = this.t; let i = t.push(v) - 1; while (i) { const j = (i - 1) >> 1; if (t[j][0] <= t[i][0]) break; [t[i], t[j]] = [t[j], t[i]]; i = j } }
  prendre() { const t = this.t, r = t[0], f = t.pop(); if (t.length) { t[0] = f; let i = 0; for (;;) { let j = 2 * i + 1; if (j >= t.length) break; if (j + 1 < t.length && t[j + 1][0] < t[j][0]) j++; if (t[i][0] <= t[j][0]) break; [t[i], t[j]] = [t[j], t[i]]; i = j } } return r }
  get vide() { return !this.t.length }
}

/* LES VOISINAGES : pour chaque zone, ses voisines et la longueur commune (la
   zone 0 est le vide). */
function voisinages(nom, nb, W, H) {
  const v = Array.from({ length: nb + 1 }, () => new Map())
  const lier = (a, b) => { if (a !== b) { v[a].set(b, (v[a].get(b) || 0) + 1); v[b].set(a, (v[b].get(a) || 0) + 1) } }
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) { if (x < W - 1) lier(nom[p], nom[p + 1]); if (y < H - 1) lier(nom[p], nom[p + W]) }
  return v
}

/* ------------------------------------------------------------- 2. LES DÉGRADÉS */

/* LE PROFIL D'UN DÉGRADÉ : la couleur moyenne à chaque pas de `t` (la place le
   long de l'axe, ou la distance au centre), et ce qu'il manque. `e` : des
   échantillons [x, y, r, g, b, poids]. */
const CASES = 48
const tampon = new Float64Array(CASES * 4)
function manque(e, n, t, t0, t1) {
  const k = CASES / (t1 - t0 || 1), b = tampon
  b.fill(0)
  let total = 0, carres = 0
  for (let i = 0; i < n; i++) {
    const o = i * 6, w = e[o + 5], c = Math.min(CASES - 1, Math.max(0, ((t[i] - t0) * k) | 0)) * 4
    b[c] += w; b[c + 1] += w * e[o + 2]; b[c + 2] += w * e[o + 3]; b[c + 3] += w * e[o + 4]
    carres += w * (e[o + 2] * e[o + 2] + e[o + 3] * e[o + 3] + e[o + 4] * e[o + 4])
    total += w
  }
  for (let c = 0; c < b.length; c += 4) if (b[c]) carres -= (b[c + 1] * b[c + 1] + b[c + 2] * b[c + 2] + b[c + 3] * b[c + 3]) / b[c]
  return Math.sqrt(Math.max(0, carres) / (3 * total || 1))
}
const places = new Float64Array(1 << 16)
function bornes(t, n) { let a = Infinity, b = -Infinity; for (let i = 0; i < n; i++) { if (t[i] < a) a = t[i]; if (t[i] > b) b = t[i] } return [a, b] }

/* Le dégradé droit : son angle, d'abord celui des pentes (`angle`), puis
   resserré par essais. */
function chercherDroit(e, n, angle) {
  const juger = a => { const c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < n; i++) places[i] = e[i * 6] * c + e[i * 6 + 1] * s; const [t0, t1] = bornes(places, n); return manque(e, n, places, t0, t1) }
  let a = angle, m = juger(a)
  for (let k = 1; k < 6; k++) { const v = juger(angle + k * Math.PI / 6); if (v < m) { m = v; a = angle + k * Math.PI / 6 } }
  for (let pas = Math.PI / 12; pas > 0.008; pas /= 2) for (const s of [-pas, pas]) { const v = juger(a + s); if (v < m) { m = v; a += s; break } }
  return { sorte: 'droit', angle: a, manque: m }
}
/* Le dégradé rond : son centre, là où se croisent les pentes (`centre`), puis
   resserré par essais. */
function chercherRond(e, n, centre, taille) {
  if (!centre) return null
  const juger = (x, y) => { for (let i = 0; i < n; i++) places[i] = Math.hypot(e[i * 6] - x, e[i * 6 + 1] - y); const [t0, t1] = bornes(places, n); return manque(e, n, places, t0, t1) }
  let [x, y] = centre, m = juger(x, y)
  for (let pas = taille / 4; pas > taille / 100; pas /= 2) {
    for (let bouge = true, tours = 0; bouge && tours < 6; tours++) {
      bouge = false
      for (const [u, v] of [[pas, 0], [-pas, 0], [0, pas], [0, -pas]]) { const q = juger(x + u, y + v); if (q < m - 1e-6) { m = q; x += u; y += v; bouge = true } }
    }
  }
  return { sorte: 'rond', x, y, manque: m }
}

/* LE DÉGRADÉ D'UN ENSEMBLE DE ZONES : ses échantillons, sa pente dominante, le
   croisement de ses pentes. */
function chercher(parts, taille) {
  let n = 0
  for (const z of parts) n += z.n
  const e = parts.length === 1 ? parts[0].e : new Float64Array(n * 6)
  if (parts.length > 1) { let o = 0; for (const z of parts) { e.set(z.e.subarray(0, z.n * 6), o); o += z.n * 6 } }
  let xx = 0, xy = 0, yy = 0, a = 0, b = 0, c = 0, u = 0, v = 0
  for (const { pentes: q } of parts) for (const [w, x, y, gx, gy] of q) {
    xx += w * gx * gx; xy += w * gx * gy; yy += w * gy * gy
    const l = Math.hypot(gx, gy)
    if (l < 1e-3) continue
    /* La droite qui passe là dans le sens de la pente : le centre est dessus. */
    const nx = -gy / l, ny = gx / l, k = w * l, t = nx * x + ny * y
    a += k * nx * nx; b += k * nx * ny; c += k * ny * ny; u += k * nx * t; v += k * ny * t
  }
  const d = chercherDroit(e, n, 0.5 * Math.atan2(2 * xy, xx - yy))
  if (d.manque < JUSTE * 0.6) return Object.assign(d, { e, n })
  const det = a * c - b * b
  const r = det > 1e-3 * (a + c) * (a + c) ? chercherRond(e, n, [(c * u - b * v) / det, (a * v - b * u) / det], taille) : null
  return Object.assign(r && r.manque < d.manque * 0.8 ? r : d, { e, n })
}

/* LES ARRÊTS : le profil moyen, puis le moins de points possible sans s'en
   écarter de plus d'un niveau et demi. */
function arrets(m) {
  const { e, n } = m, t = new Float64Array(n)
  if (m.sorte === 'droit') { const c = Math.cos(m.angle), s = Math.sin(m.angle); for (let i = 0; i < n; i++) t[i] = e[i * 6] * c + e[i * 6 + 1] * s } else for (let i = 0; i < n; i++) t[i] = Math.hypot(e[i * 6] - m.x, e[i * 6 + 1] - m.y)
  const [t0, t1] = bornes(t, n), k = Math.max(6, Math.min(CASES, Math.round((t1 - t0) / 3))), b = Array.from({ length: k }, () => [0, 0, 0, 0, 0])
  for (let i = 0; i < n; i++) { const o = i * 6, q = b[Math.min(k - 1, ((t[i] - t0) / (t1 - t0 || 1) * k) | 0)], w = e[o + 5]; q[0] += w; q[1] += w * t[i]; for (let c = 0; c < 3; c++) q[2 + c] += w * e[o + 2 + c] }
  let p = b.filter(q => q[0] > 0).map(q => q.slice(1).map(v => v / q[0]))
  /* Un profil lisse : le grain d'une case ne fait pas un arrêt. */
  for (let tour = 0; tour < 2; tour++) p = p.map((q, i) => i && i < p.length - 1 ? [q[0], ...[1, 2, 3].map(c => (p[i - 1][c] + 2 * q[c] + p[i + 1][c]) / 4)] : q)
  const garde = new Uint8Array(p.length), couper = (i, j) => {
    let pire = 1.5, q = -1
    for (let x = i + 1; x < j; x++) { const u = (p[x][0] - p[i][0]) / (p[j][0] - p[i][0] || 1); for (let c = 1; c < 4; c++) { const v = Math.abs(p[x][c] - p[i][c] - u * (p[j][c] - p[i][c])); if (v > pire) { pire = v; q = x } } }
    if (q > 0) { garde[q] = 1; couper(i, q); couper(q, j) }
  }
  garde[0] = garde[p.length - 1] = 1
  couper(0, p.length - 1)
  p = p.filter((_, i) => garde[i])
  /* Le premier et le dernier arrêt vont jusqu'au bout de la forme. */
  const large = Math.max(...[1, 2, 3].map(c => Math.max(...p.map(q => q[c])) - Math.min(...p.map(q => q[c]))))
  if (p.length < 2 || large < (n < 60 ? 14 : 3.5)) { const w = b.reduce((a, q) => a + q[0], 0); return { sorte: 'plat', couleur: [2, 3, 4].map(c => b.reduce((a, q) => a + q[c], 0) / (w || 1)) } }
  return m.sorte === 'droit' ? { sorte: 'droit', angle: m.angle, points: p } : { sorte: 'rond', x: m.x, y: m.y, points: p }
}
/* LE DÉGRADÉ D'UN TEXTE dont on change la police : un titre doré le reste. `e` :
   ses pixels, [x, y, r, g, b, poids] à la suite ; ce qu'il manque avec. */
export function degradeDe(e, n) {
  const s = new Float64Array(M), r = new Float64Array(12)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < n; i++) {
    const o = i * 6, w = e[o + 5], x = e[o] / 100, y = e[o + 1] / 100
    x0 = Math.min(x0, e[o]); x1 = Math.max(x1, e[o]); y0 = Math.min(y0, e[o + 1]); y1 = Math.max(y1, e[o + 1])
    s[0] += w; s[1] += w * x; s[2] += w * y; s[3] += w * x * x; s[4] += w * x * y; s[5] += w * y * y
    for (let c = 0; c < 3; c++) { const v = e[o + 2 + c], q = 6 + c * 4; s[q] += w * v; s[q + 1] += w * x * v; s[q + 2] += w * y * v; s[q + 3] += w * v * v }
  }
  droit(s, 0, r)
  const m = chercher([{ e, n, pentes: [0, 1, 2].map(c => [r[0], r[1] * 100, r[2] * 100, r[4 + c * 3] / 100, r[5 + c * 3] / 100]) }], Math.max(8, Math.hypot(x1 - x0, y1 - y0)))
  return { modele: arrets(m), manque: m.manque }
}
/* La couleur d'un dégradé en un point. */
export function couleurEn(m, x, y) {
  if (m.sorte === 'plat') return m.couleur
  const t = m.sorte === 'droit' ? x * Math.cos(m.angle) + y * Math.sin(m.angle) : Math.hypot(x - m.x, y - m.y), p = m.points
  if (t <= p[0][0]) return p[0].slice(1)
  for (let i = 1; i < p.length; i++) if (t <= p[i][0]) { const u = (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1); return [1, 2, 3].map(c => p[i - 1][c] + u * (p[i][c] - p[i - 1][c])) }
  return p[p.length - 1].slice(1)
}

/* ------------------------------------------------- L'IMAGE EN ZONES DE DÉGRADÉS */

/* `pixel` : un pixel du fichier du client, en pixels d'ici ; `fonds` : les
   couleurs retirées. Rend { zone : le rang de la zone de chaque pixel (-1 : le
   vide), zones : [{ aire, modele, x0, y0, x1, y1 }], delie : les pixels d'un délié
   remis à sa couleur }. */
export function enZones(d, W, H, pixel = 1, fonds = []) {
  const g = pentes(d, W, H), b = bassins(d, g, W, H, 8), nom = b.nom
  const { s, aires } = sommes(d, g, nom, b.nb, W), v = voisinages(nom, b.nb, W, H)
  const chef = Int32Array.from({ length: b.nb + 1 }, (_, i) => i), tete = z => { while (chef[z] !== z) z = chef[z] = chef[chef[z]]; return z }
  const erreur = new Float64Array(b.nb + 1), age = new Int32Array(b.nb + 1), essai = new Float64Array(M), tas = new Tas()
  for (let z = 1; z <= b.nb; z++) erreur[z] = droit(s, z * M)
  const prix = (p, q) => { for (let i = 0; i < M; i++) essai[i] = s[p * M + i] + s[q * M + i]; return (droit(essai, 0) - erreur[p] - erreur[q]) / (3 * Math.min(s[p * M], s[q * M]) || 1e-9) }
  /* Une zone mince n'est faite que de bords : on lui passe plus d'écart. */
  const large = z => 1 + 2.2 * Math.max(0, 0.75 - s[z * M] / (aires[z] || 1)) / 0.75
  const proposer = (p, q) => { const c = prix(p, q) / Math.max(large(p), large(q)) ** 2; if (c < JUSTE * JUSTE) tas.mettre([c, p, q, age[p], age[q]]) }
  const chef0 = chef.slice()   // sans raccourci : qui est entré dans qui
  const fondre = (p, q) => {   // q entre dans p
    chef[q] = chef0[q] = p; age[p]++; age[q]++; aires[p] += aires[q]
    for (let i = 0; i < M; i++) s[p * M + i] += s[q * M + i]
    v[p].delete(q)
    for (const [r, l] of v[q]) { if (r === p) continue; v[r].delete(q); v[r].set(p, (v[r].get(p) || 0) + l); v[p].set(r, (v[p].get(r) || 0) + l) }
    v[q] = null
    erreur[p] = droit(s, p * M)
  }
  /* D'ABORD LES DÉGRADÉS SIMPLES : la fusion la moins chère, tant qu'elle tient. */
  for (let p = 1; p <= b.nb; p++) for (const q of v[p].keys()) if (q > p) proposer(p, q)
  while (!tas.vide) {
    let [, p, q, a, c] = tas.prendre()
    if (age[p] !== a || age[q] !== c) continue
    if (v[p].size < v[q].size) [p, q] = [q, p]
    fondre(p, q)
    for (const r of v[p].keys()) if (r) proposer(p, r)
  }
  /* LES LISERÉS : une bande plus mince qu'un pixel du fichier, entre deux
     couleurs ou proche de l'une d'elles, est un bord mal rendu, pas un trait. Ses
     pixels ne comptent plus dans aucun dégradé. */
  const vivantes = () => { const r = []; for (let z = 1; z <= b.nb; z++) if (chef[z] === z) r.push(z); return r }
  const moyenne = z => [6, 10, 14].map(o => s[z * M + o] / (s[z * M] || 1e-9)), loin = (a, c) => Math.max(Math.abs(a[0] - c[0]), Math.abs(a[1] - c[1]), Math.abs(a[2] - c[2]))
  const mince = Math.max(2.2, 1.1 * pixel), neutre = new Uint8Array(b.nb + 1), fin = new Uint8Array(b.nb + 1)
  /* z entre dans p, sans peser. */
  const absorber = (p, z) => { for (let i = 0; i < M; i++) s[z * M + i] = 0; erreur[z] = 0; neutre[z] = 1; fondre(p, z) }
  for (const z of vivantes().sort((p, q) => aires[p] - aires[q])) {
    let tour = 0
    for (const l of v[z].values()) tour += l
    const epais = 2 * aires[z] / (tour || 1)
    if (epais > Math.max(mince, HALO * pixel)) continue
    const c = moyenne(z), proches = [...v[z].entries()].filter(([q, l]) => q && l > 0.12 * tour).map(([q, l]) => ({ q, l, c: moyenne(q) }))
    if (!proches.length) continue
    proches.sort((p, q) => loin(p.c, c) - loin(q.c, c))
    /* Le halo d'un fichier trop net : sa zone, un peu plus loin encore du fond. */
    const halo = proches.find(p => p.l > 0.25 * tour && fonds.concat(proches.filter(q => q !== p && q.l > 0.25 * tour).map(q => q.c)).some((f, i) => {
      if (i < fonds.length && (v[z].get(0) || 0) < 0.25 * tour) return false
      let n = 0, m = 0
      for (let k = 0; k < 3; k++) { n += (c[k] - p.c[k]) * (p.c[k] - f[k]); m += (p.c[k] - f[k]) ** 2 }
      const t = m > 3600 ? n / m : 0
      return t > 0 && t < 0.4 && loin(c, p.c.map((x, k) => x + t * (x - f[k]))) < 20
    }))
    if (halo) { absorber(halo.q, z); continue }
    if (epais > mince) continue
    const entre = proches.some((p, i) => proches.some((q, j) => { if (j <= i || Math.min(p.l, q.l) < 0.28 * tour) return false; let n = 0, m = 0; for (let k = 0; k < 3; k++) { n += (c[k] - p.c[k]) * (q.c[k] - p.c[k]); m += (q.c[k] - p.c[k]) ** 2 } const t = m ? n / m : 0; return t > 0.05 && t < 0.95 && loin(c, p.c.map((x, k) => x + t * (q.c[k] - x))) < 16 }))
    if (!entre && loin(proches[0].c, c) > 42) continue
    absorber(proches[0].q, z)
  }
  /* LES DÉLIÉS : plus fin qu'un pixel du fichier, un trait blanc sur fond noir y
     est gris. À côté d'un aplat dont il n'est qu'un mélange avec le fond retiré,
     il en prend la couleur. */
  const uni = z => { let e = 0; for (const o of [6, 10, 14]) e += s[z * M + o + 3] - s[z * M + o] ** 2 / (s[z * M] || 1e-9); return Math.sqrt(Math.max(0, e) / (3 * s[z * M] || 1)) < 9 }
  if (fonds.length) for (const z of vivantes().sort((p, q) => aires[p] - aires[q])) {
    let tour = 0
    for (const l of v[z].values()) tour += l
    if (2 * aires[z] / (tour || 1) > 2.4 * pixel || (v[z].get(0) || 0) < 0.5 * tour) continue
    const c = moyenne(z)
    let pris = 0, mieux = 0
    for (const q of v[z].keys()) {
      if (!q || s[q * M] < s[z * M] || !uni(q)) continue
      const m = moyenne(q)
      for (const f of fonds) {
        let n = 0, t = 0
        for (let k = 0; k < 3; k++) { n += (c[k] - f[k]) * (m[k] - f[k]); t += (m[k] - f[k]) ** 2 }
        t = t > 3600 ? n / t : 0
        if (t > 0.3 && t < 1.02 && loin(c, f.map((x, k) => x + t * (m[k] - x))) < 16 && s[q * M] > mieux) { mieux = s[q * M]; pris = q }
      }
    }
    if (!pris) continue
    fin[z] = 1
    absorber(pris, z)
  }
  /* PUIS LES VRAIS DÉGRADÉS (plusieurs arrêts, ou ronds) : deux zones dont les
     couleurs se rejoignent à leur frontière sont la même forme si un seul
     dégradé les explique. */
  const tetes = vivantes(), rangZ = new Map(tetes.map((z, i) => [z, i])), Z = tetes.map(z => ({ z, aire: aires[z], n: 0, e: null, pentes: [], total: 0, x0: W, y0: H, x1: 0, y1: 0 }))
  const de = new Int32Array(b.nb + 1).fill(-1)
  const dansNeutre = new Uint8Array(b.nb + 1)
  /* (Une zone absorbée emporte celles qu'elle avait prises.) */
  const pese = z => { while (chef[z] !== z) { if (neutre[z]) return false; z = chef0[z] } return true }
  for (let z = 1; z <= b.nb; z++) { de[z] = rangZ.get(tete(z)); dansNeutre[z] = pese(z) ? 0 : 1 }
  for (let p = 0; p < nom.length; p++) if (nom[p]) { const o = Z[de[nom[p]]], x = p % W, y = (p / W) | 0; if (!dansNeutre[nom[p]]) o.total++; if (x < o.x0) o.x0 = x; if (x > o.x1) o.x1 = x; if (y < o.y0) o.y0 = y; if (y > o.y1) o.y1 = y }
  const PRIS = 700
  for (const o of Z) { o.pas = Math.max(1, Math.floor(o.total / PRIS)); o.e = new Float64Array(Math.ceil(o.total / o.pas + 1) * 6); o.vus = 0 }
  for (let p = 0; p < nom.length; p++) {
    if (!nom[p] || dansNeutre[nom[p]]) continue
    const o = Z[de[nom[p]]]
    if (o.vus++ % o.pas) continue
    const q = o.n++ * 6, i = p * 4
    o.e[q] = p % W; o.e[q + 1] = (p / W) | 0; o.e[q + 2] = d[i]; o.e[q + 3] = d[i + 1]; o.e[q + 4] = d[i + 2]; o.e[q + 5] = poids(g[p]) * o.pas
  }
  const r = new Float64Array(12)
  for (const o of Z) { droit(s, o.z * M, r); o.simple = Float64Array.from(r); for (let c = 0; c < 3; c++) o.pentes.push([r[0], r[1] * 100, r[2] * 100, r[4 + c * 3] / 100, r[5 + c * 3] / 100]) }
  const chefZ = Z.map((_, i) => i), teteZ = i => { while (chefZ[i] !== i) i = chefZ[i] = chefZ[chefZ[i]]; return i }
  /* Le saut de couleur à la frontière de deux zones. */
  const saut = new Map(), enPlace = (o, x, y, c) => o.simple[3 + c * 3] + o.simple[4 + c * 3] * (x / 100 - o.simple[1]) + o.simple[5 + c * 3] * (y / 100 - o.simple[2])
  const mesurer = (p, q) => { const i = de[nom[p]], j = de[nom[q]]; if (i === j || i < 0 || j < 0) return; const x = p % W, y = (p / W) | 0; let m = 0; for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(enPlace(Z[i], x, y, c) - enPlace(Z[j], x, y, c))); const k = i < j ? i * Z.length + j : j * Z.length + i, t = saut.get(k); if (t) { t[0] += m; t[1]++ } else saut.set(k, [m, 1]) }
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) if (nom[p]) { if (x < W - 1 && nom[p + 1]) mesurer(p, p + 1); if (y < H - 1 && nom[p + W]) mesurer(p, p + W) }
  const liens = [...saut].map(([k, [m, l]]) => ({ i: Math.floor(k / Z.length), j: k % Z.length, m: m / l })).filter(l => l.m < CONTINU).sort((p, q) => p.m - q.m)
  const reunir = (parts, m) => { const [p, ...reste] = parts; for (const q of reste) { chefZ[teteZ(q)] = teteZ(p); const a = Z[teteZ(p)], c = Z[q]; a.aire += c.aire; a.x0 = Math.min(a.x0, c.x0); a.y0 = Math.min(a.y0, c.y0); a.x1 = Math.max(a.x1, c.x1); a.y1 = Math.max(a.y1, c.y1); a.pentes = a.pentes.concat(c.pentes); a.membres = (a.membres || [p]).concat(c.membres || [q]) } const a = Z[teteZ(p)]; a.modele = m; a.e = m.e; a.n = m.n; a.pas = 1; a.mince = Math.min(...parts.map(q => Z[q].mince || 1)) }
  const taille = o => Math.max(8, Math.hypot(o.x1 - o.x0, o.y1 - o.y0))
  /* Une forme entière d'un coup : tout ce qui se touche sans cassure. */
  const groupes = Z.map((_, i) => i), teteG = i => { while (groupes[i] !== i) i = groupes[i] = groupes[groupes[i]]; return i }
  for (const l of liens) groupes[teteG(l.j)] = teteG(l.i)
  const parG = new Map()
  Z.forEach((_, i) => { const t = teteG(i); if (parG.has(t)) parG.get(t).push(i); else parG.set(t, [i]) })
  const minceur = o => { let w = 0; for (let i = 0; i < o.n; i++) w += o.e[i * 6 + 5]; return 1 + 2.2 * Math.max(0, 0.75 - w / (o.n * o.pas || 1)) / 0.75 }
  const juste = (m, parts) => { const l = parts.map(o => o.mince || (o.mince = minceur(o))), k = Math.min(...l); return m.manque <= JUSTE * k && parts.every((o, i) => o.n < 4 || ecartDe(m, o) <= PIRE * l[i]) }
  for (const parts of parG.values()) {
    if (parts.length < 2) continue
    const os = parts.map(i => Z[i]), cadre = { x0: Math.min(...os.map(o => o.x0)), y0: Math.min(...os.map(o => o.y0)), x1: Math.max(...os.map(o => o.x1)), y1: Math.max(...os.map(o => o.y1)) }
    if (parts.length <= 400) { const m = chercher(os, taille(cadre)); if (juste(m, os)) { reunir(parts, m); continue } }
    /* Sinon de proche en proche. */
    for (const l of liens) {
      if (teteG(l.i) !== teteG(parts[0])) continue
      const i = teteZ(l.i), j = teteZ(l.j)
      if (i === j) continue
      const a = Z[i], c = Z[j], m = chercher([a, c], Math.max(taille(a), taille(c)))
      if (juste(m, [a, c])) reunir([i, j], m)
    }
  }
  /* CHAQUE ZONE A SON DÉGRADÉ. */
  const zones = [], numero = new Int32Array(Z.length).fill(-1)
  Z.forEach((o, i) => { if (teteZ(i) !== i) return; numero[i] = zones.length; const m = o.modele || chercher([o], taille(o)); zones.push({ aire: o.aire, modele: arrets(m), x0: o.x0, y0: o.y0, x1: o.x1, y1: o.y1 }) })
  const zone = new Int32Array(nom.length).fill(-1), delie = new Uint8Array(nom.length), finDe = new Uint8Array(b.nb + 1)
  for (let z = 1; z <= b.nb; z++) for (let q = z; ; q = chef0[q]) { if (fin[q]) { finDe[z] = 1; break } if (chef[q] === q) break }
  for (let p = 0; p < nom.length; p++) {
    if (!nom[p]) continue
    zone[p] = numero[teteZ(de[nom[p]])]
    delie[p] = finDe[nom[p]]
  }
  if (fonds.length) balayer(d, W, H, zone, fonds, MIETTE * pixel * pixel)
  return { zone, zones, delie }
}
/* LES MIETTES : ce qui reste du fond retiré (le grain d'un JPEG, un bout d'ombre),
   petit, seul dans le vide et presque de sa couleur. */
const MIETTE = 60, MIETTE_ECART = 60
function balayer(d, W, H, zone, fonds, aireMax) {
  const n = W * H, vu = new Uint8Array(n), file = new Int32Array(n), autour = voisins4(W, n)
  for (let o = 0; o < n; o++) {
    if (zone[o] < 0 || vu[o]) continue
    let a = 0, b = 0
    const s = [0, 0, 0]
    file[b++] = o; vu[o] = 1
    while (a < b) { const p = file[a++], i = p * 4; s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; autour(p, q => { if (zone[q] >= 0 && !vu[q]) { vu[q] = 1; file[b++] = q } }) }
    if (b > aireMax || !fonds.some(f => Math.max(...f.slice(0, 3).map((v, k) => Math.abs(v - s[k] / b))) < MIETTE_ECART)) continue
    for (let i = 0; i < b; i++) zone[file[i]] = -1
  }
}
/* Ce qu'un dégradé manque sur une de ses parts. */
function ecartDe(m, o) {
  const a = m.profil || (m.profil = arrets(m))
  let s = 0, t = 0
  for (let i = 0; i < o.n; i++) { const q = i * 6, c = couleurEn(a, o.e[q], o.e[q + 1]), w = o.e[q + 5]; for (let k = 0; k < 3; k++) s += w * (c[k] - o.e[q + 2 + k]) ** 2; t += w }
  return Math.sqrt(s / (3 * t || 1))
}

/* ------------------------------------------------------------- 3. LES CONTOURS */

const voisins4 = (W, n) => (p, f) => { const x = p % W; if (x) f(p - 1); if (x < W - 1) f(p + 1); if (p >= W) f(p - W); if (p < n - W) f(p + W) }
/* AU BORD DE DEUX ZONES : l'autre (`autre`), et la part de la sienne dans la
   couleur du pixel (`part`) — le bord passe entre les pixels ; la zone d'en
   dessous qu'il touche (`sous`, à un `pas`). */
function bordures(d, W, H, zone, zones, rang) {
  const n = W * H, autre = new Int32Array(n).fill(-2), part = new Float32Array(n).fill(1), sous = new Int32Array(n).fill(-2), pas = new Uint8Array(n), bords = [], autour = voisins4(W, n)
  const hauteurDe = z => z < 0 ? -1 : rang[z]
  for (let p = 0; p < n; p++) {
    const z = zone[p]
    if (z < 0) continue
    let bas = -2, bord = false
    autour(p, q => { const y = zone[q]; if (y === z) return; bord = true; if (y >= 0) autre[p] = y; if (hauteurDe(y) < rang[z] && (bas === -2 || hauteurDe(y) > hauteurDe(bas))) bas = y })
    if (bord) bords.push(p)
    if (bas > -2) { sous[p] = bas; pas[p] = 1 }
  }
  /* Un pas plus loin, le même voisin. */
  for (const p of bords) if (autre[p] >= 0) autour(p, q => { if (zone[q] === zone[p] && autre[q] === -2) autre[q] = -3 - autre[p] })
  for (let p = 0; p < n; p++) {
    if (autre[p] <= -3) autre[p] = -3 - autre[p]
    if (autre[p] < 0) continue
    const x = p % W, y = (p / W) | 0, a = couleurEn(zones[zone[p]].modele, x, y), b = couleurEn(zones[autre[p]].modele, x, y), i = p * 4
    let u = 0, v = 0
    for (let c = 0; c < 3; c++) { u += (d[i + c] - b[c]) * (a[c] - b[c]); v += (a[c] - b[c]) ** 2 }
    if (v > 400) part[p] = Math.max(0, Math.min(1, u / v))
  }
  return { autre, part, sous, pas, bords }
}
/* CE QUE LE TRACÉ PERD : la part du dessin à plus de 12 niveaux de l'image, et à
   plus de 28 — les bords mêlés comptés pour ce qu'ils sont, les déliés remis à
   leur couleur mis à part (`delie`) — ; et ses facettes : les frontières visibles
   que l'image n'a pas (de l'eau, un nuage : rien n'y casse) — ; et son voile :
   ce qui est à moitié transparent (une ombre portée), qu'un tracé rend plein ou
   efface. */
export function perte(d, W, H, z) {
  const rang = rangsDe(z.zones), { autre, part } = bordures(d, W, H, z.zone, z.zones, rang)
  let vus = 0, douze = 0, gros = 0, facettes = 0
  for (let p = 0; p < z.zone.length; p += 2) {
    const k = z.zone[p], i = p * 4
    if (k < 0 || d[i + 3] < 250 || z.delie[p]) continue
    const x = p % W, y = (p / W) | 0, a = couleurEn(z.zones[k].modele, x, y), b = autre[p] >= 0 ? couleurEn(z.zones[autre[p]].modele, x, y) : a, u = part[p]
    let e = 0
    for (let c = 0; c < 3; c++) e = Math.max(e, Math.abs(a[c] * u + b[c] * (1 - u) - d[i + c]))
    vus++
    if (e > 12) douze++
    if (e > 28) gros++
    if (autre[p] < 0 || x < 3 || y < 3 || x > W - 4 || y > H - 4) continue
    let saut = 0, vrai = 0
    for (let c = 0; c < 3; c++) { saut = Math.max(saut, Math.abs(a[c] - b[c])); for (const o of [12, 12 * W]) vrai = Math.max(vrai, Math.abs(d[i + c - o] - d[i + c + o])) }
    if (saut > 7 && vrai < 0.6 * saut) facettes++
  }
  let voile = 0, encre = 0
  const mi = i => d[i] > 24 && d[i] < 232
  for (let y = 3; y < H - 3; y += 2) for (let x = 3; x < W - 3; x += 2) { const i = (y * W + x) * 4 + 3; if (d[i] < 25) continue; encre++; if (mi(i) && mi(i - 12) && mi(i + 12) && mi(i - 12 * W) && mi(i + 12 * W)) voile++ }
  return { douze: douze / (vus || 1), gros: gros / (vus || 1), facettes: facettes / (vus || 1), voile: voile / (encre || 1) }
}
const rangsDe = zones => { const r = new Int32Array(zones.length); zones.map((_, i) => i).sort((a, b) => zones[b].aire - zones[a].aire).forEach((z, k) => { r[z] = k }); return r }

/* Combien une zone passe sous sa voisine, en pixels : pas de jour entre deux. */
const DESSOUS = 4, DOUX = 16

/* LES FORMES : une par zone, de la plus grande à la plus petite, chacune posée
   sur les précédentes. `d` : l'image détourée. Rend { formes : [{ chemin,
   modele }], cadre } en pixels d'ici. */
export function enFormes(d, W, H, { zone, zones }, pixel = 1) {
  const n = W * H, rang = rangsDe(zones), ordre = zones.map((_, i) => i).sort((a, b) => rang[a] - rang[b])
  const { autre, part, sous, pas, bords } = bordures(d, W, H, zone, zones, rang), autour = voisins4(W, n)
  let file = []
  /* CE QUE CHAQUE PIXEL CACHE : la zone d'en dessous. Deux zones dont les
     couleurs se rejoignent sont un même trait : celle du dessous continue
     loin sous l'autre, d'un bord à l'autre du trait — le contour y passe d'une
     pièce, sans cran à la jointure. Ailleurs elle dépasse à peine, et le vide lui
     dispute la place : un jaune cerné de noir ne ressort pas de l'autre côté. */
  const sauts = new Map(), cle = (a, b) => a < b ? a * zones.length + b : b * zones.length + a
  for (const p of bords) if (sous[p] >= 0) { const x = p % W, y = (p / W) | 0, a = couleurEn(zones[zone[p]].modele, x, y), b = couleurEn(zones[sous[p]].modele, x, y), k = cle(zone[p], sous[p]), t = sauts.get(k) || [0, 0]; t[0] += Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); t[1]++; sauts.set(k, t) }
  const doux = p => { const t = sous[p] >= 0 && sauts.get(cle(zone[p], sous[p])); return !!t && t[0] / t[1] < DOUX }
  const couler = (file, loin) => { for (let k = 2; k <= loin; k++) { const suite = []; for (const p of file) autour(p, q => { if (zone[q] === zone[p] && (!pas[q] || (pas[q] === 1 && sous[q] === -1))) { pas[q] = k; sous[q] = sous[p]; suite.push(q) } }); file = suite } }
  couler(bords.filter(doux), 4 * DESSOUS)
  /* Au bout d'une frontière franche, là où les deux zones touchent le vide. */
  couler(bords.filter(p => { if (sous[p] < 0 || doux(p)) return false; const x = p % W; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const q = p + v * W + u; if (x + u >= 0 && x + u < W && q >= 0 && q < n && zone[q] < 0) return true } return false }), DESSOUS + 2)
  file = bords.filter(p => pas[p] === 1)
  for (let k = 2; k <= DESSOUS; k++) { const suite = []; for (const p of file) autour(p, q => { if (zone[q] === zone[p] && !pas[q]) { pas[q] = k; sous[q] = sous[p]; suite.push(q) } }); file = suite }
  /* Le cadre de chaque zone, avec ce qu'elle a sous ses voisines. */
  const cadres = zones.map(o => [o.x0, o.y0, o.x1, o.y1])
  for (let p = 0; p < n; p++) if (sous[p] >= 0) { const c = cadres[sous[p]], x = p % W, y = (p / W) | 0; if (x < c[0]) c[0] = x; if (y < c[1]) c[1] = y; if (x > c[2]) c[2] = x; if (y > c[3]) c[3] = y }
  const sigma = 0.7, rr = Math.ceil(2 * sigma) + 1, marge = Math.ceil(3 * sigma) + rr + 1
  const fine = 0.67, tol = Math.max(fine * 1.2, 0.45 * pixel), cote = Math.max(W, H)
  const geo = { tol, longMin: Math.max(8 * tol, cote * 0.008), droit: 2, pli: Math.max(6, Math.round(3 * pixel)), finDroite: true }
  const formes = [], boite = [Infinity, Infinity, -Infinity, -Infinity]
  for (const z of ordre) {
    const o = zones[z], r = rang[z], k = cadres[z], x0 = Math.max(0, k[0] - marge), y0 = Math.max(0, k[1] - marge), cw = Math.min(W - 1, k[2] + marge) - x0 + 1, ch = Math.min(H - 1, k[3] + marge) - y0 + 1
    const carte = new Float32Array(cw * ch)
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const p = (y + y0) * W + x + x0, q = zone[p], a = d[p * 4 + 3] / 255
      if (q === z) carte[y * cw + x] = autre[p] >= 0 && rang[autre[p]] < r ? a * part[p] : a
      else if (q < 0) carte[y * cw + x] = a > 0 && touche(zone, p, z, W, n) ? a : 0
      else if (rang[q] > r) carte[y * cw + x] = sous[p] === z ? a : 0
      else if (autre[p] === z) carte[y * cw + x] = a * (1 - part[p])
    }
    const B = flou(carte, cw, ch, sigma), plein = renforcer(B, cw, ch, rr, 0.05, carte), nB = B.map(v => 1 - v), vide = renforcer(nB, cw, ch, rr, 0.05, carte.map(v => 1 - v)), lisse = new Float32Array(B.length)
    for (let i = 0; i < B.length; i++) lisse[i] = Math.max(0, Math.min(1, plein[i] - vide[i] + 1 - B[i]))
    let chemin = ''
    for (const b of contours(lisse, cw, ch, 0.5)) {
      if (Math.abs(aire(b)) < Math.max(3, 0.5 * pixel * pixel)) continue
      let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity
      for (const p of b) { p[0] += x0; p[1] += y0; if (p[0] < u0) u0 = p[0]; if (p[0] > u1) u1 = p[0]; if (p[1] < v0) v0 = p[1]; if (p[1] > v1) v1 = p[1] }
      boite[0] = Math.min(boite[0], u0); boite[1] = Math.min(boite[1], v0); boite[2] = Math.max(boite[2], u1); boite[3] = Math.max(boite[3], v1)
      chemin += cheminSvg(boucleEnCourbes(b, Math.max(fine, Math.min(0.3 * pixel, 0.02 * Math.hypot(u1 - u0, v1 - v0))), 50, 17, Math.max(4, Math.round(pixel)), geo, 1.55), 1)
    }
    if (chemin) formes.push({ chemin, modele: o.modele, milieu: [(o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2] })
  }
  const x = Math.max(0, Math.floor(boite[0])), y = Math.max(0, Math.floor(boite[1]))
  return { formes, cadre: formes.length ? { x, y, largeur: Math.min(W, Math.ceil(boite[2])) - x, hauteur: Math.min(H, Math.ceil(boite[3])) - y } : null }
}
/* Un pixel presque vide au ras d'une zone : son bord. */
const touche = (zone, p, z, W, n) => { const x = p % W; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const q = p + v * W + u; if (q >= 0 && q < n && x + u >= 0 && x + u < W && zone[q] === z) return true } return false }
