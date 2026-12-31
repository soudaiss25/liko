'use client'

/* Côté équipe : le badge « A écrit sur WhatsApp » et l'historique des clics d'une commande. */

import { useState, useEffect } from 'react'
import { MessageCircle } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { createClient } from '@/lib/supabase-browser'
import { etatClicWhatsapp, dateClic, MOTIFS_CLIC } from '@/lib/whatsappSuivi'

export function BadgeWhatsApp({ commande }) {
  const etat = etatClicWhatsapp(commande)
  if (!etat) return null
  return (
    <span className={`wa-badge wa-badge-${etat.ton}`}>
      <style href="suivi-whatsapp" precedence="default">{css}</style>
      <Icone icone={MessageCircle} taille={16} /> {etat.texte}
    </span>
  )
}

export function HistoriqueWhatsApp({ commande, className }) {
  const nb = Number(commande.whatsapp_nb_clics) || 0
  const [clics, setClics] = useState(null) // null = en cours de lecture, false = illisible

  useEffect(() => {
    if (!nb) return undefined
    let actif = true
    createClient().rpc('clics_whatsapp_commande', { p_commande: commande.id })
      .then(({ data, error }) => { if (actif) setClics(error ? false : data || []) }, () => { if (actif) setClics(false) })
    return () => { actif = false }
  }, [commande.id, nb])

  if (!nb && !(Number(commande.montant_avance_requis) > 0)) return null

  return (
    <div className={className}>
      <style href="suivi-whatsapp" precedence="default">{css}</style>
      <h2 className="wa-titre">Clics WhatsApp</h2>
      <BadgeWhatsApp commande={commande} />
      {!nb ? <p className="wa-vide">Aucun clic pour le moment.</p>
        : clics === null ? <p className="wa-vide" role="status">Chargement…</p>
          : clics === false ? <p className="wa-vide" role="alert">Historique indisponible.</p>
            : (
              <ul className="wa-liste">
                {clics.map((c, i) => <li key={i}><span>{dateClic(c.le)}</span> <b>{MOTIFS_CLIC[c.contexte] || c.contexte}</b></li>)}
              </ul>
            )}
    </div>
  )
}

const css = `
  .wa-badge { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 6px; font-size: 13px; font-weight: 700; line-height: 1.3; text-align: left; }
  .wa-badge svg { flex: none; }
  .wa-badge-vert { background: #e6f3ec; color: #1f5c40; }
  .wa-badge-orange { background: #fdebd8; color: #8a4300; }
  .wa-titre { font-size: 18px; font-weight: 800; margin: 0 0 12px; }
  .wa-vide { font-size: 15px; margin: 8px 0 0; }
  .wa-liste { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; font-size: 15px; }
  .wa-liste li { display: flex; justify-content: space-between; gap: 12px; }
`
