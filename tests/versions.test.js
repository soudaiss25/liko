import { describe, it, expect, beforeEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'
import { combinaisonsConfigs, libelleConfig, preparerPrix } from '@/lib/configurations'
import { libelleVariante } from '@/lib/produit'
import { choixSelonMode, modePlusieursVersions, selection, typesDe, versionsDuType, piecesDuType, texteBouton, texteAjoute, bornerQuantite } from '@/lib/versions'
import { ajouterVersions, getPanier, viderPanier } from '@/lib/cart'
import BarreSelection from '@/components/produit/BarreSelection'
import { phraseVersions, InterrupteurVersions } from '@/components/admin/VersionsMultiples'

const produit = { prix_detail: 500, multi_versions: true }
const v = (id, type_version, modele, extra = {}) => ({ id, type_version, modele, disponible: true, prix: null, ...extra })
const versions = [v('1', 'Demi-écran', 'A56'), v('2', 'Demi-écran', 'A26', { prix: 300 }), v('3', 'Plein écran', 'A26'), v('4', 'Plein écran', 'A56', { disponible: false })]

describe('combinaisons Type × Modèle', () => {
  it('4 types × 4 modèles = 16 versions', () => {
    const c = combinaisonsConfigs({ type_version: ['a', 'b', 'c', 'd'], modele: ['A16', 'A26', 'A36', 'A56'] })
    expect(c).toHaveLength(16)
    expect(libelleConfig(c[0])).toBe('a · A16')
    expect(libelleVariante(c[0])).toBe('a · A16')
    expect(phraseVersions(4, 4, 16)).toBe('4 types × 4 modèles = 16 versions créées toutes seules dans le tableau ci-dessous')
  })
  it('des modèles seuls suffisent', () => {
    expect(combinaisonsConfigs({ modele: ['A26', 'A56'] })).toHaveLength(2)
  })
  it('l’interrupteur choisit quelles pastilles comptent', () => {
    const choix = { type_version: ['a'], modele: ['A26'], couleur: ['Noir'] }
    expect(combinaisonsConfigs(choixSelonMode(choix, false))).toEqual([{ etat_produit: null, stockage: null, reseau: null, couleur: 'Noir', taille: null }])
    expect(combinaisonsConfigs(choixSelonMode(choix, true))[0]).toMatchObject({ type_version: 'a', modele: 'A26', couleur: null })
  })
  it('interrupteur décoché : le prix le plus bas tient compte des versions gardées', () => {
    expect(preparerPrix([{ prix: 300, disponible: true }], 500).prixDetail).toBe(300)
  })
})

describe('sélection de plusieurs versions', () => {
  it('compte les pièces et le total (prix propre, sinon prix du produit)', () => {
    const s = selection(versions, produit, { 1: 5, 2: 10, 4: 3 })
    expect(s.pieces).toBe(15)
    expect(s.total).toBe(5 * 500 + 10 * 300)
    expect(texteAjoute(s.lignes)).toBe('Ajouté : 10 × A26, 5 × A56')
  })
  it('précise le type quand la sélection en mélange plusieurs', () => {
    expect(texteAjoute(selection(versions, produit, { 2: 1, 3: 2 }).lignes)).toBe('Ajouté : 1 × Demi-écran A26, 2 × Plein écran A26')
  })
  it('range les types et les modèles, et compte par type', () => {
    expect(typesDe(versions)).toEqual(['Demi-écran', 'Plein écran'])
    expect(versionsDuType(versions, 'Demi-écran').map((x) => x.modele)).toEqual(['A26', 'A56'])
    expect(piecesDuType(versions, { 1: 5, 2: 5, 3: 9 }, 'Demi-écran')).toBe(10)
  })
  it('borne les quantités entre 0 et 999', () => {
    expect([bornerQuantite(-1), bornerQuantite(''), bornerQuantite(1500), bornerQuantite(2.7)]).toEqual([0, 0, 999, 2])
  })
  it('ne s’active que si l’interrupteur est coché et que des versions existent', () => {
    expect(modePlusieursVersions(produit, versions)).toBe(true)
    expect(modePlusieursVersions({ multi_versions: false }, versions)).toBe(false)
    expect(modePlusieursVersions(produit, [{ couleur: 'Noir' }])).toBe(false)
  })
})

describe('bouton d’ajout', () => {
  const html = (pieces) => renderToString(createElement(BarreSelection, { pieces, total: pieces * 500, onAjouter: () => {} }))
  it('est grisé tant que rien n’est choisi', () => {
    expect(html(0)).toContain('Choisis au moins un modèle')
    expect(html(0)).toMatch(/<button[^>]*disabled/)
  })
  it('annonce le nombre d’articles', () => {
    expect(texteBouton(15)).toBe('Ajouter 15 articles au panier')
    expect(html(15)).toContain('Ajouter 15 articles au panier')
    expect(html(15)).not.toMatch(/<button[^>]*disabled/)
  })
})

describe('ajout au panier', () => {
  beforeEach(() => viderPanier())
  it('ajoute une ligne par version et cumule', () => {
    expect(ajouterVersions('p', [{ variante_id: '1', quantite: 2 }, { variante_id: '2', quantite: 0 }, { variante_id: '3', quantite: 1 }])).toBe(true)
    ajouterVersions('p', [{ variante_id: '1', quantite: 998 }])
    expect(getPanier().map((l) => [l.variante_id, l.quantite])).toEqual([['1', 999], ['3', 1]])
  })
  it('refuse de dépasser 50 lignes, sans rien écrire', () => {
    expect(ajouterVersions('p', Array.from({ length: 51 }, (_, i) => ({ variante_id: String(i), quantite: 1 })))).toBe(false)
    expect(getPanier()).toEqual([])
  })
})

describe('interrupteur admin', () => {
  it('décoché par défaut, avec son explication', () => {
    const h = renderToString(createElement(InterrupteurVersions, { actif: false, onChange: () => {} }))
    expect(h).toContain('le client choisit une seule version, comme aujourd')
    expect(h).not.toMatch(/checked=""/)
  })
})
