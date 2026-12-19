import { describe, it, expect } from 'vitest'
import {
  emojiPour, flagPour, formatKMF, photoPrincipale, prixPieceEnLot, normaliserTexte,
} from '@/lib/produit'

describe('Emoji de secours (produit sans photo)', () => {
  it('donne l\u2019emoji de la catégorie', () => {
    expect(emojiPour('Chaussures')).toBe('👟')
  })
  it('donne un carton pour une catégorie inconnue ou vide', () => {
    expect(emojiPour('Jardin')).toBe('📦')
    expect(emojiPour(undefined)).toBe('📦')
  })
})

describe('Origine avec drapeau', () => {
  it('ajoute le drapeau d\u2019un pays connu', () => {
    expect(flagPour('Chine')).toBe('🇨🇳 Chine')
  })
  it('laisse un pays inconnu tel quel', () => {
    expect(flagPour('Autre')).toBe('Autre')
  })
})

describe('Affichage des prix en KMF', () => {
  it('sépare les milliers à la française', () => {
    // toLocaleString utilise une espace insécable fine : on compare sans espaces
    expect(formatKMF(18000).replace(/\s/g, '')).toBe('18000')
    expect(formatKMF(18000)).toMatch(/^18\s000$/)
  })
  it('affiche 0 plutôt que planter sur une valeur vide', () => {
    expect(formatKMF(null)).toBe('0')
    expect(formatKMF(undefined)).toBe('0')
  })
})

describe('Photo principale', () => {
  it('prend la 1re photo de la liste', () => {
    expect(photoPrincipale({ images: ['a.webp', 'b.webp'] })).toBe('a.webp')
  })
  it('renvoie null sans photo (l\u2019emoji prendra le relais)', () => {
    expect(photoPrincipale({ images: [] })).toBeNull()
    expect(photoPrincipale({})).toBeNull()
    expect(photoPrincipale(null)).toBeNull()
  })
})

describe('Prix d\u2019une pièce quand on achète le lot', () => {
  it('divise le prix TOTAL du lot par le nombre de pièces', () => {
    // Règle métier : en base, prix_gros = prix du lot complet
    expect(prixPieceEnLot({ prix_gros: 18000, qte_min_gros: 10 })).toBe(1800)
  })
  it('arrondit au KMF près', () => {
    expect(prixPieceEnLot({ prix_gros: 8000, qte_min_gros: 6 })).toBe(1333)
  })
  it('renvoie null si le produit n\u2019est pas vendu par lot', () => {
    expect(prixPieceEnLot({ prix_gros: null, qte_min_gros: null })).toBeNull()
    expect(prixPieceEnLot({ prix_gros: 18000 })).toBeNull()
  })
})

describe('Recherche sans accents ni majuscules', () => {
  it('rend "Boubou Brodé" et "boubou brode" identiques', () => {
    expect(normaliserTexte('Boubou Brodé')).toBe(normaliserTexte('boubou brode'))
  })
  it('gère Mohéli / Moheli (îles écrites avec ou sans accent)', () => {
    expect(normaliserTexte('Mohéli')).toBe('moheli')
  })
  it('enlève les espaces autour et supporte une valeur vide', () => {
    expect(normaliserTexte('  Robe  ')).toBe('robe')
    expect(normaliserTexte(null)).toBe('')
  })
})

import { libelleVariante } from '@/lib/produit'
describe('Libellé d\u2019une variante', () => {
  it('« Taille M · Noir »', () => {
    expect(libelleVariante({ taille: 'M', couleur: 'Noir' })).toBe('Taille M · Noir')
  })
  it('taille seule, couleur seule, ou rien', () => {
    expect(libelleVariante({ taille: 'L', couleur: null })).toBe('Taille L')
    expect(libelleVariante({ taille: null, couleur: 'Rouge' })).toBe('Rouge')
    expect(libelleVariante({})).toBe('')
    expect(libelleVariante(null)).toBe('')
  })
})

import { sousCategoriesDe, CATEGORIES } from '@/lib/produit'

describe('sousCategoriesDe', () => {
  it('Véhicules a 4 sous-catégories', () => {
    expect(sousCategoriesDe('Véhicules')).toEqual(['Voiture', 'Moto', 'Scooter', 'Pièces et accessoires'])
    expect(CATEGORIES).toContain('Véhicules')
  })
  it('une catégorie sans sous-catégorie renvoie une liste vide', () => {
    expect(sousCategoriesDe('Vêtements')).toEqual([])
    expect(sousCategoriesDe(undefined)).toEqual([])
  })
})

import {
  combinaisonsVariantes, planVariantes, resumeCombinaisons, modeTailles, taillesProposees, titreTailles, codeCouleur,
} from '@/lib/produit'

describe('combinaisonsVariantes', () => {
  it('croise les tailles et les couleurs (3 × 2 = 6)', () => {
    const c = combinaisonsVariantes(['S', 'M', 'L'], ['Noir', 'Blanc'])
    expect(c).toHaveLength(6)
    expect(c).toContainEqual({ taille: 'M', couleur: 'Blanc' })
  })
  it('que des tailles ou que des couleurs : une ligne par valeur', () => {
    expect(combinaisonsVariantes(['40', '41'], [])).toEqual([{ taille: '40', couleur: null }, { taille: '41', couleur: null }])
    expect(combinaisonsVariantes([], ['Noir'])).toEqual([{ taille: null, couleur: 'Noir' }])
  })
  it('rien : aucune ligne ; doublons et vides ignorés', () => {
    expect(combinaisonsVariantes([], [])).toEqual([])
    expect(combinaisonsVariantes(['M', ' m ', ''], ['Noir', 'noir'])).toEqual([{ taille: 'M', couleur: 'Noir' }])
  })
})

describe('planVariantes', () => {
  const existantes = [
    { id: '1', taille: 'S', couleur: 'Noir', disponible: true },
    { id: '2', taille: 'M', couleur: 'Noir', disponible: false },
    { id: '3', taille: 'L', couleur: 'Noir', disponible: true },
  ]
  it("n'ajoute que les combinaisons manquantes (sans tenir compte des majuscules) et retire les autres", () => {
    const plan = planVariantes(existantes, combinaisonsVariantes(['s', 'M', 'XL'], ['NOIR']))
    expect(plan.aAjouter).toEqual([{ taille: 'XL', couleur: 'NOIR' }])
    expect(plan.aRetirer.map((v) => v.id)).toEqual(['3'])
  })
  it('une rupture faite à la main reste en rupture si les choix ne bougent pas', () => {
    const initiales = { tailles: ['S', 'M', 'L'], couleurs: ['Noir'] }
    const plan = planVariantes(existantes, combinaisonsVariantes(['S', 'M', 'L'], ['Noir']), initiales)
    expect(plan.aReactiver).toEqual([])
  })
  it('re-choisir une taille retirée remet la combinaison en vente', () => {
    const plan = planVariantes(existantes, combinaisonsVariantes(['S', 'M'], ['Noir']), { tailles: ['S', 'L'], couleurs: ['Noir'] })
    expect(plan.aReactiver.map((v) => v.id)).toEqual(['2'])
  })
})

describe('tailles par catégorie et résumé', () => {
  it('Vêtements : 7 tailles ; Chaussures : pointures 35 à 46 ; Véhicules : aucune', () => {
    expect(taillesProposees('Vêtements')).toEqual(['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'])
    expect(taillesProposees('Chaussures')[0]).toBe('35')
    expect(taillesProposees('Chaussures').at(-1)).toBe('46')
    expect(modeTailles('Véhicules')).toBe('aucune')
    expect(modeTailles('Maison')).toBe('libre')
    expect(titreTailles('Chaussures')).toBe('Pointures disponibles')
  })
  it('phrase de résumé', () => {
    expect(resumeCombinaisons(['S', 'M', 'L'], ['Noir', 'Blanc'])).toBe('6 combinaisons seront proposées aux clients : S, M, L en Noir et Blanc.')
    expect(resumeCombinaisons([], [])).toBe('Aucune taille ni couleur : le client commandera le produit tel quel.')
  })
  it('code couleur sans tenir compte des majuscules, null pour une couleur inconnue', () => {
    expect(codeCouleur('noir')).toBe('#1A1A1A')
    expect(codeCouleur('Violet')).toBeNull()
  })
})

import { variantesAnciennes } from '@/lib/produit'

describe('anciennes données : tailles et couleurs en lignes séparées', () => {
  const anciennes = [
    { id: '1', taille: 'M', couleur: null, disponible: true },
    { id: '2', taille: 'L', couleur: null, disponible: true },
    { id: '3', taille: null, couleur: 'Noir', disponible: true },
  ]
  it('reconnaît ce cas, et seulement celui-là', () => {
    expect(variantesAnciennes(anciennes)).toBe(true)
    expect(variantesAnciennes([{ taille: 'M', couleur: 'Noir' }, { taille: null, couleur: 'Rouge' }])).toBe(false)
    expect(variantesAnciennes([{ taille: 'M', couleur: null }, { taille: 'L', couleur: null }])).toBe(false) // que des tailles : rien à corriger
    expect(variantesAnciennes([])).toBe(false)
  })
  it('un « Enregistrer » transforme les anciennes lignes en combinaisons', () => {
    const voulues = combinaisonsVariantes(['M', 'L'], ['Noir'])
    const plan = planVariantes(anciennes, voulues, { tailles: ['M', 'L'], couleurs: ['Noir'] })
    expect(plan.aAjouter).toEqual([{ taille: 'M', couleur: 'Noir' }, { taille: 'L', couleur: 'Noir' }])
    expect(plan.aRetirer.map((v) => v.id).sort()).toEqual(['1', '2', '3'])
  })
})

import { ordonnerValeurs } from '@/lib/produit'

describe('ordonnerValeurs', () => {
  it("remet les choix dans l'ordre de la liste, les ajouts à la main à la fin", () => {
    expect(ordonnerValeurs(['M', '4 ans', 'S'], ['XS', 'S', 'M', 'L'])).toEqual(['S', 'M', '4 ans'])
    expect(ordonnerValeurs(['blanc', 'Noir'], ['Noir', 'Blanc'])).toEqual(['Noir', 'blanc'])
  })
})

import { correspondAuPublic, publicDepuisAdresse, categorieAvecPublic, libellePublic } from '@/lib/produit'

describe('« Pour qui ? »', () => {
  const femme = { public_cible: 'femme' }, homme = { public_cible: 'homme' }, enfant = { public_cible: 'enfant' }
  const mixte = { public_cible: 'mixte' }, aucun = { public_cible: null }
  it('un produit Mixte sort dans Femme et dans Homme, pas dans Enfant', () => {
    expect(correspondAuPublic(mixte, 'femme')).toBe(true)
    expect(correspondAuPublic(mixte, 'homme')).toBe(true)
    expect(correspondAuPublic(mixte, 'enfant')).toBe(false)
  })
  it('chaque public ne montre que le sien', () => {
    expect(correspondAuPublic(femme, 'femme')).toBe(true)
    expect(correspondAuPublic(femme, 'homme')).toBe(false)
    expect(correspondAuPublic(homme, 'homme')).toBe(true)
    expect(correspondAuPublic(enfant, 'enfant')).toBe(true)
    expect(correspondAuPublic(enfant, 'femme')).toBe(false)
  })
  it('« Tout » montre tout, un produit non précisé n\u2019apparaît que dans Tout', () => {
    expect(correspondAuPublic(aucun, 'tout')).toBe(true)
    expect(correspondAuPublic(aucun, 'femme')).toBe(false)
    expect(correspondAuPublic(femme, undefined)).toBe(true)
  })
  it('l\u2019adresse ?pour= ne laisse passer que les valeurs connues', () => {
    expect(publicDepuisAdresse('femme')).toBe('femme')
    expect(publicDepuisAdresse('mixte')).toBe('tout')
    expect(publicDepuisAdresse('<script>')).toBe('tout')
    expect(publicDepuisAdresse(null)).toBe('tout')
  })
  it('catégories concernées et libellés', () => {
    expect(categorieAvecPublic('Vêtements')).toBe(true)
    expect(categorieAvecPublic('Maison')).toBe(false)
    expect(libellePublic('enfant')).toBe('Enfant')
  })
})
