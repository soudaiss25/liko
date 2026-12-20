import { MessageCircle } from 'lucide-react'
import PageLegale from '@/components/legal/PageLegale'
import Bouton from '@/components/ui/Bouton'
import Icone from '@/components/ui/Icone'
import { NOM_BOUTIQUE, WHATSAPP_SERVICE } from '@/lib/config'
import { lienWhatsApp } from '@/lib/commandes'

export const metadata = {
  title: `Qui sommes-nous ? — ${NOM_BOUTIQUE}`,
  description: `${NOM_BOUTIQUE} est un projet comorien : nous achetons les produits en Chine et les livrons sur les 3 îles.`,
}

export default function APropos() {
  return (
    <PageLegale titre="Qui sommes-nous ?" brouillon={false}>
      <p>
        {NOM_BOUTIQUE} est un projet comorien. Notre équipe achète les produits auprès de fournisseurs en Chine et les livre
        sur les 3 îles. Le moment du paiement est indiqué sur chaque produit, et nous t&apos;appelons avant chaque achat.
      </p>
      <p>Une question ? Écris-nous sur WhatsApp.</p>
      {WHATSAPP_SERVICE && (
        <Bouton variante="principal" href={lienWhatsApp(WHATSAPP_SERVICE, `Bonjour ${NOM_BOUTIQUE}, j'ai une question.`)} target="_blank" rel="noopener noreferrer">
          <Icone icone={MessageCircle} taille={18} /> Écrire sur WhatsApp
        </Bouton>
      )}
    </PageLegale>
  )
}
