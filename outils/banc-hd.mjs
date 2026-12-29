/* LE BANC DE L'ULTRA HD À L'IMPRESSION (29 décembre 2026), dans le navigateur : des
   logos vectoriels peints à 3 840 px (la vérité), réduits et passés en JPEG
   comme ceux des clients, refaits par l'Ultra HD, puis comparés à la vérité à
   sa taille — partout et sur leurs bords (PSNR, dB) —, et le temps. Un Chrome
   avec carte graphique, la page servie par serveur.mjs :
     await (await import('/outils/banc-hd.mjs')).banc({ logos: ['/_essais/hd/logo.svg'], cotes: [320] })
   `rendu(logo, cote, quoi, canevas)` : l'image vraie, celle du client, la refaite. */
import { traiter } from '/lib/detourage-travail.js'
import { agrandir } from '/lib/vectoriser.js'
const COTE = 3840
const pixels = t => t.getContext('2d').getImageData(0, 0, t.width, t.height).data
async function vrai(url) {
  const texte = await (await fetch(url)).text(), img = new Image()
  const doc = new DOMParser().parseFromString(texte, 'image/svg+xml').documentElement
  let [, , l, h] = (doc.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number)
  if (!l) { l = parseFloat(doc.getAttribute('width')); h = parseFloat(doc.getAttribute('height')) }
  const f = COTE * 0.94 / Math.max(l, h)
  doc.setAttribute('width', l * f); doc.setAttribute('height', h * f)
  img.src = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }))
  await img.decode()
  const m = Math.round(COTE * 0.03), t = new OffscreenCanvas(Math.round(l * f) + 2 * m, Math.round(h * f) + 2 * m), x = t.getContext('2d')
  x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height); x.drawImage(img, m, m, l * f, h * f)
  return t
}
async function client(t, cote, qualite) {
  let v = t
  /* Par moitiés : la réduction d'un vrai logiciel, sans crénelage. */
  for (;;) {
    const f = Math.max(0.5, cote / Math.max(v.width, v.height)), n = new OffscreenCanvas(Math.round(v.width * f), Math.round(v.height * f)), x = n.getContext('2d')
    x.imageSmoothingQuality = 'high'; x.drawImage(v, 0, 0, n.width, n.height); v = n
    if (f > 0.5) break
  }
  const b = await createImageBitmap(await v.convertToBlob({ type: 'image/jpeg', quality: qualite })), n = new OffscreenCanvas(b.width, b.height)
  n.getContext('2d').drawImage(b, 0, 0)
  return n
}
function mesurer(a, b, L, H) {
  let s = 0, n = 0, sb = 0, nb = 0
  for (let y = 4; y < H - 4; y++) for (let x = 4; x < L - 4; x++) {
    const i = (y * L + x) * 4
    let d = 0, e = 0
    for (let c = 0; c < 3; c++) { const v = a[i + c] - b[i + c]; d += v * v; e = Math.max(e, Math.abs(b[i + c - 16] - b[i + c + 16]), Math.abs(b[i + c - 16 * L] - b[i + c + 16 * L])) }
    s += d; n += 3
    if (e > 24) { sb += d; nb += 3 }
  }
  const db = (s, n) => +(10 * Math.log10(255 * 255 * n / (s || 1))).toFixed(2)
  return { tout: db(s, n), bords: db(sb, nb) }
}
export async function banc({ logos, cotes = [320], qualite = 0.75, rendu = null, matiere = false } = {}) {
  const res = [], memoire = {}
  for (const url of logos) for (const cote of cotes) {
    const t = await vrai(url), L = t.width, H = t.height, juste = pixels(t), p = await client(t, cote, qualite), data = pixels(p)
    if (rendu) { await rendu(url, cote, 'vrai', t); await rendu(url, cote, 'client', p) }
    const t0 = performance.now()
    const { reponse: r } = await traiter({ type: 'nettoyer', data: new Uint8ClampedArray(data), largeur: p.width, hauteur: p.height, matiere, aPlat: !matiere, ultra: true, budget: 0, flou: 0 }, memoire)
    const ms = Math.round(performance.now() - t0), g = agrandir(r.data, r.largeur, r.hauteur, Math.max(L, H))
    let v = g
    if (g.largeur !== L || g.hauteur !== H) { const a = new OffscreenCanvas(g.largeur, g.hauteur), b = new OffscreenCanvas(L, H); a.getContext('2d').putImageData(new ImageData(g.data, g.largeur, g.hauteur), 0, 0); b.getContext('2d').drawImage(a, 0, 0, L, H); v = { data: pixels(b) } }
    res.push(Object.assign({ logo: url.replace(/.*\//, ''), cote, sort: r.largeur + 'x' + r.hauteur, ms, ultra: r.ultra }, mesurer(v.data, juste, L, H)))
    if (rendu) { const c = new OffscreenCanvas(L, H); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(v.data), L, H), 0, 0); await rendu(url, cote, 'refait', c) }
  }
  return res
}
