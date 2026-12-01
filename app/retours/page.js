/* Brouillon rédigé automatiquement : à faire valider avant la mise en ligne. */

import PageLegale, { AFaire } from '@/components/legal/PageLegale'
import { WHATSAPP_CHIFFRES, NOM_BOUTIQUE } from '@/lib/config'

export const metadata = { title: `Retours et remboursements — ${NOM_BOUTIQUE}` }

export default function Retours() {
  return (
    <PageLegale titre="Retours et remboursements">
      <h2>Annuler avant l&apos;achat</h2>
      <p>
        Tant que ta commande n&apos;est pas confirmée et qu&apos;aucune avance n&apos;est payée, tu peux l&apos;annuler toi-même depuis
        la page de suivi. Si tu as payé une avance, écris-nous sur WhatsApp au{' '}
        <a href={`https://wa.me/${WHATSAPP_CHIFFRES}`}>+269 379 76 74</a> : nous annulons ta commande pour toi.
      </p>

      <h2>Ton avance en cas d&apos;annulation</h2>
      <ul>
        <li>L&apos;avance des produits <b>pas encore achetés</b> (pas encore mis dans un envoi) t&apos;est remboursée.</li>
        <li>L&apos;avance des produits <b>déjà achetés</b> est conservée : elle n&apos;est plus remboursable.</li>
        <li>
          Si nous retirons un produit de ta commande (par exemple parce qu&apos;il est indisponible chez le fournisseur), la part
          d&apos;avance correspondante t&apos;est rendue, sauf si ce produit était déjà acheté.
        </li>
        <li>Le remboursement est enregistré dans le suivi de ta commande (espèces, Huri Money ou MVola).</li>
      </ul>

      <h2>Un produit indisponible</h2>
      <p>
        Si un produit n&apos;est plus disponible chez notre fournisseur, nous t&apos;appelons pour te proposer une solution : retirer
        le produit de ta commande, ou attendre.
      </p>

      <h2>Retour ou échange d&apos;un produit reçu</h2>
      <p>
        <AFaire>conditions de retour et d&apos;échange : délai pour signaler un problème, état du produit, qui paie le transport</AFaire>
      </p>

      <h2>Refus à la livraison</h2>
      <p>
        Si tu refuses ta commande à la livraison, elle est marquée « livraison ratée ». <AFaire>sort de l&apos;avance et frais éventuels en cas de refus</AFaire>
      </p>

      <h2>Nous contacter</h2>
      <p>
        WhatsApp : <a href={`https://wa.me/${WHATSAPP_CHIFFRES}`}>+269 379 76 74</a>. Indique le numéro de ta commande
        (par exemple CMD-0012).
      </p>
    </PageLegale>
  )
}
