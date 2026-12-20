'use client'

/* ─────────── components/commande/BlocDelai.js ───────────
   « Délai de livraison » d'une commande confirmée : la période annoncée au client + « Changer le délai »
   (retard du bateau, arrivée plus rapide…). Même bloc pour l'admin et l'espace Comores.
   <BlocDelai commande={c} executer={agir} occupe={…} />
   `executer(fonction, parametres, texteOk)` appelle la base (voir `agir` des deux écrans).
*/

import { useState } from 'react'
import { Clock } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import ChoixDelai from '@/components/commande/ChoixDelai'
import { periodeValide, textePeriode } from '@/lib/periode'

export const delaiModifiable = (c) => !['recue', 'livree', 'annulee'].includes(c.statut)

export default function BlocDelai({ commande: c, executer, occupe }) {
  const [ouvert, setOuvert] = useState(false)
  const [delai, setDelai] = useState({ debut: '', fin: '' })
  const [note, setNote] = useState('')
  const periode = c.livraison_debut && c.livraison_fin ? textePeriode(c.livraison_debut, c.livraison_fin) : ''

  if (!periode && !delaiModifiable(c)) return null

  const enregistrer = async () => {
    const ok = await executer('modifier_delai_livraison',
      { p_commande: c.id, p_livraison_debut: delai.debut, p_livraison_fin: delai.fin, p_note: note.trim() || null },
      'Délai de livraison modifié.')
    if (ok !== false) { setOuvert(false); setNote('') }
  }

  return (
    <div className="carte">
      <h2 className="carte-titre">Délai de livraison</h2>
      <p style={{ margin: '0 0 12px', fontSize: 15 }}>
        <Icone icone={Clock} taille={18} style={{ verticalAlign: 'text-bottom' }} />{' '}
        {periode ? <>Annoncé au client : <b>livraison prévue {periode}</b></> : 'Aucun délai annoncé (commande confirmée avant cette fonction).'}
      </p>
      {delaiModifiable(c) && !ouvert && (
        <button type="button" className="btn-secondary" onClick={() => setOuvert(true)}>Changer le délai</button>
      )}
      {ouvert && (
        <>
          <ChoixDelai valeur={delai} onChange={setDelai} />
          <input className="input" style={{ marginTop: 10 }} placeholder="Note (facultatif) : ex. retard du bateau" value={note}
            onChange={(e) => setNote(e.target.value)} aria-label="Note sur le changement de délai" maxLength={200} />
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" disabled={occupe || !periodeValide(delai.debut, delai.fin)} onClick={enregistrer}>
              {occupe ? 'Patiente…' : 'Enregistrer le délai'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => setOuvert(false)}>Annuler</button>
          </div>
        </>
      )}
    </div>
  )
}
