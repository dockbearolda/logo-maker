// Enregistrer sur le poste : la fenêtre commune du Dashboard (9 décembre 2026, « on choisit le dossier où on veut l'enregistrer »)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const studio = readFileSync(new URL('./studio-detourage.js', import.meta.url), 'utf8')
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')

test('la page charge la fenêtre Enregistrer du Dashboard', () => {
  assert.match(html, /olda-dashboard\.dockbear\.workers\.dev\/enregistrer\.js/)
})

test('le logo part par oldaEnregistrer, Annuler ne fait rien partir', () => {
  assert.match(studio, /window\.oldaEnregistrer\(\{ titre: 'Enregistrer le logo', quoi: E\.nom \|\| '', fichiers: \[\{ nom, octets: new Uint8Array\(await blob\.arrayBuffer\(\)\) \}\], appli: 'logo-maker' \}\)/)
  const sortir = studio.slice(studio.indexOf('async function sortir('), studio.indexOf('async function sortir(') + 400)
  assert.match(sortir, /if \(!ou\) return toast\('Pas enregistré : tu as annulé, rien n\\'est parti\.'\)/)
  assert.equal((studio.match(/await sortir\(blob, nom, quoi\)/g) || []).length, 2, 'le tracé et le détouré')
  assert.doesNotMatch(studio.replace(/export async function telecharger[\s\S]*?\n\}/, ''), /\.download\s*=/, 'plus de lien de téléchargement ailleurs')
})

test('le bouton dit Enregistrer', () => {
  assert.match(studio, /: E\.pont \? 'Renvoyer au BAT' : 'Enregistrer'/)
})
