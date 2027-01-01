'use client'

/* ─────────── components/admin/import/CarteImport.js ───────────
   Un produit lu dans le catalogue, à vérifier avant de créer son brouillon.
*/

import { Check, X, ImageOff } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import Badge from '@/components/ui/Badge'
import { formatKMF, taillesProposees, ordonnerValeurs, modeTailles } from '@/lib/produit'
import { raisonsAVerifier } from '@/components/admin/import/regles'

/* Une photo gardée dans le navigateur (pas encore envoyée) */
export function Vignette({ blob, alt, className }) {
  if (!blob) return <span className={`${className} im-vide`} role="img" aria-label={`${alt} : absente`}><Icone icone={ImageOff} taille={20} /></span>
  return (
    <span className={className}>
      <img alt={alt} ref={(img) => {
        if (!img) return undefined
        const url = URL.createObjectURL(blob)
        img.src = url
        return () => URL.revokeObjectURL(url)
      }} />
    </span>
  )
}

const DEVISES = { USD: '$', EUR: '€', CNY: '¥', KMF: 'KMF' }

export default function CarteImport({ b, categorie, doublon, coche, onChange }) {
  const raisons = raisonsAVerifier(b)
  const tailles = ordonnerValeurs([...new Set([...taillesProposees(categorie), ...b.tailles])], taillesProposees(categorie))
  const couleur = (i, patch) => onChange({ couleurs: b.couleurs.map((c, j) => (j === i ? { ...c, ...patch } : c)) })
  const id = (champ) => `${champ}-${b.id}`

  return (
    <article className={`im-carte ${coche ? '' : 'im-carte-off'}`}>
      <div className="im-carte-tete">
        <label className="checkbox-row">
          <input type="checkbox" checked={coche} onChange={(e) => onChange({ importer: e.target.checked })} />
          <span>Importer</span>
        </label>
        <span className="im-ref">Réf. {b.reference || 'aucune'} · page {b.page}</span>
      </div>

      {doublon && (
        <p className="im-doublon" role="status">
          {doublon.enBase ? `Déjà en ligne : ${doublon.nom}` : `Même référence plus haut : ${doublon.nom}`}
        </p>
      )}
      {raisons.length > 0 && <div className="im-badges">{raisons.map((r) => <Badge key={r} ton="or">{r}</Badge>)}</div>}

      <div className="im-corps">
        <Vignette blob={b.photo} alt={`Photo principale de ${b.nom}`} className="im-photo" />
        <div className="im-champs">
          <label className="label" htmlFor={id('nom')}>Nom</label>
          <input id={id('nom')} className="input" value={b.nom} maxLength={80} onChange={(e) => onChange({ nom: e.target.value })} />
          <label className="label" htmlFor={id('desc')}>Description</label>
          <textarea id={id('desc')} className="input textarea" rows={3} value={b.description} onChange={(e) => onChange({ description: e.target.value })} />
          <p className="im-achat">
            {b.prix == null
              ? 'Achat : prix non indiqué sur le catalogue'
              : <>Achat : {b.prix} {DEVISES[b.devise] || b.devise}{b.prixAchatKMF ? ` = ${formatKMF(b.prixAchatKMF)} KMF` : ''}</>}
          </p>
          <label className="label" htmlFor={id('prix')}>Prix de vente (KMF)</label>
          <input id={id('prix')} className="input" type="number" inputMode="numeric" min="0" value={b.prixVente}
            aria-describedby={id('prix-aide')} onChange={(e) => onChange({ prixVente: e.target.value, prixModifie: true })} />
          <p id={id('prix-aide')} className="im-achat">Facultatif : tu pourras le mettre plus tard. Sans prix, le produit reste masqué.</p>
        </div>
      </div>

      {b.remarques && <p className="im-note">{b.remarques}</p>}
      {b.mannequinIA && <p className="im-note">Le catalogue dit que la photo du mannequin est générée ou indicative. Cette note reste dans l’admin.</p>}

      {b.couleurs.length > 0 && (
        <ul className="im-couleurs">
          {b.couleurs.map((c, i) => (
            <li key={i} className="im-couleur">
              <Vignette blob={c.photo} alt={`Couleur ${c.nom}`} className="im-mini" />
              <input className="input" aria-label={`Nom de la couleur ${i + 1}`} value={c.nom} maxLength={40}
                onChange={(e) => couleur(i, { nom: e.target.value, aVerifier: false })} />
              {c.code && <small>Code {c.code}</small>}
              {c.remarque && <small>{c.remarque}</small>}
              <div className="im-couleur-actions">
                {c.aVerifier && (
                  <button type="button" className="btn-secondary" onClick={() => couleur(i, { aVerifier: false })}>
                    <Icone icone={Check} taille={16} /> C’est bon
                  </button>
                )}
                <button type="button" className="btn-secondary" aria-label={`Retirer la couleur ${c.nom}`}
                  onClick={() => onChange({ couleurs: b.couleurs.filter((_, j) => j !== i) })}>
                  <Icone icone={X} taille={16} /> Retirer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {modeTailles(categorie) !== 'aucune' && tailles.length > 0 && (
        <div role="group" aria-label="Tailles" className="im-tailles">
          {tailles.map((t) => {
            const on = b.tailles.includes(t)
            return (
              <button key={t} type="button" aria-pressed={on} className={`im-pastille ${on ? 'im-pastille-on' : ''}`}
                onClick={() => onChange({ tailles: ordonnerValeurs(on ? b.tailles.filter((x) => x !== t) : [...b.tailles, t], taillesProposees(categorie)) })}>
                {t}
              </button>
            )
          })}
        </div>
      )}
    </article>
  )
}
