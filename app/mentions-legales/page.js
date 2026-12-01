/* Brouillon rédigé automatiquement : à faire valider avant la mise en ligne. */

import PageLegale, { AFaire } from '@/components/legal/PageLegale'
import { NOM_BOUTIQUE, WHATSAPP_CHIFFRES } from '@/lib/config'

export const metadata = { title: `Mentions légales — ${NOM_BOUTIQUE}` }

export default function MentionsLegales() {
  return (
    <PageLegale titre="Mentions légales">
      <h2>Éditeur du site</h2>
      <p>Le site {NOM_BOUTIQUE} est édité par :</p>
      <ul>
        <li>Nom de l&apos;entreprise : <AFaire>nom</AFaire></li>
        <li>Statut juridique : <AFaire>forme juridique</AFaire></li>
        <li>Adresse du siège : <AFaire>adresse</AFaire></li>
        <li>Numéro d&apos;immatriculation : <AFaire>numéro</AFaire></li>
        <li>Responsable de la publication : <AFaire>nom et fonction</AFaire></li>
      </ul>

      <h2>Contact</h2>
      <ul>
        <li>WhatsApp : <a href={`https://wa.me/${WHATSAPP_CHIFFRES}`}>+269 379 76 74</a></li>
        <li>E-mail : <AFaire>adresse e-mail de contact</AFaire></li>
      </ul>

      <h2>Hébergement</h2>
      <p>
        Le site est déployé sur la plateforme Vercel et ses données sont stockées chez Supabase.
        Hébergeur : <AFaire>raison sociale et adresse de l&apos;hébergeur</AFaire>
      </p>

      <h2>Propriété intellectuelle</h2>
      <p>
        Les textes, images, logo et éléments du site appartiennent à l&apos;éditeur ou sont utilisés avec autorisation.
        <AFaire>mentions sur les photos et marques des produits vendus</AFaire>
      </p>
    </PageLegale>
  )
}
