'use client'

/* ─────────── components/produit/ChoixConfig.js ───────────
   Le choix de la configuration sur la fiche produit, façon Back Market :
   une rangée de grandes cartes par option, dans l'ordre État, Stockage, Réseau, Couleur, Taille.
   Chaque carte montre le prix de départ du choix (« dès 380 000 KMF ») quand les prix diffèrent.
   Une carte qui n'existe pas avec les choix déjà faits est grisée et barrée.

   Props : variantes, produit, choix ({ cle: valeur } : tout ce qui est coché, y compris les choix imposés d'office),
           manuels (ce que le client a choisi lui-même : sert à griser), onChoisir(cle, valeur), manque (met en avant ce qui reste à choisir),
           independantes (anciennes données : tailles et couleurs en lignes séparées, les choix ne se filtrent pas)
*/

import { Check, WifiOff } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import {
  OPTIONS, optionsDuProduit, valeurPossible, prixDepartValeur, aPrixPropres, RESEAU_WIFI,
} from '@/lib/configurations'
import { codeCouleur, formatKMF } from '@/lib/produit'
import { C } from '@/lib/theme'

export default function ChoixConfig({ variantes, produit, choix, manuels = choix, onChoisir, manque = false, independantes = false }) {
  const options = optionsDuProduit(variantes)
  const avecPrix = aPrixPropres(variantes)

  return (
    <div id="choix-variante" className={`cc ${manque ? 'cc-manque' : ''}`}>
      <style href="produit-choix-config" precedence="default">{css}</style>
      {OPTIONS.filter((o) => options[o.cle].length > 0).map((o) => {
        const titre = o.cle === 'taille' && produit?.categorie === 'Chaussures' ? 'Pointure' : o.titre
        return (
          <div key={o.cle} className="cc-groupe">
            <div className="cc-titre" id={`cc-${o.cle}`}>{titre}</div>
            <div className="cc-rangee" role="group" aria-labelledby={`cc-${o.cle}`}>
              {options[o.cle].map((valeur) => {
                const possible = independantes
                  ? variantes.some((v) => v[o.cle] === valeur && v.disponible !== false)   // anciennes données : chaque choix est libre
                  : valeurPossible(variantes, manuels, o.cle, valeur)   // grisé selon les choix faits par le client (pas ceux imposés d'office)
                const choisie = choix[o.cle] === valeur
                const des = avecPrix && possible ? prixDepartValeur(variantes, produit, manuels, o.cle, valeur) : null
                const code = o.cle === 'couleur' ? codeCouleur(valeur) : null
                return (
                  <button key={valeur} type="button" aria-pressed={choisie} disabled={!possible}
                    title={possible ? undefined : 'Indisponible avec ton choix'}
                    className={`cc-carte ${choisie ? 'cc-carte-on' : ''}`}
                    onClick={() => onChoisir(o.cle, valeur)}>
                    <span className="cc-nom">
                      {o.cle === 'couleur' && <span aria-hidden="true" className="cc-rond" style={{ background: code || '#d9d9d9' }} />}
                      {valeur}
                      {choisie && <Check size={16} strokeWidth={3} aria-hidden="true" />}
                    </span>
                    {des != null && <span className="cc-prix">dès {formatKMF(des)} KMF</span>}
                  </button>
                )
              })}
            </div>
            {o.cle === 'reseau' && choix.reseau === RESEAU_WIFI && (
              <p className="cc-alerte" role="note">
                <Icone icone={WifiOff} />
                <span>Ce téléphone ne fonctionne pas avec une carte SIM : pas d&apos;appels ni de données mobiles, Wi-Fi seulement.</span>
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

const css = `
  .cc { border-radius: 10px; }
  .cc-manque { outline: 2px solid ${C.clay}; outline-offset: 8px; }
  .cc-groupe { margin-bottom: 20px; }
  .cc-titre { font-size: 15px; font-weight: 700; color: ${C.inkDeep}; margin-bottom: 8px; }
  .cc-rangee { display: flex; flex-wrap: wrap; gap: 8px; }
  .cc-carte {
    display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 2px;
    min-height: 52px; min-width: 88px; padding: 8px 14px; border-radius: 10px; text-align: left; cursor: pointer;
    font-family: inherit; background: ${C.white}; color: ${C.inkDeep}; border: 1.5px solid ${C.line};
  }
  .cc-carte:hover:not(:disabled) { border-color: ${C.inkSoft}; }
  .cc-carte:focus-visible { outline: 2px solid ${C.ink}; outline-offset: 2px; }
  .cc-carte-on { border-color: ${C.ink}; box-shadow: inset 0 0 0 1px ${C.ink}; background: #f3f8fb; }
  .cc-carte:disabled { cursor: not-allowed; color: ${C.inkSoft}; background: ${C.bgGrey}; text-decoration: line-through; opacity: .7; }
  .cc-nom { display: inline-flex; align-items: center; gap: 6px; font-size: 15px; font-weight: 700; }
  .cc-prix { font-size: 13px; font-weight: 500; color: ${C.inkSoft}; text-decoration: none; }
  .cc-rond { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(0,0,0,.25); flex: none; }
  .cc-alerte { display: flex; align-items: flex-start; gap: 10px; margin: 10px 0 0; padding: 12px 14px; border: 1.5px solid #d8a93a; background: #fbf3dc; border-radius: 10px; font-size: 15px; font-weight: 600; color: #4d3305; line-height: 1.4; }
  .cc-alerte svg { flex: none; margin-top: 2px; }
`
