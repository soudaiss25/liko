/* ─────────── lib/devises.js ───────────
   Euro et dollar : un affichage INDICATIF à côté du prix en KMF. On paie toujours en KMF.
   L'euro a une parité fixe avec le franc comorien ; le dollar est mis à jour par l'admin (table `devises`).
   Les taux sont chargés une seule fois puis gardés en mémoire (`chargerTaux`).
*/

/* Parité officielle : 1 € = 491,96775 KMF (valeur de secours tant que la table n'est pas lue) */
export const KMF_PAR_EUR = 491.96775

let taux = { EUR: KMF_PAR_EUR, USD: null }
let promesse = null
const ecouteurs = new Set()

export const lireTaux = () => taux
export const abonnerTaux = (fn) => { ecouteurs.add(fn); return () => ecouteurs.delete(fn) }

/* Remplace les taux (utilisé par les tests et après lecture de la table) */
export function definirTaux(nouveaux) {
  taux = { ...taux, ...nouveaux }
  ecouteurs.forEach((fn) => fn(taux))
}

/* Lit la table `devises` une seule fois (le client Supabase est passé par l'appelant) */
export function chargerTaux(supabase) {
  if (!promesse) {
    promesse = supabase.from('devises').select('code, kmf_par_unite, maj_le, fixe').then(({ data, error }) => {
      if (error || !data) { promesse = null; return taux }
      const nouveaux = {}
      for (const d of data) nouveaux[d.code] = Number(d.kmf_par_unite)
      definirTaux(nouveaux)
      return taux
    })
  }
  return promesse
}

/* 300 000 KMF → 610 € (arrondi à l'unité) ; null si le taux est inconnu ou le montant invalide */
const convertir = (kmf, parUnite) => {
  const n = Number(kmf)
  if (!Number.isFinite(n) || n <= 0 || !parUnite) return null
  return Math.round(n / parUnite)
}
export const enEuros = (kmf, t = taux) => convertir(kmf, t.EUR)
export const enDollars = (kmf, t = taux) => convertir(kmf, t.USD)

const nombreFr = (n) => n.toLocaleString('fr-FR')

/* « ≈ 610 € · ≈ 690 $ » (ou '' si aucun taux n'est connu) */
export function ligneDevises(kmf, t = taux) {
  const e = enEuros(kmf, t)
  const d = enDollars(kmf, t)
  return [e != null && `≈ ${nombreFr(e)} €`, d != null && `≈ ${nombreFr(d)} $`].filter(Boolean).join(' · ')
}

export const MENTION_DEVISES = 'Prix en euros et en dollars à titre indicatif. Le paiement se fait en KMF.'

/* ═══════════ Prix barré (promotion) ═══════════ */

/* Pourcentage de réduction arrondi à l'entier : 350 000 → 300 000 = 14 */
export function pourcentageReduction(barre, prix) {
  const b = Number(barre)
  const p = Number(prix)
  if (!(b > 0) || !(p > 0) || b <= p) return 0
  return Math.round((1 - p / b) * 100)
}

/* Le prix barré doit être plus élevé que le prix de vente (vide = pas de promotion) */
export const prixBarreValide = (barre, prix) => barre === '' || barre == null || Number(barre) > Number(prix)
