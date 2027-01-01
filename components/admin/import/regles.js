/* ─────────── components/admin/import/regles.js ───────────
   Les règles de l'import de catalogue, sans navigateur ni base : prix, couleurs, doublons,
   brouillons à créer. (Tout ce qui parle à l'IA est dans lib/ia/lireCatalogue.js.)
*/

import { COULEURS_COURANTES, modeTailles, nettoyerLibelle, categorieAvecPublic } from '@/lib/produit'
import { combinaisonsConfigs } from '@/lib/configurations'

const sansAccents = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/* Référence et code couleur du fournisseur : lettres latines, chiffres et tirets seulement */
export const codeFournisseur = (t) =>
  String(t || '').replace(/[^A-Za-z0-9\- ]+/g, '').trim().replace(/\s+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 60)

/* ═══════════ Prix ═══════════ */

/* Prix d'achat du catalogue converti en KMF ; null si la devise n'a pas de taux (ex. CNY) */
export function prixAchatKMF(prix, devise, taux = {}) {
  const n = Number(prix)
  const parUnite = devise === 'KMF' ? 1 : taux[devise]
  return n > 0 && parUnite > 0 ? Math.round(n * parUnite) : null
}

/* Prix de vente = prix d'achat × multiplicateur, arrondi AU-DESSUS au pas choisi */
export function prixDeVente(achatKMF, multiplicateur, arrondi) {
  const brut = Number(achatKMF) * Number(multiplicateur)
  if (!(brut > 0)) return null
  const pas = Number(arrondi) > 0 ? Number(arrondi) : 1
  // Le 1e-9 évite de monter d'un pas à cause d'une imprécision de calcul (3000,0000001)
  return Math.ceil(brut / pas - 1e-9) * pas
}

/* ═══════════ Couleurs ═══════════ */

/* Précisions qu'on peut retirer sans changer la couleur : « Rouge vif » → « Rouge » */
const PRECISIONS = ['vif', 'vive', 'clair', 'fonce', 'pur', 'uni', 'classique', 'intense', 'profond']

export function rapprocherCouleur(nom) {
  const mots = sansAccents(nom).split(' ').filter(Boolean)
  if (mots.length === 0) return ''
  while (mots.length > 1 && PRECISIONS.includes(mots.at(-1))) mots.pop()
  const connue = mots.length === 1 && COULEURS_COURANTES.find((c) => sansAccents(c.nom) === mots[0])
  return connue ? connue.nom : nettoyerLibelle(nom).slice(0, 40)
}

/* « Vert » et « Vert prairie », ou « Rose » et « rose » : trop proches pour être sûrs */
export function nomsProches(a, b) {
  const x = sansAccents(a)
  const y = sansAccents(b)
  if (!x || !y) return false
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `)
}

/* Les positions des couleurs à revérifier sur leur photo : marquées « à vérifier » par l'IA,
   ou portant (presque) le même nom qu'une autre couleur du même produit. */
export function couleursDouteuses(couleurs = []) {
  return couleurs
    .map((c, i) => (c.a_verifier || couleurs.some((d, j) => j !== i && nomsProches(c.nom_fr, d.nom_fr)) ? i : -1))
    .filter((i) => i >= 0)
}

/* Noms finaux des couleurs d'un produit : rapprochés des couleurs courantes, et tous différents
   (les variantes et les codes fournisseur sont rangés par nom). */
export function finaliserCouleurs(couleurs = []) {
  const pris = new Set()
  return couleurs.map((c, i) => {
    const origine = nettoyerLibelle(c.nom_fr).slice(0, 40) || `Couleur ${i + 1}`
    let nom = rapprocherCouleur(origine)
    let aVerifier = !!c.a_verifier || !c.nom_fr
    // Le rapprochement ne doit pas confondre deux couleurs : on garde alors le nom d'origine
    if (pris.has(sansAccents(nom))) nom = origine
    for (let n = 2; pris.has(sansAccents(nom)); n++) { nom = `${origine.slice(0, 36)} ${n}`; aVerifier = true }
    pris.add(sansAccents(nom))
    return { ...c, nom_fr: nom, a_verifier: aVerifier }
  })
}

/* ═══════════ Doublons ═══════════ */

const cleReference = (r) => String(r || '').trim().toLowerCase()

/* Le produit déjà en base qui porte cette référence fournisseur, sinon null */
export const produitDeReference = (produits = [], reference) => {
  const cle = cleReference(reference)
  return (cle && produits.find((p) => cleReference(p.reference_fournisseur) === cle)) || null
}

/* Pour chaque brouillon : le nom du produit qu'il répète (en base, ou plus haut dans le même catalogue) */
export function doublons(brouillons = [], produits = []) {
  const vus = new Map()
  const res = {}
  for (const b of brouillons) {
    const cle = cleReference(b.reference)
    if (!cle) continue
    const enBase = produitDeReference(produits, b.reference)
    if (enBase) res[b.id] = { nom: enBase.nom, enBase: true }
    else if (vus.has(cle)) res[b.id] = { nom: vus.get(cle), enBase: false }
    else vus.set(cle, b.nom)
  }
  return res
}

/* ═══════════ Brouillons ═══════════ */

/* Un produit lu par l'IA → la fiche à vérifier. Les couleurs ont déjà leur nom final.
   `photos` = { principale: Blob|null, couleurs: [Blob|null] } */
export function brouillonDepuisIA(p, { page, rang, photos, reglages, taux }) {
  const reference = codeFournisseur(p.reference)
  const achat = prixAchatKMF(p.prix_achat, p.devise, taux)
  const sansTailles = modeTailles(reglages.categorie) === 'aucune'
  const tailles = p.tailles?.length ? p.tailles : reglages.tailles || []
  return {
    id: `p${page}-${rang}`,
    page,
    rang,
    reference,
    nom: nettoyerLibelle(p.nom_propose) || (reference ? `Produit ${reference}` : `Produit page ${page} n°${rang + 1}`),
    description: p.description_proposee || '',
    prix: p.prix_achat,
    devise: p.devise,
    prixAchatKMF: achat,
    prixVente: prixDeVente(achat, reglages.multiplicateur, reglages.arrondi) ?? '',
    prixModifie: false,
    tailles: sansTailles ? [] : [...tailles],
    couleurs: p.couleurs.map((c, i) => ({
      code: codeFournisseur(c.code),
      nom: c.nom_fr,
      aVerifier: c.a_verifier,
      remarque: c.remarque || '',
      photo: photos.couleurs[i] || null,
    })),
    photo: photos.principale || null,
    remarques: p.remarques || '',
    mannequinIA: !!p.est_mannequin_ia,
    importer: null, // null = choix par défaut (coché, sauf doublon)
  }
}

/* Pourquoi l'admin doit regarder cette carte (liste vide = rien de spécial) */
export function raisonsAVerifier(b) {
  const raisons = []
  const sansPrixAchat = b.prix == null
  if (sansPrixAchat) {
    if (!(Number(b.prixVente) > 0)) raisons.push('Prix à renseigner')
  } else {
    if (!b.prixAchatKMF) raisons.push(`Prix d’achat en ${b.devise} : pas de taux, à calculer`)
    if (!(Number(b.prixVente) > 0)) raisons.push('Prix de vente manquant')
  }
  if (b.couleurs.some((c) => c.aVerifier)) raisons.push('Couleur à vérifier')
  if (!b.photo) raisons.push('Photo principale absente')
  if (b.couleurs.some((c) => !c.photo)) raisons.push('Photo de couleur absente')
  return raisons
}

/* Un nom suffit : sans prix, le brouillon est créé quand même et reste masqué */
export const pretACreer = (b) => !!b.nom.trim()

/* La ligne `produits` d'un brouillon. Toujours masqué : rien n'est publié tout seul. */
export function produitAInserer(b, reglages, images) {
  const prix = Number(b.prixVente) > 0 ? Number(b.prixVente) : 0
  const codes = Object.fromEntries(b.couleurs.filter((c) => c.code && c.nom.trim()).map((c) => [c.nom.trim(), c.code]))
  const avance = reglages.modePaiement === 'avance' ? Math.min(Number(reglages.avance) || 0, prix) : 0
  return {
    nom: b.nom.trim(),
    description: b.description.trim() || null,
    categorie: reglages.categorie,
    sous_categorie: nettoyerLibelle(reglages.type) || null,
    public_cible: categorieAvecPublic(reglages.categorie) ? reglages.publicCible || null : null,
    origine: reglages.origine,
    prix_detail: prix,
    prix_achat: b.prixAchatKMF || null,
    reference_fournisseur: b.reference || null,
    couleurs_fournisseur: Object.keys(codes).length ? codes : null,
    mode_paiement: avance > 0 ? 'avance' : reglages.modePaiement === 'integral' ? 'integral' : 'livraison',
    avance_unitaire: avance > 0 ? avance : null,
    multi_versions: false,
    livraison_incluse: reglages.livraisonIncluse !== false,
    actif: false,
    images,
    videos: [],
  }
}

/* Les variantes Couleur × Taille (même logique que le formulaire produit) */
export function variantesDe(b, produitId) {
  return combinaisonsConfigs({ couleur: b.couleurs.map((c) => c.nom), taille: b.tailles })
    .map((v) => ({ produit_id: produitId, couleur: v.couleur ?? null, taille: v.taille ?? null, disponible: true }))
}
