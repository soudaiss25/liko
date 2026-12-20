/* ─────────── lib/periode.js ───────────
   Période de livraison annoncée au client (« du 5 au 20 janvier »). Les dates arrivent de la base au format
   AAAA-MM-JJ (colonnes `date`) : on les lit comme des dates LOCALES, sans décalage de fuseau.
*/

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

/* « 2027-01-05 » → Date locale (null si invalide) */
export function lireDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  if (!m) return null
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return Number.isNaN(d.getTime()) ? null : d
}

/* Date locale → « 2027-01-05 » */
export const versISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function ajouterJours(date, jours) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  d.setDate(d.getDate() + jours)
  return d
}

/* Choix rapides : à partir d'aujourd'hui */
export const DELAIS_RAPIDES = [
  { id: '7-15', label: '7 à 15 jours', min: 7, max: 15 },
  { id: '15-30', label: '15 à 30 jours', min: 15, max: 30 },
  { id: '30-60', label: '1 à 2 mois', min: 30, max: 60 },
]
export function periodeRapide(delai, aujourdhui = new Date()) {
  return { debut: versISO(ajouterJours(aujourdhui, delai.min)), fin: versISO(ajouterJours(aujourdhui, delai.max)) }
}

/* La période est-elle acceptable ? (les deux dates, fin ≥ début, pas dans le passé, au plus un an) */
export function periodeValide(debut, fin, aujourdhui = new Date()) {
  const d = lireDate(debut)
  const f = lireDate(fin)
  if (!d || !f || f < d) return false
  const aujourd = lireDate(versISO(aujourdhui))
  return d >= aujourd && f <= ajouterJours(aujourd, 365)
}

/* « du 5 au 20 janvier » ; « du 28 décembre au 12 janvier » ; avec l'année si ce n'est pas l'année en cours.
   court = « du 5 janv. au 20 janv. » (aperçu admin) */
export function textePeriode(debut, fin, { court = false, aujourdhui = new Date() } = {}) {
  const d = lireDate(debut)
  const f = lireDate(fin)
  if (!d || !f) return ''
  const annee = aujourdhui.getFullYear()
  const nom = (x) => (court ? MOIS_COURTS : MOIS)[x.getMonth()]
  const suffixe = f.getFullYear() !== annee || d.getFullYear() !== annee ? ` ${f.getFullYear()}` : ''
  if (court) return `du ${d.getDate()} ${nom(d)} au ${f.getDate()} ${nom(f)}${suffixe}`
  if (d.getFullYear() === f.getFullYear() && d.getMonth() === f.getMonth()) {
    return d.getDate() === f.getDate() ? `le ${d.getDate()} ${nom(f)}${suffixe}` : `du ${d.getDate()} au ${f.getDate()} ${nom(f)}${suffixe}`
  }
  const anneeDebut = d.getFullYear() !== f.getFullYear() ? ` ${d.getFullYear()}` : ''
  return `du ${d.getDate()} ${nom(d)}${anneeDebut} au ${f.getDate()} ${nom(f)}${suffixe}`
}

/* La phrase du suivi client */
export function texteLivraisonPrevue(debut, fin, options) {
  const t = textePeriode(debut, fin, options)
  return t ? `Livraison prévue ${t}` : ''
}
