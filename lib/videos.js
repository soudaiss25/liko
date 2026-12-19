/* ─────────── lib/videos.js ───────────
   Les vidéos d'un produit (colonne produits.videos, 3 au maximum) :
   - un fichier court envoyé par l'admin dans le dossier « videos » du stockage ;
   - ou un lien TikTok / YouTube / Instagram (jamais intégré dans la page : simple lien).
   Les contrôles (type, poids, durée, adresse) se font dans le navigateur AVANT l'envoi.
*/

export const BUCKET_VIDEOS = 'videos'
export const MAX_VIDEOS = 3
export const MAX_OCTETS_VIDEO = 20 * 1024 * 1024   // 20 Mo (limite du dossier de stockage)
export const MAX_SECONDES_VIDEO = 30
export const TYPES_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime']

const SITES_AUTORISES = [
  { nom: 'TikTok', hotes: ['tiktok.com'] },
  { nom: 'YouTube', hotes: ['youtube.com', 'youtu.be'] },
  { nom: 'Instagram', hotes: ['instagram.com'] },
]

/* Nom du site d'un lien autorisé (« TikTok »…), ou null s'il n'en fait pas partie.
   L'adresse doit être en https et venir exactement du site (ou d'un de ses sous-domaines :
   « tiktok.com.pirate.fr » est refusé). */
export function siteDuLien(texte) {
  let url
  try { url = new URL((texte || '').trim()) } catch { return null }
  if (url.protocol !== 'https:') return null
  const hote = url.hostname.toLowerCase()
  const site = SITES_AUTORISES.find((s) => s.hotes.some((h) => hote === h || hote.endsWith(`.${h}`)))
  return site ? site.nom : null
}

/* Contrôle d'un lien saisi : { ok: true, url, site } ou { ok: false, erreur } (message en français) */
export function analyserLienVideo(texte) {
  const brut = (texte || '').trim()
  if (!brut) return { ok: false, erreur: 'Colle d\u2019abord le lien de la vidéo.' }
  if (brut.length > 500) return { ok: false, erreur: 'Ce lien est trop long.' }
  const site = siteDuLien(brut)
  if (!site) return { ok: false, erreur: 'Ce lien n\u2019est pas accepté. Colle un lien TikTok, YouTube ou Instagram (qui commence par https://).' }
  return { ok: true, url: new URL(brut).toString(), site }
}

/* Chemin du fichier dans le dossier « videos » à partir de son adresse publique, ou null si ce n'est pas un de nos fichiers */
export function cheminVideoDepuisUrl(url) {
  const repere = `/object/public/${BUCKET_VIDEOS}/`
  const i = (url || '').indexOf(repere)
  return i === -1 ? null : url.slice(i + repere.length)
}
export const estFichierVideo = (url) => cheminVideoDepuisUrl(url) !== null

/* Contrôle rapide d'un fichier (type et poids) : message en français, ou null si tout va bien */
export function erreurFichierVideo(fichier) {
  if (!fichier) return 'Aucune vidéo choisie.'
  if (!TYPES_VIDEO.includes(fichier.type)) return 'Format non accepté. Choisis une vidéo MP4, WebM ou MOV.'
  if (fichier.size > MAX_OCTETS_VIDEO) return 'Vidéo trop lourde : 20 Mo maximum. Raccourcis-la ou envoie un lien TikTok.'
  return null
}

/* Durée d'une vidéo en secondes, lue dans le navigateur sans rien envoyer */
export function dureeVideo(fichier) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    const adresse = URL.createObjectURL(fichier)
    const fin = () => URL.revokeObjectURL(adresse)
    video.preload = 'metadata'
    video.onloadedmetadata = () => { fin(); resolve(video.duration) }
    video.onerror = () => { fin(); reject(new Error('illisible')) }
    video.src = adresse
  })
}

/* Contrôle complet (type, poids, durée) : message en français, ou null si la vidéo est acceptée */
export async function controlerFichierVideo(fichier) {
  const erreur = erreurFichierVideo(fichier)
  if (erreur) return erreur
  try {
    const duree = await dureeVideo(fichier)
    if (Number.isFinite(duree) && duree > MAX_SECONDES_VIDEO) {
      return `Vidéo trop longue : ${MAX_SECONDES_VIDEO} secondes maximum. Raccourcis-la ou envoie un lien TikTok.`
    }
    return null
  } catch {
    return 'Impossible de lire cette vidéo. Essaie un fichier MP4, ou envoie un lien TikTok.'
  }
}

const EXTENSIONS = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }

/* Envoie la vidéo dans le dossier « videos » (<dossier>/<aléatoire>.<ext>) avec une progression en %.
   Renvoie l'adresse publique. On passe par XMLHttpRequest, seul moyen de suivre l'envoi d'un gros fichier. */
export async function envoyerVideoProduit(supabase, fichier, dossier, onProgression = () => {}) {
  const { data: { session } } = await supabase.auth.getSession()
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const racine = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chemin = `${dossier}/${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}.${EXTENSIONS[fichier.type] || 'mp4'}`

  await new Promise((resolve, reject) => {
    const requete = new XMLHttpRequest()
    requete.open('POST', `${racine}/storage/v1/object/${BUCKET_VIDEOS}/${chemin}`)
    requete.setRequestHeader('apikey', cle)
    requete.setRequestHeader('Authorization', `Bearer ${session?.access_token || cle}`)
    requete.setRequestHeader('Content-Type', fichier.type)
    requete.setRequestHeader('Cache-Control', 'max-age=31536000')
    requete.upload.onprogress = (e) => { if (e.lengthComputable) onProgression(Math.round((e.loaded / e.total) * 100)) }
    requete.onload = () => (requete.status >= 200 && requete.status < 300 ? resolve() : reject(new Error(`statut ${requete.status}`)))
    requete.onerror = () => reject(new Error('réseau'))
    requete.send(fichier)
  })

  return supabase.storage.from(BUCKET_VIDEOS).getPublicUrl(chemin).data.publicUrl
}

/* Efface du stockage les fichiers vidéo d'une liste d'adresses (les liens externes sont ignorés) */
export async function supprimerVideosStockage(supabase, urls = []) {
  const chemins = urls.map(cheminVideoDepuisUrl).filter(Boolean)
  if (chemins.length > 0) await supabase.storage.from(BUCKET_VIDEOS).remove(chemins)
}
