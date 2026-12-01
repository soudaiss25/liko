/* Brouillon rédigé automatiquement : à faire valider avant la mise en ligne. */

import PageLegale from '@/components/legal/PageLegale'
import { NOM_BOUTIQUE, WHATSAPP_CHIFFRES, EMAIL_CONTACT } from '@/lib/config'

export const metadata = { title: `Confidentialité — ${NOM_BOUTIQUE}` }

export default function Confidentialite() {
  return (
    <PageLegale titre="Confidentialité">
      <p>
        Cette page explique quelles informations le site collecte, pourquoi, et comment tu peux les consulter ou les faire supprimer.
      </p>

      <h2>Les informations que nous collectons</h2>
      <ul>
        <li><b>Prénom</b> (obligatoire) et <b>nom</b> : pour t&apos;appeler et préparer ta livraison.</li>
        <li><b>Numéro de téléphone</b> : pour t&apos;appeler afin de confirmer ta commande, te livrer, et te contacter sur WhatsApp.</li>
        <li><b>Adresse e-mail</b> (facultative) : pour t&apos;écrire au sujet de ta commande.</li>
        <li><b>Adresse de livraison</b> : l&apos;île, le quartier et un repère, pour livrer.</li>
        <li>
          <b>Tes commandes</b> : les produits, les tailles et couleurs, les montants, le suivi, ainsi que les avances reçues,
          les remboursements et le moyen de paiement utilisé (avec la référence de la transaction mobile money).
        </li>
        <li>
          <b>Si tu crées un compte</b> : un nom d&apos;utilisateur et un mot de passe. Le mot de passe est géré par le service
          d&apos;authentification : notre équipe ne peut pas le lire.
        </li>
      </ul>

      <h2>Sur ton appareil</h2>
      <ul>
        <li>Ton <b>panier</b> et la liste des <b>commandes que tu as suivies</b> sont gardés dans le navigateur de ton appareil (stockage local).</li>
        <li>Si tu es connecté, un <b>cookie de session</b> garde ta connexion.</li>
        <li>Le site n&apos;utilise ni publicité ni outil de mesure d&apos;audience.</li>
      </ul>

      <h2>À quoi servent ces informations</h2>
      <ul>
        <li>Traiter, confirmer, acheter, expédier et livrer ta commande.</li>
        <li>Te permettre de suivre ta commande, avec ou sans compte.</li>
        <li>Enregistrer les paiements d&apos;avance et les remboursements.</li>
        <li>Te contacter au sujet de ta commande (téléphone, WhatsApp, e-mail).</li>
      </ul>

      <h2>Qui y a accès</h2>
      <p>
        L&apos;équipe d&apos;administration du site et nos collaborateurs aux Comores (pour la livraison et l&apos;encaissement). Nos collaborateurs
        à l&apos;étranger préparent les achats et les envois. Nos prestataires : Supabase (base de données et comptes, données stockées
        en Irlande), Vercel (hébergement du site), WhatsApp (service client).
      </p>

      <h2>Combien de temps nous les gardons</h2>
      <p>Les comptes sont conservés tant qu&apos;ils sont actifs et supprimés après 3 ans d&apos;inactivité. Les commandes sont conservées 10 ans.</p>

      <h2>Tes droits</h2>
      <p>
        Tu peux demander à consulter, corriger ou supprimer tes informations en nous écrivant sur WhatsApp au{' '}
        <a href={`https://wa.me/${WHATSAPP_CHIFFRES}`}>+269 379 76 74</a>. Cadre légal : loi comorienne du 26 juin 2014 portant protection des données à caractère personnel.
      </p>

      <h2>Responsable du traitement</h2>
      <p>
        L&apos;équipe {NOM_BOUTIQUE}, par WhatsApp
        {EMAIL_CONTACT && <> ou par e-mail : <a href={`mailto:${EMAIL_CONTACT}`}>{EMAIL_CONTACT}</a></>}.
      </p>
    </PageLegale>
  )
}
