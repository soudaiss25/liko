import { describe, it, expect } from 'vitest'
import { peutPublier, messageErreurPrix, MESSAGE_PRIX_REQUIS } from '@/lib/produit'

describe('Publication d’un produit', () => {
  it('refuse un prix à 0, vide, absent ou négatif', () => {
    for (const prix_detail of [0, '0', '', null, undefined, -100]) {
      expect(peutPublier({ prix_detail }), String(prix_detail)).toBe(false)
    }
    expect(peutPublier(undefined)).toBe(false)
  })
  it('accepte un prix positif', () => {
    expect(peutPublier({ prix_detail: 1500 })).toBe(true)
    expect(peutPublier({ prix_detail: '1500' })).toBe(true)
  })
  it('traduit le refus de la base, et seulement celui-là', () => {
    expect(messageErreurPrix({ code: '23514', message: 'new row violates check constraint "produits_prix_pour_publier"' })).toBe(MESSAGE_PRIX_REQUIS)
    expect(messageErreurPrix({ message: 'réseau coupé' })).toBeNull()
    expect(messageErreurPrix(null)).toBeNull()
  })
})
