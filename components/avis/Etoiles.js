/* ─────────── components/avis/Etoiles.js ───────────
   Étoiles en lecture seule : <Etoiles note={4.5} /> (arrondie à l'étoile entière la plus proche).
   Lue comme « 4,5 sur 5 » par les lecteurs d'écran.
*/

import { Star } from 'lucide-react'
import { C } from '@/lib/theme'
import { formatNote } from '@/lib/avis'

export default function Etoiles({ note, taille = 16 }) {
  const pleines = Math.round(Number(note) || 0)
  return (
    <span role="img" aria-label={`${formatNote(note)} sur 5`} style={{ display: 'inline-flex', gap: 2, verticalAlign: 'middle' }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={taille} strokeWidth={1.75} aria-hidden="true" focusable="false"
          color={i <= pleines ? C.gold : '#c9ccd1'} fill={i <= pleines ? C.gold : 'none'} />
      ))}
    </span>
  )
}
