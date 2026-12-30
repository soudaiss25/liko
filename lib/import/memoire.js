/* ─────────── lib/import/memoire.js ───────────
   L'import en cours est gardé dans le navigateur (IndexedDB) : le fichier, les réglages et chaque page lue.
   Si la page se ferme ou si la limite gratuite est atteinte, on reprend là où on en était.
*/

const BASE = 'liko_import'

const ouvrir = () => new Promise((ok, non) => {
  const demande = indexedDB.open(BASE, 1)
  demande.onupgradeneeded = () => {
    demande.result.createObjectStore('etat')
    demande.result.createObjectStore('produits', { keyPath: 'id' })
    demande.result.createObjectStore('ignores')
  }
  demande.onsuccess = () => ok(demande.result)
  demande.onerror = () => non(demande.error)
})

/* Une transaction : `travail` reçoit les 3 tiroirs, on attend qu'elle soit écrite */
async function transaction(mode, travail) {
  const base = await ouvrir()
  try {
    return await new Promise((ok, non) => {
      const t = base.transaction(['etat', 'produits', 'ignores'], mode)
      const resultat = travail({ etat: t.objectStore('etat'), produits: t.objectStore('produits'), ignores: t.objectStore('ignores') })
      t.oncomplete = () => ok(resultat)
      t.onerror = () => non(t.error)
      t.onabort = () => non(t.error)
    })
  } finally {
    base.close()
  }
}

/* { etat, produits, ignores } ou null s'il n'y a pas d'import en cours */
export async function lireImport() {
  const r = await transaction('readonly', (s) => ({
    etat: s.etat.get('courant'), produits: s.produits.getAll(), ignores: s.ignores.getAll(),
  }))
  if (!r.etat.result) return null
  return {
    etat: r.etat.result,
    produits: r.produits.result.sort((a, b) => a.page - b.page || a.rang - b.rang),
    ignores: r.ignores.result.flat(),
  }
}

export const effacerImport = () => transaction('readwrite', (s) => { s.etat.clear(); s.produits.clear(); s.ignores.clear() })

export const demarrerImport = (etat) => transaction('readwrite', (s) => {
  s.produits.clear(); s.ignores.clear(); s.etat.put(etat, 'courant')
})

/* La page et le point de reprise s'écrivent ensemble : jamais l'un sans l'autre */
export const sauverPage = (etat, page, { brouillons, ignores }) => transaction('readwrite', (s) => {
  brouillons.forEach((b) => s.produits.put(b))
  if (ignores.length) s.ignores.put(ignores, page)
  else s.ignores.delete(page) // une page relue avec succès n'est plus « non lue »
  s.etat.put(etat, 'courant')
})

export const sauverProduit = (b) => transaction('readwrite', (s) => { s.produits.put(b) })
export const retirerProduit = (id) => transaction('readwrite', (s) => { s.produits.delete(id) })
