import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rogner, redessiner, composer, preparer, degradesDe, enDeux, rangs, COTE_IMAGE } from './express.js'
import { formesVersSvg, lireSvg, svgVersPdf } from './pdf-vectoriel.js'
import { couleurEn } from './degrades.js'
import { agrandir } from './vectoriser.js'

/* Un logo de client : un disque rouge et une barre bleue sur une page blanche. */
const ROUGE = [210, 30, 40], BLEU = [20, 60, 170]
function logo({ l = 300, h = 300, barre = () => BLEU, vide = false } = {}) {
  const data = new Uint8ClampedArray(l * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const c = Math.hypot(x - 150, y - 120) < 50 ? ROUGE : y > 190 && y < 220 && x > 80 && x < 220 ? barre(x) : null
    data.set(c ? [...c, 255] : vide ? [0, 0, 0, 0] : [255, 255, 255, 255], (y * l + x) * 4)
  }
  return { data, largeur: l, hauteur: h }
}
/* L'IA remplacée : quatre fois plus grand, sans rien inventer. */
const ia = async v => agrandir(v.data, v.largeur, v.hauteur, 4 * Math.max(v.largeur, v.hauteur))
const texte = pdf => Buffer.from(pdf).toString('latin1')
const pixels = pdf => /\/Width (\d+) \/Height (\d+)/.exec(texte(pdf)).slice(1).map(Number)
const peintures = pdf => (texte(pdf).match(/\nf\*?(?=\n)/g) || []).length

test('la page blanche se rogne au dessin, et sa place est gardée', () => {
  const r = rogner(logo())
  assert.ok(r.largeur < 190 && r.hauteur < 190)
  assert.deepEqual([r.place.largeur, r.place.hauteur], [300, 300])
  assert.ok(r.place.x > 60 && r.place.x < 80)
})

test('un logo à plat sort en tracés : ni image, ni masque, ni découpe', async () => {
  const s = await composer(await redessiner(logo(), ia), null)
  assert.equal(s.sorte, 'vecteur')
  assert.doesNotMatch(texte(s.pdf), /\/Image|SMask|\bW\*? n\b/)
  assert.equal(peintures(s.pdf), 2)
  /* Le cadre, en part du fichier du client : 80 à 220, 70 à 220 sur 300. */
  s.cadre.forEach((v, i) => assert.ok(Math.abs(v - [80 / 300, 70 / 300, 220 / 300, 220 / 300][i]) < 0.02, i + ' : ' + v))
})

test('le format demandé l\'emporte ; une image sort en pleine taille', async () => {
  const r = await redessiner(logo(), ia)
  const image = await composer(r, null, { format: 'image' })
  assert.equal(image.sorte, 'image')
  const [l, h] = pixels(image.pdf)
  assert.ok(Math.max(l, h) > 0.85 * COTE_IMAGE, l + ' x ' + h)
  /* Le même logo revient en tracés, sans rien garder de l'image. */
  assert.equal((await composer(r, null, { format: 'vecteur' })).sorte, 'vecteur')
  const encore = await composer(r, null)
  assert.equal(encore.sorte, 'vecteur')
  assert.deepEqual(encore.pdf, (await composer(await redessiner(logo(), ia), null)).pdf, 'même logo, même résultat')
})

test('« Supprimer cette couleur » : celle qu\'on montre part, l\'autre reste ; et elle se remet', async () => {
  const r = await redessiner(logo(), ia)
  await preparer(r)
  const s = await composer(r, null, { points: [[0.5, 0.4]] })
  assert.equal(peintures(s.pdf), 1)
  assert.ok(s.cadre[1] > 0.6, 'il ne reste que la barre')
  assert.equal(peintures((await composer(r, null, {})).pdf), 2)
})

test('tout retirer se dit, au lieu de rendre un fichier vide', async () => {
  const r = await redessiner(logo(), ia)
  await assert.rejects(composer(r, null, { points: [[0.5, 0.4], [0.5, 0.68]] }), /vide/)
})

test('un dégradé sort en dégradé de forme, pas en image', async () => {
  const s = await composer(await redessiner(logo({ barre: x => [20 + (x - 80), 60, 200 - (x - 80)] }), ia), null, { format: 'vecteur' })
  assert.equal(s.sorte, 'vecteur')
  assert.doesNotMatch(texte(s.pdf), /\/Image|SMask|\bW\*? n\b/)
})

test('sans l\'IA (« Supprimer le fond »), les pixels du client, son fond en moins', async () => {
  const s = await composer(await redessiner(logo()), null, { hd: false })
  assert.equal(s.sorte, 'image')
  assert.match(texte(s.pdf), /SMask/)
  const [l, h] = pixels(s.pdf)
  assert.ok(Math.abs(l - 140) < 6 && Math.abs(h - 150) < 6, l + ' x ' + h)
})

test('un logo transparent : ses couleurs débordent, sa forme à part', async () => {
  const [couleurs, forme] = enDeux(logo({ vide: true }))
  const au = (d, x, y) => [...d.data.slice((y * 300 + x) * 4, (y * 300 + x) * 4 + 3)]
  assert.deepEqual(au(couleurs, 150, 66), ROUGE, 'juste hors du disque, sa couleur')
  assert.deepEqual(au(forme, 150, 66), [0, 0, 0])
  assert.deepEqual(au(forme, 150, 120), [255, 255, 255])
  const s = await composer(await redessiner(logo({ vide: true }), ia), null)
  assert.equal(peintures(s.pdf), 2, 'pas de liseré blanc')
})

test('les polices : la plus proche si elle est fidèle, le choix de la main sinon', () => {
  const c = (groupe, fidele) => ({ groupe, fidele }), t = { lignes: [{ choix: [c('a', true), c('b', true)] }, { choix: [c('a', false)] }, { choix: [c('z', true)] }] }
  /* Deux lignes d'une même police changent ensemble : l'une n'est pas fidèle, aucune ne change. */
  assert.deepEqual(rangs(t), [-1, -1, 0])
  assert.deepEqual(rangs(t, [1, null, -1]), [1, -1, -1])
  assert.deepEqual(rangs(t, [7]), [-1, -1, 0], 'un choix qui n\'existe plus : les lettres du client')
})

/* Un logo blanc sur fond noir, son ombre (ou un vrai gris) à droite de chaque barre. */
function surNoir(gris, large) {
  const l = 300, h = 200, data = new Uint8ClampedArray(l * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const k = (x - 60) % 60, dans = y > 50 && y < 150 && x >= 60 && x < 240
    data.set([...(dans && k < 30 ? [235, 235, 235] : dans && k < 30 + large ? gris : [2, 2, 2]), 255], (y * l + x) * 4)
  }
  return { data, largeur: l, hauteur: h }
}
test('sur fond noir, l\'ombre presque noire part avec le fond ; un gris ou une couleur voulus restent', async () => {
  const tracees = async f => peintures((await composer(await redessiner(f, ia), null)).pdf)
  assert.equal(await tracees(surNoir([44, 44, 46], 6)), 1, 'les barres, d\'une seule couleur, sans leur ombre')
  assert.ok(await tracees(surNoir([60, 60, 60], 20)) > 1, 'un gris qui tient de la place est du dessin')
  assert.ok(await tracees(surNoir([70, 12, 12], 6)) > 1, 'un rouge sombre est du dessin')
})

test('le « Vecteur » du studio : un dégradé y sort en formes, à la même place que l\'image ; relu, le même PDF', () => {
  const { data, largeur, hauteur } = logo({ l: 600, h: 600, vide: true, barre: x => [30 + (x - 80), 60, 220 - (x - 80)] })
  const x = degradesDe({ data, largeur, hauteur, origine: 300 })
  assert.ok(x, 'il tient')
  assert.ok(x.formes.some(f => f.degrade) && x.formes.some(f => f.couleur))
  ;[80, 70].forEach((v, i) => assert.ok(Math.abs(x.boite[i] - v) < 3, 'boîte ' + x.boite))
  const svg = formesVersSvg(x), lu = lireSvg(svg)
  assert.doesNotMatch(svg, /<image|clip-path|mask|NaN/)
  assert.equal(lu.formes.length, x.formes.length)
  const a = x.formes.find(f => f.degrade), b = lu.formes.find(f => f.degrade)
  for (const u of [90, 150, 210]) couleurEn(a.degrade, u, 205).forEach((v, c) => assert.ok(Math.abs(v - couleurEn(b.degrade, u, 205)[c]) < 2, u + ' : ' + v))
  const pdf = svgVersPdf(svg)
  assert.match(pdf, /\/ShadingType 2/)
  assert.doesNotMatch(pdf, /\/Image|SMask|NaN/)
})

test('le « Vecteur » du studio : du bruit de photo garde ses aplats', () => {
  const l = 300, h = 300, data = new Uint8ClampedArray(l * h * 4)
  let g = 7
  for (let i = 0; i < data.length; i += 4) { g = (g * 1103515245 + 12345) % 2147483648; data.set([g % 256, (g >> 8) % 256, (g >> 16) % 256, 255], i) }
  assert.equal(degradesDe({ data, largeur: l, hauteur: h, matiere: true }), null)
})
