import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

/* Les colonnes du fournisseur sont internes : aucune page ni composant client ne doit les lire. */
const INTERNES = /reference_fournisseur|couleurs_fournisseur|reference_couleur/
const AUTORISES = [
  'components/admin/', 'components/espace/AAcheter.js', 'lib/import/',
]

const fichiers = (dossier) => fs.readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
  const chemin = `${dossier}/${e.name}`
  return e.isDirectory() ? fichiers(chemin) : /\.js$/.test(e.name) ? [chemin] : []
})
const code = ['app', 'components', 'lib'].flatMap(fichiers)

describe('Colonnes internes du fournisseur', () => {
  it('ne sont citées que dans l’admin, l’import et la liste d’achat du collaborateur', () => {
    const fautifs = code.filter((f) => !AUTORISES.some((a) => f.startsWith(a)) && INTERNES.test(fs.readFileSync(path.resolve(f), 'utf8')))
    expect(fautifs).toEqual([])
  })
  it('aucun select(\'*\') sur les produits', () => {
    const fautifs = code.filter((f) => /from\('produits'\)\s*\.select\(\s*(['"`]\*['"`])?\s*\)/.test(fs.readFileSync(path.resolve(f), 'utf8')))
    expect(fautifs).toEqual([])
  })
})
