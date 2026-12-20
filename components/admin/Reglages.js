'use client'

/* ─────────── components/admin/Reglages.js ───────────
   Onglet « Réglages » : le taux de change affiché sur les prix (euro et dollar, à titre indicatif).
   - Euro : parité fixe avec le franc comorien, lecture seule.
   - Dollar : modifiable (fonction maj_taux_devise). La date de dernière mise à jour est affichée.
*/

import { useState } from 'react'
import { createClient } from '@/lib/supabase-browser'
import { EtatErreur } from '@/components/ui/EtatVide'
import { messageErreurCommande } from '@/lib/commandes'
import { definirTaux } from '@/lib/devises'
import { formatDate } from '@/lib/commandes'
import { useAuMontage } from '@/lib/hooks'
import { C } from '@/lib/theme'

export default function Reglages() {
  const supabase = createClient()
  const [devises, setDevises] = useState([])
  const [chargement, setChargement] = useState(true)
  const [erreurChargement, setErreurChargement] = useState(false)
  const [usd, setUsd] = useState('')
  const [occupe, setOccupe] = useState(false)
  const [message, setMessage] = useState(null)

  const charger = async () => {
    setChargement(true)
    setErreurChargement(false)
    const { data, error } = await supabase.from('devises').select('code, kmf_par_unite, fixe, maj_le')
    if (error) setErreurChargement(true)
    else {
      setDevises(data || [])
      const dollar = (data || []).find((d) => d.code === 'USD')
      if (dollar) setUsd(String(dollar.kmf_par_unite))
    }
    setChargement(false)
  }
  useAuMontage(charger, [])

  const enregistrer = async () => {
    setOccupe(true)
    setMessage(null)
    const { error } = await supabase.rpc('maj_taux_devise', { p_code: 'USD', p_kmf_par_unite: Number(usd) })
    setOccupe(false)
    if (error) { setMessage({ type: 'err', texte: messageErreurCommande(error) }); return }
    definirTaux({ USD: Number(usd) })
    setMessage({ type: 'ok', texte: 'Taux du dollar mis à jour.' })
    await charger()
  }

  const euro = devises.find((d) => d.code === 'EUR')
  const dollar = devises.find((d) => d.code === 'USD')
  const valide = Number(usd) > 0 && Number(usd) <= 100000 && Number(usd) !== Number(dollar?.kmf_par_unite)

  return (
    <section aria-labelledby="titre-reglages" className="rg">
      <style href="admin-reglages" precedence="default">{css}</style>
      <h1 id="titre-reglages" className="page-title">Réglages</h1>

      <div className="carte">
        <h2 className="carte-titre">Taux de change</h2>
        <p className="rg-aide">Les prix restent en KMF. L&apos;euro et le dollar s&apos;affichent dessous, à titre indicatif.</p>

        {chargement ? <p className="rg-aide">Chargement…</p>
          : erreurChargement ? <EtatErreur onReessayer={charger} />
          : (
            <>
              <div className="rg-ligne">
                <span className="rg-nom">Euro (€)</span>
                <b>1 € = {Number(euro?.kmf_par_unite ?? 0).toLocaleString('fr-FR')} KMF</b>
                <span className="rg-fixe">parité fixe</span>
              </div>

              <div className="field">
                <label className="label" htmlFor="taux-usd">Dollar ($) : combien de KMF pour 1 $ ?</label>
                <input id="taux-usd" className="input" type="number" inputMode="decimal" min="1" step="any" value={usd}
                  onChange={(e) => setUsd(e.target.value)} />
                {dollar?.maj_le && <p className="rg-aide">Dernière mise à jour : {formatDate(dollar.maj_le, true)}</p>}
              </div>

              {message && <p role={message.type === 'err' ? 'alert' : 'status'} className={message.type === 'err' ? 'err' : 'rg-ok'}>{message.texte}</p>}
              <button type="button" className="btn-primary" onClick={enregistrer} disabled={occupe || !valide}>
                {occupe ? 'Patiente…' : 'Enregistrer le taux'}
              </button>
            </>
          )}
      </div>
    </section>
  )
}

const css = `
  .rg-aide { font-size: 14px; color: ${C.inkSoft}; margin: 4px 0 12px; line-height: 1.45; }
  .rg-ligne { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 0; margin-bottom: 8px; border-bottom: 1px solid ${C.line}; font-size: 15px; }
  .rg-nom { font-weight: 600; color: ${C.inkDeep}; }
  .rg-fixe { font-size: 13px; font-weight: 700; color: ${C.inkSoft}; background: ${C.bgGrey}; border-radius: 12px; padding: 2px 10px; }
  .rg-ok { font-size: 15px; color: #2c6e4d; margin: 0 0 12px; }
`
