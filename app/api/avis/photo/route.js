/* ─────────── app/api/avis/photo/route.js ───────────
   Envoi d'UNE photo d'avis (POST, multipart/form-data : code_suivi + fichier).

   Pourquoi une route serveur : les clients n'ont pas le droit d'écrire dans le stockage. Ici on vérifie,
   avec la clé service, que la commande existe et qu'elle est LIVRÉE, puis on range la photo dans
   avis/<id de la commande>/ : la base refuse ensuite toute photo qui n'est pas dans le dossier de SA commande.

   Garde-fous : 10 envois par heure et par adresse IP, JPEG / PNG / WebP, 5 Mo maximum
   (le navigateur réduit déjà la photo à 1200 px en WebP avant l'envoi).
*/

import { createClient } from '@supabase/supabase-js'
import { ipClient, limiter, MESSAGE_LIMITE_HEURE } from '@/lib/limiteur'
import { MAX_OCTETS_PHOTO_AVIS } from '@/lib/avis'

const service = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

const erreur = (message, status = 400) => Response.json({ error: message }, { status })

/* Type réel d'après les premiers octets (le type annoncé par le navigateur ne prouve rien) */
function typeReel(octets) {
  if (octets.length > 3 && octets[0] === 0xff && octets[1] === 0xd8 && octets[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' }
  if (octets.length > 8 && octets[0] === 0x89 && octets[1] === 0x50 && octets[2] === 0x4e && octets[3] === 0x47) return { type: 'image/png', ext: 'png' }
  const texte = (debut, fin) => String.fromCharCode(...octets.slice(debut, fin))
  if (octets.length > 12 && texte(0, 4) === 'RIFF' && texte(8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' }
  return null
}

export async function POST(request) {
  try {
    const supabase = service()
    if (!(await limiter(supabase, `avis-photo:ip:${ipClient(request)}`, 10, 3600))) {
      return erreur(MESSAGE_LIMITE_HEURE, 429)
    }

    let formulaire
    try { formulaire = await request.formData() } catch { return erreur('Envoi invalide. Réessaie.') }
    const code = String(formulaire.get('code_suivi') || '').trim()
    const fichier = formulaire.get('fichier')
    if (code.length < 20 || code.length > 100) return erreur('Ta commande n\u2019a pas été retrouvée.', 403)
    if (!fichier || typeof fichier === 'string' || typeof fichier.arrayBuffer !== 'function') return erreur('Aucune photo reçue.')
    if (fichier.size > MAX_OCTETS_PHOTO_AVIS) return erreur('Photo trop lourde : 5 Mo maximum.', 413)

    // La commande existe et elle est livrée (vérifié côté serveur, jamais sur la parole du navigateur)
    const { data: commande } = await supabase.from('commandes').select('id, statut').eq('code_suivi', code).maybeSingle()
    if (!commande) return erreur('Ta commande n\u2019a pas été retrouvée.', 403)
    if (commande.statut !== 'livree') return erreur('Tu pourras ajouter des photos quand ta commande sera livrée.', 403)

    const octets = new Uint8Array(await fichier.arrayBuffer())
    const reel = typeReel(octets)
    if (!reel) return erreur('Format non accepté. Choisis une photo JPEG, PNG ou WebP.', 415)

    const chemin = `${commande.id}/${crypto.randomUUID()}.${reel.ext}`
    const { error: erreurEnvoi } = await supabase.storage.from('avis').upload(chemin, octets, {
      contentType: reel.type,
      cacheControl: '31536000',
    })
    if (erreurEnvoi) {
      console.error('[avis/photo] envoi impossible :', erreurEnvoi.message)
      return erreur('La photo n\u2019a pas pu être envoyée. Réessaie.', 500)
    }

    const { data } = supabase.storage.from('avis').getPublicUrl(chemin)
    return Response.json({ url: data.publicUrl })
  } catch (e) {
    console.error('[avis/photo] erreur :', e?.message || e)
    return erreur('Une erreur est survenue. Réessaie dans un instant.', 500)
  }
}
