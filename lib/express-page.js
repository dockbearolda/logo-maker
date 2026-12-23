/* LE MOTEUR DU CLIC DROIT, dans un cadre invisible du BAT (express.html). Le BAT
   envoie { id, cle, octets, nom, recette }, le PDF revient, avec ce que le menu
   propose ensuite : les textes lus et leurs deux polices. Deux fils : l'un
   redessine et compose, l'autre lit le texte pendant ce temps — un texte qui ne
   se lit pas n'arrête jamais le logo. Voir lib/express.js. */
import { piloteDepuis } from './pont-bat.js'
import { lireCanevas } from './logo.js'

/* Un fichier plus grand que ça ne gagne rien : 32 cm à 300 points par pouce. */
const PLEINE_MAX = 3840

/* UN MESSAGE À LA FOIS PAR FIL : deux calculs de l'IA en même temps (le menu qui
   la prépare, le logo qui arrive) se bloquaient l'un l'autre, sans un mot. */
function ouvrirFil() {
  let w = null, n = 0, suite = Promise.resolve()
  const attentes = new Map()
  const envoyer = (m, transfert, progres) => new Promise((ok, ko) => {
    if (!w) {
      w = new Worker(new URL('./detourage-travail.js', import.meta.url), { type: 'module' })
      w.onmessage = ({ data: r }) => {
        const a = attentes.get(r.id)
        if (!a) return
        if (r.progression) return a.progres && a.progres(r.progression)
        attentes.delete(r.id)
        if (r.erreur) a.ko(new Error(r.erreur))
        else a.ok(r)
      }
      /* Un fil tombé rend la main, et le suivant repart à neuf. */
      w.onerror = e => { const t = [...attentes.values()]; attentes.clear(); w.terminate(); w = null; for (const a of t) a.ko(new Error(e.message || 'fil')) }
    }
    attentes.set(++n, { ok, ko, progres })
    w.postMessage(Object.assign({ id: n }, m), transfert)
  })
  return (m, transfert = [], progres = null) => {
    const r = suite.then(() => envoyer(m, transfert, progres))
    suite = r.catch(() => {})
    return r
  }
}
const calcul = ouvrirFil(), lecture = ouvrirFil()

/* Ce qui est en mémoire dans les fils : une promesse par logo et par sorte
   (redessiné par l'IA, ou tel quel). */
const dessins = new Map()
async function dessiner(m, ia, dire) {
  const t0 = performance.now(), toile = await lireCanevas(new File([m.octets], m.nom || 'logo'))
  const k = Math.min(1, PLEINE_MAX / Math.max(toile.width, toile.height)), l = Math.max(1, Math.round(toile.width * k)), h = Math.max(1, Math.round(toile.height * k))
  let c = toile
  if (k < 1) { c = new OffscreenCanvas(l, h); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(toile, 0, 0, l, h) }
  const { data } = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, l, h), t1 = performance.now()
  dire({ etape: ia ? 'ia' : 'rendu' })
  /* L'image de l'IA part au second fil dès qu'elle est là : le texte se lit
     pendant que le fond s'enlève. */
  let textes = Promise.resolve(null)
  const ms = {}, cle = m.cle + (ia ? '' : '-brut')
  const r = await calcul({ type: 'express-dessin', cle, ia, data, largeur: l, hauteur: h }, [data.buffer], p => {
    if (p.lu) {
      const t = performance.now()
      textes = lecture({ type: 'express-textes', data: p.lu.data, largeur: p.lu.largeur, hauteur: p.lu.hauteur }, [p.lu.data.buffer]).then(x => { ms.textes = Math.round(performance.now() - t); return x.textes }).catch(e => { console.warn('Texte :', e); return null })
    } else if (p.etape === 'telechargement' || p.etape === 'calcul') dire({ etape: p.etape === 'calcul' ? 'ia' : p.etape, part: p.part })
  })
  Object.assign(ms, { lecture: Math.round(t1 - t0), dessin: Math.round(performance.now() - t1) }, r.ms)
  const d = { cle, taille: [l, h], place: r.place, textes, ms }
  return d
}

/* Un cadre en part du logo rogné → en part du fichier du client. */
const dansLeFichier = ([a, b, c, d], p) => [(p.x + a * p.l) / p.largeur, (p.y + b * p.h) / p.hauteur, (p.x + c * p.l) / p.largeur, (p.y + d * p.h) / p.hauteur]

async function traiter(m, dire) {
  const recette = m.recette || {}, ia = recette.hd !== false, cle = m.cle + (ia ? '' : '-brut'), t0 = performance.now()
  if (!dessins.has(cle)) { dessins.set(cle, dessiner(m, ia, dire)); while (dessins.size > 3) dessins.delete(dessins.keys().next().value) }
  let d
  try { d = await dessins.get(cle) } catch (e) { dessins.delete(cle); throw e }
  dire({ etape: 'rendu' })
  calcul({ type: 'express-preparer', cle, recette }).catch(() => {})
  const textes = await d.textes, envoi = d.envoye ? null : textes
  const t1 = performance.now(), r = await calcul({ type: 'express-composer', cle, textes: envoi, recette }).catch(e => { dessins.delete(cle); throw e })
  d.envoye = true
  d.lignes = d.lignes || (textes ? textes.lignes.map(l => ({ texte: l.texte, cadre: dansLeFichier(l.cadre, d.place), groupe: l.choix[0].groupe, polices: l.choix.map(c => ({ nom: c.nom, id: c.face.id, graisse: c.face.graisse, style: c.face.style })) })) : [])
  return { pdf: r.pdf, sorte: r.sorte, cadre: r.cadre, taille: d.taille, couleurs: r.couleurs, textes: d.lignes.map((l, i) => Object.assign({}, l, { rang: r.rangs[i] })), ms: Object.assign({}, d.ms, { rendu: Math.round(performance.now() - t1), total: Math.round(performance.now() - t0) }) }
}

const pilote = piloteDepuis(location.href)
if (pilote && parent !== window) {
  const dire = (m, transfert = []) => parent.postMessage(Object.assign({ type: 'olda-express' }, m), pilote.origine, transfert)
  let file = Promise.resolve()
  addEventListener('message', e => {
    const m = e.data
    if (e.origin !== pilote.origine || e.source !== parent || !m || m.type !== 'olda-express') return
    /* Le menu s'ouvre : l'IA et la lecture se préparent. */
    if (m.chauffer) { calcul({ type: 'express-chauffer' }).catch(() => {}); lecture({ type: 'prechauffer' }).catch(() => {}); return }
    if (!m.id) return
    /* Un logo à la fois. */
    file = file.then(async () => {
      try {
        const r = await traiter(m, p => dire(Object.assign({ id: m.id }, p)))
        dire(Object.assign({ id: m.id }, r), [r.pdf.buffer])
      } catch (err) { dire({ id: m.id, erreur: (err && err.message) || String(err) }) }
    })
  })
  dire({ pret: true })
}
