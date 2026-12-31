import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

/* La livraison est comprise dans le prix (mission 24b) : les textes ne doivent plus annoncer de frais en plus */
const lire = (chemin) => readFileSync(chemin, 'utf8').replace(/\s+/g, ' ')

describe('livraison incluse dans le prix', () => {
  it('commande, panier, conditions de vente et fiche produit le disent', () => {
    expect(lire('app/commande/page.js')).toContain("'Livraison incluse'")
    expect(lire('app/commande/page.js')).toContain("'Incluse'")
    expect(lire('app/panier/page.js')).toContain('Livraison incluse sur les 3 îles.')
    expect(lire('app/conditions-de-vente/page.js')).toContain('Le prix affiché comprend la livraison sur les trois îles (Grande Comore, Anjouan, Mohéli).')
    expect(lire('app/produits/[id]/page.js')).toContain('Livraison incluse</p>')
  })

  it('plus aucun texte n’annonce une livraison offerte ou à payer en plus', () => {
    const fichiers = ['app/commande/page.js', 'app/panier/page.js', 'app/conditions-de-vente/page.js', 'app/suivi/[code]/page.js', 'lib/paiement.js', 'components/admin/FormulaireProduit.js']
    for (const f of fichiers) {
      expect(lire(f), f).not.toMatch(/Offerte|offerte|Frais par téléphone|frais dépendent|frais de livraison|[Ll]ivraison (à payer|se paie)/)
    }
  })
})
