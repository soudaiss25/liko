'use client'

/* Page d'erreur de dernier recours : une page qui plante affiche ce message en français
   (jamais de détail technique) avec un bouton pour réessayer. */

import { TriangleAlert } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import Bouton from '@/components/ui/Bouton'

export default function Erreur({ reset }) {
  return (
    <main style={{ maxWidth: 440, margin: '0 auto', padding: '64px 16px', textAlign: 'center', color: '#143a4b' }}>
      <Icone icone={TriangleAlert} taille={32} />
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: '16px 0 8px' }}>Quelque chose s&apos;est mal passé</h1>
      <p style={{ fontSize: 16, color: '#587380', margin: '0 0 24px', lineHeight: 1.5 }}>
        La page n&apos;a pas pu s&apos;afficher. Vérifie ta connexion puis réessaie.
      </p>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
        <Bouton variante="principal" onClick={() => reset()}>Réessayer</Bouton>
        <Bouton href="/">Retour à l&apos;accueil</Bouton>
      </div>
    </main>
  )
}
