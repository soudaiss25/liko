/* ─────────── lib/import/creation.js ───────────
   Création des brouillons : les photos, le produit (masqué), puis ses variantes.
*/

import { produitAInserer, variantesDe } from '@/components/admin/import/regles'
import { repereCouleur } from '@/lib/photosCouleur'

/* Un produit raté ne laisse rien derrière lui (ni photos, ni fiche sans ses tailles) */
export async function creerBrouillon(supabase, b, reglages, { envoyer, supprimerPhotos }) {
  const images = []
  let idCree = null
  try {
    // La photo principale d'abord, puis celles des couleurs
    if (b.photo) images.push(await envoyer(b.photo, ''))
    for (const c of b.couleurs) if (c.photo) images.push(await envoyer(c.photo, repereCouleur(c.nom)))

    const { data, error } = await supabase.from('produits').insert(produitAInserer(b, reglages, images)).select('id').single()
    if (error || !data) throw new Error('la fiche n’a pas pu être créée')
    idCree = data.id

    const variantes = variantesDe(b, data.id)
    if (variantes.length > 0) {
      const { error: e } = await supabase.from('variantes').insert(variantes)
      if (e) throw new Error('les couleurs et tailles n’ont pas pu être créées')
    }
    return data.id
  } catch (e) {
    if (idCree) await supabase.from('produits').delete().eq('id', idCree)
    await supprimerPhotos(images).catch(() => {})
    throw e
  }
}

const PAQUET = 3

/* Par petits paquets ; un échec n'arrête pas les autres. Renvoie { crees: [id du brouillon], echecs: [{ nom, motif }] } */
export async function creerTous(supabase, brouillons, reglages, outils, { onProgres, onCree } = {}) {
  const crees = []
  const echecs = []
  for (let i = 0; i < brouillons.length; i += PAQUET) {
    await Promise.all(brouillons.slice(i, i + PAQUET).map(async (b) => {
      try {
        await creerBrouillon(supabase, b, reglages, outils)
        crees.push(b.id)
        await onCree?.(b)
      } catch (e) {
        echecs.push({ nom: b.nom, reference: b.reference, motif: e?.message || 'envoi des photos impossible' })
      }
      onProgres?.(crees.length + echecs.length, brouillons.length)
    }))
  }
  return { crees, echecs }
}
