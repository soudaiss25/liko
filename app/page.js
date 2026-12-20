import Catalogue from '@/components/catalogue/Catalogue'
import { lireFiltres, titreDuRayon } from '@/lib/catalogue'
import { CATEGORIE_ADULTE } from '@/lib/produit'
import { NOM_BOUTIQUE } from '@/lib/config'
import { TEXTE_GLOBAL } from '@/lib/paiement'

/* Titre et description propres à chaque rayon partageable (/?cat=Tech&type=Téléphones&marque=Samsung).
   Le rayon Adulte : pas indexé, et le partage n'affiche que le nom de la boutique. */
export async function generateMetadata({ searchParams }) {
  const brut = await searchParams
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(brut || {})) params.set(k, Array.isArray(v) ? v[0] : v)
  const f = lireFiltres(params)

  if (f.cat === CATEGORIE_ADULTE) {
    return {
      title: NOM_BOUTIQUE,
      robots: { index: false, follow: false },
      openGraph: { title: NOM_BOUTIQUE, description: undefined, images: [] },
      twitter: { card: 'summary', title: NOM_BOUTIQUE },
    }
  }
  if (f.cat === 'Tout' && !f.type && !f.marques.length) return {}
  const titre = titreDuRayon(f)
  const description = `${titre} : produits venus de Chine, livrés sur les 3 îles des Comores. ${TEXTE_GLOBAL}.`
  return { title: `${titre} — ${NOM_BOUTIQUE}`, description, openGraph: { title: `${titre} — ${NOM_BOUTIQUE}`, description } }
}

export default function Page() {
  return <Catalogue />
}
