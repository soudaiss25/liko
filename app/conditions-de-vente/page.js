/* Brouillon rédigé automatiquement : à faire valider avant la mise en ligne. */

import PageLegale from '@/components/legal/PageLegale'
import { DELAI_LIVRAISON, NOM_BOUTIQUE, WHATSAPP_CHIFFRES } from '@/lib/config'

export const metadata = { title: `Conditions de vente — ${NOM_BOUTIQUE}` }

export default function ConditionsDeVente() {
  return (
    <PageLegale titre="Conditions de vente">
      <h2>1. Qui vend</h2>
      <p>
        Les produits sont vendus par {NOM_BOUTIQUE}, projet pilote en cours de création, Comores. Service client : WhatsApp au{' '}
        <a href={`https://wa.me/${WHATSAPP_CHIFFRES}`}>+269 379 76 74</a>.
      </p>

      <h2>2. Produits et prix</h2>
      <p>
        Les prix sont indiqués en francs comoriens (KMF). Le prix d&apos;un produit peut être moins cher quand tu en achètes plusieurs d&apos;un coup :
        le prix de chaque mode est affiché sur la fiche du produit. Les frais de livraison dépendent de l&apos;île et
        sont affichés avant la validation de la commande.
      </p>

      <h2>3. Commander</h2>
      <p>
        Tu peux commander sans créer de compte. Il suffit d&apos;indiquer ton prénom, ton numéro de téléphone, ton île et ton
        adresse de livraison. Après ta commande, nous t&apos;appelons pour la confirmer : <b>rien n&apos;est acheté avant cette
        confirmation</b>. Tu reçois un lien de suivi qui te permet de suivre ta commande à tout moment. Un même numéro de
        téléphone ne peut pas avoir plus de 3 commandes en attente de confirmation.
      </p>

      <h2>4. Paiement</h2>
      <p>Le mode de paiement dépend du produit :</p>
      <ul>
        <li><b>Paiement à la livraison</b> : tu paies en espèces quand tu reçois ta commande. Rien à payer à la commande.</li>
        <li>
          <b>Avance demandée</b> : certains produits demandent une avance, dont le montant par pièce est indiqué sur la fiche
          du produit et dans le récapitulatif de ta commande. Tu la paies en espèces auprès de notre équipe aux Comores,
          par Huri Money ou par MVola. <b>La commande n&apos;est confirmée qu&apos;une fois l&apos;avance reçue en entier.</b>{' '}
          Le reste est payé en espèces à la livraison.
        </li>
      </ul>
      <p>Si ta commande contient les deux types de produits, tu paies l&apos;avance des produits concernés, puis le reste à la livraison.</p>

      <h2>5. Avance : quand est-elle remboursée ?</h2>
      <ul>
        <li>
          Tant que {NOM_BOUTIQUE} <b>n&apos;a pas acheté ton produit auprès du fournisseur</b>, ton avance est remboursable si tu annules,
          ou si nous retirons ce produit de ta commande (par exemple parce qu&apos;il est indisponible).
        </li>
        <li>
          Une fois le produit acheté, l&apos;avance <b>ne peut plus être rendue</b>. Nous t&apos;appelons toujours avant d&apos;acheter.
        </li>
        <li>Les remboursements se font en espèces, par Huri Money ou par MVola, et sont enregistrés dans le suivi de ta commande.</li>
      </ul>

      <h2>6. Délai et livraison</h2>
      <p>
        Les produits sont achetés après la confirmation de ta commande, puis expédiés aux Comores. Le délai est
        <b> indicatif : {DELAI_LIVRAISON}</b>. Nous livrons sur les 3 îles : Grande Comore, Anjouan et Mohéli. Nous
        t&apos;appelons avant la livraison ; garde ton téléphone près de toi.
      </p>

      <h2>7. Annuler ta commande</h2>
      <p>
        Tu peux annuler toi-même ta commande depuis sa page de suivi, <b>tant qu&apos;elle n&apos;est pas confirmée et
        qu&apos;aucune avance n&apos;a été payée</b>. Dans les autres cas, écris-nous sur WhatsApp au +269 379 76 74. Voir aussi la
        page <a href="/retours">Retours</a>.
      </p>

      <h2>8. Réclamations et litiges</h2>
      <p>
        Pour toute question ou réclamation, contacte-nous d&apos;abord sur WhatsApp. En l&apos;absence d&apos;accord sur WhatsApp, nous rechercherons une solution amiable.
        À défaut, le litige relèvera des tribunaux compétents des Comores.
      </p>
    </PageLegale>
  )
}
