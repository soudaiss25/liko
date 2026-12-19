/* ─────────── components/ui/Pastille.js ───────────
   La pastille de choix (taille, pointure, couleur) : la MÊME dans l'admin et sur la fiche client.

   - contour quand elle n'est pas choisie, pleine avec une coche quand elle l'est ;
   - `couleur` : code couleur → un rond de la vraie couleur devant le nom (contour pour le blanc) ;
     `couleur="autre"` → rond neutre (couleur hors liste) ;
   - `disabled` : combinaison indisponible, barrée et non cliquable ;
   - zone cliquable d'au moins 44 × 44 px, `aria-pressed` pour les lecteurs d'écran.
*/

import { Check } from 'lucide-react'
import { C } from '@/lib/theme'

export default function Pastille({ label, choisie = false, couleur, disabled = false, onClick, titre }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={choisie} title={titre}
      className={`pastille ${choisie ? 'pastille-on' : ''}`}>
      {couleur && (
        <span aria-hidden="true" className={`pastille-rond ${couleur === 'autre' ? 'pastille-rond-autre' : ''}`}
          style={couleur === 'autre' ? undefined : { background: couleur }} />
      )}
      <span>{label}</span>
      {choisie && <Check size={16} strokeWidth={3} aria-hidden="true" />}
    </button>
  )
}

/* Style injecté une seule fois (React le met en commun entre les pages qui l'utilisent) */
export const CssPastille = () => (
  <style href="ui-pastille" precedence="default">{`
    .pastille-row { display: flex; gap: 8px; flex-wrap: wrap; }
    .pastille {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      min-height: 44px; min-width: 44px; padding: 0 14px; border-radius: 22px;
      font-size: 15px; font-weight: 600; font-family: inherit; cursor: pointer;
      background: ${C.white}; color: ${C.inkDeep}; border: 1.5px solid ${C.line};
    }
    .pastille:hover { border-color: ${C.inkSoft}; }
    .pastille:focus-visible { outline: 2px solid ${C.ink}; outline-offset: 2px; }
    .pastille-on { background: ${C.ink}; border-color: ${C.ink}; color: ${C.white}; }
    .pastille-on:hover { border-color: ${C.inkDeep}; }
    .pastille-rond { width: 18px; height: 18px; border-radius: 50%; flex: none; box-shadow: inset 0 0 0 1.5px rgba(20,58,75,0.35); }
    .pastille-on .pastille-rond { box-shadow: 0 0 0 1.5px ${C.white}; }
    .pastille-rond-autre { background: repeating-linear-gradient(45deg, #d5d8dc 0 4px, #f2f3f5 4px 8px); }
    .pastille:disabled { color: ${C.inkSoft}; background: ${C.bgGrey}; text-decoration: line-through; cursor: not-allowed; border-style: dashed; }
    .pastille:disabled:hover { border-color: ${C.line}; }
  `}</style>
)
