import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { catalogue, grille, ecarts, CARACTERES_FORMES, G, K } from './polices-proches.js'

const formes = new URL('../vendor/polices/formes/', import.meta.url)
const cat = catalogue(n => readFile(new URL(n, formes)))

/* Une lettre de `glyphesDe` : son masque, son cadre. */
const glyphe = (c, l, h, plein) => {
  const masque = new Uint8Array(l * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) masque[y * l + x] = plein(x / l, y / h) ? 1 : 0
  return { c, masque, ml: l, mx0: 0, my0: 0, x0: 0, y0: 0, x1: l - 1, y1: h - 1 }
}

test('la grille d\'une lettre : la part d\'encre de chaque case, à toute taille', () => {
  for (const [l, h] of [[60, 60], [37, 91], [9, 13]]) {
    const m = grille(glyphe('I', l, h, () => true))
    assert.equal(m.length, G * G)
    assert.ok(m.every(v => Math.abs(v - 1) < 1e-4))
  }
  const m = grille(glyphe('L', 40, 40, x => x < 0.5))
  assert.ok(m[0] > 0.99 && m[G - 1] < 0.01)
})

test('le catalogue : chaque caractère a la fiche de chaque face', async () => {
  const { faces } = await cat.index()
  assert.ok(faces.length > 7000)
  for (const c of [CARACTERES_FORMES[0], 'o', '7', '&']) {
    const f = await cat.lettre(c)
    assert.equal(f.coords.length, K * faces.length)
    assert.equal(f.larg.length, faces.length)
    assert.equal(f.haut.length, faces.length)
  }
})

test('trop peu de lettres : on ne devine pas de police', async () => {
  const plein = c => glyphe(c, 20, 30, () => true)
  assert.equal(await ecarts([plein('A'), plein('B')], cat), null)
  assert.equal(await ecarts([plein('A'), plein('A'), plein('A')], cat), null)
})
