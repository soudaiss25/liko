'use client'

/* La barre collée en bas de la fiche en mode « plusieurs versions » : pièces, total, ajout au panier ou achat. */

import { LigneDevises } from '@/components/ui/Prix'
import BoutonsAchat from '@/components/produit/BoutonsAchat'
import { texteBouton, texteAchat } from '@/lib/versions'
import { formatKMF } from '@/lib/produit'
import { C } from '@/lib/theme'

export default function BarreSelection({ pieces, total, onAjouter, onAcheter, bloque = false, message = '' }) {
  return (
    <div className="bs">
      <style href="fiche-barre-selection" precedence="default">{css}</style>
      {message && <p className="bs-message" role="status">{message} {message.startsWith('Ajouté') && <a href="/panier">Voir le panier</a>}</p>}
      {pieces > 0 && (
        <div className="bs-total" aria-live="polite">
          <span>{pieces} pièce{pieces > 1 ? 's' : ''} sélectionnée{pieces > 1 ? 's' : ''}</span>
          <div><b>{formatKMF(total)} KMF</b><LigneDevises kmf={total} /></div>
        </div>
      )}
      {pieces === 0 && !bloque && <p className="bs-aide" role="status">{texteBouton(0)}.</p>}
      <BoutonsAchat onAjouter={onAjouter} onAcheter={onAcheter} ajouterBloque={pieces === 0 || bloque} acheterBloque={pieces === 0 || bloque}
        ajouter={{ court: 'Ajouter au panier', long: pieces > 0 ? texteBouton(pieces) : 'Ajouter au panier' }}
        acheter={{ court: texteAchat(pieces), long: texteAchat(pieces) }} />
    </div>
  )
}

const css = `
  .bs {
    position: fixed; left: 0; right: 0; bottom: 61px; z-index: 39; padding: 10px 16px 12px;
    background: ${C.white}; border-top: 1px solid ${C.line}; box-shadow: 0 -6px 18px rgba(0,0,0,.08);
  }
  .bs > * { max-width: 640px; margin-left: auto; margin-right: auto; }
  .bs-message { margin: 0 auto 8px; font-size: 14px; font-weight: 700; color: #2c6e4d; line-height: 1.4; }
  .bs-message a { color: ${C.ink}; text-decoration: underline; display: inline-block; padding: 4px 0; }
  .bs-total { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 8px; font-size: 15px; font-weight: 600; color: ${C.inkDeep}; }
  .bs-total > div { text-align: right; }
  .bs-total b { display: block; font-size: 20px; }
  .bs-aide { margin: 0 auto 8px; font-size: 14px; font-weight: 700; color: ${C.inkSoft}; text-align: center; }
  @media (min-width: 1000px) { .bs { bottom: 0; } }
`
