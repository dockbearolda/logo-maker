/* ===================================================== LA SYMÉTRIE MIROIR
   17 décembre 2026 : « le top du top pour reprendre les logos de mes
   clients ». Un graphiste qui redessine un écusson, des ailes, une
   couronne, un chevron ne trace qu'une moitié : l'autre en est le miroir.
   Le fichier reçu, lui, a deux moitiés qui ne se répondent plus tout à
   fait — le JPEG, une capture penchée d'un pixel, un agrandissement.

   Ici, sur les cartes de couverture des couleurs (avant le tracé, pour
   que les couches restent emboîtées) : une forme du dessin qui est son
   propre miroir à quelques pixels près — ou deux formes qui sont le
   miroir l'une de l'autre, une aile et l'autre — reçoit la moyenne
   d'elle-même et de son reflet. Le tracé qui suit est alors symétrique,
   droites, ronds et courbes compris.

   Rien n'est forcé : l'écart entre la forme et son reflet doit être un
   liseré (le bord qui a bougé), jamais un morceau — une lettre à pleins et
   déliés, un « R », une main qui tient quelque chose restent tels quels.
   Les petites formes (les lettres d'une ligne de texte) ne sont pas
   regardées. L'axe est vertical ou horizontal, posé au demi-pixel : le
   reflet tombe exactement sur la grille. */

/* LES FORMES : les pièces d'un seul tenant de la silhouette (`tout` au-delà
   de la moitié, en 8-connexité). Rend leurs étiquettes (0 : le vide) et,
   pour chacune, son cadre, son aire et son centre. */
export function pieces(tout, largeur, hauteur) {
  const lab = new Int32Array(largeur * hauteur)
  const infos = [null]
  const pile = new Int32Array(largeur * hauteur)
  for (let d = 0; d < tout.length; d++) {
    if (lab[d] || tout[d] < 0.5) continue
    const id = infos.length
    let n = 0, sx = 0, sy = 0, x0 = largeur, y0 = hauteur, x1 = -1, y1 = -1, haut = 0
    lab[d] = id; pile[haut++] = d
    while (haut) {
      const q = pile[--haut], x = q % largeur, y = (q / largeur) | 0
      n++; sx += x; sy += y
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy
        if (yy < 0 || yy >= hauteur) continue
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          if (xx < 0 || xx >= largeur) continue
          const r = yy * largeur + xx
          if (!lab[r] && tout[r] >= 0.5) { lab[r] = id; pile[haut++] = r }
        }
      }
    }
    infos.push({ id, aire: n, cx: sx / n, cy: sy / n, cadre: [x0, y0, x1, y1] })
  }
  return { lab, infos }
}

/* L'appartenance d'une étiquette à un groupe, en table (plus rapide qu'un
   Set, pixel par pixel). */
function table(groupe, n) {
  const t = new Uint8Array(n)
  for (const g of groupe) t[g] = 1
  return t
}

/* LE REFLET d'un point par l'axe : `axe.sens` 'v' (vertical, x = c) ou
   'h' (horizontal, y = c) ; `c` au demi-pixel, le reflet est entier. */
const refleter = (x, y, axe) => axe.sens === 'v' ? [2 * axe.c - x, y] : [x, 2 * axe.c - y]

/* LE CADRE d'un groupe de pièces, et celui de son reflet réunis. */
function cadreGroupe(groupe, infos, axe, largeur, hauteur) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const id of groupe) {
    const [a, b, c, d] = infos[id].cadre
    for (const [x, y] of [[a, b], [c, d], refleter(a, b, axe), refleter(c, d, axe)]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
    }
  }
  return [Math.max(0, x0), Math.max(0, y0), Math.min(largeur - 1, x1), Math.min(hauteur - 1, y1)]
}

/* L'ÉCART D'UNE ZONE À SON REFLET : les pixels de la zone (`dans`, sur
   l'indice d'un pixel) dont le reflet n'en est pas, et l'inverse (`xor`,
   dans le cadre `k`). Rend leur nombre, l'aire de la zone, ses pixels de
   bord, et si l'écart a une épaisseur — un carré de `2r+1` de côté tout
   entier en désaccord : un morceau, pas un liseré. */
function ecart(dans, largeur, hauteur, axe, k, r) {
  const [x0, y0, x1, y1] = k
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  const xor = r > 0 ? new Uint8Array(w * h) : null
  const v = axe.sens === 'v', c2 = 2 * axe.c
  let diff = 0, aire = 0, bord = 0
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const q = y * largeur + x, a = dans(q)
      if (a) {
        aire++
        if (x === 0 || y === 0 || x === largeur - 1 || y === hauteur - 1 || !dans(q - 1) || !dans(q + 1) || !dans(q - largeur) || !dans(q + largeur)) bord++
      }
      const mx = v ? c2 - x : x, my = v ? y : c2 - y
      const b = mx >= 0 && my >= 0 && mx < largeur && my < hauteur && dans(my * largeur + mx)
      if (a !== b) { if (xor) xor[(y - y0) * w + (x - x0)] = 1; diff++ }
    }
  }
  /* Un morceau en désaccord : un carré plein dans `xor` (somme cumulée). */
  let morceau = false
  if (diff && r > 0) {
    const s = new Int32Array((w + 1) * (h + 1))
    for (let y = 0; y < h; y++) {
      let ligne = 0
      for (let x = 0; x < w; x++) { ligne += xor[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + ligne }
    }
    const c = 2 * r + 1, plein = c * c
    for (let y = 0; y + c <= h && !morceau; y++) {
      for (let x = 0; x + c <= w; x++) {
        if (s[(y + c) * (w + 1) + x + c] - s[y * (w + 1) + x + c] - s[(y + c) * (w + 1) + x] + s[y * (w + 1) + x] === plein) { morceau = true; break }
      }
    }
  }
  return { diff, aire, bord, morceau }
}

/* LE GROUPE d'une pièce par un axe : elle, et les grandes pièces que son
   reflet recouvre (l'autre aile), une fois de plus (le reflet de l'autre
   aile). Rend null si le reflet tombe surtout dans le vide ou sur une
   petite pièce : rien ne lui répond. */
function groupeDe(id, lab, infos, largeur, hauteur, axe, grande) {
  const groupe = new Set([id])
  const v = axe.sens === 'v', c2 = 2 * axe.c
  for (let tour = 0; tour < 2; tour++) {
    const touches = new Map()
    let total = 0
    for (const g of groupe) {
      const [x0, y0, x1, y1] = infos[g].cadre
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (lab[y * largeur + x] !== g) continue
        total++
        const mx = v ? c2 - x : x, my = v ? y : c2 - y
        if (mx < 0 || my < 0 || mx >= largeur || my >= hauteur) continue
        const t = lab[my * largeur + mx]
        if (t) touches.set(t, (touches.get(t) || 0) + 1)
      }
    }
    let couvert = 0
    for (const [t, n] of touches) {
      couvert += n
      if (!groupe.has(t) && n >= 0.05 * infos[t].aire) {
        if (!grande(t)) return null
        groupe.add(t)
      }
    }
    if (couvert < 0.85 * total) return null
  }
  return groupe
}

/* LA SYMÉTRIE D'UN DESSIN. `cartes` : les couvertures des couleurs (de
   `largeur` × `hauteur`) ; `ordre` : celles du dessin. `px` : un pixel du
   fichier d'origine, en pixels de travail (l'accroc permis se mesure à
   lui). Rend { cartes, axes } : les cartes symétrisées (copiées, celles
   qui changent seulement) et les axes trouvés, chacun avec ses pièces. */
export function symetriser(cartes, ordre, largeur, hauteur, { px = 1 } = {}) {
  const n = largeur * hauteur
  const tout = new Float32Array(n)
  for (const i of ordre) { const c = cartes[i]; for (let q = 0; q < n; q++) tout[q] += c[q] }
  const { lab, infos } = pieces(tout, largeur, hauteur)
  if (infos.length < 2) return { cartes, axes: [] }
  /* La taille du dessin : le cadre de toutes ses pièces. */
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity
  for (let i = 1; i < infos.length; i++) { const [a, b, c, d] = infos[i].cadre; X0 = Math.min(X0, a); Y0 = Math.min(Y0, b); X1 = Math.max(X1, c); Y1 = Math.max(Y1, d) }
  const cote = Math.max(X1 - X0 + 1, Y1 - Y0 + 1)
  /* Une grande pièce : un dixième du dessin de côté, et assez d'encre pour
     ne pas être une lettre d'une ligne de texte. */
  const grande = id => {
    const [a, b, c, d] = infos[id].cadre
    return Math.max(c - a + 1, d - b + 1) >= 0.1 * cote && infos[id].aire >= (0.06 * cote) ** 2
  }
  const grandes = infos.filter(f => f && grande(f.id)).sort((a, b) => b.aire - a.aire).slice(0, 24)
  if (!grandes.length) return { cartes, axes: [] }

  /* L'accroc permis : un liseré d'au plus trois quarts de pixel du fichier
     en moyenne, sans morceau plus épais que deux. */
  const r = Math.max(1, Math.round(Math.min(2 * px, 0.015 * cote)))
  const liseréMax = Math.max(0.75, 0.75 * px)
  /* Un groupe tient-il à l'axe ? Sa silhouette, et chacune de ses
     couleurs : un texte blanc dans une barre noire, un monogramme dans un
     écusson ne sont pas symétriques parce que la barre ou l'écusson l'est.
     Rend l'écart de la silhouette (en pixels) ou null. */
  const tient = (groupe, axe) => {
    const k = cadreGroupe(groupe, infos, axe, largeur, hauteur)
    const dans = table(groupe, infos.length)
    const zone = q => dans[lab[q]] === 1
    let ecartSilhouette = null
    for (const i of [-1, ...ordre]) {
      const c = cartes[i]
      const e = ecart(i < 0 ? zone : q => zone(q) && c[q] >= 0.5, largeur, hauteur, axe, k, r)
      if (i >= 0 && !e.aire) continue
      const l = e.diff / Math.max(1, e.bord)
      if (e.morceau || l > liseréMax) return null
      if (i < 0) ecartSilhouette = l
    }
    return ecartSilhouette
  }
  /* L'axe fin : au demi-pixel près, à un pixel de part et d'autre de
     l'axe deviné, celui où le groupe colle le mieux à son reflet (le
     groupe, lui, se lit une fois, sur l'axe deviné). */
  const affiner = (id, sens, c0, prises) => {
    const c = Math.round(c0 * 2) / 2
    const groupe = groupeDe(id, lab, infos, largeur, hauteur, { sens, c }, grande)
    if (!groupe || [...groupe].some(g => prises.has(g))) return null
    const dans = table(groupe, infos.length)
    const zone = q => dans[lab[q]] === 1
    let meilleur = null
    for (let d = -2; d <= 2; d++) {
      const axe = { sens, c: c + d / 2 }
      const e = ecart(zone, largeur, hauteur, axe, cadreGroupe(groupe, infos, axe, largeur, hauteur), 0)
      const l = e.diff / Math.max(1, e.bord)
      if (!meilleur || l < meilleur.l) meilleur = { axe, groupe, l }
    }
    return meilleur
  }

  /* LES AXES ESSAYÉS, pour chaque grande pièce, verticaux puis
     horizontaux : le sien (son centre — le miroir de lui-même), et celui
     qui la sépare de sa jumelle (une pièce de même aire, de même taille, à
     la même hauteur — l'autre aile). */
  const axes = []
  for (const sens of ['v', 'h']) {
    const prises = new Set()
    const centre = f => sens === 'v' ? f.cx : f.cy
    const travers = f => sens === 'v' ? f.cy : f.cx
    const dims = f => [f.cadre[2] - f.cadre[0] + 1, f.cadre[3] - f.cadre[1] + 1]
    for (const f of grandes) {
      if (prises.has(f.id)) continue
      const essais = [centre(f)]
      for (const g of grandes) {
        if (g === f || prises.has(g.id)) continue
        const [fw, fh] = dims(f), [gw, gh] = dims(g)
        if (g.aire > 1.4 * f.aire || f.aire > 1.4 * g.aire) continue
        if (Math.abs(fw - gw) > 0.15 * Math.max(fw, gw) + 2 || Math.abs(fh - gh) > 0.15 * Math.max(fh, gh) + 2) continue
        if (Math.abs(travers(f) - travers(g)) > 0.03 * cote + 2) continue
        essais.push((centre(f) + centre(g)) / 2)
      }
      for (const c0 of essais) {
        const m = affiner(f.id, sens, c0, prises)
        if (!m) continue
        const l = tient(m.groupe, m.axe)
        if (l === null) continue
        for (const g of m.groupe) prises.add(g)
        axes.push({ sens, c: m.axe.c, pieces: [...m.groupe], ecart: Math.round(l * 100) / 100 })
        break
      }
    }
  }
  /* UN SEUL AXE pour tout le dessin quand ses groupes en ont de presque
     pareils (l'écusson du milieu et la paire d'ailes) : le leur, en
     moyenne, si chacun y tient encore. */
  for (const sens of ['v', 'h']) {
    const les = axes.filter(a => a.sens === sens)
    for (let i = 0; i < les.length; i++) {
      const proches = les.filter(b => Math.abs(b.c - les[i].c) <= Math.max(2, 2 * px))
      if (proches.length < 2) continue
      let s = 0, w = 0
      for (const b of proches) { const a = b.pieces.reduce((t, id) => t + infos[id].aire, 0); s += b.c * a; w += a }
      const c = Math.round(s / w * 2) / 2
      if (proches.every(b => b.c === c)) continue
      if (proches.every(b => tient(new Set(b.pieces), { sens, c }) !== null)) for (const b of proches) b.c = c
    }
  }
  if (!axes.length) return { cartes, axes: [] }

  /* LA MOYENNE AVEC LE REFLET, dans la zone du groupe : ses pixels et le
   vide à deux pixels autour (le bord adouci des couleurs) — jamais sur une
   autre pièce. */
  const sortie = cartes.slice()
  const copiee = new Set()
  for (const axe of axes) {
    const groupe = new Set(axe.pieces)
    const dans = table(groupe, infos.length)
    const k = cadreGroupe(groupe, infos, axe, largeur, hauteur)
    const [x0, y0, x1, y1] = [Math.max(0, k[0] - 2), Math.max(0, k[1] - 2), Math.min(largeur - 1, k[2] + 2), Math.min(hauteur - 1, k[3] + 2)]
    /* Le vide proche du groupe : à deux pixels d'une de ses pièces. */
    const pres = (x, y) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx >= 0 && yy >= 0 && xx < largeur && yy < hauteur && dans[lab[yy * largeur + xx]]) return true
      }
      return false
    }
    const permis = (x, y) => {
      if (x < 0 || y < 0 || x >= largeur || y >= hauteur) return false
      const l = lab[y * largeur + x]
      return l ? dans[l] === 1 : pres(x, y)
    }
    for (const i of ordre) {
      if (!copiee.has(i)) { sortie[i] = Float32Array.from(cartes[i]); copiee.add(i) }
    }
    const v = axe.sens === 'v', c2 = 2 * axe.c
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const mx = v ? c2 - x : x, my = v ? y : c2 - y
        /* Chaque paire une fois : le point avant son reflet. */
        if (v ? mx < x : my < y) continue
        if (!permis(x, y) || !permis(mx, my)) continue
        const p = y * largeur + x, q = my * largeur + mx
        for (const i of ordre) {
          const c = sortie[i], m = (c[p] + c[q]) / 2
          c[p] = m; c[q] = m
        }
      }
    }
  }
  return { cartes: sortie, axes }
}
