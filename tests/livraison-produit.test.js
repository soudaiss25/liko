import { describe, it, expect } from 'vitest'
import { livraisonIncluse } from '@/lib/produit'
import { produitAInserer } from '@/components/admin/import/regles'
import { messageWhatsAppClient } from '@/lib/commandes'

describe('Livraison incluse ou en plus, produit par produit', () => {
  it('est incluse tant que rien ne dit le contraire (anciens paniers compris)', () => {
    for (const p of [{}, { livraison_incluse: true }, null, undefined]) expect(livraisonIncluse(p)).toBe(true)
    expect(livraisonIncluse({ livraison_incluse: false })).toBe(false)
  })
  it('l’import suit le réglage, coché par défaut', () => {
    const b = { nom: 'Robe', description: '', couleurs: [], prixVente: 4000, prixAchatKMF: 1320, reference: 'Y1' }
    const reglages = { categorie: 'Vêtements', origine: 'Chine', modePaiement: 'livraison' }
    expect(produitAInserer(b, reglages, []).livraison_incluse).toBe(true)
    expect(produitAInserer(b, { ...reglages, livraisonIncluse: false }, []).livraison_incluse).toBe(false)
  })
  it('le message WhatsApp de confirmation ajoute la ligne des frais seulement si la livraison est en plus', () => {
    const commande = { statut: 'confirmee', numero: 12, montant_total: 5000, client: { nom: 'Amina' } }
    const ligne = 'Frais de livraison : ____ KMF (à payer à la réception).'
    expect(messageWhatsAppClient({ ...commande, livraison_en_plus: true })).toContain(ligne)
    expect(messageWhatsAppClient({ ...commande, livraison_en_plus: false })).not.toContain(ligne)
    expect(messageWhatsAppClient({ ...commande, statut: 'recue', livraison_en_plus: true })).not.toContain(ligne)
  })
})
