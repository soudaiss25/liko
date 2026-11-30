'use client'

/* ─────────── lib/garde.js ───────────
   "Garde" des pages protégées (admin, espaces collaborateurs), côté page.

   Utilisation dans une page :
     const { etat, profil } = useGardeAcces(['collab_comores'])
     etat = 'verification' → afficher "Vérification…"
            'refuse'       → connecté, mais pas le bon rôle
            'ok'           → afficher la page ; profil = { id, role, prenom }

   Règles :
   1. Pas connecté → redirection vers /login, puis retour automatique sur la page demandée.
   2. L'admin a accès à tout (pratique pour tester les espaces collaborateurs).

   Protection en 3 couches, de la plus extérieure à la plus intérieure :
   - proxy.js (serveur) : refuse l'accès aux PAGES avant même de les envoyer ;
   - cette garde (navigateur) : seconde vérification, et affichage du bon message ;
   - la base (RLS + fonctions-guichets) : protège les DONNÉES, quoi que fasse le navigateur.
   Un accès par URL directe fonctionne sans reconnexion si la session est valide.
*/

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase-browser'

/* Envoie vers /login en mémorisant la page demandée (?suite=/admin)

   Sécurité anti-boucle : si on est DÉJÀ sur /login (par exemple parce que
   la garde a été mise sur la page de login par erreur), on ne redirige pas.
   Sans ça : /login → /login?suite=/login → /login?suite=/login?suite=… à l'infini. */
export function allerAuLogin() {
  const chemin = window.location.pathname
  if (chemin === '/login' || chemin.startsWith('/login/')) return false

  // On ne garde que le chemin, sans l'éventuel ?suite=… (évite l'empilement)
  window.location.replace(`/login?suite=${encodeURIComponent(chemin)}`)
  return true
}

export function useGardeAcces(rolesAutorises) {
  const [etat, setEtat] = useState('verification')
  const [profil, setProfil] = useState(null)

  useEffect(() => {
    const verifier = async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()

      // Règle 1 : pas connecté
      if (!user) {
        if (!allerAuLogin()) setEtat('refuse') // déjà sur /login : on s'arrête là
        return
      }

      const { data } = await supabase.from('users').select('role, prenom').eq('id', user.id).single()
      const role = data?.role || ''
      setProfil({ id: user.id, role, prenom: data?.prenom || '' })

      // Règle 2 : l'admin passe partout
      setEtat(role === 'admin' || rolesAutorises.includes(role) ? 'ok' : 'refuse')
    }
    verifier()
  }, [])

  return { etat, profil }
}
