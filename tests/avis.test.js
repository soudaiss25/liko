import { describe, it, expect } from 'vitest'
import { formatNote, dateRelative, erreurPhotoAvis, texteNombreAvis } from '@/lib/avis'
import { messageWhatsAppClient, messageErreurCommande } from '@/lib/commandes'

describe('avis : affichage', () => {
  it('note en français et nombre d\u2019avis', () => {
    expect(formatNote(4.5)).toBe('4,5')
    expect(formatNote(4)).toBe('4')
    expect(formatNote('3.33')).toBe('3,3')
    expect(texteNombreAvis(12)).toBe('12 avis')
  })
  it('date relative', () => {
    const maintenant = new Date('2026-12-20T12:00:00Z')
    expect(dateRelative('2026-12-20T08:00:00Z', maintenant)).toBe('aujourd\u2019hui')
    expect(dateRelative('2026-12-19T08:00:00Z', maintenant)).toBe('hier')
    expect(dateRelative('2026-12-10T08:00:00Z', maintenant)).toBe('il y a 10 jours')
    expect(dateRelative('2026-09-01T08:00:00Z', maintenant)).toBe('il y a 3 mois')
    expect(dateRelative('2024-12-01T08:00:00Z', maintenant)).toBe('il y a 2 ans')
  })
  it('photo : seuls JPEG, PNG et WebP sont acceptés', () => {
    expect(erreurPhotoAvis({ type: 'image/webp' })).toBeNull()
    expect(erreurPhotoAvis({ type: 'image/gif' })).toMatch(/Format non accepté/)
  })
})

describe('avis : messages', () => {
  it('chaque code d\u2019erreur de la base a un message en français', () => {
    for (const code of ['AVIS_COMMANDE_NON_LIVREE', 'AVIS_PRODUIT_HORS_COMMANDE', 'AVIS_NOTE_INVALIDE', 'AVIS_TEXTE_TROP_LONG',
      'AVIS_TROP_DE_PHOTOS', 'AVIS_PHOTO_INVALIDE', 'AVIS_DEJA_DONNE', 'AVIS_STATUT_INVALIDE', 'AVIS_INTROUVABLE']) {
      expect(messageErreurCommande({ message: code })).not.toMatch(/Une erreur est survenue/)
    }
  })
  it('le message WhatsApp d\u2019une commande livrée invite à donner son avis, avec le lien de suivi', () => {
    const m = messageWhatsAppClient({ statut: 'livree', numero: 12, client: { nom: 'Amina' }, code_suivi: 'abc123abc123abc123abc123', montant_total: 5000 })
    expect(m).toContain('Donne ton avis et partage une photo : ')
    expect(m).toContain('/suivi/abc123abc123abc123abc123')
    expect(m.match(/\/suivi\//g)).toHaveLength(1)
  })
})
