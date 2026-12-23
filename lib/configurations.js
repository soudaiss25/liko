/* ─────────── lib/configurations.js ───────────
   Configurations d'un produit (façon Back Market) : une variante peut combiner
   type, modèle, état, stockage, réseau, couleur et taille, et avoir SON PROPRE PRIX (`prix`, vide = prix du produit)
   et son propre prix barré. Tout le calcul est ici, sans accès à la base.

   Une « configuration » = une ligne de la table `variantes` :
   { id, produit_id, type_version, modele, etat_produit, stockage, reseau, couleur, taille, prix, prix_barre, disponible }
*/

import { normaliserLibelle } from '@/lib/produit'

/* Les 7 options, dans l'ordre d'affichage côté client : Type, Modèle, État, Stockage, Réseau, Couleur, Taille */
export const OPTIONS = [
  { cle: 'type_version', titre: 'Type' },
  { cle: 'modele', titre: 'Modèle' },
  { cle: 'etat_produit', titre: 'État' },
  { cle: 'stockage', titre: 'Stockage' },
  { cle: 'reseau', titre: 'Réseau' },
  { cle: 'couleur', titre: 'Couleur' },
  { cle: 'taille', titre: 'Taille' },
]
export const CLES_OPTIONS = OPTIONS.map((o) => o.cle)

export const STOCKAGES = ['64 Go', '128 Go', '256 Go', '512 Go', '1 To']
export const RESEAUX = ['Avec carte SIM', 'Wi-Fi uniquement']
export const ETATS_PRODUIT = ['Neuf', 'Reconditionné', 'Occasion']
export const RESEAU_WIFI = 'Wi-Fi uniquement'

/* Options « techniques » (hors taille et couleur) proposées à l'admin */
export const OPTIONS_TECH = [
  { cle: 'etat_produit', titre: 'État', proposees: ETATS_PRODUIT, aide: 'Neuf, reconditionné ou occasion.', placeholder: 'Comme neuf' },
  { cle: 'stockage', titre: 'Stockage', proposees: STOCKAGES, aide: 'Choisis les capacités que tu proposes.', placeholder: '2 To' },
  { cle: 'reseau', titre: 'Réseau', proposees: RESEAUX, aide: 'Le téléphone accepte-t-il une carte SIM ?', placeholder: '5G' },
]

/* Les options techniques sont affichées d'office pour Tech › Téléphones, Tablettes et Ordinateurs */
export function optionsTechParDefaut(categorie, type) {
  const c = normaliserLibelle(categorie)
  const t = normaliserLibelle(type)
  return c === 'tech' && ['telephone', 'tablette', 'ordinateur'].includes(t)
}

const nettoyer = (x) => (x == null ? '' : String(x).trim())
const bas = (x) => nettoyer(x).toLowerCase()

/* Clé de comparaison : même règle que l'index unique de la base (minuscules, sans espaces autour) */
export const cleConfig = (v) => CLES_OPTIONS.map((k) => bas(v?.[k])).join('|')

/* « 256 Go · Avec carte SIM · Reconditionné · Taille M · Noir » : le libellé complet d'une configuration */
export const libelleConfig = (v) =>
  [v?.type_version, v?.modele, v?.stockage, v?.reseau, v?.etat_produit, v?.taille ? `Taille ${v.taille}` : '', v?.couleur]
    .map(nettoyer).filter(Boolean).join(' · ')

/* Version courte du bouton « Ajouter — 256 Go · SIM · Noir » */
export const libelleCourt = (v) =>
  [v?.type_version, v?.modele, v?.stockage, v?.reseau && (v.reseau === RESEAU_WIFI ? 'Wi-Fi' : /sim/i.test(v.reseau) ? 'SIM' : v.reseau), v?.etat_produit, v?.taille, v?.couleur]
    .map(nettoyer).filter(Boolean).join(' · ')

const uniques = (liste) => {
  const vues = new Set()
  return (liste || []).map(nettoyer).filter((x) => {
    const k = x.toLowerCase()
    if (!x || vues.has(k)) return false
    vues.add(k)
    return true
  })
}

/* Toutes les combinaisons voulues : le produit cartésien des options qui ont au moins un choix.
   choix = { etat_produit: [], stockage: [], reseau: [], couleur: [], taille: [] }. Aucun choix → aucune ligne. */
export function combinaisonsConfigs(choix = {}) {
  const actives = CLES_OPTIONS.filter((k) => uniques(choix[k]).length > 0)
  if (actives.length === 0) return []
  let combos = [{}]
  for (const k of actives) {
    const valeurs = uniques(choix[k])
    combos = combos.flatMap((c) => valeurs.map((val) => ({ ...c, [k]: val })))
  }
  // Type et Modèle ne figurent que s'ils sont utilisés (mode « plusieurs versions »)
  const cles = CLES_OPTIONS.filter((k) => !['type_version', 'modele'].includes(k) || actives.includes(k))
  return combos.map((c) => Object.fromEntries(cles.map((k) => [k, c[k] ?? null])))
}

/* Ce qu'il faut faire pour passer des configurations existantes aux combinaisons voulues :
   - aAjouter   : combinaisons qui n'existent pas encore ;
   - aRetirer   : configurations qui ne sont plus voulues ;
   - aReactiver : configurations indisponibles dont une valeur vient d'être re-choisie (par rapport à `initiales`). */
export function planConfigs(existantes = [], voulues = [], initiales = {}) {
  const cleExistantes = new Set(existantes.map(cleConfig))
  const cleVoulues = new Set(voulues.map(cleConfig))
  const connues = Object.fromEntries(CLES_OPTIONS.map((k) => [k, new Set((initiales[k] || []).map(bas))]))
  const nouveau = (v) => CLES_OPTIONS.some((k) => nettoyer(v[k]) && !connues[k].has(bas(v[k])))
  return {
    aAjouter: voulues.filter((v) => !cleExistantes.has(cleConfig(v))),
    aRetirer: existantes.filter((v) => !cleVoulues.has(cleConfig(v))),
    aReactiver: existantes.filter((v) => cleVoulues.has(cleConfig(v)) && v.disponible === false && nouveau(v)),
  }
}

/* ═══════════ Prix ═══════════ */

const nombre = (x) => (x === '' || x == null || Number.isNaN(Number(x)) ? null : Number(x))

/* Prix d'une configuration : le sien, sinon celui du produit */
export const prixConfig = (variante, produit) => nombre(variante?.prix) ?? nombre(produit?.prix_detail) ?? 0

/* Prix barré affiché : celui de la configuration, sinon celui du produit (null = pas de promotion) */
export const prixBarreConfig = (variante, produit) => nombre(variante?.prix_barre) ?? nombre(produit?.prix_barre)

/* Le plus bas prix des configurations disponibles ; sans configuration : le prix du produit */
export function prixMinimum(produit, variantes = []) {
  const dispo = (variantes || []).filter((v) => v.disponible !== false)
  if (dispo.length === 0) return nombre(produit?.prix_detail) ?? 0
  return Math.min(...dispo.map((v) => prixConfig(v, produit)))
}

/* Le produit a-t-il des configurations à prix propre ? (alors pas de prix par lot) */
export const aPrixPropres = (variantes = []) => (variantes || []).some((v) => nombre(v.prix) != null)

/* Pour une carte du catalogue : { prix, des } — « des » vrai si les prix des configurations diffèrent */
export function prixCatalogue(produit, variantes = []) {
  const dispo = (variantes || []).filter((v) => v.disponible !== false && v.produit_id === produit.id)
  if (dispo.length === 0) return { prix: nombre(produit.prix_detail) ?? 0, des: false }
  const prix = dispo.map((v) => prixConfig(v, produit))
  return { prix: Math.min(...prix), des: new Set(prix).size > 1 }
}

/* ═══════════ Choix du client sur la fiche ═══════════ */

/* Les valeurs proposées pour chaque option (dans l'ordre de la liste de référence, puis l'ordre d'arrivée) */
export function optionsDuProduit(variantes = []) {
  const ref = { etat_produit: ETATS_PRODUIT, stockage: STOCKAGES, reseau: RESEAUX }
  const res = {}
  for (const k of CLES_OPTIONS) {
    const valeurs = uniques(variantes.map((v) => v[k]))
    const liste = ref[k] || []
    const rang = (x) => { const i = liste.findIndex((p) => p.toLowerCase() === x.toLowerCase()); return i === -1 ? liste.length : i }
    res[k] = valeurs.map((v, i) => ({ v, i })).sort((a, b) => rang(a.v) - rang(b.v) || a.i - b.i).map((x) => x.v)
  }
  return res
}

/* Les configurations disponibles qui respectent les choix faits (on peut ignorer une option) */
const compatibles = (variantes, choix, ignorer) =>
  variantes.filter((v) => v.disponible !== false
    && CLES_OPTIONS.every((k) => k === ignorer || !choix[k] || bas(v[k]) === bas(choix[k])))

/* Une valeur est possible si une configuration disponible l'a avec les AUTRES choix déjà faits */
export const valeurPossible = (variantes, choix, cle, valeur) =>
  compatibles(variantes, { ...choix, [cle]: valeur }, null).length > 0

/* « dès 380 000 KMF » : le plus bas prix de cette valeur, compte tenu des autres choix (null si impossible) */
export function prixDepartValeur(variantes, produit, choix, cle, valeur) {
  const liste = compatibles(variantes, { ...choix, [cle]: valeur }, null)
  if (liste.length === 0) return null
  return Math.min(...liste.map((v) => prixConfig(v, produit)))
}

/* Retire les choix devenus impossibles ; renvoie { choix, retires: [{ cle, valeur }] }.
   Les options sont examinées dans l'ordre d'affichage : le premier choix gagne. */
export function nettoyerChoix(variantes, choix, prioritaire = null) {
  const garde = {}
  const retires = []
  // L'option que le client vient de toucher passe en premier : c'est elle qui gagne en cas de conflit
  const ordre = prioritaire ? [prioritaire, ...CLES_OPTIONS.filter((k) => k !== prioritaire)] : CLES_OPTIONS
  for (const k of ordre) {
    if (!choix[k]) continue
    if (compatibles(variantes, { ...garde, [k]: choix[k] }, null).length > 0) garde[k] = choix[k]
    else retires.push({ cle: k, valeur: choix[k] })
  }
  return { choix: garde, retires }
}

/* Prix à afficher selon les choix déjà faits : { prix, des, barre, variante }
   - configuration exacte choisie → son prix, « des » faux ;
   - sinon le plus bas prix des configurations encore possibles, « des » vrai si les prix diffèrent. */
export function prixSelonChoix(variantes = [], produit, choix = {}) {
  const liste = compatibles(variantes, choix, null)
  if (liste.length === 0) return { prix: prixMinimum(produit, variantes), des: false, barre: prixBarreConfig(null, produit), variante: null }
  const exacte = configChoisie(variantes, choix)
  const prixListe = liste.map((v) => prixConfig(v, produit))
  const prix = exacte ? prixConfig(exacte, produit) : Math.min(...prixListe)
  const reference = exacte || liste[prixListe.indexOf(prix)]
  const barre = prixBarreConfig(reference, produit)
  return { prix, des: !exacte && new Set(prixListe).size > 1, barre: barre && barre > prix ? barre : null, variante: exacte || null }
}

/* Les options dont le client DOIT choisir une valeur (au moins une configuration la renseigne) */
export const optionsObligatoires = (variantes = []) =>
  CLES_OPTIONS.filter((k) => variantes.some((v) => nettoyer(v[k])))

/* La configuration exacte qui correspond aux choix (undefined tant qu'il manque un choix) */
export function configChoisie(variantes, choix) {
  const requises = optionsObligatoires(variantes)
  if (requises.some((k) => !choix[k])) return undefined
  return variantes.find((v) => v.disponible !== false && CLES_OPTIONS.every((k) => bas(v[k]) === bas(choix[k])))
}

/* Complète les choix : une option qui n'a plus qu'une seule valeur possible est choisie d'office
   (ex. après « Reconditionné » + « 256 Go », il ne reste que « Avec carte SIM » et « Noir »). */
export function completerChoix(variantes = [], choix = {}) {
  const opts = optionsDuProduit(variantes)
  const res = { ...choix }
  for (const k of CLES_OPTIONS) {
    if (res[k]) continue
    const possibles = opts[k].filter((val) => valeurPossible(variantes, res, k, val))
    if (possibles.length === 1) res[k] = possibles[0]
  }
  return res
}

/* Présélection à l'ouverture de la fiche : tout ce qui est imposé est déjà choisi */
export const choixInitial = (variantes = []) => completerChoix(variantes, {})

/* ═══════════ Remplissage rapide des prix (admin) ═══════════ */

/* « +80 000 pour 256 Go » : ajoute `supplement` au prix de base pour toutes les configurations qui ont cette valeur */
export function appliquerSupplement(prix, variantes, cle, valeur, base, supplement) {
  const res = { ...prix }
  for (const v of variantes) {
    if (bas(v[cle]) === bas(valeur)) res[cleConfig(v)] = String(Math.max(Number(base) + Number(supplement), 0) || '')
  }
  return res
}
export const memePrixPourTous = (variantes, prix) => Object.fromEntries(variantes.map((v) => [cleConfig(v), String(prix)]))

/* ═══════════ À l'enregistrement (admin) ═══════════ */

/* Prix du produit et des configurations à enregistrer.
   configs = [{ prix: '' | nombre, disponible }], base = le prix saisi dans « Prix à l'unité ».
   - aucune configuration à prix propre → prix du produit = base, rien n'est écrit sur les configurations ;
   - sinon : les configurations SANS prix reçoivent la base (« vide = prix du produit » reste vrai même si le
     prix du produit change ensuite), et le prix du produit devient le plus bas prix des configurations disponibles. */
export function preparerPrix(configs = [], base) {
  const b = Number(base) || 0
  const propre = (c) => nombre(c.prix) != null
  if (!configs.some(propre)) return { prixDetail: b, prix: configs.map(() => null) }
  const prix = configs.map((c) => (propre(c) ? Number(c.prix) : b))
  const dispo = prix.filter((_, i) => configs[i].disponible !== false)
  return { prixDetail: dispo.length ? Math.min(...dispo) : b, prix }
}

/* Anciens téléphones : « État : Neuf » / « Carte SIM : Wi-Fi uniquement (pas de SIM) » dans la description (mission 20)
   → options de configuration à pré-cocher */
export function choixDepuisFicheTelephone({ etat, sim } = {}) {
  const choix = {}
  const e = ETATS_PRODUIT.find((x) => bas(x) === bas(etat))
  if (e) choix.etat_produit = [e]
  if (nettoyer(sim)) choix.reseau = [/wi-?fi/i.test(sim) ? RESEAU_WIFI : RESEAUX[0]]
  return choix
}

/* Remet les valeurs d'une option dans l'ordre de référence */
export function ordonnerOption(cle, valeurs = []) {
  const ref = { etat_produit: ETATS_PRODUIT, stockage: STOCKAGES, reseau: RESEAUX }[cle] || []
  const rang = (x) => { const i = ref.findIndex((p) => bas(p) === bas(x)); return i === -1 ? ref.length : i }
  return uniques(valeurs).map((v, i) => ({ v, i })).sort((a, b) => rang(a.v) - rang(b.v) || a.i - b.i).map((x) => x.v)
}
