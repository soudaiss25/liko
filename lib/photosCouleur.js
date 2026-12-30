/* ─────────── lib/photosCouleur.js ───────────
   Quelle photo montrer pour une couleur ? La base n'a pas de lien « couleur → photo » : la couleur est
   écrite dans le nom du fichier (…--c-vert-prairie.webp) par l'import de catalogue.
   Sans ce repère (produits ajoutés à la main), la photo affichée ne change pas.
*/

export const repereCouleur = (nom) =>
  String(nom || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/* La position de la photo de cette couleur, ou -1 */
export function photoDeCouleur(images = [], couleur) {
  const repere = repereCouleur(couleur)
  if (!repere) return -1
  return images.findIndex((url) => String(url).split('?')[0].split('/').pop().replace(/\.\w+$/, '').endsWith(`--c-${repere}`))
}
