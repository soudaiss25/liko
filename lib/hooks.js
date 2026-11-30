'use client'

/* ─────────── lib/hooks.js ───────────
   Petits hooks partagés.

   useAuMontage(fonction, dependances)
     Lance `fonction` quand le composant s'affiche (et quand les dépendances changent), sans
     l'appeler pendant la phase synchrone de l'effet : les mises à jour d'état (setX) qu'elle
     fait arrivent donc APRÈS, comme dans un callback. C'est le motif que React 19 recommande
     pour charger des données ("pas de setState directement dans un effet").
     Si le composant disparaît avant, l'appel est annulé (pas de mise à jour d'un composant démonté).

     useAuMontage(chargerProduits)                 → au premier affichage
     useAuMontage(() => { if (ok) charger() }, [ok]) → à chaque changement de `ok`
*/

import { useEffect } from 'react'

export function useAuMontage(fonction, dependances = []) {
  useEffect(() => {
    let actif = true
    Promise.resolve().then(() => { if (actif) fonction() })
    return () => { actif = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- les dépendances sont celles de l'appelant
  }, dependances)
}
