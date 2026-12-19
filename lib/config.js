/* ─────────── lib/config.js ───────────
   Réglages de la boutique, à un seul endroit.
*/

/* Numéro WhatsApp du service client, au format international (le "+" est facultatif ici :
   les liens wa.me utilisent WHATSAPP_CHIFFRES, sans le "+"). Laisse vide pour cacher
   automatiquement les boutons "Écrire au service client". */
export const WHATSAPP_SERVICE = '+2693797674'

/* Le même numéro, chiffres seulement : c'est le format qu'attend wa.me ("2693797674") */
export const WHATSAPP_CHIFFRES = WHATSAPP_SERVICE.replace(/\D/g, '')

export const NOM_BOUTIQUE = 'Liko'

/* Rayon « Adulte » : à false, il devient totalement invisible côté client (catégorie, produits, recherche, sitemap, fiche en 404) */
export const RAYON_ADULTE_ACTIF = true

/* E-mail de contact affiché dans les pages légales. Laisse vide : la ligne d'e-mail est alors masquée. */
export const EMAIL_CONTACT = ''

/* Délai affiché au client (tous les produits sont achetés après commande) */
/* Délai de livraison : minimum et maximum, en jours après la commande */
export const DELAI_JOURS = { min: 15, max: 30 }
export const DELAI_LIVRAISON = `${DELAI_JOURS.min} à ${DELAI_JOURS.max} jours`

/* Numéros où le client envoie son avance (mobile money). Vides pour l'instant : l'interface
   affiche alors "numéro communiqué par notre équipe sur WhatsApp". */
export const NUMEROS_PAIEMENT = { huri_money: '', mvola: '' }
