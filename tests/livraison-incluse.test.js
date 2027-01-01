import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/* La livraison est comprise dans le prix par défaut (mission 24b) ; l'admin peut décocher produit par produit (mission 27) */
const lire = (chemin) => readFileSync(chemin, 'utf8').replace(/\s+/g, ' ')

describe('livraison incluse dans le prix', () => {
  it('commande, panier, conditions de vente et fiche produit le disent', () => {
    expect(lire('app/commande/page.js')).toContain("'Livraison incluse'")
    expect(lire('app/commande/page.js')).toContain("'Incluse'")
    expect(lire('app/commande/page.js')).toContain('En plus, annoncée avant')
    expect(lire('app/panier/page.js')).toContain('Livraison incluse sur les 3 îles.')
    expect(lire('app/conditions-de-vente/page.js')).toContain('Sauf mention contraire sur la fiche du produit, le prix affiché comprend la livraison sur les trois îles (Grande Comore, Anjouan, Mohéli).')
    expect(lire('app/produits/[id]/page.js')).toContain("livraisonIncluse(produit) ? 'Livraison incluse' : 'Livraison en plus")
  })

  it('plus aucun texte n’annonce une livraison offerte', () => {
    const fichiers = ['app/commande/page.js', 'app/panier/page.js', 'app/conditions-de-vente/page.js', 'app/suivi/[code]/page.js', 'lib/paiement.js', 'components/admin/FormulaireProduit.js']
    for (const f of fichiers) {
      expect(lire(f), f).not.toMatch(/Offerte|offerte|Frais par téléphone|frais dépendent/)
    }
  })
})
