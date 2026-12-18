/* Brouillon rédigé automatiquement : à faire valider avant la mise en ligne. */

import PageLegale from '@/components/legal/PageLegale'
import { NOM_BOUTIQUE, WHATSAPP_CHIFFRES, EMAIL_CONTACT } from '@/lib/config'

export const metadata = { title: `Mentions légales — ${NOM_BOUTIQUE}` }

export default function MentionsLegales() {
  return (
    <PageLegale titre="Mentions légales">
      <h2>Éditeur du site</h2>
      <p>Le site {NOM_BOUTIQUE} est édité par :</p>
      <ul>
        <li>Nom de l&apos;entreprise : {NOM_BOUTIQUE}, projet en phase de test</li>
        <li>Statut juridique : Projet pilote, entreprise en cours de création</li>
        <li>Adresse du siège : Comores. Contact par WhatsApp</li>
        <li>Numéro d&apos;immatriculation : Immatriculation en cours</li>
        <li>Responsable de la publication : L&apos;équipe {NOM_BOUTIQUE}</li>
      </ul>

      <h2>Contact</h2>
      <ul>
        <li>WhatsApp : <a href={`https://wa.me/${WHATSAPP_CHIFFRES}`}>+269 379 76 74</a></li>
        {EMAIL_CONTACT && <li>E-mail : <a href={`mailto:${EMAIL_CONTACT}`}>{EMAIL_CONTACT}</a></li>}
      </ul>

      <h2>Hébergement</h2>
      <p>
        Le site est déployé sur la plateforme Vercel et ses données sont stockées chez Supabase.
        Hébergeur : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis.
      </p>

      <h2>Propriété intellectuelle</h2>
      <p>
        Les textes, images, logo et éléments du site appartiennent à l&apos;éditeur ou sont utilisés avec autorisation.
        Photos non contractuelles. Les marques citées appartiennent à leurs propriétaires.
      </p>
    </PageLegale>
  )
}
