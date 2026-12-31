/* LE PONT AVEC BAT STUDIO (17 novembre 2026, « ouvrir le logo dégueulasse
   du client depuis le BAT et appliquer ça directement »). Le BAT ouvre
   Logo Maker avec `?bat=<jeton>&depuis=<adresse du BAT>` : le logo arrive
   tout seul, et « Télécharger le PDF » devient « Renvoyer au BAT ».

   Les deux pages ne se parlent pas de fenêtre à fenêtre — l'isolement de
   Logo Maker (COOP same-origin, pour l'IA) coupe le lien avec la page qui
   l'ouvre. Le serveur du BAT fait relais (bat-studio, server/pont.mjs) ; le
   jeton, tiré au hasard, tient lieu de secret.

   Ce qui repart : UN PDF, le même pour la feuille du BAT et pour le RIP —
   sans couche de blanc DTF depuis le 17 novembre 2026 : le RIP la fait. */

/* Les BAT admis : en ligne, et tout BAT local (développement). */
const BAT = ['https://bat-studio.dockbear.workers.dev']
/* Les applis qui peuvent piloter (cadre invisible, messages) : le BAT, aussi par bat.myolda.com, l'adresse de l'équipe derrière
   Cloudflare Access depuis le 25/11/2026 (le pont, lui, passe toujours par l'ancienne adresse : jeton, sans Access), et
   Gabarit OLDA (« Supprimer le fond » et « Ultra HD » sur un logo posé). */
const PILOTES = [...BAT, 'https://bat.myolda.com', 'https://olda-laser.myolda.com']
const local = o => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)

/* L'adresse de la page → { jeton, api } ou null (pas de pont). */
export function pontDepuis(href) {
  let u
  try { u = new URL(href) } catch { return null }
  const jeton = u.searchParams.get('bat') || ''
  const depuis = u.searchParams.get('depuis') || ''
  if (!/^[a-f0-9]{32}$/.test(jeton) || !depuis) return null
  let base
  try { base = new URL(depuis) } catch { return null }
  if (!BAT.includes(base.origin) && !local(base.origin)) return null
  return { jeton, api: base.origin + base.pathname.replace(/\/+$/, '') + '/api/pont/' + jeton }
}

async function erreurDe(r) {
  let j = null
  try { j = await r.json() } catch { /* pas de JSON */ }
  return new Error((j && j.error) || 'Le BAT ne répond pas (' + r.status + ').')
}

/* LE PILOTE (17 novembre 2026, « en un clic sur mon logo, voir
   instantanément les améliorations, sans ouvrir l'app ») : le BAT charge
   Logo Maker dans un cadre invisible, `?pilote=<adresse du BAT>`, et lui
   parle par messages — le logo entre, les PDF sortent (studio-detourage.js,
   `ecouterPilote`). Seul un BAT admis peut piloter. → { origine } ou null. */
export function piloteDepuis(href) {
  let u
  try { u = new URL(href) } catch { return null }
  const depuis = u.searchParams.get('pilote') || ''
  if (!depuis) return null
  let origine
  try { origine = new URL(depuis).origin } catch { return null }
  if (!PILOTES.includes(origine) && !local(origine)) return null
  return { origine }
}

/* LA PAGE QUI ENCADRE LOGO MAKER (Analyser, `&cadre=1`) → son origine, à qui
   dire « prêt » et « renvoyé ». Ce n'est pas forcément celle du pont : sur
   bat.myolda.com, le pont passe par workers.dev (09/12/2026 : le mot visait
   workers.dev, Chrome le jetait, le logo refait ne revenait jamais). Dans
   l'ordre : `&parent=` donné par le BAT, la page qui encadre (Chrome,
   `location.ancestorOrigins`), l'adresse du pont — toujours un BAT admis. */
export function origineParent(href, ancetres = []) {
  let u
  try { u = new URL(href) } catch { return '' }
  const admise = (a) => {
    try { const o = new URL(a).origin; return PILOTES.includes(o) || local(o) ? o : '' } catch { return '' }
  }
  const pont = pontDepuis(href)
  return admise(u.searchParams.get('parent') || '') || admise((ancetres && ancetres[0]) || '') || (pont ? new URL(pont.api).origin : '')
}

/* Le logo envoyé par le BAT, en fichier prêt à ouvrir. */
export async function recevoir(pont) {
  const r = await fetch(pont.api + '/source', { cache: 'no-store' })
  if (!r.ok) throw await erreurDe(r)
  let nom = 'logo'
  try { nom = decodeURIComponent(r.headers.get('X-Nom') || 'logo') } catch { /* nom illisible */ }
  return new File([await r.arrayBuffer()], nom, { type: r.headers.get('Content-Type') || '' })
}

/* Renvoie le logo refait. */
export async function renvoyer(pont, { nom, bat }) {
  /* Piloté : le PDF reste dans la page, le pilote le rend au BAT. */
  if (pont.envoyer) return pont.envoyer({ nom, bat })
  const poser = async (partie, octets) => {
    const r = await fetch(pont.api + '/' + partie, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Nom': encodeURIComponent(nom) },
      body: octets,
    })
    if (!r.ok) throw await erreurDe(r)
  }
  await poser('bat', bat)
}

/* LA DISQUETTE (20 novembre 2026, « quand on est dans Maker on peut à tout
   moment, en cliquant sur la disquette, enregistrer notre travail pour
   reprendre un travail en cours ») : le PDF du moment part dans le dossier
   Dropbox du projet, sous -04_MAKER — le BAT sait lequel, Logo Maker ne
   choisit pas où il écrit. Rien ne se pose sur le BAT. → { chemin } */
export async function enregistrerMaker(pont, { nom, octets }) {
  const r = await fetch(pont.api + '/maker', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Nom': encodeURIComponent(nom) },
    body: octets,
  })
  if (!r.ok) throw await erreurDe(r)
  return r.json()
}

/* L'ENVOI DANS UN BAT (22 novembre 2026, « on peut télécharger le logo ou
   l'intégrer directement dans un BAT, en cours ou nouveau ») : Logo Maker
   ouvert seul. Le PDF fini part sur le serveur du BAT (POST
   /api/pont/envoi), puis le BAT s'ouvre sur `?logo=<jeton>` : on y choisit
   un BAT en cours ou un nouveau, le logo s'y pose à sa largeur imprimée.
   Un BAT local pour l'essayer : localStorage « logoMaker.bat ». */
export function adresseBat() {
  let a = ''
  try { a = localStorage.getItem('logoMaker.bat') || '' } catch { /* stockage fermé */ }
  try { const o = new URL(a).origin; if (BAT.includes(o) || local(o)) return o } catch { /* pas d'adresse locale */ }
  return BAT[0]
}

/* → l'adresse du BAT qui attend ce logo. */
export async function deposerDansBat(base, { nom, octets, largeurMm }) {
  const r = await fetch(base + '/api/pont/envoi', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Nom': encodeURIComponent(nom), ...(largeurMm > 0 ? { 'X-Largeur-Mm': String(Math.round(largeurMm * 10) / 10) } : {}) },
    body: octets,
  })
  if (!r.ok) throw await erreurDe(r)
  const { jeton } = await r.json()
  if (!/^[a-f0-9]{32}$/.test(jeton || '')) throw new Error('Le BAT n\'a pas pris le logo.')
  return base + '/?logo=' + jeton
}
