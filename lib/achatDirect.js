/* ─────────── lib/achatDirect.js ───────────
   « Acheter maintenant » : une commande à part, gardée le temps de l'onglet. Le panier n'est pas touché.
   Mêmes lignes que le panier : { id, mode, quantite, variante_id? }
*/

const CLE = 'liko_achat_direct'

export function lireAchatDirect() {
  try {
    const lignes = JSON.parse(window.sessionStorage.getItem(CLE) || '[]')
    return Array.isArray(lignes) ? lignes : []
  } catch {
    return []
  }
}

/* false si le navigateur refuse d'écrire (navigation privée très restreinte) */
export function ecrireAchatDirect(lignes) {
  try {
    window.sessionStorage.setItem(CLE, JSON.stringify(lignes))
    return true
  } catch {
    return false
  }
}

export function viderAchatDirect() {
  try { window.sessionStorage.removeItem(CLE) } catch { /* rien à vider */ }
}
