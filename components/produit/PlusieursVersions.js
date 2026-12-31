'use client'

/* ─────────── components/produit/PlusieursVersions.js ───────────
   Fiche produit en mode « plusieurs versions d'un coup » :
   1. Type (vignettes), 2. Modèles et quantités (compteurs − / +), puis la barre d'ajout collée en bas.
*/

import { useState } from 'react'
import { Layers, Minus, Plus } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import BarreSelection from '@/components/produit/BarreSelection'
import { ajouterVersions, MAX_LIGNES } from '@/lib/cart'
import { prixConfig, libelleConfig } from '@/lib/configurations'
import { typesDe, versionsDuType, piecesDuType, selection, bornerQuantite, texteAjoute } from '@/lib/versions'
import { formatKMF } from '@/lib/produit'
import { C } from '@/lib/theme'

export default function PlusieursVersions({ produit, variantes, bloque = false, onAcheter }) {
  const types = typesDe(variantes)
  const [typeChoisi, setTypeChoisi] = useState('')
  const [quantites, setQuantites] = useState({}) // { [variante_id]: nombre saisi }
  const [message, setMessage] = useState('')

  const type = types.includes(typeChoisi) ? typeChoisi : types[0] || ''
  const versions = versionsDuType(variantes, type)
  const avecModeles = versions.some((v) => v.modele)
  const choisi = selection(variantes, produit, quantites)

  const changer = (id, valeur) => {
    setMessage('')
    setQuantites((q) => ({ ...q, [id]: bornerQuantite(valeur) }))
  }

  const ajouter = () => {
    if (bloque || choisi.pieces === 0) return
    const ok = ajouterVersions(produit.id, choisi.lignes.map((l) => ({ variante_id: l.variante.id, quantite: l.quantite })))
    if (!ok) { setMessage(`Ton panier ne peut pas dépasser ${MAX_LIGNES} articles différents. Retires-en ou choisis moins de modèles.`); return }
    setMessage(texteAjoute(choisi.lignes))
    setQuantites({})
  }

  const acheter = () => {
    if (bloque || choisi.pieces === 0) return
    if (choisi.lignes.length > MAX_LIGNES) { setMessage(`Une commande ne peut pas dépasser ${MAX_LIGNES} articles différents. Choisis moins de modèles.`); return }
    onAcheter(choisi.lignes.map((l) => ({ id: produit.id, mode: 'unite', quantite: l.quantite, variante_id: l.variante.id })))
  }

  const nomLigne = (v) => (avecModeles ? v.modele || libelleConfig(v) : libelleConfig(v))

  return (
    <div className="pv" id="choix-variante">
      <style href="fiche-plusieurs-versions" precedence="default">{css}</style>

      {types.length > 0 && avecModeles && (
        <section aria-labelledby="pv-type">
          <h2 id="pv-type">1. Type</h2>
          <div className="pv-types">
            {types.map((t) => {
              const n = piecesDuType(variantes, quantites, t)
              return (
                <button key={t} type="button" className={`pv-type ${t === type ? 'pv-type-on' : ''}`} aria-pressed={t === type} onClick={() => setTypeChoisi(t)}>
                  <Icone icone={Layers} taille={24} />
                  <span>{t}</span>
                  {n > 0 && <b className="pv-badge">x{n}</b>}
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="pv-modeles">
        <h2 id="pv-modeles">{types.length > 0 && avecModeles ? '2. Modèles et quantités' : avecModeles ? 'Modèles et quantités' : 'Types et quantités'}</h2>
        <ul className="pv-lignes">
          {/* Sans modèle, chaque type est une ligne : on les montre toutes */}
          {(avecModeles ? versions : versionsDuType(variantes)).map((v) => {
            const nom = nomLigne(v)
            const q = bornerQuantite(quantites[v.id])
            return (
              <li key={v.id} className={q > 0 ? 'pv-pris' : ''}>
                <div>
                  <b>{nom}</b>
                  <span>{formatKMF(prixConfig(v, produit))} KMF la pièce</span>
                </div>
                {v.disponible === false ? (
                  <span className="pv-epuise">Épuisé</span>
                ) : (
                  <div className="pv-compteur">
                    <button type="button" aria-label={`Moins de ${nom}`} disabled={q === 0} onClick={() => changer(v.id, q - 1)}><Icone icone={Minus} /></button>
                    <input type="number" inputMode="numeric" min="0" max="999" aria-label={`Quantité ${nom}`} value={q}
                      onFocus={(e) => e.target.select()} onChange={(e) => changer(v.id, e.target.value)} />
                    <button type="button" aria-label={`Plus de ${nom}`} disabled={q >= 999} onClick={() => changer(v.id, q + 1)}><Icone icone={Plus} /></button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <BarreSelection pieces={choisi.pieces} total={choisi.total} onAjouter={ajouter} onAcheter={acheter} bloque={bloque} message={message} />
    </div>
  )
}

const css = `
  .pv h2 { font-size: 17px; font-weight: 800; color: ${C.inkDeep}; margin: 20px 0 10px; }
  .pv-types { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }
  .pv-type {
    position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
    min-height: 84px; padding: 10px 6px; border: 1px solid ${C.line}; border-radius: 10px; background: ${C.white};
    font-family: inherit; font-size: 14px; font-weight: 700; color: ${C.inkDeep}; cursor: pointer; text-align: center;
  }
  .pv-type-on { border: 2px solid ${C.ink}; }
  .pv-badge { position: absolute; top: -8px; right: -6px; background: ${C.ink}; color: #fff; border-radius: 999px; padding: 2px 8px; font-size: 12px; }
  .pv-lignes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .pv-lignes li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border: 1px solid ${C.line}; border-radius: 10px; background: ${C.white}; }
  .pv-lignes li.pv-pris { border-color: ${C.ink}; }
  .pv-lignes li > div:first-child { min-width: 0; }
  .pv-lignes b { display: block; font-size: 15px; color: ${C.inkDeep}; }
  .pv-lignes li > div > span { font-size: 13px; color: ${C.inkSoft}; }
  .pv-compteur { display: flex; align-items: center; gap: 4px; flex: none; }
  .pv-compteur button { width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; border: 1px solid ${C.line}; border-radius: 8px; background: ${C.white}; color: ${C.inkDeep}; cursor: pointer; }
  .pv-compteur button:disabled { opacity: .35; cursor: default; }
  .pv-compteur input { width: 52px; height: 44px; text-align: center; border: 1px solid ${C.line}; border-radius: 8px; font-family: inherit; font-size: 16px; font-weight: 700; color: ${C.inkDeep}; -moz-appearance: textfield; }
  .pv-compteur input::-webkit-inner-spin-button { -webkit-appearance: none; }
  .pv-epuise { font-size: 14px; font-weight: 700; color: ${C.inkSoft}; padding: 0 12px; min-height: 44px; display: flex; align-items: center; }
`
