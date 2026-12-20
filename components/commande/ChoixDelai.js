'use client'

/* ─────────── components/commande/ChoixDelai.js ───────────
   Choix du délai de livraison annoncé au client : 3 boutons rapides (à partir d'aujourd'hui),
   ou deux dates au choix, avec un aperçu de ce que le client verra.
   <ChoixDelai valeur={{ debut, fin }} onChange={({ debut, fin }) => …} />
*/

import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { DELAIS_RAPIDES, periodeRapide, periodeValide, textePeriode, versISO } from '@/lib/periode'
import { C } from '@/lib/theme'

export default function ChoixDelai({ valeur, onChange }) {
  const [dates, setDates] = useState(false)
  const aujourdhui = new Date()
  const min = versISO(aujourdhui)
  const valide = periodeValide(valeur.debut, valeur.fin)
  const actif = (d) => {
    const p = periodeRapide(d)
    return !dates && valeur.debut === p.debut && valeur.fin === p.fin
  }

  return (
    <div className="cd">
      <style href="choix-delai" precedence="default">{css}</style>
      <div className="cd-rapides" role="group" aria-label="Délai de livraison">
        {DELAIS_RAPIDES.map((d) => (
          <button key={d.id} type="button" aria-pressed={actif(d)} className={`cd-btn ${actif(d) ? 'cd-btn-on' : ''}`}
            onClick={() => { setDates(false); onChange(periodeRapide(d)) }}>
            {d.label}
          </button>
        ))}
        <button type="button" aria-pressed={dates} className={`cd-btn ${dates ? 'cd-btn-on' : ''}`} onClick={() => setDates(true)}>
          <Icone icone={CalendarDays} taille={18} /> Choisir les dates
        </button>
      </div>
      {dates && (
        <div className="cd-dates">
          <label>Du <input type="date" className="input" min={min} value={valeur.debut}
            onChange={(e) => onChange({ debut: e.target.value, fin: valeur.fin && valeur.fin < e.target.value ? e.target.value : valeur.fin })} /></label>
          <label>Au <input type="date" className="input" min={valeur.debut || min} value={valeur.fin}
            onChange={(e) => onChange({ debut: valeur.debut, fin: e.target.value })} /></label>
        </div>
      )}
      {valide
        ? <p className="cd-apercu" role="status">Le client verra : livraison prévue {textePeriode(valeur.debut, valeur.fin, { court: true })}</p>
        : <p className="cd-apercu cd-apercu-vide">Choisis un délai pour continuer.</p>}
    </div>
  )
}

const css = `
  .cd-rapides { display: flex; flex-wrap: wrap; gap: 8px; }
  .cd-btn { min-height: 44px; padding: 0 14px; border-radius: 22px; border: 1.5px solid ${C.line}; background: ${C.white}; color: ${C.inkDeep}; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
  .cd-btn-on { background: ${C.ink}; border-color: ${C.ink}; color: ${C.white}; }
  .cd-dates { display: flex; gap: 12px; margin-top: 10px; flex-wrap: wrap; }
  .cd-dates label { flex: 1; min-width: 140px; font-size: 14px; font-weight: 700; color: ${C.inkDeep}; display: flex; flex-direction: column; gap: 4px; }
  .cd-apercu { margin: 10px 0 0; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; background: ${C.sand}; border-radius: 8px; padding: 10px 12px; }
  .cd-apercu-vide { color: ${C.inkSoft}; font-weight: 500; }
`
