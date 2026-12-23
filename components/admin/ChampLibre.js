'use client'

/* ─────────── components/admin/ChampLibre.js ───────────
   Champ avec suggestions pour un « Type » ou une « Marque » que l'admin peut créer lui-même.
   - Propose d'abord ce qui existe déjà en base (avec le nombre de produits), puis les suggestions de départ.
   - Tape un nouveau nom : « + Créer le type "Power banks" ».
   - Anti-doublons : « Tu voulais dire "Téléphones" ? » quand le nom ressemble (accents, majuscules, pluriel).

   <ChampLibre id nom="type" label valeur onChange connus={[{valeur, nombre}]} suggestions={[…]}
               refusees={…} onRefuser={…} />
   `valeur` est le texte tapé ; `refusees` = libellés que l'admin a choisi de créer malgré la ressemblance.
*/

import { useState } from 'react'
import { Plus } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { normaliserLibelle, nettoyerLibelle, libelleProche } from '@/lib/produit'
import { C } from '@/lib/theme'

export default function ChampLibre({ id, nom, label, valeur, onChange, connus, suggestions, refusees, onRefuser, placeholder, onChoisir }) {
  const [ouvert, setOuvert] = useState(false)

  const dejaConnus = new Set(connus.map((c) => c.valeur))
  const propositions = [
    ...connus,
    ...suggestions.filter((s) => !dejaConnus.has(s)).map((s) => ({ valeur: s, nombre: 0 })),
  ]
  const cle = normaliserLibelle(valeur)
  const filtrees = propositions.filter((p) => !cle || normaliserLibelle(p.valeur).includes(cle)).slice(0, 8)
  const existeExactement = propositions.some((p) => p.valeur === nettoyerLibelle(valeur))
  const proche = libelleProche(valeur, propositions.map((p) => p.valeur))
  const doitConfirmer = !!proche && !refusees.includes(nettoyerLibelle(valeur))

  const choisir = (v) => { onChange(v); setOuvert(false); onChoisir?.(v) }

  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input id={id} className="input" value={valeur} autoComplete="off" maxLength={40} placeholder={placeholder}
          onChange={(e) => { onChange(e.target.value); setOuvert(true) }}
          onFocus={() => setOuvert(true)}
          onBlur={() => { setOuvert(false); onChange(nettoyerLibelle(valeur)) }} />
        {ouvert && (filtrees.length > 0 || (valeur.trim() && !existeExactement)) && (
          <ul className="cl-liste" role="listbox" aria-label={`Propositions : ${nom}`}>
            {filtrees.map((p) => (
              <li key={p.valeur} role="option" aria-selected={p.valeur === valeur}>
                <button type="button" className="cl-option" onMouseDown={(e) => e.preventDefault()} onClick={() => choisir(p.valeur)}>
                  {p.valeur} {p.nombre > 0 && <small>({p.nombre} produit{p.nombre > 1 ? 's' : ''})</small>}
                </button>
              </li>
            ))}
            {valeur.trim() && !existeExactement && !proche && (
              <li>
                <button type="button" className="cl-option cl-creer" onMouseDown={(e) => e.preventDefault()} onClick={() => choisir(nettoyerLibelle(valeur))}>
                  <Icone icone={Plus} taille={16} /> Créer le {nom} « {nettoyerLibelle(valeur)} »
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
      {doitConfirmer && (
        <div className="cl-proche" role="alert">
          <p>Tu voulais dire « {proche} » ?</p>
          <div className="cl-proche-actions">
            <button type="button" className="btn-primary" onClick={() => choisir(proche)}>Oui, utiliser {proche}</button>
            <button type="button" className="btn-secondary" onClick={() => onRefuser(nettoyerLibelle(valeur))}>Non, créer « {nettoyerLibelle(valeur)} »</button>
          </div>
        </div>
      )}
      <style href="champ-libre" precedence="default">{`
        .cl-liste { position: absolute; z-index: 15; left: 0; right: 0; top: calc(100% + 4px); margin: 0; padding: 4px; list-style: none; background: ${C.white}; border: 1.5px solid ${C.line}; border-radius: 10px; box-shadow: 0 8px 24px rgba(20,58,75,0.14); max-height: 280px; overflow-y: auto; }
        .cl-option { display: flex; align-items: center; gap: 6px; width: 100%; min-height: 44px; padding: 0 12px; background: none; border: none; border-radius: 8px; text-align: left; font-family: inherit; font-size: 15px; color: ${C.inkDeep}; cursor: pointer; }
        .cl-option:hover { background: ${C.sand}; }
        .cl-option small { color: ${C.inkSoft}; }
        .cl-creer { font-weight: 700; color: ${C.ink}; }
        .cl-proche { margin-top: 8px; background: ${C.sand}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px; }
        .cl-proche p { margin: 0 0 8px; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; }
        .cl-proche-actions { display: flex; gap: 8px; flex-wrap: wrap; }
      `}</style>
    </div>
  )
}
