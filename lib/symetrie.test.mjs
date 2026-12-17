import { test } from 'node:test'
import assert from 'node:assert/strict'
import { symetriser, pieces } from './symetrie.js'

const W = 240, H = 200

/* Une carte de couverture peinte par une fonction (x, y) → vrai/faux,
   suréchantillonnée 4 × 4 : un bord adouci, comme une vraie. */
function peindre(dedans) {
  const c = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (dedans(x + (i + 0.5) / 4, y + (j + 0.5) / 4)) n++
    c[y * W + x] = n / 16
  }
  return c
}

/* Un écusson : un rectangle au bas en pointe, centré en x = 120. Sa
   moitié droite déborde de `bosse` pixels (le JPEG, une capture). */
const ecusson = (bosse = 0) => (x, y) => {
  const d = x - 120.5
  const demi = 60 + (d > 0 ? bosse : 0)
  if (y < 30 || y > 170 || Math.abs(d) > demi) return false
  return y < 110 || Math.abs(d) < demi * (170 - y) / 60
}

/* L'écart au miroir, autour de l'axe x = c (au demi-pixel). */
function asymetrie(c, axe) {
  let pire = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const m = 2 * axe - x
    if (m < 0 || m >= W) continue
    pire = Math.max(pire, Math.abs(c[y * W + x] - c[y * W + m]))
  }
  return pire
}

test('les pièces d\'un dessin : leurs cadres et leurs aires', () => {
  const c = peindre((x, y) => (x > 10 && x < 30 && y > 10 && y < 20) || (x > 50 && x < 60 && y > 50 && y < 90))
  const { infos } = pieces(c, W, H)
  assert.equal(infos.length - 1, 2)
})

test('un écusson presque symétrique sort symétrique, au demi-pixel', () => {
  const c = peindre(ecusson(1))
  const avant = asymetrie(c, 120.5)
  const { cartes, axes } = symetriser([c], [0], W, H)
  assert.ok(avant > 0.5, 'il ne l\'était pas')
  assert.equal(axes.length, 1)
  assert.equal(axes[0].sens, 'v')
  assert.ok(Math.abs(axes[0].c - 120.5) <= 0.5, JSON.stringify(axes))
  assert.ok(asymetrie(cartes[0], axes[0].c) < 1e-6, 'il l\'est tout à fait')
  /* La carte reçue n'est pas touchée. */
  assert.equal(asymetrie(c, 120.5), avant)
})

test('deux couleurs symétrisées ensemble : les couches restent emboîtées', () => {
  const fond = peindre((x, y) => ecusson(1)(x, y) && !(Math.hypot(x - 121, y - 80) < 25))
  const rond = peindre((x, y) => ecusson(1)(x, y) && Math.hypot(x - 121, y - 80) < 25)
  const { cartes, axes } = symetriser([fond, rond], [0, 1], W, H)
  assert.equal(axes.length, 1)
  for (const k of [0, 1]) assert.ok(asymetrie(cartes[k], axes[0].c) < 1e-6)
  /* Pas de jour entre les deux couleurs : là où le dessin et son reflet
     étaient pleins, il l'est toujours. */
  const c = axes[0].c
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = y * W + x, m = y * W + (2 * c - x)
    if (fond[q] + rond[q] === 1 && fond[m] + rond[m] === 1) assert.ok(Math.abs(cartes[0][q] + cartes[1][q] - 1) < 1e-6)
  }
})

test('une barre noire symétrique qui porte un texte blanc ne se symétrise pas : le texte n\'est pas un miroir', () => {
  const barre = (x, y) => x > 30 && x < 210 && y > 80 && y < 120
  /* « F » : un fût et deux bras, tournés vers la droite. */
  const lettre = (x, y) => (x > 60 && x < 66 && y > 88 && y < 112) || (y > 88 && y < 93 && x >= 66 && x < 84) || (y > 98 && y < 103 && x >= 66 && x < 78)
  const noir = peindre((x, y) => barre(x, y) && !lettre(x, y)), blanc = peindre((x, y) => barre(x, y) && lettre(x, y))
  const { cartes, axes } = symetriser([noir, blanc], [0, 1], W, H)
  assert.equal(axes.filter(a => a.sens === 'v').length, 0, JSON.stringify(axes))
  /* Par l'axe horizontal non plus : le F n'a pas de miroir haut-bas. */
  assert.equal(axes.length, 0, JSON.stringify(axes))
  assert.equal(cartes[1], blanc)
})

test('deux ailes, miroir l\'une de l\'autre, se répondent exactement', () => {
  const aile = (x, y) => y > 40 && y < 140 && x > 20 && x < 100 && (y - 40) > (x - 20) * 0.6
  const ailes = peindre((x, y) => aile(x, y) || aile(239.5 - x + (y > 100 ? 1 : 0), y))
  const { cartes, axes } = symetriser([ailes], [0], W, H)
  assert.equal(axes.length, 1, JSON.stringify(axes))
  assert.equal(axes[0].pieces.length, 2)
  assert.ok(asymetrie(cartes[0], axes[0].c) < 1e-6)
})

test('une forme qui n\'est pas symétrique reste telle quelle : un drapeau, une petite lettre', () => {
  /* Un rectangle avec un fanion d'un côté : un vrai morceau en désaccord. */
  const drapeau = peindre((x, y) => (x > 60 && x < 180 && y > 40 && y < 160) || (x >= 180 && x < 200 && y > 40 && y < 80))
  const a = symetriser([drapeau], [0], W, H)
  assert.equal(a.axes.filter(x => x.sens === 'v').length, 0, JSON.stringify(a.axes))
  /* Les lettres d'une ligne : trop petites pour être regardées, à côté d'un
     grand dessin. */
  const lettres = peindre((x, y) => ecusson(0)(x, y) || (y > 182 && y < 192 && ((x > 20 && x < 26) || (x > 30 && x < 37 && y < 186))))
  const b = symetriser([lettres], [0], W, H)
  for (const q of [190 * W + 22, 184 * W + 33]) assert.equal(b.cartes[0][q], lettres[q])
})
