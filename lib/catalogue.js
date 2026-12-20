/* ─────────── lib/catalogue.js ───────────
   La logique du catalogue (accueil) : lire les filtres dans l'adresse, les appliquer à la requête,
   calculer les types / marques proposés à partir des produits réellement en ligne, rechercher.
   Tout est ici pour être testé sans écran.

   Adresse partageable : /?cat=Tech&type=Téléphones&marque=Samsung&pour=homme&min=0&max=100000&tri=prix-asc&q=iphone
*/

import {
  CATEGORIES, CATEGORIE_ADULTE, SOUS_CATEGORIES, categorieCanonique, valeursCategorie, normaliserTexte,
  normaliserLibelle, marquesDe,
} from '@/lib/produit'
import { RAYON_ADULTE_ACTIF } from '@/lib/config'

export const TAILLE_PAGE = 24
export const TRIS = [
  { valeur: 'pertinence', label: 'Pertinence' },
  { valeur: 'prix-asc', label: 'Prix croissant' },
  { valeur: 'prix-desc', label: 'Prix décroissant' },
  { valeur: 'nouveautes', label: 'Nouveautés' },
  { valeur: 'promotions', label: 'Promotions' },
]
const PUBLICS_VALIDES = ['femme', 'homme', 'enfant']

/* Catégories visibles par les clients (le rayon Adulte disparaît si l'interrupteur est coupé) */
export const categoriesVisibles = (adulteActif = RAYON_ADULTE_ACTIF) =>
  CATEGORIES.filter((c) => adulteActif || c !== CATEGORIE_ADULTE)

/* Un produit est-il visible par un client ? (rayon Adulte coupé = invisible partout) */
export const produitVisible = (produit, adulteActif = RAYON_ADULTE_ACTIF) =>
  adulteActif || produit?.categorie !== CATEGORIE_ADULTE

/* Un nombre d'euros lu dans l'adresse : entier positif ou null */
const nombreOuNull = (v) => {
  const n = Number(v)
  return v !== null && v !== undefined && v !== '' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null
}

/* Lit les filtres dans des paramètres d'adresse (URLSearchParams). Tout ce qui est inconnu est ignoré. */
export function lireFiltres(params, adulteActif = RAYON_ADULTE_ACTIF) {
  const get = (k) => params.get(k) || ''
  const catBrute = categorieCanonique(get('cat'))
  const cat = categoriesVisibles(adulteActif).includes(catBrute) ? catBrute : 'Tout'
  const pour = get('pour')
  const tri = get('tri')
  return {
    cat,
    type: cat === 'Tout' ? '' : get('type').slice(0, 60),
    marques: get('marque').split(',').map((m) => m.trim().slice(0, 40)).filter(Boolean).slice(0, 10),
    pour: PUBLICS_VALIDES.includes(pour) ? pour : 'tout',
    min: nombreOuNull(params.get('min')),
    max: nombreOuNull(params.get('max')),
    tri: TRIS.some((t) => t.valeur === tri) ? tri : 'pertinence',
    promo: params.get('promo') === '1',
    q: get('q').slice(0, 80),
  }
}

/* L'inverse : les filtres → chaîne d'adresse (vide si rien n'est filtré) */
export function versAdresse(f) {
  const p = new URLSearchParams()
  if (f.cat && f.cat !== 'Tout') p.set('cat', f.cat)
  if (f.type) p.set('type', f.type)
  if (f.marques?.length) p.set('marque', f.marques.join(','))
  if (f.pour && f.pour !== 'tout') p.set('pour', f.pour)
  if (f.min !== null && f.min !== undefined) p.set('min', String(f.min))
  if (f.max !== null && f.max !== undefined) p.set('max', String(f.max))
  if (f.tri && f.tri !== 'pertinence') p.set('tri', f.tri)
  if (f.promo) p.set('promo', '1')
  if (f.q) p.set('q', f.q)
  return p.toString()
}

export const FILTRES_VIDES = { cat: 'Tout', type: '', marques: [], pour: 'tout', min: null, max: null, tri: 'pertinence', promo: false, q: '' }

/* Nombre de filtres actifs (hors tri et recherche) : pour le bouton « Filtrer (2) » */
export const nombreFiltres = (f) =>
  (f.type ? 1 : 0) + f.marques.length + (f.pour !== 'tout' ? 1 : 0) + (f.min !== null ? 1 : 0) + (f.max !== null ? 1 : 0) + (f.promo ? 1 : 0)

/* Valeurs de la colonne public_cible qui conviennent à un public (un produit « mixte » va à Femme et à Homme) */
export const valeursPublic = (pour) => (pour === 'enfant' ? ['enfant'] : pour === 'tout' ? null : [pour, 'mixte'])

/* Applique les filtres à une requête Supabase (.from('produits').select(...)).
   - Adulte : jamais dans « Tout » ; dans une recherche seulement si l'âge est confirmé. */
export function appliquerFiltres(requete, f, { ageConfirme = false, adulteActif = RAYON_ADULTE_ACTIF, recherche = false, idsPromo = [] } = {}) {
  let r = requete.eq('actif', true)
  if (f.cat !== 'Tout') r = r.in('categorie', valeursCategorie(f.cat))
  else if (!adulteActif || !(recherche && ageConfirme)) r = r.neq('categorie', CATEGORIE_ADULTE)
  if (f.type) r = r.eq('sous_categorie', f.type)
  if (f.marques.length) r = r.in('marque', f.marques)
  const publics = valeursPublic(f.pour)
  if (publics) r = r.in('public_cible', publics)
  if (f.min !== null) r = r.gte('prix_detail', f.min)
  if (f.max !== null) r = r.lte('prix_detail', f.max)
  // En promotion : un prix barré sur le produit, ou sur l'une de ses configurations (idsPromo = leurs produits)
  if (f.promo) r = idsPromo.length ? r.or(`prix_barre.not.is.null,id.in.(${idsPromo.join(',')})`) : r.not('prix_barre', 'is', null)
  return r
}

/* Tri côté base */
export function appliquerTri(requete, tri) {
  if (tri === 'prix-asc') return requete.order('prix_detail', { ascending: true }).order('created_at', { ascending: false })
  if (tri === 'prix-desc') return requete.order('prix_detail', { ascending: false }).order('created_at', { ascending: false })
  if (tri === 'promotions') return requete.order('prix_barre', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false })
  return requete.order('created_at', { ascending: false }) // pertinence = nouveautés en premier tant qu'il n'y a pas de score
}

/* Types et marques proposés, calculés à partir des produits réellement en ligne de ce rayon.
   `lignes` = [{ sous_categorie, marque, ... }]. Un type / une marque sans produit n'apparaît pas.
   Ordre : d'abord les suggestions de la liste (dans leur ordre), puis les nouveaux (plus de produits d'abord). */
export function calculerFacettes(lignes, { categorie = '', type = '' } = {}) {
  const compter = (valeurs) => {
    const m = new Map()
    for (const v of valeurs) if (v) m.set(v, (m.get(v) || 0) + 1)
    return m
  }
  const ordonner = (compte, suggestions) => {
    const connus = suggestions.filter((s) => compte.has(s)).map((s) => ({ valeur: s, nombre: compte.get(s) }))
    const nouveaux = [...compte.entries()].filter(([v]) => !suggestions.includes(v))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))
      .map(([valeur, nombre]) => ({ valeur, nombre }))
    return [...connus, ...nouveaux]
  }
  const types = ordonner(compter(lignes.map((l) => l.sous_categorie)), SOUS_CATEGORIES[categorieCanonique(categorie)] || [])
  const dansType = type ? lignes.filter((l) => l.sous_categorie === type) : lignes
  const marques = ordonner(compter(dansType.map((l) => l.marque)), type ? marquesDe(type) : [])
  return { types, marques }
}

/* Mots que les clients tapent et qui désignent une marque ou un type (« iphone » → Apple, Téléphones) */
const SYNONYMES = {
  iphone: 'apple téléphones', ipad: 'apple tablettes', macbook: 'apple ordinateurs', airpods: 'apple audio écouteurs',
  galaxy: 'samsung', ps5: 'playstation consoles', ps4: 'playstation consoles', playstation: 'consoles',
  xbox: 'consoles', switch: 'nintendo consoles', portable: 'ordinateurs', telephone: 'téléphones', smartphone: 'téléphones',
  ecouteurs: 'audio écouteurs', casque: 'audio écouteurs',
}

/* Le produit correspond-il à la recherche ? (sans accents ni majuscules ; cherche aussi marque et type)
   Un produit Adulte ne sort que si l'âge est confirmé ET que la recherche est un mot précis (3 lettres ou plus). */
export function correspondALaRecherche(produit, q, { ageConfirme = false, adulteActif = RAYON_ADULTE_ACTIF } = {}) {
  if (!produitVisible(produit, adulteActif)) return false
  const mot = normaliserTexte(q)
  if (produit.categorie === CATEGORIE_ADULTE && !(ageConfirme && mot.length >= 3)) return false
  if (!mot) return true
  const botte = normaliserTexte(`${produit.nom} ${produit.description || ''} ${produit.marque || ''} ${produit.sous_categorie || ''}`)
  if (botte.includes(mot)) return true
  const synonymes = SYNONYMES[mot]
  return !!synonymes && synonymes.split(' ').every((s) => botte.includes(normaliserTexte(s)) || normaliserLibelle(botte).includes(normaliserLibelle(s)))
}

/* Descriptions courtes pour la page partagée d'un rayon (titre, description SEO) */
export function titreDuRayon(f) {
  const base = [f.type || (f.cat !== 'Tout' ? f.cat : ''), f.marques.length === 1 ? f.marques[0] : ''].filter(Boolean).join(' · ')
  const pour = f.pour !== 'tout' ? { femme: 'Femme', homme: 'Homme', enfant: 'Enfant' }[f.pour] : ''
  return [base, pour].filter(Boolean).join(' · ') || 'Tous les produits'
}

/* Nom neutre d'un produit du rayon Adulte dans le panier, la commande, le suivi et les messages :
   « Article Liko #12 » (jamais le vrai nom). `rang` distingue plusieurs articles dans la même commande. */
export function nomNeutre(numero, rang = 0, marque = 'Liko') {
  return `Article ${marque} #${numero}${rang > 0 ? `-${rang + 1}` : ''}`
}

/* Le produit tel qu'on l'affiche au client dans le panier, la commande et le suivi :
   pour le rayon Adulte, nom neutre et pas de photo (une icône de cadenas à la place).
   `numero` = numéro de la commande (ou position dans le panier), `rang` = position parmi les articles du rayon. */
export function affichable(produit, numero, rang = 0) {
  if (!produit || produit.categorie !== CATEGORIE_ADULTE) return produit
  return { ...produit, nom: nomNeutre(numero, rang), images: [], description: null }
}
