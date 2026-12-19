'use client'

/* ─────────── components/avis/CarteTonAvis.js ───────────
   « Ton avis compte » : sur la page de suivi d'une commande LIVRÉE, un formulaire par produit pas encore noté.
   Le client prouve sa commande avec son code de suivi (celui de l'adresse de la page).

   <CarteTonAvis codeSuivi="…" />    → ne montre rien tant que la commande n'est pas livrée ou s'il n'y a rien à noter
*/

import { useState } from 'react'
import { Star, Plus, X, ChevronDown, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Icone from '@/components/ui/Icone'
import ProduitImage from '@/components/ProduitImage'
import { messageErreurCommande } from '@/lib/commandes'
import { useAuMontage } from '@/lib/hooks'
import { MAX_PHOTOS_AVIS, MAX_COMMENTAIRE, envoyerPhotoAvis, erreurPhotoAvis } from '@/lib/avis'
import { C } from '@/lib/theme'

const NOMS_NOTE = ['', 'Très décevant', 'Décevant', 'Correct', 'Bien', 'Excellent']

/* Le formulaire d'UN produit */
function FormulaireAvis({ codeSuivi, produit, onEnvoye }) {
  const supabase = createClient()
  const [note, setNote] = useState(0)
  const [commentaire, setCommentaire] = useState('')
  const [photos, setPhotos] = useState([])       // { cle, apercu, url, etat: 'envoi' | 'ok' | 'erreur', message }
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState('')

  const nbEnCours = photos.filter((p) => p.etat === 'envoi').length

  const televerser = async (element, fichier) => {
    try {
      const url = await envoyerPhotoAvis(codeSuivi, fichier)
      setPhotos((l) => l.map((p) => (p.cle === element.cle ? { ...p, etat: 'ok', url } : p)))
    } catch (e) {
      setPhotos((l) => l.map((p) => (p.cle === element.cle ? { ...p, etat: 'erreur', message: e.message } : p)))
    }
  }

  const ajouterPhotos = (e) => {
    const fichiers = Array.from(e.target.files || [])
    e.target.value = ''
    if (fichiers.length === 0) return
    const places = MAX_PHOTOS_AVIS - photos.length
    const retenus = fichiers.slice(0, Math.max(places, 0))
    const probleme = fichiers.map(erreurPhotoAvis).find(Boolean)
    setErreur(probleme || (fichiers.length > retenus.length ? `${MAX_PHOTOS_AVIS} photos au maximum : les autres sont ignorées.` : ''))
    retenus.filter((f) => !erreurPhotoAvis(f)).forEach((fichier) => {
      const element = { cle: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, apercu: URL.createObjectURL(fichier), url: null, etat: 'envoi', message: '' }
      setPhotos((l) => [...l, element])
      televerser(element, fichier)
    })
  }

  const retirerPhoto = (cle) => {
    setPhotos((l) => {
      const p = l.find((x) => x.cle === cle)
      if (p?.apercu) URL.revokeObjectURL(p.apercu)
      return l.filter((x) => x.cle !== cle)
    })
  }

  const envoyer = async () => {
    if (note < 1) { setErreur('Choisis une note de 1 à 5 étoiles.'); return }
    if (nbEnCours > 0) { setErreur('Attends la fin de l\u2019envoi des photos.'); return }
    if (photos.some((p) => p.etat === 'erreur')) { setErreur('Une photo n\u2019a pas été envoyée. Retire-la ou réessaie.'); return }
    setEnvoi(true)
    setErreur('')
    const { error } = await supabase.rpc('deposer_avis', {
      p_code_suivi: codeSuivi,
      p_produit: produit.produit_id,
      p_note: note,
      p_commentaire: commentaire.trim() || null,
      p_photos: photos.map((p) => p.url),
    })
    setEnvoi(false)
    if (error) { setErreur(messageErreurCommande(error)); return }
    onEnvoye(produit.produit_id)
  }

  return (
    <div className="ta-form">
      <fieldset className="ta-note">
        <legend className="ta-label">Ta note</legend>
        <div className="ta-etoiles" role="radiogroup" aria-label="Ta note sur 5">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={note === i} aria-label={`${i} étoile${i > 1 ? 's' : ''} : ${NOMS_NOTE[i]}`}
              onClick={() => setNote(i)} className="ta-etoile">
              <Star size={34} strokeWidth={1.75} aria-hidden="true" color={i <= note ? C.gold : '#b9bdc4'} fill={i <= note ? C.gold : 'none'} />
            </button>
          ))}
        </div>
        {note > 0 && <p className="ta-nom-note" aria-live="polite">{NOMS_NOTE[note]}</p>}
      </fieldset>

      <div>
        <label className="ta-label" htmlFor={`avis-texte-${produit.produit_id}`}>Ton commentaire <span className="ta-fac">— facultatif</span></label>
        <textarea id={`avis-texte-${produit.produit_id}`} className="ta-texte" rows={4} maxLength={MAX_COMMENTAIRE} value={commentaire}
          onChange={(e) => setCommentaire(e.target.value)} placeholder="Qu’as-tu pensé du produit ?" />
        <div className="ta-compteur" aria-live="polite">{commentaire.length}/{MAX_COMMENTAIRE}</div>
      </div>

      <div>
        <span className="ta-label">Tes photos <span className="ta-fac">— facultatif, {photos.length}/{MAX_PHOTOS_AVIS}</span></span>
        <ul className="ta-photos">
          {photos.map((p, i) => (
            <li key={p.cle} className={`ta-photo ${p.etat === 'erreur' ? 'ta-photo-err' : ''}`}>
              <img src={p.apercu} alt={`Aperçu de ta photo ${i + 1}`} />
              {p.etat === 'envoi' && <span className="ta-photo-etat" role="status"><Loader2 size={20} className="ta-tourne" aria-hidden="true" /> Envoi…</span>}
              {p.etat === 'erreur' && <span className="ta-photo-etat" role="alert">Non envoyée</span>}
              <button type="button" onClick={() => retirerPhoto(p.cle)} className="ta-photo-x" aria-label={`Retirer la photo ${i + 1}`}>
                <Icone icone={X} taille={16} />
              </button>
            </li>
          ))}
          {photos.length < MAX_PHOTOS_AVIS && (
            <li>
              <label className="ta-photo ta-photo-ajout">
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={ajouterPhotos} className="visually-hidden" />
                <Icone icone={Plus} taille={24} /> <span>Ajouter</span>
              </label>
            </li>
          )}
        </ul>
        {photos.find((p) => p.etat === 'erreur')?.message && <p className="ta-erreur-ligne">{photos.find((p) => p.etat === 'erreur').message}</p>}
      </div>

      {erreur && <p className="ta-erreur" role="alert">{erreur}</p>}
      <button type="button" onClick={envoyer} disabled={envoi || nbEnCours > 0} className="ta-envoyer">
        {envoi ? 'Envoi…' : nbEnCours > 0 ? 'Envoi des photos…' : 'Envoyer mon avis'}
      </button>
    </div>
  )
}

export default function CarteTonAvis({ codeSuivi }) {
  const supabase = createClient()
  const [aDonner, setADonner] = useState(null)    // null = chargement ; liste de produits pas encore notés
  const [ouvert, setOuvert] = useState(null)      // produit dont le formulaire est ouvert
  const [merci, setMerci] = useState(false)

  useAuMontage(async () => {
    const { data, error } = await supabase.rpc('avis_a_donner', { p_code_suivi: codeSuivi })
    setADonner(error || !Array.isArray(data) ? [] : data)
    if (!error && Array.isArray(data) && data.length > 0) setOuvert(data[0].produit_id)
  }, [codeSuivi])

  const envoye = (produitId) => {
    const reste = (aDonner || []).filter((p) => p.produit_id !== produitId)
    setADonner(reste)
    setMerci(true)
    setOuvert(reste[0]?.produit_id || null)
  }

  if (aDonner === null) return null
  if (aDonner.length === 0 && !merci) return null

  return (
    <section className="ta-carte" aria-labelledby="t-avis">
      <style href="carte-ton-avis" precedence="default">{css}</style>
      <h2 id="t-avis">Ton avis compte</h2>
      {merci && <p className="ta-merci" role="status">Merci ! Ton avis sera visible après vérification.</p>}
      {aDonner.length > 0 && <p className="ta-intro">Dis-nous ce que tu as pensé de ta commande et partage une photo.</p>}

      <ul className="ta-liste">
        {aDonner.map((p) => {
          const ouvertIci = ouvert === p.produit_id
          return (
            <li key={p.produit_id} className="ta-produit">
              <button type="button" className="ta-produit-tete" aria-expanded={ouvertIci} onClick={() => setOuvert(ouvertIci ? null : p.produit_id)}>
                <span className="ta-vignette"><ProduitImage produit={p} emojiSize={20} /></span>
                <b>{p.nom}</b>
                <Icone icone={ChevronDown} taille={20} style={{ transform: ouvertIci ? 'rotate(180deg)' : 'none', flex: 'none' }} />
              </button>
              {ouvertIci && <FormulaireAvis codeSuivi={codeSuivi} produit={p} onEnvoye={envoye} />}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

const css = `
  .ta-carte { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
  .ta-carte h2 { font-size: 18px; font-weight: 800; color: ${C.inkDeep}; margin: 0 0 8px; }
  .ta-intro { font-size: 15px; color: ${C.inkSoft}; margin: 0 0 12px; line-height: 1.45; }
  .ta-merci { background: #eaf5ef; border: 1px solid #bfdccd; color: #1f5a3c; border-radius: 8px; padding: 12px 16px; margin: 0 0 12px; font-size: 15px; font-weight: 700; }
  .ta-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  .ta-produit { border: 1.5px solid ${C.line}; border-radius: 10px; overflow: hidden; }
  .ta-produit-tete { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 56px; padding: 6px 12px; background: ${C.bgGrey}; border: none; cursor: pointer; font-family: inherit; font-size: 15px; color: ${C.inkDeep}; text-align: left; }
  .ta-produit-tete b { flex: 1; min-width: 0; }
  .ta-vignette { width: 44px; height: 44px; border-radius: 6px; overflow: hidden; flex: none; background: ${C.sand}; }
  .ta-form { padding: 16px; display: flex; flex-direction: column; gap: 18px; }
  .ta-note { border: none; padding: 0; margin: 0; min-width: 0; }
  .ta-label { display: block; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; margin-bottom: 8px; padding: 0; }
  .ta-fac { font-weight: 500; color: ${C.inkSoft}; font-size: 14px; }
  .ta-etoiles { display: flex; gap: 4px; }
  .ta-etoile { width: 52px; height: 52px; display: flex; align-items: center; justify-content: center; background: none; border: none; border-radius: 8px; cursor: pointer; padding: 0; }
  .ta-etoile:focus-visible { outline: 2px solid ${C.ink}; outline-offset: 1px; }
  .ta-nom-note { margin: 4px 0 0; font-size: 14px; font-weight: 700; color: ${C.inkDeep}; }
  .ta-texte { width: 100%; padding: 12px 14px; border-radius: 8px; border: 1.5px solid ${C.line}; background: ${C.sand}; font-size: 16px; font-family: inherit; color: ${C.inkDeep}; resize: vertical; outline: none; }
  .ta-texte:focus { border-color: ${C.ink}; background: ${C.white}; }
  .ta-compteur { text-align: right; font-size: 13px; color: ${C.inkSoft}; margin-top: 4px; }
  .ta-photos { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .ta-photo { position: relative; display: flex; align-items: center; justify-content: center; flex-direction: column; aspect-ratio: 1; border-radius: 8px; overflow: hidden; border: 1.5px solid ${C.line}; background: ${C.sand}; }
  .ta-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ta-photo-err { border-color: #efd4cf; }
  .ta-photo-etat { position: absolute; inset: auto 0 0 0; background: rgba(20,58,75,0.8); color: ${C.white}; font-size: 12.5px; font-weight: 700; padding: 4px; display: flex; align-items: center; justify-content: center; gap: 4px; }
  .ta-photo-err .ta-photo-etat { background: #a8453a; }
  .ta-photo-x { position: absolute; top: 0; right: 0; width: 44px; height: 44px; border: none; background: transparent; cursor: pointer; display: flex; align-items: flex-start; justify-content: flex-end; padding: 5px; color: ${C.white}; }
  .ta-photo-x svg { box-sizing: content-box; background: rgba(20,58,75,0.85); border-radius: 50%; padding: 5px; width: 16px; height: 16px; }
  .ta-photo-ajout { border-style: dashed; border-color: ${C.inkSoft}; cursor: pointer; font-size: 14px; font-weight: 700; color: ${C.ink}; gap: 2px; }
  .ta-photo-ajout:focus-within { outline: 2px solid ${C.ink}; outline-offset: 2px; }
  .ta-tourne { animation: ta-tourne 0.9s linear infinite; }
  @keyframes ta-tourne { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .ta-tourne { animation: none; } }
  .ta-erreur, .ta-erreur-ligne { font-size: 15px; color: #a8453a; background: #fbf0ee; border: 1px solid #efd4cf; border-radius: 8px; padding: 12px 16px; margin: 0; line-height: 1.45; }
  .ta-erreur-ligne { margin-top: 8px; font-size: 14px; padding: 8px 12px; }
  .ta-envoyer { min-height: 52px; border: none; border-radius: 10px; background: ${C.ink}; color: ${C.white}; font-family: inherit; font-size: 16px; font-weight: 800; cursor: pointer; }
  .ta-envoyer:hover { background: ${C.inkDeep}; }
  .ta-envoyer:disabled { background: ${C.line}; color: ${C.inkSoft}; cursor: not-allowed; }
  @media (max-width: 700px) { .ta-carte { padding: 16px; } .ta-form { padding: 12px; } }
`
