/* ─────────── lib/livraison.js ───────────
   Petits calculs d'affichage pour le client : date de livraison estimée et numéro de téléphone lisible.
   Tout est calculé ici, en JavaScript : la base n'est pas concernée. */

import { parsePhoneNumberFromString } from 'libphonenumber-js'
import { DELAI_JOURS } from '@/lib/config'
import { formatDate } from '@/lib/commandes'
import { texteLivraisonPrevue } from '@/lib/periode'

/* Fenêtre de livraison : date de commande + 15 jours / + 30 jours (réglage : DELAI_JOURS) */
export function livraisonEstimee(dateCommande, delai = DELAI_JOURS) {
  const debut = new Date(dateCommande)
  const fin = new Date(dateCommande)
  debut.setDate(debut.getDate() + delai.min)
  fin.setDate(fin.getDate() + delai.max)
  return { debut, fin }
}

/* "Livraison estimée entre le 16 déc. 2026 et le 31 déc. 2026" */
export function texteLivraisonEstimee(dateCommande) {
  if (!dateCommande || Number.isNaN(new Date(dateCommande).getTime())) return ''
  const { debut, fin } = livraisonEstimee(dateCommande)
  return `Livraison estimée entre le ${formatDate(debut)} et le ${formatDate(fin)}`
}

/* Phrase de livraison du suivi : la période choisie à la confirmation ; avant la confirmation, on promet l'appel ;
   pour une ancienne commande confirmée sans période, l'estimation calculée. */
export function texteLivraisonClient(commande) {
  if (commande?.livraison_debut && commande?.livraison_fin) return `${texteLivraisonPrevue(commande.livraison_debut, commande.livraison_fin)}.`
  if (commande?.statut === 'recue') return 'Le délai te sera annoncé lors de notre appel.'
  return texteLivraisonEstimee(commande?.created_at)
}

/* "+2693456789" → "+269 345 67 89" (si le numéro n'est pas reconnu, on le laisse tel quel) */
export function telephoneLisible(telephone) {
  if (!telephone) return ''
  const analyse = parsePhoneNumberFromString(String(telephone))
  return analyse ? analyse.formatInternational() : String(telephone)
}
