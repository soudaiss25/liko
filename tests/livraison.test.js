import { describe, it, expect } from 'vitest'
import { livraisonEstimee, texteLivraisonEstimee, telephoneLisible } from '@/lib/livraison'
import { phraseQuantiteGroupee } from '@/lib/produit'

describe('Livraison estimée', () => {
  it('va de +15 jours à +30 jours après la commande', () => {
    const { debut, fin } = livraisonEstimee('2026-12-01T10:00:00')
    expect(debut.getFullYear()).toBe(2026)
    expect(debut.getMonth()).toBe(11)
    expect(debut.getDate()).toBe(16)
    expect(fin.getMonth()).toBe(11) // 1er décembre + 30 jours = 31 décembre
    expect(fin.getDate()).toBe(31)
  })

  it('passe correctement sur le mois et l’année suivants', () => {
    const { debut, fin } = livraisonEstimee('2026-12-20T10:00:00')
    expect(debut.getFullYear()).toBe(2027)
    expect(debut.getMonth()).toBe(0)
    expect(debut.getDate()).toBe(4)
    expect(fin.getMonth()).toBe(0)
    expect(fin.getDate()).toBe(19)
  })

  it('écrit la phrase avec les deux dates', () => {
    const t = texteLivraisonEstimee('2026-12-01T10:00:00')
    expect(t).toMatch(/^Livraison estimée entre le .+ et le .+$/)
    expect(t).toContain('2026')
  })

  it('ne dit rien si la date est absente ou invalide', () => {
    expect(texteLivraisonEstimee(undefined)).toBe('')
    expect(texteLivraisonEstimee('pas une date')).toBe('')
  })
})

describe('Téléphone lisible', () => {
  it('met des espaces dans un numéro comorien', () => {
    expect(telephoneLisible('+2693456789')).toBe('+269 345 67 89')
  })
  it('laisse tel quel ce qui n’est pas un numéro reconnu', () => {
    expect(telephoneLisible('abc')).toBe('abc')
    expect(telephoneLisible('')).toBe('')
  })
})

describe('Phrase des pièces achetées d’un coup', () => {
  it('donne l’exemple calculé avec les vrais prix', () => {
    const p = { prix_detail: 2000, prix_gros: 10000, qte_min_gros: 10 }
    const phrase = phraseQuantiteGroupee(p)
    expect(phrase).toContain('10 pièces d\'un coup')
    expect(phrase.replace(/\s/g, ' ')).toContain('1 000 KMF la pièce au lieu de 2 000')
  })
  it('est vide sans prix par quantité', () => {
    expect(phraseQuantiteGroupee({ prix_detail: 2000, prix_gros: null, qte_min_gros: null })).toBe('')
  })
})
