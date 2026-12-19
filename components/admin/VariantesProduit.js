'use client'

/* ─────────── components/admin/VariantesProduit.js ───────────
   Réglage fin des combinaisons d'un produit : mettre une combinaison précise en rupture ("M Noir").
   Les combinaisons sont créées par les pastilles du formulaire (ChoixVariantes) ; ici on ne fait que les régler.

   Une ligne = une combinaison taille + couleur, "disponible" ou non. Chaque action est
   enregistrée tout de suite (pas besoin du bouton « Enregistrer » du produit).
   Le prix est celui du produit : une variante n'a ni prix ni stock propre.

   Une variante déjà commandée ne peut pas être supprimée (la base refuse) : on propose
   alors de la marquer "indisponible".
*/

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Icone from '@/components/ui/Icone'
import { libelleVariante } from '@/lib/produit'
import { C } from '@/lib/theme'
import { useAuMontage } from '@/lib/hooks'

const COLONNES = 'id, produit_id, taille, couleur, disponible'

export default function VariantesProduit({ produitId }) {
  const supabase = createClient()

  const [variantes, setVariantes] = useState([])
  const [chargement, setChargement] = useState(true)
  const [message, setMessage] = useState(null) // { type: 'ok' | 'err', texte }
  const [refusSuppression, setRefusSuppression] = useState(null) // variante que la base refuse de supprimer
  const [occupe, setOccupe] = useState(false)

  const recharger = async () => {
    const { data, error } = await supabase.from('variantes').select(COLONNES)
      .eq('produit_id', produitId).order('taille').order('couleur')
    if (error) setMessage({ type: 'err', texte: 'Impossible de charger les tailles et couleurs.' })
    else setVariantes(data || [])
    setChargement(false)
  }

  useAuMontage(recharger, [produitId])

  const basculer = async (v) => {
    setOccupe(true)
    setMessage(null)
    const { error } = await supabase.from('variantes').update({ disponible: !v.disponible }).eq('id', v.id)
    setOccupe(false)
    if (error) { setMessage({ type: 'err', texte: 'La modification a échoué. Réessaie dans un instant.' }); return }
    if (refusSuppression?.id === v.id) setRefusSuppression(null)
    await recharger()
  }

  const supprimer = async (v) => {
    if (!window.confirm(`Supprimer « ${libelleVariante(v)} » ? Cette action est définitive.`)) return
    setOccupe(true)
    setMessage(null)
    const { error } = await supabase.from('variantes').delete().eq('id', v.id)
    setOccupe(false)
    if (error) {
      // 23503 = déjà utilisée dans une commande (clé étrangère)
      if (error.code === '23503') {
        setRefusSuppression(v)
        setMessage({ type: 'err', texte: 'Cette combinaison a déjà été commandée : elle ne peut pas être supprimée. Marque-la plutôt indisponible.' })
      } else {
        setMessage({ type: 'err', texte: 'La suppression a échoué. Réessaie, ou marque la combinaison indisponible.' })
      }
      return
    }
    await recharger()
  }

  return (
    <fieldset className="vp-bloc">
      <style href="admin-variantes" precedence="default">{css}</style>
      <legend className="visually-hidden">Disponibilité de chaque combinaison</legend>

      {message && <p role={message.type === 'err' ? 'alert' : 'status'} className={message.type === 'err' ? 'err' : 'vp-ok'}>{message.texte}</p>}

      {chargement ? (
        <p className="vp-aide">Chargement…</p>
      ) : variantes.length === 0 ? (
        <p className="vp-aide">Aucune combinaison pour le moment.</p>
      ) : (
        <ul className="vp-liste">
          {variantes.map((v) => (
            <li key={v.id} className={`vp-ligne ${v.disponible ? '' : 'vp-off'}`}>
              <span className="vp-nom">{libelleVariante(v) || '—'}</span>
              <button onClick={() => basculer(v)} disabled={occupe} aria-pressed={v.disponible} className="btn-secondary vp-statut">
                {v.disponible ? 'Disponible' : 'Indisponible'}
              </button>
              {refusSuppression?.id === v.id && v.disponible && (
                <button onClick={() => basculer(v)} disabled={occupe} className="btn-primary">Marquer indisponible</button>
              )}
              <button onClick={() => supprimer(v)} disabled={occupe} className="btn-secondary vp-suppr" aria-label={`Supprimer ${libelleVariante(v)}`}>
                <Icone icone={Trash2} taille={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

    </fieldset>
  )
}

const css = `
  .vp-bloc { border: 1px solid ${C.line}; border-radius: 8px; padding: 16px; margin: 0 0 16px; min-width: 0; background: ${C.bgGrey}; }
  .vp-bloc legend { padding: 0 8px; }
  .vp-aide { font-size: 14px; color: ${C.inkSoft}; margin: 0 0 12px; line-height: 1.45; }
  .vp-ok { font-size: 15px; color: #2c6e4d; margin: 0 0 12px; }
  .vp-liste { list-style: none; margin: 0 0 16px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .vp-ligne { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; background: ${C.white}; border: 1px solid ${C.line}; border-radius: 8px; padding: 8px 12px; }
  .vp-nom { flex: 1; min-width: 120px; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; }
  .vp-off .vp-nom { color: ${C.inkSoft}; text-decoration: line-through; }
  `
