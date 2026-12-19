import { produitPublic, urlDuSite } from '@/lib/site'
import { formatKMF } from '@/lib/produit'
import { NOM_BOUTIQUE } from '@/lib/config'

/* Titre, description et image de partage propres à chaque fiche produit
   (la page elle-même est interactive, donc ces informations se déclarent ici, côté serveur). */
export async function generateMetadata({ params }) {
  const { id } = await params
  const p = await produitPublic(id)
  if (!p) return { title: `Produit indisponible — ${NOM_BOUTIQUE}`, robots: { index: false } }

  // Avance par pièce (jamais plus que le prix de la pièce), comme sur la fiche
  const avance = p.mode_paiement === 'avance' && Number(p.avance_unitaire) > 0
    ? Math.round(Math.min(Number(p.avance_unitaire), Number(p.prix_detail)))
    : 0
  const paiement = p.mode_paiement === 'integral'
    ? 'Paiement complet à la commande, livraison payée à la réception.'
    : avance > 0 ? `Avance : ${formatKMF(avance)} KMF par pièce, reste à la livraison.` : 'Paiement à la livraison.'
  // Rayon Adulte : pas indexé, et le partage n'affiche que le nom de la boutique (ni titre, ni photo)
  if (p.categorie === 'Adulte') {
    return {
      title: NOM_BOUTIQUE,
      robots: { index: false, follow: false },
      openGraph: { title: NOM_BOUTIQUE, images: [] },
      twitter: { card: 'summary', title: NOM_BOUTIQUE },
    }
  }
  const description = (p.description || `${p.nom} à ${formatKMF(p.prix_detail)} KMF, livré sur les 3 îles des Comores. ${paiement}`).slice(0, 160)
  const image = Array.isArray(p.images) && p.images[0] ? p.images[0] : null
  return {
    title: `${p.nom} — ${NOM_BOUTIQUE}`,
    description,
    alternates: { canonical: `${urlDuSite()}/produits/${p.id}` },
    openGraph: {
      title: p.nom,
      description,
      type: 'website',
      locale: 'fr_FR',
      url: `${urlDuSite()}/produits/${p.id}`,
      images: image ? [{ url: image }] : undefined,
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: p.nom, description },
  }
}

export default function LayoutProduit({ children }) {
  return children
}
