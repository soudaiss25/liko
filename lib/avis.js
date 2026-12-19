/* ─────────── lib/avis.js ───────────
   Avis clients : petites fonctions partagées (affichage, photos, envoi).
   Tout passe par les fonctions de la base (avis_publics, avis_a_donner, deposer_avis, avis_admin, moderer_avis)
   et par la route serveur /api/avis/photo pour les photos.
*/

import { compresserImage } from '@/lib/photos'

export const MAX_PHOTOS_AVIS = 3
export const MAX_COMMENTAIRE = 1000
export const MAX_OCTETS_PHOTO_AVIS = 5 * 1024 * 1024
export const TYPES_PHOTO_AVIS = ['image/jpeg', 'image/png', 'image/webp']

/* 4.5 → « 4,5 » ; 4 → « 4 » */
export const formatNote = (n) => String(Math.round((Number(n) || 0) * 10) / 10).replace('.', ',')

/* « 1 avis », « 12 avis » */
export const texteNombreAvis = (n) => `${n} avis`

/* Date relative en français : « aujourd'hui », « il y a 3 jours », « il y a 2 mois »… */
export function dateRelative(iso, maintenant = new Date()) {
  const jours = Math.floor((maintenant - new Date(iso)) / 86_400_000)
  if (!(jours >= 0)) return 'aujourd\u2019hui'
  if (jours === 0) return 'aujourd\u2019hui'
  if (jours === 1) return 'hier'
  if (jours < 30) return `il y a ${jours} jours`
  const mois = Math.floor(jours / 30)
  if (mois < 12) return `il y a ${mois} mois`
  const ans = Math.floor(jours / 365)
  return `il y a ${ans} an${ans > 1 ? 's' : ''}`
}

/* Contrôle d'une photo choisie par le client : message en français, ou null si elle est acceptée.
   (La photo est ensuite réduite à 1200 px en WebP avant l'envoi.) */
export function erreurPhotoAvis(fichier) {
  if (!fichier) return 'Aucune photo choisie.'
  if (!TYPES_PHOTO_AVIS.includes(fichier.type)) return 'Format non accepté. Choisis une photo JPEG, PNG ou WebP.'
  return null
}

/* Réduit la photo puis l'envoie à la route serveur. Renvoie son adresse publique.
   Lève une Error dont le message est déjà en français. */
export async function envoyerPhotoAvis(codeSuivi, fichier) {
  const probleme = erreurPhotoAvis(fichier)
  if (probleme) throw new Error(probleme)
  let blob
  try { blob = await compresserImage(fichier) } catch { throw new Error('Cette photo ne peut pas être lue. Essaie-en une autre.') }

  const donnees = new FormData()
  donnees.append('code_suivi', codeSuivi)
  donnees.append('fichier', blob, 'avis.webp')
  let reponse
  try { reponse = await fetch('/api/avis/photo', { method: 'POST', body: donnees }) } catch { throw new Error('Pas de connexion internet. Vérifie ta connexion et réessaie.') }
  const corps = await reponse.json().catch(() => ({}))
  if (!reponse.ok || !corps.url) throw new Error(corps.error || 'La photo n\u2019a pas pu être envoyée. Réessaie.')
  return corps.url
}
