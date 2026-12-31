/* ─────────── lib/import/plage.js ───────────
   La plage de pages à lire d'un catalogue (« de la page 20 à la page 30 »).
*/

export const intervalle = (debut, fin) => Array.from({ length: Math.max(0, fin - debut + 1) }, (_, i) => debut + i)

/* null si la plage est bonne, sinon { champ: 'debut' | 'fin', message } */
export function erreurPlage(debut, fin, nbPages) {
  const d = Number(debut)
  const f = Number(fin)
  const vide = (texte, n) => String(texte).trim() === '' || !Number.isInteger(n) || n < 1
  const champVide = vide(debut, d) ? 'debut' : vide(fin, f) ? 'fin' : null
  if (champVide) return { champ: champVide, message: 'Choisis au moins une page.' }
  if (d > nbPages || f > nbPages) return { champ: d > nbPages ? 'debut' : 'fin', message: `Ce catalogue n’a que ${nbPages} pages.` }
  if (d > f) return { champ: 'debut', message: 'La première page doit être avant la dernière.' }
  return null
}

/* Les pages de la plage qui n'ont pas encore été lues */
export function pagesALire(debut, fin, lues = []) {
  const deja = new Set(lues)
  return intervalle(Number(debut), Number(fin)).filter((p) => !deja.has(p))
}

/* « 12 pages à lire · environ 12 minutes » : environ 1 minute par page (pause + limite gratuite) */
export function resumePlage(nombre) {
  const s = nombre > 1 ? 's' : ''
  return nombre > 0 ? `${nombre} page${s} à lire · environ ${nombre} minute${s}` : 'Aucune nouvelle page à lire.'
}

/* Un import commencé avant le choix des pages : tout le catalogue, lu jusqu'à `prochaine` */
export const completerEtat = (etat) => ({
  ...etat,
  debut: etat.debut ?? 1,
  fin: etat.fin ?? etat.nbPages,
  lues: etat.lues ?? intervalle(1, Math.min(etat.prochaine - 1, etat.nbPages)),
})
