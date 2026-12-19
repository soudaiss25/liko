'use client'

/* ─────────── components/catalogue/AlerteAge.js ───────────
   Fenêtre d'âge du rayon « Adulte ». Deux choix : confirmer (« J'ai 18 ans ou plus ») ou retourner à l'accueil.
   <AlerteAge onConfirmer={…} onRetour={…} />
*/

import { useEffect, useRef } from 'react'
import { Lock } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { C } from '@/lib/theme'

export default function AlerteAge({ onConfirmer, onRetour }) {
  const bouton = useRef(null)
  useEffect(() => { bouton.current?.focus() }, [])

  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="age-titre"
      style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(10,25,32,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: C.white, borderRadius: 14, padding: 24, maxWidth: 400, width: '100%', textAlign: 'center' }}>
        <span style={{ display: 'inline-flex', width: 56, height: 56, borderRadius: '50%', background: C.sand, alignItems: 'center', justifyContent: 'center', color: C.ink, marginBottom: 12 }}>
          <Icone icone={Lock} taille={26} />
        </span>
        <h2 id="age-titre" style={{ fontSize: 20, fontWeight: 800, color: C.inkDeep, margin: '0 0 8px' }}>
          Ce rayon est réservé aux personnes de 18 ans et plus.
        </h2>
        <p style={{ fontSize: 15, color: C.inkSoft, margin: '0 0 20px', lineHeight: 1.45 }}>
          Les colis sont livrés dans un emballage neutre, sans mention du contenu.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button ref={bouton} onClick={onConfirmer} className="btn-primary"
            style={{ minHeight: 52, border: 'none', borderRadius: 10, background: C.ink, color: C.white, fontFamily: 'inherit', fontSize: 16, fontWeight: 800, cursor: 'pointer' }}>
            J&apos;ai 18 ans ou plus
          </button>
          <button onClick={onRetour}
            style={{ minHeight: 52, border: `1.5px solid ${C.line}`, borderRadius: 10, background: C.white, color: C.inkDeep, fontFamily: 'inherit', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
            Retour à l&apos;accueil
          </button>
        </div>
      </div>
    </div>
  )
}
