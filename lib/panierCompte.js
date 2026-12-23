/* ─────────── lib/panierCompte.js ───────────
   Le panier d'un client connecté est aussi gardé dans la table `paniers` (une ligne par compte).
   Sans compte, rien ne change : tout reste dans le navigateur.

   Deux repères dans le navigateur :
   - liko_panier_compte    : id du compte avec qui ce panier a déjà été réuni (absent = pas encore) ;
   - liko_panier_a_envoyer : un changement n'est pas encore parti vers la base.
*/

import { getPanier, remplacerPanier } from '@/lib/cart'
import { fusionnerPaniers, nettoyerLignes } from '@/lib/fusionPanier'

export const CLE_COMPTE = 'liko_panier_compte'
export const CLE_A_ENVOYER = 'liko_panier_a_envoyer'
export const DELAI_ENVOI = 1000   // au plus un envoi par seconde

export function creerSynchro(supabase, { onRetrouve = () => {}, maintenant = () => Date.now() } = {}) {
  let userId = null
  let minuterie = null
  let dernierEnvoi = 0
  let silencieux = false   // vrai quand c'est nous qui écrivons le panier

  const lire = (cle) => window.localStorage.getItem(cle)
  const ecrire = (cle, v) => (v == null ? window.localStorage.removeItem(cle) : window.localStorage.setItem(cle, v))

  const poser = (lignes) => {
    silencieux = true
    try { remplacerPanier(lignes) } finally { silencieux = false }
  }

  const envoyer = async () => {
    minuterie = null
    if (!userId) return
    dernierEnvoi = maintenant()
    ecrire(CLE_A_ENVOYER, null)
    const { error } = await supabase.from('paniers')
      .upsert({ user_id: userId, lignes: nettoyerLignes(getPanier()), maj_le: new Date().toISOString() })
    if (error) ecrire(CLE_A_ENVOYER, '1')   // on réessaiera au prochain changement ou à la prochaine visite
  }

  const planifier = () => {
    ecrire(CLE_A_ENVOYER, '1')
    if (!minuterie) minuterie = setTimeout(envoyer, Math.max(dernierEnvoi + DELAI_ENVOI - maintenant(), 0))
  }

  const arreter = () => { if (minuterie) clearTimeout(minuterie); minuterie = null }

  return {
    changement() {
      if (!silencieux && userId) planifier()
    },

    /* Une session est là : réunion des paniers la première fois, sinon le compte fait foi
       (sauf si un changement de cet appareil n'est pas encore parti) */
    async connecte(id) {
      if (userId === id) return
      userId = id
      const dejaReuni = lire(CLE_COMPTE) === id
      if (dejaReuni && lire(CLE_A_ENVOYER)) { planifier(); return }
      const { data, error } = await supabase.from('paniers').select('lignes').eq('user_id', id).maybeSingle()
      if (error || userId !== id) return
      if (dejaReuni) {
        if (data) poser(nettoyerLignes(data.lignes))
        return
      }
      const { lignes, retrouves } = fusionnerPaniers(getPanier(), data?.lignes)
      poser(lignes)
      ecrire(CLE_COMPTE, id)
      planifier()
      if (retrouves) onRetrouve()
    },

    /* Déconnexion : le panier du navigateur est vidé, celui du compte reste enregistré */
    deconnecte() {
      arreter()
      userId = null
      if (!lire(CLE_COMPTE)) return
      ecrire(CLE_COMPTE, null)
      ecrire(CLE_A_ENVOYER, null)
      poser([])
    },

    arreter,
  }
}
