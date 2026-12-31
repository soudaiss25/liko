'use client'

/* ─────────── components/admin/import/BlocPages.js ───────────
   « Pages à lire » : de la page … à la page …, avec trois raccourcis.
   `erreur` = { champ, message } après un clic avec une plage invalide.
*/

import { erreurPlage, pagesALire, resumePlage } from '@/lib/import/plage'

export default function BlocPages({ nbPages, debut, fin, onChange, erreur, lues = [] }) {
  const raccourcis = [
    { label: 'Tester 3 pages', fin: Math.min(3, nbPages) },
    { label: '10 pages', fin: Math.min(10, nbPages) },
    { label: 'Tout', fin: nbPages },
  ]
  const valide = !erreurPlage(debut, fin, nbPages)
  const nouvelles = valide ? pagesALire(debut, fin, lues) : []
  const deja = valide ? Number(fin) - Number(debut) + 1 - nouvelles.length : 0

  const champ = (nom, label, valeur) => (
    <div>
      <label className="label" htmlFor={`im-${nom}`}>{label}</label>
      <input id={`im-${nom}`} className="input" type="number" inputMode="numeric" min="1" max={nbPages} value={valeur}
        aria-invalid={erreur?.champ === nom} aria-describedby={erreur?.champ === nom ? 'im-erreur-pages' : undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange({ debut, fin, [nom]: e.target.value })} />
    </div>
  )

  return (
    <fieldset className="im-bloc im-pages">
      <legend className="label">Pages à lire</legend>
      <p className="im-note">Ce catalogue a {nbPages} pages.</p>
      <div className="im-deux">
        {champ('debut', 'De la page', debut)}
        {champ('fin', 'à la page', fin)}
      </div>
      {erreur && <p id="im-erreur-pages" className="err" role="alert">{erreur.message}</p>}
      <div className="im-tailles">
        {raccourcis.map((r) => {
          const actif = Number(debut) === 1 && Number(fin) === r.fin
          return (
            <button key={r.label} type="button" aria-pressed={actif} className={`im-pastille ${actif ? 'im-pastille-on' : ''}`}
              onClick={() => onChange({ debut: '1', fin: String(r.fin) })}>
              {r.label}
            </button>
          )
        })}
      </div>
      {valide && (
        <p className="im-resume" role="status">
          {resumePlage(nouvelles.length)}
          {deja > 0 && ` (${deja} déjà lue${deja > 1 ? 's' : ''}, pas relue${deja > 1 ? 's' : ''})`}
        </p>
      )}
    </fieldset>
  )
}
