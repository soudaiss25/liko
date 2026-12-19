'use client'

/* ─────────── components/admin/SectionVideos.js ───────────
   « Vidéos (facultatif) » du formulaire produit : 3 vidéos au maximum, fichier court ou lien TikTok / YouTube / Instagram.

   Props :
     videos            liste d'adresses actuelle
     onChange(liste)   nouvelle liste
     dossier           id du produit (le fichier est rangé dans videos/<id>/…)
     originales        adresses déjà enregistrées avec le produit : leur fichier n'est effacé du stockage
                       qu'à l'enregistrement (voir onRetireeEnregistree), pas si on annule
     onRetireeEnregistree(url)   appelé quand on retire une vidéo déjà enregistrée
*/

import { useState } from 'react'
import { Plus, Play, Trash2, Link2 } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Icone from '@/components/ui/Icone'
import {
  MAX_VIDEOS, controlerFichierVideo, envoyerVideoProduit, supprimerVideosStockage,
  analyserLienVideo, estFichierVideo, siteDuLien,
} from '@/lib/videos'
import { C } from '@/lib/theme'

export default function SectionVideos({ videos, onChange, dossier, originales = [], onRetireeEnregistree }) {
  const supabase = createClient()
  const [envoi, setEnvoi] = useState(null)        // { nom, pourcent } pendant un envoi
  const [erreur, setErreur] = useState('')
  const [lien, setLien] = useState('')
  const pleine = videos.length + (envoi ? 1 : 0) >= MAX_VIDEOS

  const ajouterFichier = async (e) => {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    setErreur('')
    setEnvoi({ nom: fichier.name, pourcent: 0 })
    const probleme = await controlerFichierVideo(fichier)
    if (probleme) { setErreur(probleme); setEnvoi(null); return }
    try {
      const url = await envoyerVideoProduit(supabase, fichier, dossier, (pourcent) => setEnvoi({ nom: fichier.name, pourcent }))
      onChange([...videos, url])
    } catch {
      setErreur('La vidéo n\u2019a pas pu être envoyée. Vérifie ta connexion et réessaie.')
    }
    setEnvoi(null)
  }

  const ajouterLien = () => {
    const r = analyserLienVideo(lien)
    if (!r.ok) { setErreur(r.erreur); return }
    if (videos.includes(r.url)) { setErreur('Ce lien est déjà dans la liste.'); return }
    setErreur('')
    onChange([...videos, r.url])
    setLien('')
  }

  const retirer = async (url) => {
    onChange(videos.filter((v) => v !== url))
    if (!estFichierVideo(url)) return
    if (originales.includes(url)) onRetireeEnregistree?.(url)             // effacé à l'enregistrement
    else await supprimerVideosStockage(supabase, [url]).catch(() => {})   // envoyé pendant cette session : inutile, on l'efface
  }

  return (
    <div className="sv-bloc">
      <style href="admin-section-videos" precedence="default">{css}</style>
      <div className="sv-tete">
        <h3 className="sv-titre">Vidéos <span className="optional">— facultatif</span></h3>
        <b className="sv-compteur" aria-live="polite">{videos.length}/{MAX_VIDEOS} vidéos</b>
      </div>
      <p className="sv-aide">Une vidéo de 30 secondes maximum (20 Mo), ou un lien TikTok, YouTube ou Instagram.</p>

      {videos.length > 0 && (
        <ul className="sv-liste">
          {videos.map((url, i) => (
            <li key={url} className="sv-ligne">
              <span className="sv-icone" aria-hidden="true"><Icone icone={estFichierVideo(url) ? Play : Link2} taille={18} /></span>
              <span className="sv-nom">
                {estFichierVideo(url) ? `Vidéo ${i + 1} (fichier envoyé)` : `Lien ${siteDuLien(url) || ''}`.trim()}
              </span>
              <button type="button" onClick={() => retirer(url)} className="btn-secondary sv-suppr"
                aria-label={`Retirer la vidéo ${i + 1}`}>
                <Icone icone={Trash2} taille={18} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {envoi && (
        <div className="sv-envoi" role="status">
          <span>Envoi de « {envoi.nom} »… {envoi.pourcent}%</span>
          <div className="sv-barre" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={envoi.pourcent}>
            <div className="sv-barre-plein" style={{ width: `${envoi.pourcent}%` }} />
          </div>
        </div>
      )}

      {erreur && <p className="err" role="alert">{erreur}</p>}

      {pleine ? (
        <p className="sv-aide">Tu as atteint les {MAX_VIDEOS} vidéos. Retires-en une pour en ajouter une autre.</p>
      ) : (
        <>
          <label className="btn-secondary sv-ajout">
            <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={ajouterFichier} className="visually-hidden" disabled={!!envoi} />
            <Icone icone={Plus} taille={18} /> Ajouter une vidéo
          </label>

          <div className="sv-lien">
            <label className="label" htmlFor="lien-video">Ou un lien TikTok / YouTube / Instagram</label>
            <div className="sv-lien-ligne">
              <input id="lien-video" className="input" type="url" inputMode="url" value={lien} placeholder="https://www.tiktok.com/…"
                onChange={(e) => setLien(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ajouterLien() } }} />
              <button type="button" onClick={ajouterLien} disabled={!lien.trim()} className="btn-secondary">Ajouter le lien</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const css = `
  .sv-bloc { margin-top: 24px; padding-top: 20px; border-top: 1px solid ${C.line}; }
  .sv-tete { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .sv-titre { font-size: 16px; font-weight: 700; color: ${C.inkDeep}; margin: 0; }
  .sv-compteur { font-size: 14px; color: ${C.inkDeep}; white-space: nowrap; }
  .sv-aide { font-size: 14px; color: ${C.inkSoft}; margin: 2px 0 12px; line-height: 1.45; }
  .sv-liste { list-style: none; margin: 0 0 12px; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  .sv-ligne { display: flex; align-items: center; gap: 10px; background: ${C.bgGrey}; border: 1px solid ${C.line}; border-radius: 8px; padding: 4px 4px 4px 12px; min-height: 52px; }
  .sv-icone { display: flex; color: ${C.ink}; }
  .sv-nom { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; color: ${C.inkDeep}; overflow-wrap: anywhere; }
  .sv-suppr { min-width: 44px; padding: 0; }
  .sv-envoi { font-size: 14px; font-weight: 600; color: ${C.inkDeep}; margin: 0 0 12px; }
  .sv-barre { height: 10px; background: ${C.line}; border-radius: 5px; overflow: hidden; margin-top: 6px; }
  .sv-barre-plein { height: 100%; background: ${C.ink}; transition: width 0.2s; }
  .sv-ajout { cursor: pointer; width: 100%; }
  .sv-ajout:focus-within { outline: 2px solid ${C.ink}; outline-offset: 2px; }
  .sv-lien { margin-top: 14px; }
  .sv-lien .label { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
  .sv-lien-ligne { display: flex; gap: 8px; }
  .sv-lien-ligne .input { flex: 1; min-width: 0; }
  @media (max-width: 480px) { .sv-lien-ligne { flex-direction: column; } }
`
