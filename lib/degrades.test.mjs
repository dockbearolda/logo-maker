import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enZones, enFormes, perte, degradeDe, couleurEn } from './degrades.js'

const L = 240, H = 160
/* Un rectangle rempli par `couleur(x, y)`, sur du vide. */
const dessin = couleur => {
  const d = new Uint8ClampedArray(L * H * 4)
  for (let y = 20; y < 140; y++) for (let x = 20; x < 220; x++) d.set([...couleur(x, y), 255], (y * L + x) * 4)
  return d
}
const doux = x => { const t = (x - 20) / 200; return [30 + 200 * t, 60 + 40 * t, 220 - 180 * t].map(Math.round) }

test('un dégradé droit se relit : ses couleurs, à quelques niveaux près', () => {
  const e = []
  for (let y = 20; y < 140; y += 4) for (let x = 20; x < 220; x += 4) e.push(x, y, ...doux(x), 1)
  const { modele, manque } = degradeDe(Float64Array.from(e), e.length / 6)
  assert.equal(modele.sorte, 'droit')
  assert.ok(manque < 3, 'manque ' + manque)
  for (const x of [30, 120, 210]) couleurEn(modele, x, 80).forEach((v, c) => assert.ok(Math.abs(v - doux(x)[c]) < 8, x + ' : ' + v))
})

test('un aplat reste un aplat, de sa couleur', () => {
  const d = dessin(() => [200, 30, 40]), z = enZones(d, L, H), v = enFormes(d, L, H, z)
  assert.equal(v.formes.length, 1)
  assert.equal(v.formes[0].modele.sorte, 'plat')
  v.formes[0].modele.couleur.forEach((c, i) => assert.ok(Math.abs(c - [200, 30, 40][i]) < 2))
})

test('un rectangle en dégradé : une seule forme, presque rien de perdu', () => {
  const d = dessin(doux), z = enZones(d, L, H), v = enFormes(d, L, H, z), p = perte(d, L, H, z)
  assert.equal(v.formes.length, 1, 'pas de bandes de tons')
  assert.notEqual(v.formes[0].modele.sorte, 'plat')
  assert.ok(p.douze < 0.02, 'perte ' + p.douze)
  assert.ok(Math.abs(v.cadre.x - 20) <= 2 && Math.abs(v.cadre.largeur - 200) <= 4)
})

test('du bruit ne tient pas en tracés : la perte le dit', () => {
  let n = 7
  const alea = () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648 * 255
  const d = dessin(() => [alea(), alea(), alea()])
  assert.ok(perte(d, L, H, enZones(d, L, H)).douze > 0.3)
})
