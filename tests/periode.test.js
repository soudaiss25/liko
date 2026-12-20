import { describe, it, expect } from 'vitest'
import {
  lireDate, versISO, periodeRapide, periodeValide, textePeriode, texteLivraisonPrevue, DELAIS_RAPIDES,
} from '@/lib/periode'
import { texteLivraisonClient } from '@/lib/livraison'
import { messageWhatsAppClient, messageErreurCommande } from '@/lib/commandes'

const aujourdhui = new Date(2026, 11, 20) // 20 déc. 2026

describe('période de livraison', () => {
  it('lit et écrit AAAA-MM-JJ sans décalage de fuseau', () => {
    expect(versISO(lireDate('2027-01-05'))).toBe('2027-01-05')
    expect(lireDate('pas une date')).toBeNull()
  })
  it('les 3 choix rapides partent d\u2019aujourd\u2019hui', () => {
    expect(DELAIS_RAPIDES.map((d) => d.label)).toEqual(['7 à 15 jours', '15 à 30 jours', '1 à 2 mois'])
    expect(periodeRapide(DELAIS_RAPIDES[0], aujourdhui)).toEqual({ debut: '2026-12-27', fin: '2027-01-04' })
    expect(periodeRapide(DELAIS_RAPIDES[2], aujourdhui)).toEqual({ debut: '2027-01-19', fin: '2027-02-18' })
  })
  it('valide : deux dates, fin après début, pas dans le passé, au plus un an', () => {
    expect(periodeValide('2027-01-05', '2027-01-20', aujourdhui)).toBe(true)
    expect(periodeValide('2026-12-20', '2026-12-20', aujourdhui)).toBe(true)
    expect(periodeValide('', '2027-01-20', aujourdhui)).toBe(false)
    expect(periodeValide('2027-01-20', '2027-01-05', aujourdhui)).toBe(false)
    expect(periodeValide('2026-12-19', '2027-01-05', aujourdhui)).toBe(false)
    expect(periodeValide('2027-01-05', '2028-01-05', aujourdhui)).toBe(false)
  })
  it('textes : « du 5 au 20 janvier », aperçu court, changement de mois ou d\u2019année', () => {
    expect(textePeriode('2027-01-05', '2027-01-20', { aujourdhui })).toBe('du 5 au 20 janvier 2027')
    expect(textePeriode('2027-01-05', '2027-01-20', { court: true, aujourdhui })).toBe('du 5 janv. au 20 janv. 2027')
    expect(textePeriode('2026-12-28', '2026-12-31', { aujourdhui })).toBe('du 28 au 31 décembre')
    expect(textePeriode('2026-12-28', '2027-01-12', { aujourdhui })).toBe('du 28 décembre 2026 au 12 janvier 2027')
    expect(texteLivraisonPrevue('2026-12-28', '2026-12-31', { aujourdhui })).toBe('Livraison prévue du 28 au 31 décembre')
  })
})

describe('côté client', () => {
  it('période choisie > appel annoncé avant confirmation > estimation pour les anciennes commandes', () => {
    expect(texteLivraisonClient({ statut: 'confirmee', livraison_debut: '2099-01-05', livraison_fin: '2099-01-20' })).toMatch(/^Livraison prévue du 5 au 20 janvier 2099\.$/)
    expect(texteLivraisonClient({ statut: 'recue', livraison_debut: null, livraison_fin: null })).toBe('Le délai te sera annoncé lors de notre appel.')
    expect(texteLivraisonClient({ statut: 'confirmee', created_at: '2026-12-01T10:00:00Z' })).toMatch(/Livraison estimée entre le/)
  })
  it('le message WhatsApp « confirmée » annonce la période', () => {
    const m = messageWhatsAppClient({ statut: 'confirmee', numero: 12, client: { nom: 'Amina' }, montant_total: 5000, livraison_debut: '2099-01-05', livraison_fin: '2099-01-20' })
    expect(m).toContain('est confirmée. Livraison prévue du 5 au 20 janvier 2099. Nous lançons l\'achat de tes produits.')
    const ancien = messageWhatsAppClient({ statut: 'confirmee', numero: 12, client: { nom: 'Amina' }, montant_total: 5000 })
    expect(ancien).toContain('est confirmée. Nous lançons')
  })
  it('les 3 codes d\u2019erreur sont traduits', () => {
    expect(messageErreurCommande({ message: 'DELAI_LIVRAISON_MANQUANT' })).toBe('Choisis le délai de livraison.')
    expect(messageErreurCommande({ message: 'DELAI_LIVRAISON_INVALIDE' })).toBe('Ces dates ne sont pas valides.')
    expect(messageErreurCommande({ message: 'DELAI_NON_MODIFIABLE' })).toBe('Le délai ne peut plus être changé pour cette commande.')
  })
})
