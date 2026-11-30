/* ─────────── proxy.js ───────────
   Protection SERVEUR des pages réservées : /admin et /espace/*.
   (Next.js 16 : le "middleware" s'appelle "proxy".)

   Il s'exécute AVANT que la page soit envoyée :
   - pas connecté                      → /login?suite=<page demandée>
   - /admin                            → rôle admin
   - /espace/etranger                  → collab_etranger ou admin
   - /espace/comores                   → collab_comores ou admin
   - connecté mais mauvais rôle        → /

   La session est dans les cookies (@supabase/ssr). La décision se prend avec
   supabase.auth.getUser(), qui vérifie le jeton auprès de Supabase :
   JAMAIS getSession(), qui se contente de lire le cookie.

   Le proxy protège les PAGES ; la base protège les DONNÉES (RLS + fonctions-guichets).
   Les deux restent en place, et la garde de lib/garde.js reste une seconde vérification dans la page.
*/

import { NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'

/* Quels rôles ont le droit d'entrer, selon la page */
function rolesAutorises(chemin) {
  if (chemin === '/espace/etranger' || chemin.startsWith('/espace/etranger/')) return ['collab_etranger', 'admin']
  if (chemin === '/espace/comores' || chemin.startsWith('/espace/comores/')) return ['collab_comores', 'admin']
  return ['admin'] // /admin et tout autre chemin sous /espace
}

export async function proxy(request) {
  let reponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        // Quand Supabase rafraîchit la session, les nouveaux cookies doivent partir dans la réponse
        setAll(aEcrire) {
          aEcrire.forEach(({ name, value }) => request.cookies.set(name, value))
          reponse = NextResponse.next({ request })
          aEcrire.forEach(({ name, value, options }) => reponse.cookies.set(name, value, options))
        },
      },
    }
  )

  /* Une redirection garde les cookies rafraîchis */
  const rediriger = (chemin) => {
    const url = request.nextUrl.clone()
    url.pathname = chemin.pathname
    url.search = chemin.search || ''
    const redirection = NextResponse.redirect(url)
    reponse.cookies.getAll().forEach((c) => redirection.cookies.set(c))
    return redirection
  }

  const chemin = request.nextUrl.pathname

  // 1. Connecté ? (vérifié auprès de Supabase)
  const { data: { user } = {} } = await supabase.auth.getUser()
  if (!user) {
    return rediriger({ pathname: '/login', search: `?suite=${encodeURIComponent(chemin)}` })
  }

  // 2. Quel rôle ? (la session de l'utilisateur ne lui permet de lire que son propre profil)
  const { data: profil } = await supabase.from('users').select('role').eq('id', user.id).single()
  if (!rolesAutorises(chemin).includes(profil?.role)) {
    return rediriger({ pathname: '/' })
  }

  return reponse
}

export const config = {
  matcher: ['/admin/:path*', '/espace/:path*'],
}
