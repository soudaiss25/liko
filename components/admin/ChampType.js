'use client'

/* ─────────── components/admin/ChampType.js ───────────
   Le « Type » d'un produit : une liste déroulante, pour que les choix se voient tout de suite.
   « Autre type… » ouvre en dessous le champ libre (nouveau type + anti-doublon).
   S'il n'y a encore aucun type à proposer, on affiche directement le champ libre.

   Donner `key={categorie}` pour que « Autre type… » se referme quand la catégorie change.
*/

import { useState } from 'react'
import ChampLibre from '@/components/admin/ChampLibre'

const AUTRE = '__autre'

/* Les suggestions d'abord, puis les types déjà utilisés en base, sans répétition */
export const optionsType = (suggestions, connus, enregistre) =>
  [...new Set([...suggestions, ...connus.map((c) => c.valeur), ...(enregistre ? [enregistre] : [])])]

export default function ChampType({ label, valeur, onChange, connus, suggestions, enregistre, refusees, onRefuser }) {
  const [autre, setAutre] = useState(false)
  const options = optionsType(suggestions, connus, enregistre)
  const libre = { nom: 'type', valeur, onChange, connus, suggestions, refusees, onRefuser, placeholder: 'Ex : Téléphones' }

  if (options.length === 0) return <ChampLibre {...libre} id="sous_categorie" label={label} />

  // Une valeur hors liste ne peut venir que du champ libre : il reste alors ouvert
  const enSaisie = autre || (!!valeur && !options.includes(valeur))

  return (
    <>
      <div className="field">
        <label className="label" htmlFor="sous_categorie">{label}</label>
        <select id="sous_categorie" className="input" value={enSaisie ? AUTRE : valeur}
          onChange={(e) => {
            const v = e.target.value
            setAutre(v === AUTRE)
            onChange(v === AUTRE ? '' : v)
          }}>
          <option value="">Choisis un type</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
          <option value={AUTRE}>Autre type…</option>
        </select>
      </div>
      {enSaisie && (
        <ChampLibre {...libre} id="sous_categorie_libre" label="Nom du nouveau type"
          onChoisir={(v) => { if (options.includes(v)) setAutre(false) }} />
      )}
    </>
  )
}
