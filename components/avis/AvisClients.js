'use client'

/* ─────────── components/avis/AvisClients.js ───────────
   L'affichage des avis publiés d'un produit (fiche produit) :
     <ResumeAvis donnees={…} />    → « ★★★★☆ 4,5 (12 avis) », lien vers la section ; rien s'il n'y a aucun avis
     <SectionAvis donnees={…} />   → « Avis clients » : moyenne et liste ; rien s'il n'y a aucun avis
   `donnees` = le résultat de la fonction de la base avis_publics : { nombre, moyenne, avis: [...] }
*/

import { useState } from 'react'
import Etoiles from '@/components/avis/Etoiles'
import VisionneuseImage from '@/components/avis/VisionneuseImage'
import { formatNote, texteNombreAvis, dateRelative } from '@/lib/avis'
import { C } from '@/lib/theme'

export function ResumeAvis({ donnees }) {
  if (!donnees || !(donnees.nombre > 0)) return null
  return (
    <a href="#avis" className="avis-resume" aria-label={`${formatNote(donnees.moyenne)} sur 5, ${texteNombreAvis(donnees.nombre)} : voir les avis`}>
      <style href="avis-clients" precedence="default">{css}</style>
      <Etoiles note={donnees.moyenne} />
      <b>{formatNote(donnees.moyenne)}</b>
      <span>({texteNombreAvis(donnees.nombre)})</span>
    </a>
  )
}

export function SectionAvis({ donnees }) {
  const [agrandie, setAgrandie] = useState(null)
  if (!donnees || !(donnees.nombre > 0)) return null
  return (
    <section id="avis" className="avis-section" aria-labelledby="titre-avis">
      <style href="avis-clients" precedence="default">{css}</style>
      <h2 id="titre-avis" className="avis-titre">Avis clients</h2>
      <div className="avis-moyenne">
        <b className="avis-moyenne-note">{formatNote(donnees.moyenne)}</b>
        <div>
          <Etoiles note={donnees.moyenne} taille={20} />
          <div className="avis-moyenne-nb">{texteNombreAvis(donnees.nombre)}</div>
        </div>
      </div>

      <ul className="avis-liste">
        {donnees.avis.map((a) => (
          <li key={a.id} className="avis-carte">
            <div className="avis-entete">
              <b>{a.prenom}</b>
              <Etoiles note={a.note} />
              <span className="avis-date">{dateRelative(a.created_at)}</span>
            </div>
            {a.commentaire && <p className="avis-texte">{a.commentaire}</p>}
            {a.photos?.length > 0 && (
              <div className="avis-photos">
                {a.photos.map((url, i) => (
                  <button key={url} onClick={() => setAgrandie(url)} className="avis-photo" aria-label={`Agrandir la photo ${i + 1} de l’avis de ${a.prenom}`}>
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      {agrandie && <VisionneuseImage url={agrandie} onFermer={() => setAgrandie(null)} />}
    </section>
  )
}

const css = `
  .avis-resume { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; font-size: 15px; color: ${C.inkDeep}; text-decoration: none; }
  .avis-resume span { color: ${C.inkSoft}; text-decoration: underline; text-underline-offset: 3px; }
  .avis-section { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 20px; margin: 24px 0; scroll-margin-top: 80px; }
  .avis-titre { font-size: 20px; font-weight: 800; color: ${C.inkDeep}; margin: 0 0 12px; }
  .avis-moyenne { display: flex; align-items: center; gap: 14px; margin-bottom: 16px; }
  .avis-moyenne-note { font-size: 40px; font-weight: 800; color: ${C.inkDeep}; line-height: 1; }
  .avis-moyenne-nb { font-size: 14px; color: ${C.inkSoft}; margin-top: 2px; }
  .avis-liste { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 14px; }
  .avis-carte { border-top: 1px solid ${C.line}; padding-top: 14px; }
  .avis-entete { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; font-size: 15px; color: ${C.inkDeep}; }
  .avis-date { font-size: 13px; color: ${C.inkSoft}; }
  .avis-texte { font-size: 15px; line-height: 1.55; color: ${C.inkDeep}; margin: 8px 0 0; overflow-wrap: anywhere; white-space: pre-line; }
  .avis-photos { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
  .avis-photo { width: 72px; height: 72px; padding: 0; border: 1.5px solid ${C.line}; border-radius: 8px; overflow: hidden; cursor: pointer; background: ${C.sand}; }
  .avis-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .avis-photo:focus-visible { outline: 2px solid ${C.ink}; outline-offset: 2px; }
  @media (max-width: 700px) { .avis-section { padding: 16px; } }
`
