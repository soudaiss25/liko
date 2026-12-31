/* ─────────── lib/whatsappSuivi.js ───────────
   Savoir qu'un client a cliqué sur « Écrire sur WhatsApp », et le montrer à l'équipe.
*/

import { createClient } from '@/lib/supabase-browser'
import { avanceEnAttente } from '@/lib/avance'

export const MOTIFS_CLIC = { paiement: 'Paiement', question: 'Question', retrait_article: 'Retrait d\u2019un article' }

/* En arrière-plan : on n'attend rien et aucune erreur ne doit gêner l'ouverture de WhatsApp */
export function signalerClicWhatsapp(code, contexte, page) {
  if (!code) return
  try {
    createClient()
      .rpc('signaler_clic_whatsapp', { p_code: code, p_contexte: contexte, p_page: page })
      .then(() => {}, () => {})
  } catch { /* tant pis pour la trace */ }
}

const deux = (n) => String(n).padStart(2, '0')
export const dateClic = (iso) => {
  const d = new Date(iso)
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)} à ${deux(d.getHours())}:${deux(d.getMinutes())}`
}

/* Le badge d'une commande qui a un montant à payer : { ton, texte } ou null */
export function etatClicWhatsapp(c, maintenant = Date.now()) {
  if (!(Number(c?.montant_avance_requis) > 0)) return null
  const nb = Number(c.whatsapp_nb_clics) || 0
  if (nb > 0) return { ton: 'vert', texte: `A écrit sur WhatsApp · ${dateClic(c.whatsapp_dernier_clic)} (${nb} fois)` }
  if (avanceEnAttente(c) && maintenant - new Date(c.created_at).getTime() > 3600000) {
    return { ton: 'orange', texte: 'N\u2019a pas encore écrit sur WhatsApp' }
  }
  return null
}
