import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { createElement } from 'react'

// Le bloc lit l'historique des paiements dans la base : ici, une base factice
vi.mock('@/lib/supabase-browser', () => ({
  createClient: () => ({ rpc: () => Promise.resolve({ data: [] }) }),
}))

import BlocPaiements from '@/components/commande/BlocPaiements'
import { remboursementReste, texteRemboursement } from '@/lib/avance'

const commande = (extra) => ({
  id: 'c1', numero: 12, statut: 'confirmee', montant_total: 10000,
  montant_avance_requis: 2000, montant_avance_recu: 3000, montant_a_rembourser: 1000, montant_rembourse: 0,
  ...extra,
})

const afficher = (c) => renderToString(createElement(BlocPaiements, { commande: c, executer: async () => true, occupe: false }))

describe('Remboursement dû sans annulation', () => {
  it('commande NON annulée avec un remboursement en attente : le bloc est affiché', () => {
    const html = afficher(commande())
    expect(html).toContain('Remboursement à faire')
    expect(html).toMatch(/1\s?000/) // le montant à rendre
    expect(html).toContain('Enregistrer le remboursement')
  })
  it('texte « produit retiré » quand la commande continue', () => {
    expect(texteRemboursement(commande())).toMatch(/Un produit a été retiré de la commande/)
    expect(afficher(commande())).toContain('Un produit a été retiré de la commande')
  })
  it('texte « annulation » quand la commande est annulée', () => {
    const c = commande({ statut: 'annulee' })
    expect(texteRemboursement(c)).toMatch(/Le client a annulé avant que ces produits soient achetés/)
    expect(afficher(c)).toContain('Remboursement à faire')
  })
  it('rien à rendre : pas de formulaire de remboursement', () => {
    const c = commande({ montant_a_rembourser: 0 })
    expect(remboursementReste(c)).toBe(0)
    expect(afficher(c)).not.toContain('Remboursement à faire')
  })
  it('remboursement entièrement fait : affiche « Remboursé » et plus le formulaire', () => {
    const c = commande({ montant_rembourse: 1000 })
    const html = afficher(c)
    expect(html).not.toContain('Enregistrer le remboursement')
    expect(html).toContain('Remboursé')
  })
})
