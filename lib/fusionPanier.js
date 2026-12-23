/* ─────────── lib/fusionPanier.js ───────────
   À la connexion : on réunit le panier du navigateur et celui du compte.
   Même produit + même mode + même version → la plus grande quantité. 50 lignes au maximum.
*/

import { MAX_LIGNES, MAX_PIECES } from '@/lib/cart'

export const cleLigne = (l) => `${l.id}|${l.mode}|${l.variante_id || ''}`

/* Une ligne lue dans la base n'est gardée que si elle a la bonne forme */
const valide = (l) => !!l && typeof l.id === 'string' && (l.mode === 'unite' || l.mode === 'lot') && Number.isInteger(l.quantite) && l.quantite > 0

const propre = (lignes) => (Array.isArray(lignes) ? lignes : []).filter(valide).map((l) => ({
  id: l.id, mode: l.mode, quantite: Math.min(l.quantite, MAX_PIECES), ...(l.variante_id ? { variante_id: l.variante_id } : {}),
}))

/* Renvoie { lignes, retrouves } : retrouves = vrai si des articles viennent du compte (autre appareil) */
export function fusionnerPaniers(local, compte) {
  const res = new Map(propre(local).map((l) => [cleLigne(l), l]))
  const ajoutees = []
  for (const l of propre(compte)) {
    const deja = res.get(cleLigne(l))
    if (!deja) { res.set(cleLigne(l), l); ajoutees.push(cleLigne(l)) }
    else if (l.quantite > deja.quantite) res.set(cleLigne(l), { ...deja, quantite: l.quantite })
  }
  const lignes = [...res.values()].slice(0, MAX_LIGNES)
  const gardees = new Set(lignes.map(cleLigne))
  return { lignes, retrouves: ajoutees.some((k) => gardees.has(k)) }
}

export const nettoyerLignes = (lignes) => propre(lignes).slice(0, MAX_LIGNES)
