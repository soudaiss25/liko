'use client'

/* ─────────── components/avis/VisionneuseImage.js ───────────
   Agrandit une photo au clic. Se ferme avec le bouton, un clic à côté ou la touche Échap.
   <VisionneuseImage url={...} onFermer={() => …} />
*/

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import Icone from '@/components/ui/Icone'

export default function VisionneuseImage({ url, onFermer }) {
  const bouton = useRef(null)

  useEffect(() => {
    bouton.current?.focus()
    const surTouche = (e) => { if (e.key === 'Escape') onFermer() }
    document.addEventListener('keydown', surTouche)
    return () => document.removeEventListener('keydown', surTouche)
  }, [onFermer])

  if (!url) return null
  return (
    <div role="dialog" aria-modal="true" aria-label="Photo agrandie" onClick={onFermer}
      style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(10,25,32,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <img src={url} alt="Photo de l’avis, agrandie" onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 8 }} />
      <button ref={bouton} onClick={onFermer} aria-label="Fermer la photo"
        style={{ position: 'absolute', top: 8, right: 8, width: 48, height: 48, borderRadius: '50%', border: 'none', cursor: 'pointer', background: '#fff', color: '#143A4B', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icone icone={X} taille={24} />
      </button>
    </div>
  )
}
