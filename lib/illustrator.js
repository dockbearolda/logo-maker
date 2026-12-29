/* ================================================ LE PDF OUVERT DANS ILLUSTRATOR
   29 décembre 2026 : « quand je l'ouvre sur Illustrator ça ajoute un carré
   transparent ; ce que je veux, c'est soit du vectoriel, soit une image ».
   Mesuré dans Illustrator 2026, dix écritures du PDF essayées : TOUTE image
   d'un PDF s'y ouvre en groupe d'écrêtage, un rectangle vide autour d'elle, et
   tout dégradé en « objet non natif », qu'on ne peut pas modifier. Rien dans la
   page n'y change quoi que ce soit.
   Mais un PDF peut porter le document d'Illustrator lui-même (`/PieceInfo`,
   comme tout .ai) : quand il est là, c'est lui qu'Illustrator ouvre. On y écrit
   donc le même dessin dans sa langue (le format d'Illustrator 10, du texte) :
   une image seule sur son calque, ou des tracés remplis de vrais dégradés. Le
   RIP, le BAT, Aperçu et Chrome lisent la page, comme avant.
   LE POIDS NE BOUGE PAS : le document se lit en morceaux (`AIPrivateData1`,
   `2`…), et les pixels en sont un — le flux de l'image de la page, le même
   objet, écrit une seule fois.
   QUI RÉÉCRIT LA PAGE RETIRE `/PieceInfo` (ou le refait) : sinon Illustrator
   ouvrirait le logo d'avant. */
const nombre = v => {
  const r = Math.round(v * 1000) / 1000
  return Object.is(r, -0) ? '0' : String(r)
}
/* Une date fixe : le même logo donne le même fichier, octet pour octet. */
const DATE = '(D:20261229000000Z)'

/* LE DESSIN D'UNE PAGE, tel que lib/pdf-vectoriel.js l'écrit, en objets : sa
   couleur (« c m j n k », ou « /Pattern cs /D0 scn »), son chemin, `f` ou `f*`. */
export function lireDessin(contenu) {
  const objets = []
  let o = { traits: [] }
  for (const ligne of contenu.split('\n')) {
    const mots = ligne.trim().split(/\s+/), op = mots.pop()
    if (op === 'k') o.encre = mots.join(' ')
    else if (op === 'scn') o.motif = Number(mots[mots.length - 1].slice(2))
    else if (op === 'f' || op === 'f*') { if (o.traits.length) objets.push(Object.assign(o, { pair: op === 'f*' })); o = { traits: [] } }
    else if ('mlch'.includes(op) && op) o.traits.push([op, ...mots.map(Number)])
  }
  return objets
}

/* UN CHEMIN. Un point où la courbe passe droit est lisse (`c`), les autres sont
   des coins (`C`, `L`) : ses poignées restent liées quand on le déplace. */
function chemins(traits) {
  const boucles = []
  for (const t of traits) t[0] === 'm' ? boucles.push([t]) : t[0] !== 'h' && boucles.length && boucles[boucles.length - 1].push(t)
  return boucles.filter(b => b.length > 1).map(b => {
    const fin = t => t.slice(-2)
    if (String(fin(b[b.length - 1])) !== String(fin(b[0]))) b.push(['l', ...fin(b[0])])
    return b.map((t, i) => {
      if (t[0] === 'm') return t.slice(1).map(nombre).join(' ') + ' m'
      const suite = b[i + 1] || b[1]
      let lisse = false
      if (t[0] === 'c' && suite[0] === 'c') {
        const [x, y] = fin(t), ax = x - t[3], ay = y - t[4], bx = suite[1] - x, by = suite[2] - y, l = Math.hypot(ax, ay) * Math.hypot(bx, by)
        lisse = l > 0 && (ax * bx + ay * by) / l > 0.9998
      }
      return t.slice(1).map(nombre).join(' ') + ' ' + (lisse ? t[0] : t[0].toUpperCase())
    }).join('\r')
  })
}

/* LA BOÎTE D'UNE FORME, au plus juste : une courbe s'arrête à ses extrêmes, pas à
   ses poignées. */
function boiteDe(traits) {
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  const voir = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y) }
  let x = 0, y = 0
  for (const t of traits) {
    if (t[0] === 'h') continue
    if (t[0] === 'c') {
      const X = [x, t[1], t[3], t[5]], Y = [y, t[2], t[4], t[6]]
      const en = (p, u) => (1 - u) ** 3 * p[0] + 3 * (1 - u) ** 2 * u * p[1] + 3 * (1 - u) * u * u * p[2] + u ** 3 * p[3]
      for (const p of [X, Y]) {
        const A = p[3] - 3 * p[2] + 3 * p[1] - p[0], B = 2 * (p[2] - 2 * p[1] + p[0]), C = p[1] - p[0], D = Math.sqrt(Math.max(0, B * B - 4 * A * C))
        for (const u of Math.abs(A) < 1e-9 ? [-C / (B || 1)] : [(-B + D) / (2 * A), (-B - D) / (2 * A)]) if (u > 0 && u < 1) voir(en(X, u), en(Y, u))
      }
    }
    x = t[t.length - 2]; y = t[t.length - 1]
    voir(x, y)
  }
  return b
}

/* UN DÉGRADÉ : `{ rond, de: [x, y], a: [x, y], rayon, arrets: [[part, 'c m j n']…] }`,
   en points de la page. Droit, ses arrêts s'écrivent du dernier au premier ;
   rond, dans l'ordre. */
const definir = (g, i) => '%AI5_BeginGradient: (D' + i + ')\r(D' + i + ') ' + (g.rond ? 1 : 0) + ' ' + g.arrets.length + ' 0 0 Bd\r[\r'
  + (g.rond ? g.arrets : g.arrets.slice().reverse()).map(([p, encre]) => encre + ' 1 50 ' + nombre(p * 100) + ' %_BS\r%_' + encre + ' 1 50 ' + nombre(p * 100) + ' Bs\r').join('')
  + 'BD\r%AI5_EndGradient\r'
/* SA PLACE SE DIT EN PARTS DE LA BOÎTE DE LA FORME (relu dans Illustrator 2026) :
   - droit : le départ et la longueur, en parts de la boîte vue le long du
     dégradé ;
   - rond : l'écart au milieu, en parts de sa largeur et de sa hauteur (vers le
     bas), et le rayon, en parts de la distance au coin en bas à droite sur √2. */
const part = v => String(Math.round(v * 1e6) / 1e6 || 0)
function poser(g, i, [x0, y0, x1, y1]) {
  const l = x1 - x0 || 1, h = y1 - y0 || 1, mx = (x0 + x1) / 2, my = (y0 + y1) / 2
  const place = (...v) => '1 (D' + i + ') ' + v.map(part).join(' ') + ' 1 0 0 1 0 0 Bg\rf\r0 BB\r'
  if (g.rond) {
    /* Pile sur un coin, l'unité serait nulle : un millième à côté. */
    let dx = g.de[0] - mx, dy = g.de[1] - my
    const unite = () => Math.hypot(l / 2 - dx, h / 2 + dy) / Math.SQRT2
    if (unite() < 1e-3 * Math.max(l, h)) dx *= 0.998
    return 'Bb\r0 0 0 0 Bh\r' + place(dx / l, -dy / h, 0, g.rayon / unite())
  }
  const dx = g.a[0] - g.de[0], dy = g.a[1] - g.de[1], long = Math.hypot(dx, dy) || 1, c = dx / long, s = dy / long
  const etendue = Math.abs(l * c) + Math.abs(h * s) || 1, debut = mx * c + my * s - etendue / 2
  return 'Bb\r' + place((g.de[0] * c + g.de[1] * s - debut) / etendue, 0, Math.atan2(dy, dx) * 180 / Math.PI, long / etendue)
}

function forme(o, motifs) {
  const boucles = chemins(o.traits), g = o.motif === undefined ? null : motifs[o.motif]
  if (!boucles.length) return ''
  const dit = (g ? '0 g' : o.encre + ' k') + '\r' + (o.pair ? 1 : 0) + ' XR\r'
  const plein = g ? poser(g, o.motif, boiteDe(o.traits)) : 'f\r'
  const trace = boucles.map(b => b + '\r' + plein).join('')
  return boucles.length > 1 ? '*u\r' + dit + trace + '*U\r' : dit + trace
}

/* LE DOCUMENT, en morceaux : des textes, et `PIXELS` là où viennent ceux de
   l'image (ses encres, puis son opacité). `image` : { largeur, hauteur, opaque },
   pleine page ; `dessin` : ce qui se peint par-dessus (`lireDessin`). */
export const PIXELS = Symbol('pixels')
/* Un plan de travail va de 1 à 16 383 points ; hors de là, Illustrator refuse le
   fichier : le PDF n'a que sa page. */
const PLAN_MAX = 16383
export function document({ W, H, image = null, dessin = '', motifs = [] }) {
  if (Math.min(W, H) < 1 || Math.max(W, H) > PLAN_MAX) return null
  const w = nombre(W), h = nombre(H)
  /* D'où Illustrator place le plan de travail : ainsi son coin tombe sur 0, 0. */
  const repere = (Math.floor(Math.ceil(W) / 2) + 0.5) + ' ' + nombre(H - Math.floor(Math.ceil(H) / 2) - 0.5)
  const entete = '%!PS-Adobe-3.0 \r%%Creator: Adobe Illustrator(R) 10.0\r%%AI8_CreatorVersion: 10.0\r%%Title: (Logo)\r'
    + '%%BoundingBox: 0 0 ' + Math.ceil(W) + ' ' + Math.ceil(H) + '\r%%HiResBoundingBox: 0 0 ' + w + ' ' + h + '\r'
    + '%%DocumentProcessColors: Cyan Magenta Yellow Black\r%AI5_FileFormat 6.0\r%AI3_ColorUsage: Color\r'
    + '%AI3_TemplateBox: ' + repere + ' ' + repere + '\r%AI3_DocumentPreview: None\r%AI5_ArtSize: ' + w + ' ' + h + '\r'
    + '%AI5_RulerUnits: 1\r%AI9_ColorModel: 2\r%AI5_ArtFlags: 0 0 0 1 0 0 1 0 0\r%AI5_TargetResolution: 800\r%AI5_NumLayers: 1\r'
    + '%%PageOrigin:0 0\r%%EndComments\r'
  const degrades = motifs.length ? '%AI5_Begin_NonPrinting\rNp\r' + motifs.length + ' Bn\r' + motifs.map(definir).join('') + '%AI5_End_NonPrinting--\r' : ''
  const debut = entete + '%%BeginProlog\r%%EndProlog\r%%BeginSetup\r' + degrades + '%%EndSetup\r'
    + '%AI5_BeginLayer\r1 1 1 1 0 0 1 0 79 128 255 0 50 0 Lb\r(Logo) Ln\r0 A\r0 Xw\r0 O\r0 1 0 0 0 Xy\r0 J 0 j 1 w 10 M []0 d\r'
  const formes = lireDessin(dessin).map(o => forme(o, motifs)).join('')
  const fin = formes + 'LB\r%AI5_EndLayer--\r%%PageTrailer\rgsave annotatepage grestore showpage\r%%Trailer\r%%EOF\r'
  if (!image) return { entete, morceaux: [debut + fin] }
  const { largeur, hauteur } = image, l = largeur + ' ' + hauteur
  const place = '[ ' + W / largeur + ' 0 0 ' + H / hauteur + ' 0 ' + h + ' ] '
  return { entete, morceaux: [
    debut + '0 XR\r%AI5_File:\r%AI5_BeginRaster\r() 0 XG\r' + place + l + ' 0 Xh\r' + place + '0 0 ' + l + ' ' + l + ' 8 4 ' + (image.opaque ? '0 2' : '1 18') + ' 1 0 4 4 0\r'
      + '%%BeginData: ' + (largeur * hauteur * 4 + 3) + '\rXI\r',
    PIXELS,
    '%%EndData\rXH\r%AI5_EndRaster\rN\r' + fin,
  ] }
}

/* LES OBJETS PDF QUI LE PORTENT, numérotés à partir de `premier` : ce que la page
   doit dire (`page`) et leurs corps. `pixels` : les numéros des flux de l'image. */
export function objetsPdf(doc, premier, pixels = []) {
  if (!doc) return { page: '', objets: [] }
  const flux = t => '<< /Length ' + t.length + ' >>\nstream\n' + t + '\nendstream'
  const textes = [], blocs = []
  for (const m of doc.morceaux) {
    if (m === PIXELS) { blocs.push(...pixels); continue }
    blocs.push(premier + 3 + textes.length)
    textes.push(m)
  }
  return {
    page: '/LastModified ' + DATE + ' /PieceInfo << /Illustrator ' + premier + ' 0 R >> ',
    objets: [
      '<< /LastModified ' + DATE + ' /Private ' + (premier + 1) + ' 0 R >>',
      '<< /AIMetaData ' + (premier + 2) + ' 0 R ' + blocs.map((n, i) => '/AIPrivateData' + (i + 1) + ' ' + n + ' 0 R').join(' ')
        + ' /ContainerVersion 9 /CreatorVersion 10 /NumBlock ' + blocs.length + ' /RoundtripVersion 10 >>',
      flux(doc.entete), ...textes.map(flux),
    ],
  }
}
