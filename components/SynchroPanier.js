'use client'

/* ─────────── components/SynchroPanier.js ───────────
   Présent sur toutes les pages : garde le panier d'un client connecté dans son compte
   et lui dit quand des articles viennent d'un autre appareil.
*/

import { useEffect, useState } from 'react'
import { ShoppingBag, X } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { createClient } from '@/lib/supabase-browser'
import { creerSynchro } from '@/lib/panierCompte'
import { C } from '@/lib/theme'

export default function SynchroPanier() {
  const [message, setMessage] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    const synchro = creerSynchro(supabase, { onRetrouve: () => setMessage(true) })
    const changement = () => synchro.changement()
    window.addEventListener('panier-modifie', changement)
    const { data } = supabase.auth.onAuthStateChange((evenement, session) => {
      // Hors du rappel : un appel à la base ici bloquerait la connexion
      setTimeout(() => {
        if (session?.user) synchro.connecte(session.user.id)
        else if (evenement === 'SIGNED_OUT' || evenement === 'INITIAL_SESSION') synchro.deconnecte()
      }, 0)
    })
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('panier-modifie', changement)
      synchro.arreter()
    }
  }, [])

  if (!message) return null
  return (
    <div className="sp-message" role="status">
      <style href="synchro-panier" precedence="default">{css}</style>
      <Icone icone={ShoppingBag} taille={20} />
      <p>On a retrouvé le panier que tu avais commencé sur ton autre appareil. <a href="/panier">Voir le panier</a></p>
      <button type="button" onClick={() => setMessage(false)} aria-label="Fermer le message"><Icone icone={X} taille={18} /></button>
    </div>
  )
}

const css = `
  .sp-message {
    position: fixed; top: 12px; left: 12px; right: 12px; max-width: 520px; margin: 0 auto; z-index: 60;
    display: flex; align-items: flex-start; gap: 10px; padding: 12px; border-radius: 8px;
    background: ${C.white}; border: 1px solid ${C.ink}; color: ${C.inkDeep}; box-shadow: 0 8px 24px rgba(0,0,0,.18);
  }
  .sp-message p { flex: 1; margin: 0; font-size: 15px; line-height: 1.45; }
  .sp-message a { color: ${C.ink}; font-weight: 700; text-decoration: underline; }
  .sp-message button { flex: none; width: 44px; height: 44px; margin: -10px -8px 0 0; background: none; border: none; cursor: pointer; color: ${C.inkDeep}; }
`
