/* ─────────── lib/import/messages.js ───────────
   Les codes d'erreur de l'import de catalogue → des phrases en français.
*/

export const MESSAGE_LIMITE_GRATUITE = 'Limite gratuite atteinte, reprends plus tard : les pages déjà lues sont gardées.'

export const MESSAGES_IMPORT = {
  NON_ADMIN: 'Réservé à l’administrateur. Reconnecte-toi.',
  LIMITE_SITE: 'Beaucoup de pages d’un coup : attends quelques minutes puis reprends.',
  IMAGE_INVALIDE: 'Cette page n’est pas une image lisible.',
  IMAGE_TROP_GROSSE: 'Cette page est trop lourde (4 Mo maximum).',
  LIMITE_GRATUITE: MESSAGE_LIMITE_GRATUITE,
  GOOGLE_SATURE: 'Le service de Google est surchargé. Reprends dans quelques minutes.',
  GOOGLE_LENT: 'Google met trop de temps à répondre. Reprends dans quelques minutes.',
  RESEAU: 'Connexion impossible. Vérifie ton réseau puis reprends.',
  DELAI: 'La lecture a pris trop de temps. Reprends : la page sera relue.',
  CLE_MANQUANTE: 'La clé de l’IA (GEMINI_API_KEY) n’est pas réglée sur le serveur.',
  CLE_REFUSEE: 'Google refuse la demande : vérifie la clé GEMINI_API_KEY.',
  MODELE_INTROUVABLE: 'Le modèle d’IA demandé n’existe pas : vérifie GEMINI_MODEL.',
  REPONSE_ILLISIBLE: 'La réponse de l’IA pour cette page est illisible.',
  ERREUR: 'La lecture a échoué. Réessaie.',
}

export const messageImport = (code) => MESSAGES_IMPORT[code] || MESSAGES_IMPORT.ERREUR
