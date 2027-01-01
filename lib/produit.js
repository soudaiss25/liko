/* ─────────── lib/produit.js ───────────
   Petites fonctions et listes partagées sur les produits.
   Un seul endroit à modifier pour tout le site (catalogue, fiche, admin…).
*/

/* Listes utilisées par l'admin (formulaire + filtres) */
export const CATEGORIES = ['Vêtements', 'Chaussures', 'Beauté', 'Accessoires', 'Maison et cuisine', 'Tech', 'Véhicules', 'Adulte']
export const CATEGORIE_ADULTE = 'Adulte'

/* Ancien nom de la catégorie « Maison et cuisine » : les produits déjà en base l'ont encore, le code les traite pareil */
export const categorieCanonique = (categorie) => (categorie === 'Maison' ? 'Maison et cuisine' : categorie)
/* Toutes les valeurs qui désignent ce rayon en base (pour un filtre .in) */
export const valeursCategorie = (categorie) => (categorieCanonique(categorie) === 'Maison et cuisine' ? ['Maison et cuisine', 'Maison'] : [categorie])

/* Deuxième niveau de filtre : facultatif, géré ici (colonne produits.sous_categorie) */
export const SOUS_CATEGORIES = {
  'Tech': ['Téléphones', 'Tablettes', 'Ordinateurs', 'Consoles et jeux vidéo', 'Caméras et photo',
    'Audio et écouteurs', 'Montres connectées', 'TV et vidéo', 'Accessoires tech'],
  'Maison et cuisine': ['Meubles', 'Ustensiles de cuisine', 'Électroménager', 'Décoration', 'Linge de maison', 'Rangement'],
  'Véhicules': ['Voiture', 'Moto', 'Scooter', 'Pièces et accessoires'],
  'Adulte': ['Préservatifs', 'Lubrifiants', 'Hygiène intime'],
}
/* Ce sont des SUGGESTIONS de départ : l'admin peut créer d'autres types (colonne produits.sous_categorie, texte libre) */
export const sousCategoriesDe = (categorie) => SOUS_CATEGORIES[categorieCanonique(categorie)] || []

/* Catégories où le type est obligatoire (sinon le produit n'apparaît dans aucun filtre) */
export const CATEGORIES_TYPE_OBLIGATOIRE = ['Tech', 'Maison et cuisine', 'Véhicules', 'Adulte']
export const typeObligatoire = (categorie) => CATEGORIES_TYPE_OBLIGATOIRE.includes(categorieCanonique(categorie))

/* Marques proposées selon le type (suggestions : l'admin peut saisir une autre marque) */
export const MARQUES = {
  'Téléphones': ['Samsung', 'Apple', 'Tecno', 'Infinix', 'itel', 'Xiaomi', 'Redmi', 'Huawei', 'Honor', 'Oppo',
    'Realme', 'Vivo', 'Nokia', 'Motorola', 'Google Pixel', 'OnePlus'],
  'Tablettes': ['Apple', 'Samsung', 'Xiaomi', 'Huawei', 'Lenovo', 'Tecno', 'Amazon'],
  'Ordinateurs': ['HP', 'Dell', 'Lenovo', 'Apple', 'Asus', 'Acer', 'MSI', 'Microsoft', 'Huawei'],
  'Consoles et jeux vidéo': ['PlayStation', 'Xbox', 'Nintendo'],
  'Caméras et photo': ['Canon', 'Nikon', 'Sony', 'GoPro', 'DJI', 'Fujifilm'],
  'Audio et écouteurs': ['Apple', 'Samsung', 'JBL', 'Sony', 'Oraimo', 'Xiaomi', 'Bose'],
  'Montres connectées': ['Apple', 'Samsung', 'Xiaomi', 'Huawei', 'Oraimo'],
  'TV et vidéo': ['Samsung', 'LG', 'Sony', 'TCL', 'Hisense'],
  'Préservatifs': ['Durex', 'Manix', 'Trojan', 'Skyn'],
}
export const marquesDe = (sousCategorie) => MARQUES[sousCategorie] || []

/* Compare deux libellés sans tenir compte des majuscules, accents, espaces en trop ni du « s » final :
   « telephone » = « Téléphones » = « téléphones  » */
export function normaliserLibelle(texte) {
  const t = String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  return t.length > 3 ? t.replace(/s$/, '') : t
}
/* Libellé propre pour l'enregistrement : espaces nettoyés, première lettre en majuscule */
export function nettoyerLibelle(texte) {
  const t = String(texte || '').replace(/\s+/g, ' ').trim()
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''
}
/* Parmi les libellés existants, celui qui ressemble à ce que l'admin tape (ou null) */
export function libelleProche(saisie, existants) {
  const cle = normaliserLibelle(saisie)
  if (!cle) return null
  return (existants || []).find((e) => normaliserLibelle(e) === cle && e !== nettoyerLibelle(saisie)) || null
}

/* « Pour qui ? » : facultatif, seulement pour les catégories où ça a un sens */
export const PUBLICS = [
  { valeur: 'femme', label: 'Femme' },
  { valeur: 'homme', label: 'Homme' },
  { valeur: 'enfant', label: 'Enfant' },
  { valeur: 'mixte', label: 'Mixte' },
]
export const CATEGORIES_AVEC_PUBLIC = ['Vêtements', 'Chaussures', 'Accessoires', 'Beauté']
export const categorieAvecPublic = (categorie) => CATEGORIES_AVEC_PUBLIC.includes(categorie)
export const libellePublic = (valeur) => PUBLICS.find((p) => p.valeur === valeur)?.label || ''
/* Valeur lue dans l'adresse (?pour=femme) : seulement femme / homme / enfant, sinon « tout » */
export const publicDepuisAdresse = (valeur) => (['femme', 'homme', 'enfant'].includes(valeur) ? valeur : 'tout')
/* Le produit est-il pour ce public ? Un produit « mixte » sort dans Femme et dans Homme (pas dans Enfant) */
export function correspondAuPublic(produit, pour) {
  if (!pour || pour === 'tout') return true
  const cible = produit?.public_cible
  if (cible === pour) return true
  return cible === 'mixte' && (pour === 'femme' || pour === 'homme')
}

export const ORIGINES = ['Chine', 'Sénégal', 'Niger', 'Émirats', 'France', 'Autre']

/* Emoji de secours, affiché quand un produit n'a pas encore de photo */
export const EMOJI_CAT = {
  'Vêtements': '👕', 'Chaussures': '👟', 'Beauté': '💄',
  'Accessoires': '👜', 'Maison': '🏠', 'Maison et cuisine': '🏠', 'Tech': '📱', 'Véhicules': '🚗', 'Adulte': '🔒',
}
export const emojiPour = (categorie) => EMOJI_CAT[categorie] || '📦'

/* Origine avec son drapeau : "Chine" → "🇨🇳 Chine" */
export const FLAG_ORIGINE = {
  'Chine': '🇨🇳', 'Sénégal': '🇸🇳', 'Niger': '🇳🇪',
  'Émirats': '🇦🇪', 'France': '🇫🇷',
}
export const flagPour = (origine) =>
  FLAG_ORIGINE[origine] ? `${FLAG_ORIGINE[origine]} ${origine}` : origine

/* 18000 → "18 000" */
export const formatKMF = (n) => Number(n || 0).toLocaleString('fr-FR')

/* Adresse de la photo principale (la 1re de la liste), ou null */
export const photoPrincipale = (produit) =>
  produit?.images && produit.images.length > 0 ? produit.images[0] : null

/* En base, prix_gros = prix TOTAL du lot.
   Cette fonction donne le prix d'UNE pièce quand on achète le lot.
   Ex : lot de 10 à 18 000 KMF → 1 800 KMF la pièce */
export const prixPieceEnLot = (produit) =>
  produit?.prix_gros && produit?.qte_min_gros
    ? Math.round(produit.prix_gros / produit.qte_min_gros)
    : null

/* Phrase simple pour acheter plusieurs pièces d'un coup, avec les vrais prix du produit.
   Ex : "Tu peux aussi acheter 10 pièces d'un coup : 1 000 KMF la pièce au lieu de 2 000."
   Vide si le produit n'a pas de prix par quantité. */
export const phraseQuantiteGroupee = (produit) => {
  const pieceEnLot = prixPieceEnLot(produit)
  if (!pieceEnLot) return ''
  return `Tu peux aussi acheter ${produit.qte_min_gros} pièces d'un coup : ${formatKMF(pieceEnLot)} KMF la pièce au lieu de ${formatKMF(produit.prix_detail)}.`
}

/* Texte "neutre" pour les recherches : sans accents, en minuscules.
   "Boubou Brodé" et "boubou brode" deviennent identiques → la recherche
   trouve le produit même si on tape sans accent. */
export const normaliserTexte = (texte) =>
  (texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/* "Taille M · Noir" : la variante (taille / couleur) d'une ligne, ou '' s'il n'y en a pas.
   Accepte n'importe quel objet qui a taille et/ou couleur. */
export const libelleVariante = (v) =>
  [v?.type_version, v?.modele, v?.stockage, v?.reseau, v?.etat_produit, v?.taille ? `Taille ${v.taille}` : '', v?.couleur]
    .map((x) => (x == null ? '' : String(x).trim())).filter(Boolean).join(' · ')

/* ═══════════ Tailles, pointures, couleurs (variantes) ═══════════ */

/* Pastilles proposées selon la catégorie.
   - liste non vide : l'admin coche ce qu'il a en stock
   - 'aucune' : pas de tailles pour cette catégorie (ex. véhicules)
   - sinon : seulement le champ libre « Autre taille » */
export const TAILLES_PAR_CATEGORIE = {
  'Vêtements': ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'],
  'Chaussures': Array.from({ length: 12 }, (_, i) => String(35 + i)),   // 35 à 46
  'Véhicules': null,
}

/* 'liste' (pastilles + champ libre), 'libre' (champ libre seul) ou 'aucune' (sous-section masquée) */
export const modeTailles = (categorie) => {
  if (!(categorie in TAILLES_PAR_CATEGORIE)) return 'libre'
  return TAILLES_PAR_CATEGORIE[categorie] ? 'liste' : 'aucune'
}
export const taillesProposees = (categorie) => TAILLES_PAR_CATEGORIE[categorie] || []
export const titreTailles = (categorie) => (categorie === 'Chaussures' ? 'Pointures disponibles' : 'Tailles disponibles')

export const COULEURS_COURANTES = [
  { nom: 'Noir', code: '#1A1A1A' },
  { nom: 'Blanc', code: '#FFFFFF' },
  { nom: 'Gris', code: '#9AA0A6' },
  { nom: 'Bleu', code: '#2F6FD0' },
  { nom: 'Rouge', code: '#D23B3B' },
  { nom: 'Vert', code: '#3E9268' },
  { nom: 'Beige', code: '#D8C3A0' },
  { nom: 'Marron', code: '#7A4B2A' },
  { nom: 'Rose', code: '#F08CB0' },
  { nom: 'Jaune', code: '#F2C230' },
]

/* Code couleur d'un nom connu (sans tenir compte des majuscules), sinon null (couleur « autre ») */
export const codeCouleur = (nom) =>
  COULEURS_COURANTES.find((c) => c.nom.toLowerCase() === (nom || '').trim().toLowerCase())?.code || null

/* Clé de comparaison d'une variante : même règle que l'index unique de la base (minuscules, sans espaces autour) */
export const cleVariante = (v) =>
  `${(v?.taille || '').trim().toLowerCase()}|${(v?.couleur || '').trim().toLowerCase()}`

/* Toutes les combinaisons voulues : taille × couleur.
   Que des tailles ou que des couleurs → une ligne par valeur. Rien → aucune ligne. */
export const combinaisonsVariantes = (tailles = [], couleurs = []) => {
  const uniques = (liste) => {
    const vues = new Set()
    return liste.map((x) => (x || '').trim()).filter((x) => {
      const k = x.toLowerCase()
      if (!x || vues.has(k)) return false
      vues.add(k)
      return true
    })
  }
  const t = uniques(tailles)
  const c = uniques(couleurs)
  if (t.length && c.length) return t.flatMap((taille) => c.map((couleur) => ({ taille, couleur })))
  if (t.length) return t.map((taille) => ({ taille, couleur: null }))
  return c.map((couleur) => ({ taille: null, couleur }))
}

/* Ce qu'il faut faire pour passer des variantes existantes aux combinaisons voulues :
   - aAjouter   : combinaisons qui n'existent pas encore ;
   - aRetirer   : variantes qui ne sont plus voulues ;
   - aReactiver : variantes indisponibles dont une taille ou une couleur vient d'être re-choisie
                  (par rapport à `initiales`, les choix à l'ouverture du formulaire).
   Une combinaison mise en rupture à la main, dont les choix n'ont pas bougé, reste indisponible. */
export const planVariantes = (existantes = [], voulues = [], initiales = { tailles: [], couleurs: [] }) => {
  const cleExistantes = new Set(existantes.map(cleVariante))
  const cleVoulues = new Set(voulues.map(cleVariante))
  const norm = (liste) => new Set((liste || []).map((x) => (x || '').trim().toLowerCase()))
  const t0 = norm(initiales.tailles)
  const c0 = norm(initiales.couleurs)
  const nouveau = (v) =>
    (v.taille && !t0.has(v.taille.trim().toLowerCase())) || (v.couleur && !c0.has(v.couleur.trim().toLowerCase()))
  return {
    aAjouter: voulues.filter((v) => !cleExistantes.has(cleVariante(v))),
    aRetirer: existantes.filter((v) => !cleVoulues.has(cleVariante(v))),
    aReactiver: existantes.filter((v) => cleVoulues.has(cleVariante(v)) && v.disponible === false && nouveau(v)),
  }
}

/* Phrase de rassurance sous les choix : « 6 combinaisons … : S, M, L en Noir et Blanc. » */
export const resumeCombinaisons = (tailles = [], couleurs = []) => {
  const combos = combinaisonsVariantes(tailles, couleurs)
  if (combos.length === 0) return 'Aucune taille ni couleur : le client commandera le produit tel quel.'
  const t = [...new Set(combos.map((v) => v.taille).filter(Boolean))]
  const c = [...new Set(combos.map((v) => v.couleur).filter(Boolean))]
  const liste = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}` : xs[0])
  const detail = t.length && c.length ? `${t.join(', ')} en ${liste(c)}` : t.length ? t.join(', ') : liste(c)
  const n = combos.length
  return n === 1
    ? `1 combinaison sera proposée aux clients : ${detail}.`
    : `${n} combinaisons seront proposées aux clients : ${detail}.`
}

/* Anciennes données (avant les pastilles) : des tailles et des couleurs en lignes séparées,
   aucune ligne n'ayant les deux à la fois. Les deux choix ne doivent alors pas se filtrer entre eux. */
export const variantesAnciennes = (variantes = []) =>
  variantes.some((v) => v.taille && !v.couleur)
  && variantes.some((v) => v.couleur && !v.taille)
  && !variantes.some((v) => v.taille && v.couleur)

/* Remet des valeurs choisies dans l'ordre de la liste proposée (XS, S, M… / Noir, Blanc…) ;
   les valeurs ajoutées à la main viennent ensuite, dans leur ordre d'origine. */
export const ordonnerValeurs = (valeurs = [], proposees = []) => {
  const rang = (x) => {
    const i = proposees.findIndex((p) => p.toLowerCase() === (x || '').trim().toLowerCase())
    return i === -1 ? proposees.length : i
  }
  return valeurs.map((v, i) => ({ v, i })).sort((a, b) => rang(a.v) - rang(b.v) || a.i - b.i).map((x) => x.v)
}

/* ─────────── Fiches de qualité ─────────── */

/* Retire en début de description les restes d'un copier-coller : la ligne « Titre : … » en entier,
   et le mot « Description : » (le texte qui suit est gardé). */
export function nettoyerDescription(texte) {
  let t = String(texte || '').replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ')
  let precedent
  do {
    precedent = t
    t = t.replace(/^\s*titre\s*:[^\n]*\n?/i, '').replace(/^\s*description\s*:\s*/i, '')
  } while (t !== precedent)
  return t.trim()
}

/* Téléphones et tablettes : l'état et la carte SIM sont obligatoires (et enregistrés dans la description) */
export const ETATS = ['Neuf', 'Reconditionné', 'Occasion']
export const SIM_OPTIONS = ['Accepte une carte SIM', 'Wi-Fi uniquement (pas de SIM)']
export const estTelephone = (categorie, type) =>
  categorieCanonique(categorie) === 'Tech' && ['telephone', 'tablette'].includes(normaliserLibelle(type))

const LIGNE_ETAT = /^\s*[ÉEé]tat\s*:\s*(.+?)\s*$/i
const LIGNE_SIM = /^\s*carte\s+sim\s*:\s*(.+?)\s*$/i

/* Sépare la description en { etat, sim, reste } : les deux lignes normalisées en tête, puis le texte libre */
export function extraireFicheTelephone(description) {
  const lignes = String(description || '').replace(/\r\n/g, '\n').split('\n')
  let etat = ''
  let sim = ''
  let i = 0
  while (i < lignes.length) {
    const brute = lignes[i]
    const e = brute.match(LIGNE_ETAT)
    const s = brute.match(LIGNE_SIM)
    if (e && !etat) etat = e[1]
    else if (s && !sim) sim = s[1]
    else if (brute.trim() === '' && (etat || sim) && i === 0) { /* ligne vide en tête */ }
    else break
    i++
  }
  return { etat, sim, reste: lignes.slice(i).join('\n').trim() }
}

/* L'inverse : compose la description à enregistrer */
export function composerDescription({ etat, sim, reste }) {
  const tete = [etat && `État : ${etat}`, sim && `Carte SIM : ${sim}`].filter(Boolean).join('\n')
  const corps = String(reste || '').trim()
  return [tete, corps].filter(Boolean).join('\n\n')
}

export const simSansCarte = (sim) => /wi-?fi/i.test(sim || '')

/* ── Publication : un produit à 0 KMF ne se met jamais en ligne (la base le refuse aussi, migration 24) ── */
export const MESSAGE_PRIX_REQUIS = 'Ajoute un prix avant de mettre ce produit en ligne.'
export const peutPublier = (produit) => Number(produit?.prix_detail) > 0
/* L'erreur de la base traduite, ou null si c'en est une autre */
export const messageErreurPrix = (erreur) => (String(erreur?.message || '').includes('produits_prix_pour_publier') ? MESSAGE_PRIX_REQUIS : null)

/* Le prix affiché inclut-il la livraison ? Oui sauf si l'admin a décoché (champ absent = oui, anciens paniers compris) */
export const livraisonIncluse = (p) => p?.livraison_incluse !== false
