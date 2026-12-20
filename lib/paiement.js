/* ─────────── lib/paiement.js ───────────
   LA seule source des textes de paiement du site (bandeau, accueil, pied de page, cartes, fiche, panier, commande,
   pages légales, descriptions de partage). Il y a 3 modes, choisis produit par produit :
     - « Payé à la commande »  (integral)  : tout le prix avant l'achat, la livraison se paie à la réception ;
     - « Avance X KMF »        (avance)    : une partie avant l'achat, le reste à la livraison ;
     - « Payé à la réception » (livraison) : rien à payer avant, tout à la livraison.
   Aucune phrase globale ne doit promettre un seul mode pour toute la boutique : le mode est propre à chaque produit.
*/

import { paiementDe, paiementParPiece } from '@/lib/avance'

/* Message général, vrai quel que soit le mode : comment on paie (pas quand) */
export const TEXTE_GLOBAL = 'Paiement simple : espèces, Huri Money ou MVola'
export const TEXTE_COURT = 'Paiement simple'
export const TEXTE_GLOBAL_DETAIL = 'Le moment du paiement est indiqué sur chaque produit.'

export const MODES = {
  integral: 'Payé à la commande',
  avance: 'Avance',
  livraison: 'Payé à la réception',
}

const kmf = (n) => Number(n || 0).toLocaleString('fr-FR')

/* Avance par pièce d'un produit (jamais plus que le prix de la pièce) */
const avanceDe = (produit) => Math.round(paiementParPiece(produit, Number(produit?.prix_detail) || 0))

/* Étiquette courte, la même sur toutes les cartes */
export function badgePaiement(produit) {
  const mode = paiementDe(produit)
  if (mode === 'integral') return MODES.integral
  if (mode === 'avance') return `${MODES.avance} ${kmf(avanceDe(produit))} KMF`
  return MODES.livraison
}

/* Phrase complète, pour la fiche produit et les descriptions de partage */
export function detailPaiement(produit) {
  const mode = paiementDe(produit)
  if (mode === 'integral') return 'Paiement complet à la commande. La livraison se paie à la réception.'
  if (mode === 'avance') return `Avance de ${kmf(avanceDe(produit))} KMF par pièce à la commande, le reste à la réception.`
  return 'Rien à payer à la commande : tu paies à la réception.'
}

/* Ton du badge (pour la couleur) */
export const tonPaiement = (produit) => ({ integral: 'bleu', avance: 'or', livraison: 'vert' })[paiementDe(produit)]

/* Les 3 modes, pour les pages légales : mêmes mots que ci-dessus */
export const MODES_LEGAL = [
  { titre: MODES.livraison, texte: 'tu ne paies rien à la commande. Tu paies tout en espèces quand tu reçois ta commande.' },
  { titre: MODES.avance, texte: 'tu paies une partie (indiquée sur la fiche du produit) avant l\u2019achat, puis le reste à la réception.' },
  { titre: MODES.integral, texte: 'tu paies tous tes articles avant l\u2019achat. Seule la livraison se paie à la réception.' },
]
