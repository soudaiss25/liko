import { describe, it, expect } from 'vitest'
import {
  nettoyerDescription, extraireFicheTelephone, composerDescription, estTelephone, simSansCarte,
} from '@/lib/produit'
import { badgePaiement, detailPaiement, TEXTE_GLOBAL, MODES_LEGAL } from '@/lib/paiement'

describe('nettoyerDescription', () => {
  it('retire la ligne « Titre : … » et le mot « Description : »', () => {
    expect(nettoyerDescription('Titre : iPhone 12 128 Go\nDescription : Écran 6,1 pouces.\nBatterie solide.')).toBe('Écran 6,1 pouces.\nBatterie solide.')
    expect(nettoyerDescription('  titre: Robe\n\ndescription:   Jolie robe')).toBe('Jolie robe')
    expect(nettoyerDescription('Description : Un texte')).toBe('Un texte')
  })
  it('laisse intact un texte normal, même s\u2019il contient ces mots plus loin', () => {
    expect(nettoyerDescription('Belle robe.\nTitre : à garder au milieu')).toBe('Belle robe.\nTitre : à garder au milieu')
    expect(nettoyerDescription(null)).toBe('')
  })
})

describe('téléphones : état et carte SIM dans la description', () => {
  it('compose puis relit les deux lignes normalisées', () => {
    const d = composerDescription({ etat: 'Neuf', sim: 'Wi-Fi uniquement (pas de SIM)', reste: 'Écran 10 pouces.' })
    expect(d).toBe('État : Neuf\nCarte SIM : Wi-Fi uniquement (pas de SIM)\n\nÉcran 10 pouces.')
    expect(extraireFicheTelephone(d)).toEqual({ etat: 'Neuf', sim: 'Wi-Fi uniquement (pas de SIM)', reste: 'Écran 10 pouces.' })
  })
  it('une description sans ces lignes reste telle quelle', () => {
    expect(extraireFicheTelephone('Une jolie robe.')).toEqual({ etat: '', sim: '', reste: 'Une jolie robe.' })
    expect(composerDescription({ etat: '', sim: '', reste: 'Texte' })).toBe('Texte')
  })
  it('seuls les téléphones et tablettes de Tech sont concernés', () => {
    expect(estTelephone('Tech', 'Téléphones')).toBe(true)
    expect(estTelephone('Tech', 'Tablettes')).toBe(true)
    expect(estTelephone('Tech', 'Ordinateurs')).toBe(false)
    expect(estTelephone('Vêtements', 'Téléphones')).toBe(false)
  })
  it('Wi-Fi uniquement = pas de carte SIM', () => {
    expect(simSansCarte('Wi-Fi uniquement (pas de SIM)')).toBe(true)
    expect(simSansCarte('Accepte une carte SIM')).toBe(false)
  })
})

describe('textes de paiement (lib/paiement.js)', () => {
  it('un badge par mode, avec l\u2019avance plafonnée au prix', () => {
    expect(badgePaiement({ mode_paiement: 'integral', prix_detail: 4000 })).toBe('Payé à la commande')
    expect(badgePaiement({ mode_paiement: 'avance', avance_unitaire: 500, prix_detail: 2500 })).toBe('Avance 500 KMF')
    expect(badgePaiement({ mode_paiement: 'avance', avance_unitaire: 9000, prix_detail: 2500 })).toBe('Avance 2\u202f500 KMF')
    expect(badgePaiement({ mode_paiement: 'livraison', prix_detail: 4000 })).toBe('Payé à la réception')
    expect(badgePaiement({ mode_paiement: 'avance', avance_unitaire: null, prix_detail: 4000 })).toBe('Payé à la réception')
  })
  it('la phrase complète dit le vrai mode', () => {
    expect(detailPaiement({ mode_paiement: 'integral', prix_detail: 4000 })).toMatch(/Paiement complet à la commande/)
    expect(detailPaiement({ mode_paiement: 'livraison', prix_detail: 4000 })).toMatch(/Rien à payer à la commande/)
  })
  it('le message global ne promet pas un seul moment de paiement', () => {
    expect(TEXTE_GLOBAL).not.toMatch(/réception|livraison/i)
    expect(MODES_LEGAL).toHaveLength(3)
  })
})
