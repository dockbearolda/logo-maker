// LE RELAIS VERS BAT STUDIO (03/12/2026). La bulle du Dashboard (bulle.js), chargée sur l'adresse myolda.com de l'appli,
// parle à BAT Studio par /olda-bat/api/… : même adresse que la page, donc le cookie Cloudflare Access suit.
// La liaison de service BAT passe à côté de l'Access de bat.myolda.com. Le relais ne répond donc que sur l'adresse de
// l'équipe, et seulement avec un jeton signé par l'application Access de l'équipe. Une adresse oubliée hors Access,
// l'adresse workers.dev ou une préversion ne relaient jamais rien. En local (localhost), pas d'Access : le relais passe.
// Même fichier dans chaque appli OLDA qui a un relais : le modifier partout.
const EQUIPE = 'restless-fire-b92f.cloudflareaccess.com';
// L'application Access de l'équipe (bat, olda, planning, cotes, laser… .myolda.com) : son identifiant (AUD Tag), public
// (il figure dans l'adresse de la page de connexion). Un jeton d'une autre application (olda-laser…) ne passe pas.
export const AUD_EQUIPE = '4ea48e1222d857ac5a5a668a2f2c35f19bc3303e2281a9d0656f952c9411e839';
const b64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export async function jetonAccessValide(jeton, { cles, equipe = EQUIPE, aud = AUD_EQUIPE, maintenant = Date.now() / 1000 } = {}) {
  try {
    if (!aud) return false;
    const [h, p, sig] = String(jeton || '').split('.');
    if (!h || !p || !sig) return false;
    const entete = JSON.parse(new TextDecoder().decode(b64(h))), charge = JSON.parse(new TextDecoder().decode(b64(p)));
    if (entete.alg !== 'RS256') return false;
    const jwk = (cles || []).find((k) => k.kid === entete.kid);
    if (!jwk) return false;
    const cle = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cle, b64(sig), new TextEncoder().encode(h + '.' + p)))) return false;
    return charge.iss === 'https://' + equipe && [].concat(charge.aud ?? []).includes(aud) && Number(charge.exp) > maintenant && (!charge.nbf || Number(charge.nbf) <= maintenant + 60);
  } catch { return false; }
}

const clesEquipe = async () => {
  const r = await fetch(`https://${EQUIPE}/cdn-cgi/access/certs`, { cf: { cacheTtl: 3600, cacheEverything: true } });
  return (await r.json()).keys;
};
const refus = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

// hote : l'adresse myolda.com de l'appli (ex. « chiffrage.myolda.com »). opts.cles : les clés publiques d'Access (essais).
export async function relaisBat(request, env, hote, { cles } = {}) {
  const url = new URL(request.url);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  const chemin = url.pathname.slice('/olda-bat'.length);
  if ((url.hostname !== hote && !local) || !chemin.startsWith('/api/')) return refus(404, 'introuvable');
  if (!local) {
    const jeton = request.headers.get('Cf-Access-Jwt-Assertion') || (/(?:^|; )CF_Authorization=([^;]+)/.exec(request.headers.get('Cookie') || '') || [])[1];
    let ok = false;
    if (jeton) { try { ok = await jetonAccessValide(jeton, { cles: cles || (await clesEquipe()) }); } catch { ok = false; } }
    if (!ok) return refus(403, 'Cloudflare Access requis');
  }
  return env.BAT.fetch(new Request('https://bat.myolda.com' + chemin + url.search, request));
}
