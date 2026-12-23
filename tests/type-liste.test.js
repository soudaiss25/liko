import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import FormulaireProduit from '@/components/admin/FormulaireProduit'

/* Le formulaire ne lit rien en base pour un nouveau produit ; en modification, seulement les variantes (aucune ici). */
vi.mock('@/lib/supabase-browser', () => ({
  createClient: () => ({ from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }) }),
}))

globalThis.IS_REACT_ACT_ENVIRONMENT = true

let racine, page
const afficher = async (props = {}) => {
  page = document.body.appendChild(document.createElement('div'))
  racine = createRoot(page)
  await act(async () => racine.render(createElement(FormulaireProduit, props)))
}
afterEach(() => { act(() => racine.unmount()); page.remove() })

const champ = (id) => page.querySelector(`#${id}`)
const libelles = () => [...champ('sous_categorie').options].map((o) => o.textContent)
const choisir = (id, valeur) => act(async () => {
  champ(id).value = valeur
  champ(id).dispatchEvent(new Event('change', { bubbles: true }))
})

describe('Type du produit (liste déroulante)', () => {
  it('avec Véhicules, la liste propose les quatre types et « Autre type… »', async () => {
    await afficher()
    await choisir('categorie', 'Véhicules')
    expect(champ('sous_categorie').tagName).toBe('SELECT')
    expect(libelles()).toEqual(['Choisis un type', 'Voiture', 'Moto', 'Scooter', 'Pièces et accessoires', 'Autre type…'])
    expect(champ('sous_categorie').value).toBe('')
  })

  it('ajoute les types déjà utilisés dans la catégorie, sans doublon', async () => {
    await afficher({ produits: [
      { id: 1, nom: 'a', categorie: 'Véhicules', sous_categorie: 'Moto' },
      { id: 2, nom: 'b', categorie: 'Véhicules', sous_categorie: 'Bateau' },
      { id: 3, nom: 'c', categorie: 'Tech', sous_categorie: 'Drones' },
    ] })
    await choisir('categorie', 'Véhicules')
    expect(libelles()).toEqual(['Choisis un type', 'Voiture', 'Moto', 'Scooter', 'Pièces et accessoires', 'Bateau', 'Autre type…'])
  })

  it('choisir Moto remplit le type', async () => {
    await afficher()
    await choisir('categorie', 'Véhicules')
    await choisir('sous_categorie', 'Moto')
    expect(champ('sous_categorie').value).toBe('Moto')
    // La marque ne s'affiche que si le produit a un type
    expect(page.querySelector('[aria-label="Marque"]')).not.toBeNull()
  })

  it('« Autre type… » affiche le champ texte', async () => {
    await afficher()
    await choisir('categorie', 'Véhicules')
    expect(champ('sous_categorie_libre')).toBeNull()
    await choisir('sous_categorie', '__autre')
    expect(champ('sous_categorie_libre').tagName).toBe('INPUT')
  })

  it('changer de catégorie vide le type et met la liste à jour', async () => {
    await afficher()
    await choisir('categorie', 'Véhicules')
    await choisir('sous_categorie', 'Moto')
    await choisir('categorie', 'Adulte')
    expect(champ('sous_categorie').value).toBe('')
    expect(libelles()).toContain('Préservatifs')
    expect(libelles()).not.toContain('Moto')
  })

  it('en modification, un type créé à la main est sélectionné', async () => {
    await afficher({ produit: { id: 9, nom: 'Quad', categorie: 'Véhicules', sous_categorie: 'Quad', prix_detail: 1000, actif: true } })
    expect(champ('sous_categorie').value).toBe('Quad')
    expect(champ('sous_categorie_libre')).toBeNull()
  })

  it('sans suggestion ni type en base, affiche directement le champ texte', async () => {
    await afficher()
    await choisir('categorie', 'Vêtements')
    expect(champ('categorie').value).toBe('Vêtements')
    expect(champ('sous_categorie').tagName).toBe('INPUT')
  })
})
