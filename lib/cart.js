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

export function viderPanier() {
  ecrireBrut([])
}
