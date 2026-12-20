'use client'

/* ─────────── components/admin/ChoixVariantes.js ───────────
   Le choix des tailles / pointures et des couleurs d'un produit, sous forme de pastilles.
   Rien n'est enregistré ici : le formulaire garde les listes et crée les combinaisons à l'enregistrement.

   Props : categorie, choix ({ etat_produit, stockage, reseau, couleur, taille } : listes de textes choisis),
           onChoix(cle, liste), techActives (options État / Stockage / Réseau affichées), onActiver(cle),
           avis (message d'information éventuel, ex. « Les tailles ont été réinitialisées… »)
*/

import { useState } from 'react'
import { Plus } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import Pastille, { CssPastille } from '@/components/ui/Pastille'
import {
  COULEURS_COURANTES, codeCouleur, modeTailles, taillesProposees, titreTailles,
} from '@/lib/produit'
import { OPTIONS_TECH, combinaisonsConfigs } from '@/lib/configurations'
import { C } from '@/lib/theme'

const memeTexte = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase()

/* Un groupe de pastilles (tailles ou couleurs) avec ses raccourcis et son champ « Autre » */
function Groupe({ titre, aide, proposees, choisies, onChange, autreLabel, autrePlaceholder, idChamp, couleurDe }) {
  const [saisie, setSaisie] = useState('')

  const estChoisie = (valeur) => choisies.some((c) => memeTexte(c, valeur))
  const basculer = (valeur) => {
    onChange(estChoisie(valeur) ? choisies.filter((c) => !memeTexte(c, valeur)) : [...choisies, valeur])
  }
  // Les valeurs choisies qui ne sont pas dans la liste proposée (ajoutées à la main)
  const personnalisees = choisies.filter((c) => !proposees.some((p) => memeTexte(p, c)))

  const toutChoisi = proposees.length > 0 && proposees.every(estChoisie)
  const toutSelectionner = () => onChange([
    ...proposees, ...personnalisees,
  ])
  const toutRetirer = () => onChange([])

  const ajouter = () => {
    const texte = saisie.trim()
    if (!texte) return
    const connue = proposees.find((p) => memeTexte(p, texte))
    if (!estChoisie(connue || texte)) onChange([...choisies, connue || texte])
    setSaisie('')
  }

  return (
    <div className="cv-groupe">
      <div className="cv-entete">
        <h3 className="cv-titre">{titre}</h3>
        {(proposees.length > 0 || choisies.length > 0) && (
          <button type="button" className="cv-raccourci"
            onClick={toutChoisi || proposees.length === 0 ? toutRetirer : toutSelectionner}>
            {toutChoisi || proposees.length === 0 ? 'Tout retirer' : 'Tout sélectionner'}
          </button>
        )}
      </div>
      <p className="cv-aide">{aide}</p>

      {(proposees.length > 0 || personnalisees.length > 0) && (
        <div className="pastille-row" role="group" aria-label={titre}>
          {proposees.map((p) => (
            <Pastille key={p} label={p} choisie={estChoisie(p)} couleur={couleurDe?.(p)} onClick={() => basculer(p)} />
          ))}
          {personnalisees.map((p) => (
            <Pastille key={`perso-${p}`} label={p} choisie couleur={couleurDe ? (couleurDe(p) || 'autre') : undefined}
              onClick={() => basculer(p)} titre="Clique pour retirer" />
          ))}
        </div>
      )}

      <div className="cv-autre">
        <label className="label" htmlFor={idChamp}>{autreLabel}</label>
        <div className="cv-autre-ligne">
          <input id={idChamp} className="input" value={saisie} placeholder={autrePlaceholder}
            onChange={(e) => setSaisie(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter() } }} />
          <button type="button" onClick={ajouter} disabled={!saisie.trim()} className="btn-secondary">
            <Icone icone={Plus} taille={18} /> Ajouter
          </button>
        </div>
      </div>
    </div>
  )
}

export default function ChoixVariantes({ categorie, choix, onChoix, techActives, onActiver, avis }) {
  const mode = modeTailles(categorie)
  const [ajoutOuvert, setAjoutOuvert] = useState(false)
  const pointures = categorie === 'Chaussures'
  const inactives = OPTIONS_TECH.filter((o) => !techActives.includes(o.cle))
  // Si la catégorie n'a pas de tailles (véhicules), les tailles déjà choisies ne comptent plus
  const actifs = mode === 'aucune' ? { ...choix, taille: [] } : choix
  const n = combinaisonsConfigs(actifs).length

  return (
    <div>
      <CssPastille />
      <style href="admin-choix-variantes" precedence="default">{css}</style>

      {avis && <p className="cv-avis" role="status">{avis}</p>}

      {OPTIONS_TECH.filter((o) => techActives.includes(o.cle)).map((o) => (
        <Groupe key={o.cle}
          titre={o.titre} aide={o.aide}
          proposees={o.proposees}
          choisies={choix[o.cle] || []}
          onChange={(liste) => onChoix(o.cle, liste)}
          idChamp={`autre-${o.cle}`}
          autreLabel={`Autre ${o.titre.toLowerCase()}`}
          autrePlaceholder={o.placeholder}
        />
      ))}

      {mode !== 'aucune' && (
        <Groupe
          titre={titreTailles(categorie)}
          aide={pointures ? 'Choisis les pointures que tu as en stock.' : 'Choisis les tailles que tu as en stock.'}
          proposees={taillesProposees(categorie)}
          choisies={choix.taille || []}
          onChange={(liste) => onChoix('taille', liste)}
          idChamp="autre-taille"
          autreLabel={pointures ? 'Autre pointure' : 'Autre taille'}
          autrePlaceholder={pointures ? '42.5' : '4 ans'}
        />
      )}

      <Groupe
        titre="Couleurs disponibles"
        aide="Choisis les couleurs que tu as en stock."
        proposees={COULEURS_COURANTES.map((c) => c.nom)}
        choisies={choix.couleur || []}
        onChange={(liste) => onChoix('couleur', liste)}
        idChamp="autre-couleur"
        autreLabel="Autre couleur"
        autrePlaceholder="Violet"
        couleurDe={codeCouleur}
      />

      {inactives.length > 0 && (
        <div className="cv-ajout">
          <button type="button" className="btn-secondary" aria-expanded={ajoutOuvert} onClick={() => setAjoutOuvert(!ajoutOuvert)}>
            <Icone icone={Plus} taille={18} /> Ajouter une option
          </button>
          {ajoutOuvert && (
            <div className="pastille-row cv-ajout-liste" role="group" aria-label="Options à ajouter">
              {inactives.map((o) => (
                <Pastille key={o.cle} label={o.titre} onClick={() => { onActiver(o.cle); setAjoutOuvert(false) }} />
              ))}
            </div>
          )}
        </div>
      )}

      <p className="cv-resume" role="status" aria-live="polite">
        {n === 0
          ? 'Aucune option : le client commandera le produit tel quel.'
          : n === 1 ? '1 configuration sera proposée aux clients.' : `${n} configurations seront proposées aux clients (toutes les options se combinent).`}
      </p>
    </div>
  )
}

const css = `
  .cv-groupe { margin: 0 0 20px; }
  .cv-entete { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .cv-titre { font-size: 16px; font-weight: 700; color: ${C.inkDeep}; margin: 0; }
  .cv-aide { font-size: 14px; color: ${C.inkSoft}; margin: 2px 0 12px; line-height: 1.45; }
  .cv-raccourci {
    min-height: 44px; padding: 0 4px; background: none; border: none; cursor: pointer; white-space: nowrap; flex: none;
    font-family: inherit; font-size: 14px; font-weight: 700; color: ${C.ink}; text-decoration: underline; text-underline-offset: 3px;
  }
  .cv-autre { margin-top: 14px; }
  .cv-autre .label { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .cv-autre-ligne { display: flex; gap: 8px; }
  .cv-autre-ligne .input { flex: 1; min-width: 0; }
  .cv-avis { background: #fbf0d9; border: 1px solid #e6c987; color: #4d3305; border-radius: 8px; padding: 12px 16px; margin: 0 0 16px; font-size: 15px; font-weight: 600; line-height: 1.4; }
  .cv-ajout { margin: 0 0 16px; }
  .cv-ajout-liste { margin-top: 10px; }
  .cv-resume { background: ${C.bgGrey}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px 16px; margin: 0; font-size: 15px; font-weight: 600; color: ${C.inkDeep}; line-height: 1.45; }
`
