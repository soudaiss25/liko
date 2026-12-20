'use client'

/* ─────────── components/admin/TableauConfigs.js ───────────
   Le tableau des configurations d'un produit : une carte par configuration
   (« 256 Go · Avec carte SIM · Reconditionné · Noir ») avec son prix, son prix barré et son interrupteur Disponible.
   Prix vide = prix du produit. Rien n'est enregistré ici : le formulaire garde les réglages.

   Props : configs (combinaisons voulues), reglages ({ [cleConfig]: { prix, prix_barre, disponible } }),
           prixBase (prix à l'unité du produit), onChange(cle, patch), onReglages(nouveauxReglages)
*/

import { useState } from 'react'
import { Wand2 } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import {
  CLES_OPTIONS, cleConfig, libelleConfig, memePrixPourTous, appliquerSupplement, prixConfig, optionsDuProduit,
} from '@/lib/configurations'
import { pourcentageReduction } from '@/lib/devises'
import { formatKMF } from '@/lib/produit'
import { C } from '@/lib/theme'

export default function TableauConfigs({ configs, reglages, prixBase, onChange, onReglages }) {
  const [cible, setCible] = useState('')
  const [supplement, setSupplement] = useState('')
  if (configs.length === 0) return null

  const options = optionsDuProduit(configs)
  // Les valeurs « ciblables » : celles des options qui ont au moins 2 choix (256 Go, Neuf…)
  const cibles = CLES_OPTIONS.flatMap((k) => (options[k].length > 1 ? options[k].map((v) => ({ cle: k, valeur: v })) : []))
  const choisie = cibles.find((c) => `${c.cle}|${c.valeur}` === cible)
  const base = Number(prixBase) || 0

  const toutes = () => {
    if (!(base > 0)) return
    const prix = memePrixPourTous(configs, base)
    const suivant = { ...reglages }
    for (const c of configs) suivant[cleConfig(c)] = { ...(suivant[cleConfig(c)] || { disponible: true, prix_barre: '' }), prix: prix[cleConfig(c)] }
    onReglages(suivant)
  }
  const appliquer = () => {
    if (!choisie || supplement === '' || !(base > 0)) return
    const prix = appliquerSupplement({}, configs, choisie.cle, choisie.valeur, base, supplement)
    const suivant = { ...reglages }
    for (const c of configs) {
      const k = cleConfig(c)
      if (prix[k] !== undefined) suivant[k] = { ...(suivant[k] || { disponible: true, prix_barre: '' }), prix: prix[k] }
    }
    onReglages(suivant)
  }

  return (
    <div className="tc">
      <style href="admin-tableau-configs" precedence="default">{css}</style>
      <h3 className="tc-titre">Prix de chaque configuration</h3>
      <p className="tc-aide">Laisse le prix vide pour garder le prix du produit{base > 0 ? ` (${formatKMF(base)} KMF)` : ''}.</p>

      <div className="tc-outils">
        <button type="button" className="btn-secondary" onClick={toutes} disabled={!(base > 0)}>
          <Icone icone={Wand2} taille={18} /> Même prix pour toutes
        </button>
        {cibles.length > 0 && (
          <div className="tc-supp">
            <label className="tc-supp-label" htmlFor="tc-cible">Ajouter à une option</label>
            <div className="tc-supp-ligne">
              <input id="tc-supp" className="input tc-supp-montant" type="number" inputMode="numeric" placeholder="+80000" aria-label="Montant à ajouter (KMF)"
                value={supplement} onChange={(e) => setSupplement(e.target.value)} />
              <select id="tc-cible" className="input" value={cible} onChange={(e) => setCible(e.target.value)}>
                <option value="">pour…</option>
                {cibles.map((c) => <option key={`${c.cle}|${c.valeur}`} value={`${c.cle}|${c.valeur}`}>pour {c.valeur}</option>)}
              </select>
              <button type="button" className="btn-secondary" onClick={appliquer} disabled={!choisie || supplement === '' || !(base > 0)}>Appliquer</button>
            </div>
          </div>
        )}
      </div>

      <ul className="tc-liste">
        {configs.map((c) => {
          const k = cleConfig(c)
          const r = reglages[k] || { prix: '', prix_barre: '', disponible: true }
          const prixVendu = prixConfig({ prix: r.prix }, { prix_detail: base })
          const reduction = pourcentageReduction(r.prix_barre, prixVendu)
          const barreFaux = r.prix_barre !== '' && Number(r.prix_barre) <= prixVendu
          return (
            <li key={k} className={`tc-ligne ${r.disponible === false ? 'tc-off' : ''}`}>
              <div className="tc-ligne-haut">
                <b className="tc-nom">{libelleConfig(c)}</b>
                <button type="button" className="btn-secondary tc-dispo" aria-pressed={r.disponible !== false}
                  onClick={() => onChange(k, { disponible: r.disponible === false })}>
                  {r.disponible === false ? 'Indisponible' : 'Disponible'}
                </button>
              </div>
              <div className="tc-champs">
                <label>Prix (KMF)
                  <input className="input" type="number" inputMode="numeric" min="1" value={r.prix} placeholder={base > 0 ? String(base) : 'Prix du produit'}
                    onChange={(e) => onChange(k, { prix: e.target.value })} />
                </label>
                <label>Prix barré
                  <input className="input" type="number" inputMode="numeric" min="1" value={r.prix_barre} placeholder="Facultatif"
                    onChange={(e) => onChange(k, { prix_barre: e.target.value })} aria-invalid={barreFaux} />
                </label>
              </div>
              {barreFaux && <p className="err" role="alert">Le prix barré doit être plus élevé que le prix de vente.</p>}
              {reduction > 0 && <p className="tc-promo">Promotion : -{reduction} %</p>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const css = `
  .tc { margin: 16px 0 0; }
  .tc-titre { font-size: 16px; font-weight: 700; color: ${C.inkDeep}; margin: 0; }
  .tc-aide { font-size: 14px; color: ${C.inkSoft}; margin: 2px 0 12px; line-height: 1.45; }
  .tc-outils { display: flex; flex-direction: column; gap: 12px; margin: 0 0 14px; align-items: flex-start; }
  .tc-supp { width: 100%; }
  .tc-supp-label { display: block; font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .tc-supp-ligne { display: flex; gap: 8px; flex-wrap: wrap; }
  .tc-supp-ligne .input { flex: 1; min-width: 120px; }
  .tc-supp-montant { max-width: 140px; }
  .tc-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .tc-ligne { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px; }
  .tc-off { opacity: .7; }
  .tc-off .tc-nom { text-decoration: line-through; }
  .tc-ligne-haut { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
  .tc-nom { font-size: 15px; color: ${C.inkDeep}; flex: 1; min-width: 160px; }
  .tc-dispo { min-height: 44px; }
  .tc-champs { display: flex; gap: 10px; }
  .tc-champs label { flex: 1; min-width: 0; font-size: 14px; font-weight: 600; display: flex; flex-direction: column; gap: 4px; }
  .tc-promo { margin: 8px 0 0; font-size: 14px; font-weight: 700; color: #2c6e4d; }
`
