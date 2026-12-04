// Le relais /olda-bat vers BAT Studio (worker/relais-bat.js) : seulement sur l'adresse de l'équipe, et seulement avec un
// jeton de l'application Access de l'équipe. Même fichier dans chaque appli OLDA qui a un relais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { relaisBat, jetonAccessValide, AUD_EQUIPE } from '../worker/relais-bat.js';

const HOTE = 'logo.myolda.com';
const paire = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const { publicKey, privateKey } = await paire();
const cles = [{ ...(await crypto.subtle.exportKey('jwk', publicKey)), kid: 'k1' }];
const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jeton = async (charge, cle = privateKey, kid = 'k1') => {
  const t = b({ alg: 'RS256', kid }) + '.' + b(charge);
  return t + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cle, new TextEncoder().encode(t))).toString('base64url');
};
const maintenant = Math.floor(Date.now() / 1000);
const bon = { iss: 'https://restless-fire-b92f.cloudflareaccess.com', aud: [AUD_EQUIPE], exp: maintenant + 600, nbf: maintenant - 10 };

function bat() {
  const vus = [];
  return { vus, fetch: async (r) => { vus.push(r); return new Response('bat'); } };
}
const appel = async (adresse, entetes = {}, env = { BAT: bat() }) => [await relaisBat(new Request(adresse, { headers: entetes }), env, HOTE, { cles }), env.BAT];

test('relais : un jeton de l\'équipe passe, vers bat.myolda.com, requête et cookie compris', async () => {
  const [r, b] = await appel(`https://${HOTE}/olda-bat/api/notifs?x=1`, { 'Cf-Access-Jwt-Assertion': await jeton(bon) });
  assert.equal(r.status, 200);
  assert.equal(b.vus[0].url, 'https://bat.myolda.com/api/notifs?x=1');
  const [r2] = await appel(`https://${HOTE}/olda-bat/api/notifs`, { Cookie: 'a=1; CF_Authorization=' + (await jeton(bon)) });
  assert.equal(r2.status, 200, 'le cookie Access suffit');
});

test('relais : sans Access, rien ne passe', async () => {
  const autre = (await paire()).privateKey;
  const cas = {
    'sans jeton': {},
    'jeton faux': { 'Cf-Access-Jwt-Assertion': 'n.importe.quoi' },
    'expiré': { 'Cf-Access-Jwt-Assertion': await jeton({ ...bon, exp: maintenant - 1 }) },
    'autre application (olda-laser, clients)': { 'Cf-Access-Jwt-Assertion': await jeton({ ...bon, aud: ['34dadb195385afd0e3e5b7e54569133ddfbb21b02688d35c7edb92ccd5243c8c'] }) },
    'autre équipe': { 'Cf-Access-Jwt-Assertion': await jeton({ ...bon, iss: 'https://autre.cloudflareaccess.com' }) },
    'mauvaise signature': { 'Cf-Access-Jwt-Assertion': await jeton(bon, autre) },
    'clé inconnue': { 'Cf-Access-Jwt-Assertion': await jeton(bon, privateKey, 'k9') },
  };
  for (const [nom, h] of Object.entries(cas)) {
    const [r, b] = await appel(`https://${HOTE}/olda-bat/api/settings`, h);
    assert.equal(r.status, 403, nom);
    assert.equal(b.vus.length, 0, nom);
  }
});

test('relais : seulement sur l\'adresse de l\'équipe, et seulement /api/', async () => {
  const j = { 'Cf-Access-Jwt-Assertion': await jeton(bon) };
  for (const a of [`https://x.dockbear.workers.dev/olda-bat/api/settings`, `https://abc123-x.dockbear.workers.dev/olda-bat/api/settings`, `https://evil.myolda.com/olda-bat/api/settings`, `https://${HOTE}/olda-bat/valider/abc`, `https://${HOTE}/olda-bat/`]) {
    const [r, b] = await appel(a, j);
    assert.equal(r.status, 404, a);
    assert.equal(b.vus.length, 0, a);
  }
});

test('relais : en local, sans Access', async () => {
  const [r, b] = await appel('http://localhost:8787/olda-bat/api/notifs');
  assert.equal(r.status, 200);
  assert.equal(b.vus[0].url, 'https://bat.myolda.com/api/notifs');
});

test('jeton : l\'audience de l\'équipe est exigée', async () => {
  assert.equal(await jetonAccessValide(await jeton(bon), { cles }), true);
  assert.equal(await jetonAccessValide(await jeton(bon), { cles, aud: '' }), false);
});
