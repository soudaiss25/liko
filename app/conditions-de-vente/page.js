/* Brouillon rédigé automatiquement : à faire valider avant la mise en ligne. */

import PageLegale from '@/components/legal/PageLegale'
import { DELAI_LIVRAISON, NOM_BOUTIQUE, WHATSAPP_CHIFFRES } from '@/lib/config'
import { MODES_LEGAL, TEXTE_GLOBAL } from '@/lib/paiement'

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
        le prix de chaque mode est affiché sur la fiche du produit. Sauf mention contraire sur la fiche du produit, le prix affiché comprend la livraison
        sur les trois îles (Grande Comore, Anjouan, Mohéli). Quand la fiche indique « Livraison en plus », les frais te sont
        annoncés avant l&apos;achat, lors de l&apos;appel de confirmation, et se paient à la livraison.
      </p>

      <h2>3. Commander</h2>
      <p>
        Tu peux commander sans créer de compte. Il suffit d&apos;indiquer ton prénom, ton numéro de téléphone, ton île et ton
        adresse de livraison. Après ta commande, nous t&apos;appelons pour la confirmer : <b>rien n&apos;est acheté avant cette
        confirmation</b>. Tu reçois un lien de suivi qui te permet de suivre ta commande à tout moment. Un même numéro de
        téléphone ne peut pas avoir plus de 3 commandes en attente de confirmation.
      </p>

      <h2>4. Paiement</h2>
      <p>{TEXTE_GLOBAL}. Le moment du paiement dépend du produit : il est indiqué sur sa fiche et dans le récapitulatif de ta commande.</p>
      <ul>
        {MODES_LEGAL.map((m) => (
          <li key={m.titre}><b>{m.titre}</b> : {m.texte}</li>
        ))}
      </ul>
      <p>
        Pour une avance ou un paiement à la commande, tu paies auprès de notre équipe aux Comores, en espèces, par Huri Money ou par MVola.{' '}
        <b>La commande n&apos;est confirmée qu&apos;une fois ce paiement reçu en entier.</b> Si ta commande mélange plusieurs types de produits,
        tu paies d&apos;abord la part demandée à la commande, puis le reste à la réception.
      </p>

      <h2>5. Avance et paiement à la commande : quand sont-ils remboursés ?</h2>
      <ul>
        <li>
          Tant que {NOM_BOUTIQUE} <b>n&apos;a pas acheté ton produit auprès du fournisseur</b>, ton avance (ou ton paiement à la commande) est remboursable si tu annules,
          ou si nous retirons ce produit de ta commande (par exemple parce qu&apos;il est indisponible).
        </li>
        <li>
          Une fois le produit acheté, l&apos;avance ou le paiement à la commande <b>ne peut plus être rendu</b>. Nous t&apos;appelons toujours avant d&apos;acheter.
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
