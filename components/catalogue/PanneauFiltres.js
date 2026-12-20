'use client'

/* ─────────── components/catalogue/PanneauFiltres.js ───────────
   Les filtres du catalogue : Type, Marque (avec le nombre de produits), Prix, Pour qui.
   Même contenu partout : colonne à gauche sur ordinateur, panneau qui monte du bas sur téléphone.

   <PanneauFiltres filtres facettes total avecPublic onChanger onEffacer />
   onChanger({ type: 'Téléphones' }) fusionne les changements dans les filtres.
*/

import { useState } from 'react'
import { formatKMF } from '@/lib/produit'
import { C } from '@/lib/theme'

const PUBLICS = [{ valeur: 'tout', label: 'Tous' }, { valeur: 'femme', label: 'Femme' }, { valeur: 'homme', label: 'Homme' }, { valeur: 'enfant', label: 'Enfant' }]

export default function PanneauFiltres({ filtres, facettes, avecPublic, onChanger }) {
  const [min, setMin] = useState(filtres.min ?? '')
  const [max, setMax] = useState(filtres.max ?? '')

  const appliquerPrix = () => {
    const nombre = (v) => (v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Math.floor(Number(v)))
    onChanger({ min: nombre(min), max: nombre(max) })
  }
  const surEntree = (e) => { if (e.key === 'Enter') { e.preventDefault(); appliquerPrix() } }

  const basculerMarque = (m) =>
    onChanger({ marques: filtres.marques.includes(m) ? filtres.marques.filter((x) => x !== m) : [...filtres.marques, m] })

  return (
    <div className="pf">
      <style href="panneau-filtres" precedence="default">{css}</style>

      {facettes.types.length > 0 && (
        <fieldset className="pf-bloc">
          <legend className="pf-titre">Type</legend>
          <label className="pf-ligne">
            <input type="radio" name="pf-type" checked={!filtres.type} onChange={() => onChanger({ type: '', marques: [] })} /> <span>Tous les types</span>
          </label>
          {facettes.types.map((t) => (
            <label key={t.valeur} className="pf-ligne">
              <input type="radio" name="pf-type" checked={filtres.type === t.valeur} onChange={() => onChanger({ type: t.valeur, marques: [] })} />
              <span>{t.valeur} <small>({t.nombre})</small></span>
            </label>
          ))}
        </fieldset>
      )}

      {facettes.marques.length > 0 && (
        <fieldset className="pf-bloc">
          <legend className="pf-titre">Marque</legend>
          {facettes.marques.map((m) => (
            <label key={m.valeur} className="pf-ligne">
              <input type="checkbox" checked={filtres.marques.includes(m.valeur)} onChange={() => basculerMarque(m.valeur)} />
              <span>{m.valeur} <small>({m.nombre})</small></span>
            </label>
          ))}
        </fieldset>
      )}

      <fieldset className="pf-bloc">
        <legend className="pf-titre">Prix (KMF)</legend>
        <div className="pf-prix">
          <label className="visually-hidden" htmlFor="pf-min">Prix minimum</label>
          <input id="pf-min" className="pf-input" inputMode="numeric" placeholder="Min" value={min}
            onChange={(e) => setMin(e.target.value.replace(/[^\d]/g, ''))} onBlur={appliquerPrix} onKeyDown={surEntree} />
          <span aria-hidden="true">–</span>
          <label className="visually-hidden" htmlFor="pf-max">Prix maximum</label>
          <input id="pf-max" className="pf-input" inputMode="numeric" placeholder="Max" value={max}
            onChange={(e) => setMax(e.target.value.replace(/[^\d]/g, ''))} onBlur={appliquerPrix} onKeyDown={surEntree} />
        </div>
        <div className="pf-puces">
          {[50000, 100000, 200000].map((v) => (
            <button key={v} type="button" className={`pf-puce ${filtres.max === v && filtres.min === null ? 'pf-puce-on' : ''}`}
              aria-pressed={filtres.max === v && filtres.min === null}
              onClick={() => { setMin(''); setMax(String(v)); onChanger({ min: null, max: filtres.max === v ? null : v }); if (filtres.max === v) setMax('') }}>
              Moins de {formatKMF(v)}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="pf-bloc">
        <legend className="pf-titre">Promotions</legend>
        <label className="pf-ligne">
          <input type="checkbox" checked={!!filtres.promo} onChange={() => onChanger({ promo: !filtres.promo })} />
          <span>En promotion</span>
        </label>
      </fieldset>

      {avecPublic && (
        <fieldset className="pf-bloc">
          <legend className="pf-titre">Pour qui ?</legend>
          <div className="pf-puces">
            {PUBLICS.map((p) => (
              <button key={p.valeur} type="button" aria-pressed={filtres.pour === p.valeur}
                className={`pf-puce ${filtres.pour === p.valeur ? 'pf-puce-on' : ''}`} onClick={() => onChanger({ pour: p.valeur })}>
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}

const css = `
  .pf { display: flex; flex-direction: column; gap: 20px; }
  .pf-bloc { border: none; margin: 0; padding: 0; min-width: 0; }
  .pf-titre { font-size: 15px; font-weight: 800; color: ${C.inkDeep}; padding: 0; margin-bottom: 6px; }
  .pf-ligne { display: flex; align-items: center; gap: 10px; min-height: 44px; font-size: 15px; color: ${C.inkDeep}; cursor: pointer; }
  .pf-ligne input { width: 20px; height: 20px; accent-color: ${C.ink}; flex: none; }
  .pf-ligne small { color: ${C.inkSoft}; font-size: 14px; }
  .pf-prix { display: flex; align-items: center; gap: 8px; }
  .pf-input { flex: 1; min-width: 0; min-height: 44px; padding: 0 12px; border: 1.5px solid ${C.line}; border-radius: 8px; background: ${C.sand}; font-size: 16px; font-family: inherit; color: ${C.inkDeep}; outline: none; }
  .pf-input:focus { border-color: ${C.ink}; background: ${C.white}; }
  .pf-puces { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .pf-puce { min-height: 44px; padding: 0 14px; border-radius: 22px; border: 1.5px solid ${C.line}; background: ${C.white}; color: ${C.inkDeep}; font-family: inherit; font-size: 14px; font-weight: 700; cursor: pointer; }
  .pf-puce-on { background: ${C.ink}; border-color: ${C.ink}; color: ${C.white}; }
`
