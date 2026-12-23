'use client'

/* ─────────── components/admin/VersionsMultiples.js ───────────
   Mode « plusieurs versions d'un coup » du formulaire produit : l'interrupteur, les étapes Type / Modèle
   et, interrupteur décoché, la liste en lecture seule des versions Type / Modèle gardées.
   Rien n'est enregistré ici : le formulaire garde les listes et les réglages.
*/

import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { cleConfig, libelleConfig, prixConfig } from '@/lib/configurations'
import { formatKMF } from '@/lib/produit'
import { C } from '@/lib/theme'

export function InterrupteurVersions({ actif, onChange, nbGardees = 0 }) {
  const [confirmer, setConfirmer] = useState(false)

  const basculer = () => {
    if (actif && nbGardees > 0) { setConfirmer(true); return }   // on ne change rien sans prévenir
    onChange(!actif)
  }

  return (
    <div className="vm-inter">
      <style href="admin-versions-multiples" precedence="default">{css}</style>
      <label className="vm-bascule">
        <input type="checkbox" role="switch" checked={actif} onChange={basculer} />
        <span>Le client peut commander plusieurs versions d&apos;un coup</span>
      </label>
      <p className="vm-aide">
        {actif ? 'Activé : la fiche affiche les compteurs − / + pour chaque modèle.' : 'Désactivé : le client choisit une seule version, comme aujourd\u2019hui.'}
      </p>
      {confirmer && (
        <div className="vm-confirme" role="alertdialog" aria-label="Confirmer le changement">
          <p>Ce produit a {nbGardees} version{nbGardees > 1 ? 's' : ''} Type/Modèle. Elles seront gardées mais le client choisira une seule version à la fois.</p>
          <div>
            <button type="button" className="btn-secondary" onClick={() => { setConfirmer(false); onChange(false) }}>Continuer</button>
            <button type="button" className="btn-secondary" onClick={() => setConfirmer(false)}>Annuler</button>
          </div>
        </div>
      )}
    </div>
  )
}

function Etiquettes({ titre, placeholder, idChamp, valeurs, onChange }) {
  const [saisie, setSaisie] = useState('')
  const ajouter = () => {
    const texte = saisie.trim()
    if (!texte) return
    if (!valeurs.some((v) => v.toLowerCase() === texte.toLowerCase())) onChange([...valeurs, texte])
    setSaisie('')
  }
  return (
    <div className="vm-groupe">
      <label className="label" htmlFor={idChamp}>{titre}</label>
      {valeurs.length > 0 && (
        <ul className="vm-etiquettes">
          {valeurs.map((v) => (
            <li key={v}>
              <span>{v}</span>
              <button type="button" aria-label={`Retirer ${v}`} onClick={() => onChange(valeurs.filter((x) => x !== v))}><Icone icone={X} taille={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="vm-ligne-saisie">
        <input id={idChamp} className="input" value={saisie} maxLength={40} placeholder={placeholder}
          onChange={(e) => setSaisie(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }} />
        <button type="button" className="btn-secondary" onClick={ajouter} disabled={!saisie.trim()}><Icone icone={Plus} taille={18} /> Ajouter</button>
      </div>
    </div>
  )
}

export function phraseVersions(types, modeles, n) {
  const parts = [types > 0 && `${types} type${types > 1 ? 's' : ''}`, modeles > 0 && `${modeles} modèle${modeles > 1 ? 's' : ''}`].filter(Boolean)
  if (n === 0) return 'Ajoute au moins un type ou un modèle.'
  return `${parts.join(' × ')} = ${n} version${n > 1 ? 's' : ''} créée${n > 1 ? 's' : ''} toutes seules dans le tableau ci-dessous`
}

export function EtapesVersions({ choix, onChoix, configs, reglages, prixBase, onChange, nbRetirees = 0 }) {
  const types = choix.type_version || []
  const modeles = choix.modele || []
  const base = Number(prixBase) || 0
  return (
    <div>
      {nbRetirees > 0 && (
        <p className="vm-avis" role="status">
          Ce produit a {nbRetirees} version{nbRetirees > 1 ? 's' : ''} sans Type ni Modèle (tailles, couleurs…). Elle{nbRetirees > 1 ? 's seront retirées' : ' sera retirée'} à l&apos;enregistrement.
        </p>
      )}
      <h3 className="vm-titre">Étape 1 · Les options</h3>
      <Etiquettes titre="Type" placeholder="Demi-écran" idChamp="vm-type" valeurs={types} onChange={(l) => onChoix('type_version', l)} />
      <Etiquettes titre="Modèle" placeholder="A26" idChamp="vm-modele" valeurs={modeles} onChange={(l) => onChoix('modele', l)} />
      <p className="vm-resume" role="status">{phraseVersions(types.length, modeles.length, configs.length)}</p>

      {configs.length > 0 && (
        <>
          <h3 className="vm-titre">Étape 2 · Prix de chaque version</h3>
          <p className="vm-aide">Laisse le prix vide pour garder le prix du produit{base > 0 ? ` (${formatKMF(base)} KMF)` : ''}. Une version décochée s&apos;affiche « Épuisé ».</p>
          <ul className="vm-liste">
            {configs.map((c) => {
              const k = cleConfig(c)
              const r = reglages[k] || { prix: '', disponible: true }
              const nom = libelleConfig(c)
              return (
                <li key={k} className="vm-version">
                  <b>{nom}</b>
                  <div>
                    <input className="input" type="number" inputMode="numeric" min="1" value={r.prix} aria-label={`Prix de ${nom} (KMF)`}
                      placeholder={base > 0 ? String(base) : 'Prix (KMF)'} onChange={(e) => onChange(k, { prix: e.target.value })} />
                    <label className="vm-dispo">
                      <input type="checkbox" checked={r.disponible !== false} onChange={(e) => onChange(k, { disponible: e.target.checked })} />
                      Disponible
                    </label>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

/* Interrupteur décoché : les versions Type / Modèle restent, on les montre sans pouvoir les modifier */
export function VersionsGardees({ versions, prixBase }) {
  if (versions.length === 0) return null
  return (
    <div className="vm-gardees">
      <h3 className="vm-titre">Versions Type/Modèle gardées (lecture seule)</h3>
      <p className="vm-aide">Pour les modifier, coche l&apos;interrupteur ci-dessus.</p>
      <ul className="vm-liste">
        {versions.map((v) => (
          <li key={cleConfig(v)} className="vm-version vm-lecture">
            <b>{libelleConfig(v)}</b>
            <span>{formatKMF(prixConfig(v, { prix_detail: prixBase }))} KMF · {v.disponible === false ? 'Indisponible' : 'Disponible'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const css = `
  .vm-inter { margin: 0 0 18px; padding: 0 0 14px; border-bottom: 1px solid ${C.line}; }
  .vm-bascule { display: flex; align-items: center; gap: 12px; min-height: 44px; font-weight: 700; font-size: 16px; color: ${C.inkDeep}; cursor: pointer; }
  .vm-bascule input { width: 24px; height: 24px; flex: none; accent-color: ${C.ink}; }
  .vm-aide { font-size: 14px; color: ${C.inkSoft}; margin: 4px 0 10px; line-height: 1.45; }
  .vm-confirme, .vm-avis { background: #fbf0d9; border: 1px solid #e6c987; color: #4d3305; border-radius: 8px; padding: 12px 16px; margin: 8px 0 14px; font-size: 15px; line-height: 1.45; }
  .vm-confirme p { margin: 0 0 10px; }
  .vm-confirme div { display: flex; gap: 8px; flex-wrap: wrap; }
  .vm-confirme button { min-height: 44px; }
  .vm-titre { font-size: 16px; font-weight: 700; color: ${C.inkDeep}; margin: 14px 0 8px; }
  .vm-groupe { margin: 0 0 14px; }
  .vm-etiquettes { list-style: none; padding: 0; margin: 0 0 8px; display: flex; flex-wrap: wrap; gap: 8px; }
  .vm-etiquettes li { display: flex; align-items: center; gap: 2px; padding: 0 0 0 14px; border: 1px solid ${C.ink}; border-radius: 999px; font-weight: 600; font-size: 14px; }
  .vm-etiquettes button { width: 44px; height: 44px; background: none; border: none; cursor: pointer; color: ${C.inkDeep}; }
  .vm-ligne-saisie { display: flex; gap: 8px; }
  .vm-ligne-saisie .input { flex: 1; min-width: 0; }
  .vm-resume { background: ${C.bgGrey}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px 16px; margin: 0; font-size: 15px; font-weight: 600; color: ${C.inkDeep}; line-height: 1.45; }
  .vm-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .vm-version { border: 1px solid ${C.line}; border-radius: 8px; padding: 10px 12px; background: ${C.white}; }
  .vm-version b { display: block; font-size: 15px; color: ${C.inkDeep}; margin-bottom: 6px; }
  .vm-version div { display: flex; gap: 12px; align-items: center; }
  .vm-version .input { flex: 1; min-width: 0; }
  .vm-dispo { display: flex; align-items: center; gap: 8px; min-height: 44px; font-size: 14px; font-weight: 600; white-space: nowrap; }
  .vm-dispo input { width: 22px; height: 22px; accent-color: ${C.ink}; }
  .vm-lecture span { font-size: 14px; color: ${C.inkSoft}; }
  .vm-gardees { margin-top: 16px; }
`
