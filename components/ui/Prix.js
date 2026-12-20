'use client'

/* ─────────── components/ui/Prix.js ───────────
   Les petits morceaux d'affichage d'un prix, partagés par les cartes, la fiche, le panier et la commande.

   <LigneDevises kmf={300000} />            → « ≈ 610 € · ≈ 682 $ » (petit, gris, toujours affiché avec le KMF)
   <PrixBarre barre={350000} prix={300000} /> → ancien prix barré + badge « -14 % » (rien si le barré n'est pas plus haut)
   <MentionDevises />                        → « Prix en euros et en dollars à titre indicatif… »
*/

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { abonnerTaux, chargerTaux, lireTaux, ligneDevises, pourcentageReduction, MENTION_DEVISES } from '@/lib/devises'
import { formatKMF } from '@/lib/produit'
import { useAuMontage } from '@/lib/hooks'
import { C } from '@/lib/theme'

/* Les taux sont lus une seule fois pour toute la page, puis tous les prix se mettent à jour ensemble */
function useTaux() {
  const [taux, setTaux] = useState(lireTaux())
  useAuMontage(() => {
    const arreter = abonnerTaux(setTaux)
    chargerTaux(createClient())
    return arreter
  }, [])
  return taux
}

export function LigneDevises({ kmf, className = '' }) {
  const taux = useTaux()
  const texte = ligneDevises(kmf, taux)
  if (!texte) return null
  return <span className={`prix-devises ${className}`}><style href="ui-prix" precedence="default">{css}</style>{texte}</span>
}

export function PrixBarre({ barre, prix, className = '' }) {
  const pct = pourcentageReduction(barre, prix)
  if (!pct) return null
  return (
    <span className={`prix-barre-bloc ${className}`}>
      <style href="ui-prix" precedence="default">{css}</style>
      <s className="prix-barre"><span className="visually-hidden">Ancien prix : </span>{formatKMF(barre)} KMF</s>
      <span className="prix-reduction">-{pct} %</span>
    </span>
  )
}

export function MentionDevises({ className = '' }) {
  return <p className={`prix-mention ${className}`}><style href="ui-prix" precedence="default">{css}</style>{MENTION_DEVISES}</p>
}

const css = `
  .prix-devises { display: block; font-size: 13px; font-weight: 500; color: ${C.inkSoft}; line-height: 1.3; }
  .prix-barre-bloc { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .prix-barre { font-size: 14px; font-weight: 500; color: ${C.inkSoft}; }
  .prix-reduction { font-size: 13px; font-weight: 800; color: #fff; background: #c2412d; border-radius: 6px; padding: 2px 7px; line-height: 1.3; }
  .prix-mention { font-size: 13px; color: ${C.inkSoft}; margin: 8px 0 0; line-height: 1.4; }
`
