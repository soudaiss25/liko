'use client'

/* « Ajouter au panier » (contour) et « Acheter » (plein), côte à côte. Textes courts sur téléphone. */

import { C } from '@/lib/theme'

const Texte = ({ court, long }) => (
  <>
    <span className="ba-court">{court}</span>
    <span className="ba-long">{long}</span>
  </>
)

export default function BoutonsAchat({ onAjouter, onAcheter, ajouterBloque = false, acheterBloque = false, ajoute = false, ajouter, acheter }) {
  return (
    <div className="ba">
      <style href="boutons-achat" precedence="default">{css}</style>
      <button type="button" className={`ba-ajouter ${ajoute ? 'ba-fait' : ''}`} onClick={onAjouter} disabled={ajouterBloque}>
        <Texte {...ajouter} />
      </button>
      <button type="button" className="ba-acheter" onClick={onAcheter} disabled={acheterBloque}>
        <Texte {...acheter} />
      </button>
    </div>
  )
}

const css = `
  .ba { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; flex: 1; min-width: 0; }
  .ba button {
    min-height: 52px; padding: 6px 8px; border-radius: 8px; border: 2px solid ${C.ink}; cursor: pointer;
    font-family: inherit; font-size: 16px; font-weight: 800; line-height: 1.2;
  }
  .ba .ba-ajouter { background: ${C.white}; color: ${C.ink}; }
  .ba .ba-ajouter:hover { background: ${C.sand}; }
  .ba .ba-fait, .ba .ba-fait:hover { background: ${C.leaf}; border-color: ${C.leaf}; color: ${C.white}; }
  .ba .ba-acheter { background: ${C.ink}; color: ${C.white}; }
  .ba .ba-acheter:hover { background: ${C.inkDeep}; }
  .ba button:disabled { background: ${C.line}; border-color: ${C.line}; color: ${C.inkSoft}; cursor: not-allowed; }
  .ba .ba-long { display: none; }
  @media (min-width: 1000px) {
    .ba .ba-court { display: none; }
    .ba .ba-long { display: inline; }
  }
`
