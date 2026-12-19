'use client'

/* ─────────── lib/age.js ───────────
   Confirmation d'âge du rayon « Adulte » : gardée le temps de la session du navigateur (sessionStorage).
   Le stockage peut être indisponible (navigation privée) : tout est dans un try/catch, la réponse est alors « non confirmé ».
*/

import { useState } from 'react'
import { useAuMontage } from '@/lib/hooks'

export const CLE_AGE = 'liko_age_confirme'

export function ageConfirme() {
  try { return window.sessionStorage.getItem(CLE_AGE) === '1' } catch { return false }
}
export function confirmerAge() {
  try { window.sessionStorage.setItem(CLE_AGE, '1') } catch { /* stockage indisponible : la confirmation ne dure que pour cet affichage */ }
}

/* [confirmé, confirmer] : lit la session au montage, puis suit les confirmations */
export function useAge() {
  const [ok, setOk] = useState(false)
  useAuMontage(() => { setOk(ageConfirme()) })
  const confirmer = () => { confirmerAge(); setOk(true) }
  return [ok, confirmer]
}
