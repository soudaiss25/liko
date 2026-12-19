'use client'

/* ─────────── components/admin/Avis.js ───────────
   Onglet « Avis » : modération des avis clients.
   Un avis arrive « en attente » ; l'admin le publie (il devient visible sur la fiche produit) ou le refuse.
   Filtres : En attente (par défaut), Publiés, Refusés.

   <Avis onChange={() => …} />   onChange est appelé après chaque modération (pour mettre à jour la pastille de l'onglet)
*/

import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Icone from '@/components/ui/Icone'
import Badge from '@/components/ui/Badge'
import Etoiles from '@/components/avis/Etoiles'
import VisionneuseImage from '@/components/avis/VisionneuseImage'
import { EtatErreur } from '@/components/ui/EtatVide'
import { messageErreurCommande, referenceCommande } from '@/lib/commandes'
import { dateRelative } from '@/lib/avis'
import { useAuMontage } from '@/lib/hooks'
import { C } from '@/lib/theme'

const FILTRES = [
  { id: 'en_attente', label: 'En attente' },
  { id: 'publie', label: 'Publiés' },
  { id: 'refuse', label: 'Refusés' },
]

export default function Avis({ onChange }) {
  const supabase = createClient()
  const [filtre, setFiltre] = useState('en_attente')
  const [avis, setAvis] = useState([])
  const [chargement, setChargement] = useState(true)
  const [erreurChargement, setErreurChargement] = useState(false)
  const [occupe, setOccupe] = useState(null)       // id de l'avis en cours de modération
  const [message, setMessage] = useState(null)     // { type: 'ok' | 'err', texte }
  const [agrandie, setAgrandie] = useState(null)

  const charger = async (statut = filtre) => {
    setChargement(true)
    setErreurChargement(false)
    const { data, error } = await supabase.rpc('avis_admin', { p_statut: statut })
    if (error) setErreurChargement(true)
    else setAvis(Array.isArray(data) ? data : [])
    setChargement(false)
  }

  useAuMontage(() => { charger(filtre) }, [filtre])

  const moderer = async (a, statut) => {
    setOccupe(a.id)
    setMessage(null)
    const { error } = await supabase.rpc('moderer_avis', { p_avis: a.id, p_statut: statut })
    setOccupe(null)
    if (error) { setMessage({ type: 'err', texte: messageErreurCommande(error) }); return }
    setMessage({ type: 'ok', texte: statut === 'publie' ? 'Avis publié : il est visible sur la fiche produit.' : 'Avis refusé : il ne sera pas affiché.' })
    setAvis((liste) => liste.filter((x) => x.id !== a.id))
    onChange?.()
  }

  return (
    <section aria-labelledby="titre-avis-admin">
      <style href="admin-avis" precedence="default">{css}</style>
      <div className="page-head">
        <div>
          <h1 id="titre-avis-admin" className="page-title">Avis clients</h1>
          <p className="page-sub">Un avis n&apos;est visible sur le site qu&apos;après ta validation.</p>
        </div>
      </div>

      <div className="av-filtres" role="group" aria-label="Filtrer les avis">
        {FILTRES.map((f) => (
          <button key={f.id} onClick={() => { setFiltre(f.id); setMessage(null) }} aria-pressed={filtre === f.id}
            className={`av-filtre ${filtre === f.id ? 'av-filtre-on' : ''}`}>
            {f.label}
          </button>
        ))}
      </div>

      {message && <p role={message.type === 'err' ? 'alert' : 'status'} className={message.type === 'err' ? 'err' : 'admin-succes'}>{message.texte}</p>}

      {chargement ? (
        <p className="av-vide" role="status">Chargement des avis…</p>
      ) : erreurChargement ? (
        <EtatErreur texte="Les avis ne se sont pas chargés." onReessayer={() => charger(filtre)} />
      ) : avis.length === 0 ? (
        <p className="av-vide">
          {filtre === 'en_attente' ? 'Aucun avis en attente. Tout est à jour.' : filtre === 'publie' ? 'Aucun avis publié pour le moment.' : 'Aucun avis refusé.'}
        </p>
      ) : (
        <ul className="av-liste">
          {avis.map((a) => (
            <li key={a.id} className="av-carte">
              <div className="av-tete">
                <div>
                  <b className="av-produit">{a.produit_nom}</b>
                  <div className="av-meta">{referenceCommande(a.commande_numero)} · {a.prenom} · {dateRelative(a.created_at)}</div>
                </div>
                {a.statut === 'publie' && <Badge ton="vert">Publié</Badge>}
                {a.statut === 'refuse' && <Badge ton="rouge">Refusé</Badge>}
              </div>
              <div className="av-note"><Etoiles note={a.note} taille={20} /></div>
              {a.commentaire ? <p className="av-texte">{a.commentaire}</p> : <p className="av-sans">Pas de commentaire.</p>}
              {a.photos?.length > 0 && (
                <div className="av-photos">
                  {a.photos.map((url, i) => (
                    <button key={url} onClick={() => setAgrandie(url)} className="av-photo" aria-label={`Agrandir la photo ${i + 1}`}>
                      <img src={url} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
              <div className="av-actions">
                {a.statut !== 'publie' && (
                  <button onClick={() => moderer(a, 'publie')} disabled={occupe === a.id} className="btn-primary">
                    <Icone icone={Check} taille={18} /> Publier
                  </button>
                )}
                {a.statut !== 'refuse' && (
                  <button onClick={() => moderer(a, 'refuse')} disabled={occupe === a.id} className="btn-secondary">
                    <Icone icone={X} taille={18} /> Refuser
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {agrandie && <VisionneuseImage url={agrandie} onFermer={() => setAgrandie(null)} />}
    </section>
  )
}

const css = `
  .av-filtres { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; }
  .av-filtre { min-height: 44px; padding: 0 16px; border-radius: 22px; border: 1.5px solid ${C.line}; background: ${C.white}; color: ${C.inkDeep}; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
  .av-filtre-on { background: ${C.ink}; border-color: ${C.ink}; color: ${C.white}; }
  .av-vide { background: ${C.white}; border: 1px dashed ${C.line}; border-radius: 12px; padding: 32px 16px; text-align: center; color: ${C.inkSoft}; font-size: 15px; margin: 0; }
  .av-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
  .av-carte { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 16px; }
  .av-tete { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .av-produit { font-size: 16px; color: ${C.inkDeep}; }
  .av-meta { font-size: 14px; color: ${C.inkSoft}; margin-top: 2px; }
  .av-note { margin: 10px 0 4px; }
  .av-texte { font-size: 15px; line-height: 1.55; color: ${C.inkDeep}; margin: 6px 0 0; overflow-wrap: anywhere; white-space: pre-line; }
  .av-sans { font-size: 14px; color: ${C.inkSoft}; margin: 6px 0 0; font-style: italic; }
  .av-photos { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .av-photo { width: 72px; height: 72px; padding: 0; border: 1.5px solid ${C.line}; border-radius: 8px; overflow: hidden; cursor: pointer; background: ${C.sand}; }
  .av-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .av-actions { display: flex; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
  .av-actions .btn-primary, .av-actions .btn-secondary { flex: 1; min-width: 130px; }
`
