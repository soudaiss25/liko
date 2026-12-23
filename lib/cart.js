/* ─────────── lib/cart.js ───────────
   Panier stocké en localStorage (côté invité).
   Une ligne de panier = { id: produitId, mode: 'unite' | 'lot', quantite, variante_id? }
   - mode 'unite'  → quantite = nombre de pièces
   - mode 'lot'    → quantite = nombre de lots (voir produit.qte_min_gros)
   - variante_id   → la taille / couleur choisie (absent pour un produit sans variantes)

   Deux tailles du même produit = deux lignes. Les paniers enregistrés avant les variantes
   (sans variante_id) restent valides : ils comptent comme "sans variante".
*/

const CART_KEY = 'salut_panier'

function lireBrut() {
  if (typeof window === 'undefined') return []
  try {
    const data = window.localStorage.getItem(CART_KEY)
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

function ecrireBrut(lignes) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(CART_KEY, JSON.stringify(lignes))
  // Permet à d'autres composants montés sur la même page de réagir tout de suite
  window.dispatchEvent(new Event('panier-modifie'))
}

/* Une ligne correspond-elle à ce produit + mode + variante ? (absent = null) */
const meme = (l, produitId, mode, varianteId) =>
  l.id === produitId && l.mode === mode && (l.variante_id || null) === (varianteId || null)

export function getPanier() {
  return lireBrut()
}

export function getPanierCount() {
  return lireBrut().reduce((total, ligne) => total + ligne.quantite, 0)
}

export function ajouterAuPanier(produitId, mode = 'unite', quantite = 1, varianteId = null) {
  const lignes = lireBrut()
  const existante = lignes.find((l) => meme(l, produitId, mode, varianteId))

  if (existante) {
    existante.quantite += quantite
  } else {
    lignes.push(varianteId ? { id: produitId, mode, quantite, variante_id: varianteId } : { id: produitId, mode, quantite })
  }

  ecrireBrut(lignes)
}

export function modifierQuantite(produitId, mode, quantite, varianteId = null) {
  let lignes = lireBrut()
  if (quantite <= 0) {
    lignes = lignes.filter((l) => !meme(l, produitId, mode, varianteId))
  } else {
    lignes = lignes.map((l) => (meme(l, produitId, mode, varianteId) ? { ...l, quantite } : l))
  }
  ecrireBrut(lignes)
}

export function retirerDuPanier(produitId, mode, varianteId = null) {
  const lignes = lireBrut().filter((l) => !meme(l, produitId, mode, varianteId))
  ecrireBrut(lignes)
}

/* Pourquoi une ligne du panier ne peut plus être commandée ? Renvoie un texte, ou null si tout va bien.
   produit   → le produit tel que la base le renvoie aujourd'hui (undefined s'il n'existe plus)
   variantes → les variantes (de ce produit ou de tous les produits du panier) */
export function problemeLigne(ligne, produit, variantes = []) {
  if (!produit || produit.actif === false) return 'Ce produit n\u2019est plus disponible.'
  if (ligne.mode === 'lot' && (!produit.prix_gros || !produit.qte_min_gros)) {
    return 'Ce produit ne se vend plus par plusieurs pièces d\u2019un coup.'
  }
  const siennes = variantes.filter((v) => v.produit_id === produit.id)
  if (siennes.length > 0) {
    if (!ligne.variante_id) return 'Ce produit existe maintenant en plusieurs tailles ou couleurs : retire-le et ajoute-le à nouveau en choisissant.'
    const choisie = siennes.find((v) => v.id === ligne.variante_id)
    if (!choisie || !choisie.disponible) return 'Cette taille ou cette couleur n\u2019est plus disponible.'
  } else if (ligne.variante_id) {
    return 'Cette taille ou cette couleur n\u2019existe plus.'
  }
  return null
}

export function viderPanier() {
  ecrireBrut([])
}

export const MAX_LIGNES = 50
export const MAX_PIECES = 999

/* Ajoute plusieurs versions d'un produit d'un coup : versions = [{ variante_id, quantite }].
   Renvoie false sans rien écrire si le panier dépasserait 50 lignes. */
export function ajouterVersions(produitId, versions) {
  const lignes = lireBrut()
  for (const { variante_id, quantite } of versions) {
    if (!(quantite > 0)) continue
    const existante = lignes.find((l) => meme(l, produitId, 'unite', variante_id))
    if (existante) existante.quantite = Math.min(existante.quantite + quantite, MAX_PIECES)
    else lignes.push({ id: produitId, mode: 'unite', quantite: Math.min(quantite, MAX_PIECES), variante_id })
  }
  if (lignes.length > MAX_LIGNES) return false
  ecrireBrut(lignes)
  return true
}

/* Remplace tout le panier (panier retrouvé sur le compte) */
export function remplacerPanier(lignes) {
  ecrireBrut(lignes)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('panier-synchronise'))
}
