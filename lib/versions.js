/* ─────────── lib/versions.js ───────────
   Mode « plusieurs versions d'un coup » (produits.multi_versions) : le client choisit des quantités
   par version (Type × Modèle). Tout le calcul est ici, sans accès à la base.
*/

import { cleConfig, prixConfig } from '@/lib/configurations'
import { MAX_PIECES } from '@/lib/cart'

export const CLES_VERSIONS = ['type_version', 'modele']
const CLES_CLASSIQUES = ['etat_produit', 'stockage', 'reseau', 'couleur', 'taille']

const texte = (x) => (x == null ? '' : String(x).trim())

/* Une variante Type / Modèle (par opposition aux tailles, couleurs, stockages…) */
export const estVersion = (v) => CLES_VERSIONS.some((k) => texte(v?.[k]))

/* Les choix de pastilles qui comptent selon l'interrupteur : Type et Modèle OU les options classiques */
export function choixSelonMode(choix = {}, multi = false) {
  const cles = multi ? CLES_VERSIONS : CLES_CLASSIQUES
  return Object.fromEntries(cles.map((k) => [k, choix[k] || []]))
}

/* La fiche n'affiche les compteurs que si l'interrupteur est coché ET que des versions Type / Modèle existent */
export const modePlusieursVersions = (produit, variantes = []) => !!produit?.multi_versions && variantes.some(estVersion)

const trier = (liste) => [...new Set(liste.map(texte).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))

export const typesDe = (variantes = []) => trier(variantes.filter(estVersion).map((v) => v.type_version))

/* Les lignes du bloc « Modèles et quantités » : les versions d'un type (toutes s'il n'y a pas de type) */
export function versionsDuType(variantes = [], type = '') {
  const nom = (v) => texte(v.modele) || texte(v.type_version)
  return variantes
    .filter((v) => estVersion(v) && (!type || texte(v.type_version) === type))
    .sort((a, b) => nom(a).localeCompare(nom(b), 'fr', { numeric: true }) || cleConfig(a).localeCompare(cleConfig(b)))
}

export function bornerQuantite(q) {
  const n = Math.floor(Number(q))
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_PIECES) : 0
}

/* Pièces choisies dans un type (badge « x10 » de la vignette) */
export const piecesDuType = (variantes, quantites, type) =>
  versionsDuType(variantes, type).filter((v) => v.disponible !== false).reduce((s, v) => s + bornerQuantite(quantites[v.id]), 0)

/* La sélection complète : { pieces, total, lignes: [{ variante, quantite, prix }] } */
export function selection(variantes = [], produit, quantites = {}) {
  const lignes = versionsDuType(variantes)
    .filter((v) => v.disponible !== false && bornerQuantite(quantites[v.id]) > 0)
    .map((v) => ({ variante: v, quantite: bornerQuantite(quantites[v.id]), prix: prixConfig(v, produit) }))
  return {
    lignes,
    pieces: lignes.reduce((s, l) => s + l.quantite, 0),
    total: lignes.reduce((s, l) => s + l.quantite * l.prix, 0),
  }
}

export const texteBouton = (pieces) =>
  pieces === 0 ? 'Choisis au moins un modèle' : `Ajouter ${pieces} article${pieces > 1 ? 's' : ''} au panier`

export const texteAchat = (pieces) =>
  pieces === 0 ? 'Acheter' : pieces === 1 ? 'Acheter cet article' : `Acheter ces ${pieces} articles`

/* « Ajouté : 10 × A26, 5 × A56 » ; le type est précisé quand la sélection en mélange plusieurs */
export function texteAjoute(lignes = []) {
  const plusieursTypes = new Set(lignes.map((l) => texte(l.variante.type_version))).size > 1
  const nom = (v) => (plusieursTypes ? [v.type_version, v.modele] : [v.modele || v.type_version]).map(texte).filter(Boolean).join(' ')
  return `Ajouté : ${lignes.map((l) => `${l.quantite} × ${nom(l.variante)}`).join(', ')}`
}
