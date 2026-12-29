import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { lireDessin } from './illustrator.js'
import { imageVersPdf } from './pdf-image.js'
import { formesVersPdf, svgVersPdf, dessinPdf } from './pdf-vectoriel.js'

const latin = u => typeof u === 'string' ? u : Buffer.from(u).toString('latin1')
/* Ce qu'Illustrator lit : les morceaux du document, bout à bout. */
function relire(pdf) {
  const s = latin(pdf)
  const objet = n => { const i = s.indexOf('\n' + n + ' 0 obj\n') + String(n).length + 8, t = s.slice(i), k = t.indexOf('stream\n'); return { dict: t.slice(0, k), brut: Buffer.from(t.slice(k + 7, k + 7 + Number(/\/Length (\d+)/.exec(t.slice(0, k))[1])), 'latin1') } }
  const prive = /\/AIMetaData[^\n]*/.exec(s)
  if (!prive) return null
  const blocs = [...prive[0].matchAll(/\/AIPrivateData(\d+) (\d+) 0 R/g)]
  assert.deepEqual(blocs.map(b => Number(b[1])), blocs.map((_, i) => i + 1))
  assert.equal(Number(/\/NumBlock (\d+)/.exec(prive[0])[1]), blocs.length)
  return Buffer.concat(blocs.map(b => {
    const o = objet(Number(b[2]))
    if (!/FlateDecode/.test(o.dict)) return o.brut
    const brut = inflateSync(o.brut), n = Number(/\/Colors (\d)/.exec(o.dict)[1]), ligne = Number(/\/Columns (\d+)/.exec(o.dict)[1]) * n, H = brut.length / (ligne + 1), v = Buffer.alloc(ligne * H)
    for (let y = 0; y < H; y++) for (let x = 0; x < ligne; x++) {
      const a = x >= n ? v[y * ligne + x - n] : 0, b2 = y ? v[(y - 1) * ligne + x] : 0, c = x >= n && y ? v[(y - 1) * ligne + x - n] : 0, p = a + b2 - c, pa = Math.abs(p - a), pb = Math.abs(p - b2), pc = Math.abs(p - c)
      v[y * ligne + x] = brut[y * (ligne + 1) + 1 + x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b2 : c)
    }
    return v
  })).toString('latin1')
}
const degrade = { sorte: 'droit', angle: 0, points: [[0, 200, 30, 40], [5, 250, 200, 0], [10, 30, 40, 200]] }
const carre = 'M0 0 L10 0 L10 10 L0 10 Z', trou = 'M3 3 L3 7 L7 7 L7 3 Z'

test('une image s\'ouvre dans Illustrator en image, sans découpe, et ses pixels ne sont écrits qu\'une fois', async () => {
  const l = 40, h = 30, px = new Uint8Array(l * h * 4)
  for (let i = 0; i < l * h; i++) px.set([i % 256, 40, 200, i % 3 ? 255 : 90], i * 4)
  const pdf = await imageVersPdf(px, l, h), ai = relire(pdf)
  assert.doesNotMatch(latin(pdf), /\nW\*? n/)
  assert.match(ai, /%AI5_ArtSize: 9\.6 7\.2\r/)
  /* L'annonce de sa taille tient les encres ; l'opacité suit. */
  const annonce = /%%BeginData: (\d+)\r/.exec(ai), debut = annonce.index + annonce[0].length
  assert.equal(Number(annonce[1]), l * h * 4 + 3)
  assert.equal(ai.slice(debut, debut + 3), 'XI\r')
  const fin = debut + 3 + l * h * 5
  assert.equal(ai.slice(fin, fin + 13), '%%EndData\rXH\r')
  assert.equal(ai.charCodeAt(fin - 1), 255)
  assert.equal(ai.charCodeAt(fin - l * h), 90)
  assert.equal(latin(pdf).match(/\/Subtype \/Image/g).length, 2)
  /* Aucun groupe, aucun masque : une image, et rien d'autre. */
  assert.doesNotMatch(ai.slice(fin), /\ru\r|\rq\r|\*u/)
})

test('une image opaque s\'annonce sans opacité', async () => {
  const ai = relire(await imageVersPdf(new Uint8Array(8 * 8 * 4).fill(255), 8, 8))
  assert.match(ai, / 8 4 0 2 1 0 4 4 0\r%%BeginData: 259\r/)
})

test('les lettres posées sur une image restent des tracés, par-dessus elle', async () => {
  const svg = '<svg viewBox="0 0 10 10" width="10" height="10"><path fill="rgb(200,30,40)" fill-rule="nonzero" d="' + carre + '"/></svg>'
  const ai = relire(await imageVersPdf(new Uint8Array(8 * 8 * 4).fill(255), 8, 8, { dessus: (W, H) => dessinPdf(svg, W, H) }))
  assert.match(ai.slice(ai.indexOf('%AI5_EndRaster')), / k\r0 XR\r0 1\.92 m\r/)
})

test('un dégradé s\'ouvre en dégradé : ses arrêts, sa place, les trous de sa forme', () => {
  const ai = relire(formesVersPdf({ boite: [0, 0, 10, 10], largeur: 300, hauteur: 300, formes: [{ d: carre + trou, regle: 'evenodd', degrade, milieu: [5, 5] }, { d: carre, regle: 'nonzero', couleur: [0, 0, 0] }] }))
  assert.match(ai, /\(D0\) 0 3 0 0 Bd\r/)
  assert.deepEqual([...ai.matchAll(/ 1 50 (\d+) %_BS/g)].map(m => Number(m[1])), [100, 50, 0])
  assert.match(ai, /\*u\r0 g\r1 XR\r/)
  assert.equal(ai.match(/1 \(D0\) 0 0 0 1 1 0 0 1 0 0 Bg\r/g).length, 2)
  assert.match(ai, /\*U\r[\d. ]+ k\r0 XR\r/)
})

test('des aplats seuls : rien de plus dans le PDF, Illustrator les ouvre bien', () => {
  const pdf = svgVersPdf('<svg viewBox="0 0 10 10" width="10" height="10"><path fill="rgb(1,2,3)" d="' + carre + '"/></svg>')
  assert.doesNotMatch(pdf, /PieceInfo|\/Pattern/)
})

test('le même logo, le même fichier', async () => {
  const px = new Uint8Array(8 * 8 * 4).fill(120)
  assert.deepEqual(await imageVersPdf(px, 8, 8), await imageVersPdf(px, 8, 8))
})

test('le dessin d\'une page se relit en objets', () => {
  const o = lireDessin('0 1 1 0 k\n0 0 m\n1 0 l\n1 1 1 2 0 2 c\nh\nf*\n/Pattern cs /D3 scn\n0 0 m\n2 0 l\n2 2 l\nh\nf')
  assert.deepEqual(o.map(x => [x.encre, x.motif, x.pair, x.traits.length]), [['0 1 1 0', undefined, true, 4], [undefined, 3, false, 4]])
})

test('la place d\'un dégradé se dit en parts de la boîte de la forme', () => {
  const ai = d => relire(formesVersPdf({ boite: [0, 0, 10, 10], largeur: 300, hauteur: 300, formes: [{ d: carre, regle: 'evenodd', degrade: d, milieu: [5, 5] }] }))
  /* Droit, sur la moitié du milieu ; de haut en bas. */
  assert.match(ai({ sorte: 'droit', angle: 0, points: [[2.5, 0, 0, 0], [7.5, 255, 255, 255]] }), /\) 0\.25 0 0 0\.5 1 0/)
  assert.match(ai({ sorte: 'droit', angle: Math.PI / 2, points: [[0, 0, 0, 0], [5, 255, 255, 255]] }), /\) 0 0 -90 0\.5 1 0/)
  /* Rond, au milieu ; plus haut d'un quart ; pile sur un coin. */
  assert.match(ai({ sorte: 'rond', x: 5, y: 5, points: [[0, 0, 0, 0], [5, 255, 255, 255]] }), /\) 0 0 0 1 1 0/)
  assert.match(ai({ sorte: 'rond', x: 5, y: 2.5, points: [[0, 0, 0, 0], [5, 255, 255, 255]] }), /\) 0 -0\.25 0 0\.784465 1 0/)
  assert.doesNotMatch(ai({ sorte: 'rond', x: 10, y: 10, points: [[0, 0, 0, 0], [5, 255, 255, 255]] }), /Infinity|NaN/)
})

test('trop petit pour un plan de travail d\'Illustrator : le PDF n\'a que sa page', async () => {
  assert.doesNotMatch(latin(await imageVersPdf(new Uint8Array(16).fill(255), 2, 2)), /PieceInfo/)
})
