/* ─────────── app/api/import-catalogue/route.js ───────────
   Lecture d'UNE page de catalogue par l'IA, réservée aux admins.
   La clé Gemini ne quitte jamais le serveur. Rien n'est écrit en base ici.

   POST, corps = l'image (JPEG, PNG ou WebP, 4 Mo maximum), jeton dans Authorization.
     sans paramètre     → { produits: [...], ignores: [...] }
     ?action=couleur    → { nom }  (2e regard sur la photo d'une seule couleur)
   Erreur → { code, error }
*/

import { createClient } from '@supabase/supabase-js'
import { limiter } from '@/lib/limiteur'
import { lireCatalogue, nommerCouleur, ErreurIA } from '@/lib/ia/lireCatalogue'
import { messageImport } from '@/lib/import/messages'

// Gemini peut mettre du temps, et la page est réessayée sur un modèle de secours
export const maxDuration = 300

const TAILLE_MAX = 4 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const SANS_SESSION = { auth: { persistSession: false, autoRefreshToken: false } }

const erreur = (code, status) => Response.json({ code, error: messageImport(code) }, { status })

export async function POST(request) {
  try {
    // 1. Un admin, et personne d'autre
    const jeton = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
    if (!jeton) return erreur('NON_ADMIN', 403)
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const personne = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { ...SANS_SESSION, global: { headers: { Authorization: `Bearer ${jeton}` } } })
    const { data: { user } = {}, error: erreurJeton } = await personne.auth.getUser(jeton)
    if (erreurJeton || !user) return erreur('NON_ADMIN', 403)
    const { data: admin, error: erreurRole } = await personne.rpc('est_admin')
    if (erreurRole || admin !== true) return erreur('NON_ADMIN', 403)

    // 2. 60 lectures par 10 minutes et par admin
    const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, SANS_SESSION)
    if (!(await limiter(service, `import:${user.id}`, 60, 600))) return erreur('LIMITE_SITE', 429)

    // 3. L'image
    const mimeType = (request.headers.get('content-type') || '').split(';')[0].trim()
    if (!TYPES.includes(mimeType)) return erreur('IMAGE_INVALIDE', 400)
    const octets = Buffer.from(await request.arrayBuffer())
    if (octets.length === 0) return erreur('IMAGE_INVALIDE', 400)
    if (octets.length > TAILLE_MAX) return erreur('IMAGE_TROP_GROSSE', 413)
    const image = octets.toString('base64')

    // 4. L'IA. La réponse brute reste sur le serveur.
    if (new URL(request.url).searchParams.get('action') === 'couleur') {
      return Response.json({ nom: await nommerCouleur({ image, mimeType }) })
    }
    const { produits, ignores } = await lireCatalogue({ image, mimeType })
    return Response.json({ produits, ignores })
  } catch (e) {
    if (e instanceof ErreurIA) {
      console.error('[import-catalogue]', e.code)
      const status = e.code === 'LIMITE_GRATUITE' ? 429 : ['CLE_MANQUANTE', 'CLE_REFUSEE', 'MODELE_INTROUVABLE'].includes(e.code) ? 500 : 502
      return erreur(e.code, status)
    }
    console.error('[import-catalogue]', e?.message || e)
    return erreur('ERREUR', 500)
  }
}
