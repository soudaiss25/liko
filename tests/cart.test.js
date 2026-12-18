import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  getPanier, getPanierCount, ajouterAuPanier, modifierQuantite, retirerDuPanier, viderPanier,
} from '@/lib/cart'

beforeEach(() => localStorage.clear())

describe('Ajouter au panier', () => {
  it('ajoute une nouvelle ligne', () => {
    ajouterAuPanier('robe', 'unite', 2)
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 2 }])
  })
  it('regroupe le même produit dans le même mode (pas de ligne en double)', () => {
    ajouterAuPanier('robe', 'unite', 1)
    ajouterAuPanier('robe', 'unite', 2)
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 3 }])
  })
  it('sépare l\u2019achat à l\u2019unité et l\u2019achat par lot du même produit', () => {
    ajouterAuPanier('robe', 'unite', 1)
    ajouterAuPanier('robe', 'lot', 1)
    expect(getPanier()).toHaveLength(2)
  })
  it('prévient les autres composants de la page (compteur du panier)', () => {
    const ecouteur = vi.fn()
    window.addEventListener('panier-modifie', ecouteur)
    ajouterAuPanier('robe')
    expect(ecouteur).toHaveBeenCalledOnce()
    window.removeEventListener('panier-modifie', ecouteur)
  })
})

describe('Modifier et retirer', () => {
  it('change la quantité d\u2019une ligne', () => {
    ajouterAuPanier('robe', 'unite', 1)
    modifierQuantite('robe', 'unite', 5)
    expect(getPanierCount()).toBe(5)
  })
  it('retire la ligne quand la quantité tombe à 0', () => {
    ajouterAuPanier('robe', 'unite', 1)
    modifierQuantite('robe', 'unite', 0)
    expect(getPanier()).toEqual([])
  })
  it('retire uniquement la ligne visée (bon produit ET bon mode)', () => {
    ajouterAuPanier('robe', 'unite', 1)
    ajouterAuPanier('robe', 'lot', 1)
    retirerDuPanier('robe', 'lot')
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 1 }])
  })
  it('vide tout le panier (après une commande)', () => {
    ajouterAuPanier('robe'); ajouterAuPanier('sneakers')
    viderPanier()
    expect(getPanierCount()).toBe(0)
  })
})

describe('Robustesse', () => {
  it('repart d\u2019un panier vide si le stockage est corrompu', () => {
    localStorage.setItem('salut_panier', 'pas du JSON')
    expect(getPanier()).toEqual([])
  })
})

describe('Variantes (taille / couleur)', () => {
  it('deux variantes du même produit = deux lignes', () => {
    ajouterAuPanier('robe', 'unite', 1, 'v-m')
    ajouterAuPanier('robe', 'unite', 1, 'v-l')
    expect(getPanier()).toEqual([
      { id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-m' },
      { id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-l' },
    ])
  })
  it('regroupe la même variante', () => {
    ajouterAuPanier('robe', 'unite', 1, 'v-m')
    ajouterAuPanier('robe', 'unite', 2, 'v-m')
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 3, variante_id: 'v-m' }])
  })
  it('une ligne sans variante et une ligne avec variante restent séparées', () => {
    ajouterAuPanier('robe', 'unite', 1)
    ajouterAuPanier('robe', 'unite', 1, 'v-m')
    expect(getPanier()).toHaveLength(2)
  })
  it('modifie la quantité de la bonne variante seulement', () => {
    ajouterAuPanier('robe', 'unite', 1, 'v-m')
    ajouterAuPanier('robe', 'unite', 1, 'v-l')
    modifierQuantite('robe', 'unite', 4, 'v-l')
    expect(getPanier().map((l) => l.quantite)).toEqual([1, 4])
    modifierQuantite('robe', 'unite', 0, 'v-m')
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 4, variante_id: 'v-l' }])
  })
  it('retire uniquement la variante visée', () => {
    ajouterAuPanier('robe', 'unite', 1, 'v-m')
    ajouterAuPanier('robe', 'unite', 1, 'v-l')
    retirerDuPanier('robe', 'unite', 'v-m')
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-l' }])
  })
  it('reste compatible avec un panier enregistré avant les variantes', () => {
    localStorage.setItem('salut_panier', JSON.stringify([{ id: 'robe', mode: 'unite', quantite: 2 }]))
    ajouterAuPanier('robe', 'unite', 1)
    expect(getPanier()).toEqual([{ id: 'robe', mode: 'unite', quantite: 3 }])
    modifierQuantite('robe', 'unite', 1)
    expect(getPanierCount()).toBe(1)
    retirerDuPanier('robe', 'unite')
    expect(getPanier()).toEqual([])
  })
  it('compte les pièces de toutes les variantes', () => {
    ajouterAuPanier('robe', 'unite', 2, 'v-m')
    ajouterAuPanier('robe', 'unite', 3, 'v-l')
    expect(getPanierCount()).toBe(5)
  })
})

import { problemeLigne } from '@/lib/cart'

describe('Une ligne du panier est-elle encore achetable ?', () => {
  const robe = { id: 'robe', actif: true, prix_gros: 18000, qte_min_gros: 10 }
  const vM = { id: 'v-m', produit_id: 'robe', taille: 'M', couleur: 'Noir', disponible: true }
  const vL = { id: 'v-l', produit_id: 'robe', taille: 'L', couleur: 'Noir', disponible: false }

  it('produit actif sans variantes : rien à signaler', () => {
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1 }, robe, [])).toBeNull()
  })
  it('produit supprimé ou masqué : n\u2019est plus disponible', () => {
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1 }, undefined, [])).toMatch(/n.est plus disponible/)
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1 }, { ...robe, actif: false }, [])).toMatch(/n.est plus disponible/)
  })
  it('achat par lot devenu impossible', () => {
    expect(problemeLigne({ id: 'robe', mode: 'lot', quantite: 1 }, { ...robe, prix_gros: null }, [])).toMatch(/plusieurs pièces d.un coup/)
  })
  it('variante disponible : rien à signaler', () => {
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-m' }, robe, [vM, vL])).toBeNull()
  })
  it('variante indisponible ou supprimée : signalée', () => {
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-l' }, robe, [vM, vL])).toMatch(/plus disponible/)
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-x' }, robe, [vM, vL])).toMatch(/plus disponible/)
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1, variante_id: 'v-m' }, robe, [])).toMatch(/n.existe plus/)
  })
  it('ancien panier sans variante alors que le produit en a maintenant : signalé', () => {
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1 }, robe, [vM])).toMatch(/plusieurs tailles ou couleurs/)
  })
  it('ignore les variantes des autres produits du panier', () => {
    const autre = { id: 'v-z', produit_id: 'sac', taille: null, couleur: 'Rouge', disponible: true }
    expect(problemeLigne({ id: 'robe', mode: 'unite', quantite: 1 }, robe, [autre])).toBeNull()
  })
})
