/* ─────────── lib/ia/lireCatalogue.js ───────────
   TOUTE la partie IA est ici (côté serveur uniquement).
   Le jour où on change de fournisseur d'IA, on ne modifie que ce fichier.

   lireCatalogue({ image, mimeType }) → { produits: [...], ignores: [...] }
*/

import { z } from 'zod'

const URL_API = 'https://generativelanguage.googleapis.com/v1beta'

export const CONSIGNE = `Tu lis UNE page de catalogue fournisseur (vêtements, chaussures, accessoires, tech…).
Pour CHAQUE produit visible sur la page, renvoie uniquement ce JSON, sans aucun texte autour :
{"produits":[{
  "reference": "référence du produit telle qu'écrite (ex. Y112)",
  "nom_propose": "nom court en français pour une boutique en ligne (ex. Robe longue imprimé tropical)",
  "description_proposee": "1 à 2 phrases en français simple, sans inventer de matière ni de taille",
  "prix_achat": "prix d'achat unitaire écrit sur la page (nombre), ou null s'il n'y en a pas",
  "devise": "USD ou EUR ou CNY",
  "tailles": ["tailles écrites sur la page, sinon liste vide"],
  "couleurs": [{
    "code": "code couleur en lettres et chiffres uniquement (ex. Y112-45), sinon vide",
    "nom_fr": "la couleur en français courant (ex. Vert prairie, Bordeaux, Moutarde)",
    "a_verifier": false,
    "remarque": "autre info écrite sur l'étiquette de cette couleur, traduite (ex. Grande taille), sinon vide",
    "photo": [ymin, xmin, ymax, xmax]
  }],
  "remarques": "infos utiles écrites sur la page et traduites (ex. Existe en grande taille), sinon vide",
  "photo_principale": [ymin, xmin, ymax, xmax],
  "est_mannequin_ia": true
}]}
Règles :
- Les cadres photo sont au format box_2d : [ymin, xmin, ymax, xmax], des entiers de 0 à 1000 (0 = haut/gauche de la page, 1000 = bas/droite). ATTENTION à l'ordre : la verticale (y) d'abord. Cadre serré autour de la photo.
- "photo" d'une couleur = la petite photo du vêtement dans cette couleur. "photo_principale" = la grande photo (souvent un mannequin).
- "est_mannequin_ia" = vrai si la page dit que la photo de mannequin est générée par IA ou donnée à titre indicatif.
- COULEURS : si le nom écrit n'est pas un vrai nom de couleur (abréviation d'un seul caractère comme « 克 », code, nom de motif) ou s'il est ambigu, déduis la couleur EN REGARDANT LA PHOTO de cette couleur (ex. « Noir », « Bleu marine ») et mets "a_verifier": true. Sinon "a_verifier": false.
- Lis TOUT le texte des étiquettes, même petit : « 肥婆 » ou « 大码 » = grande taille, « 显瘦 » = effet amincissant, etc. Mets-le, traduit, dans "remarque" de la couleur concernée (ex. "Grande taille") et résume-le dans "remarques" du produit.
- TOUT le texte que tu renvoies est en FRANÇAIS. AUCUN caractère chinois nulle part dans la réponse : traduis tout. "reference" et "code" ne gardent que les lettres latines, chiffres et tirets (ex. « Y1047-3 », jamais « Y1047 克 »).
- Ignore la phrase générale en bas de page sur les photos IA (elle sert seulement à remplir "est_mannequin_ia") et les mots de série ou de marketing sans intérêt pour le client (ex. « 女神 » = « déesse ») : ne les mets pas dans les remarques.
- Beaucoup de catalogues n'ont PAS de prix ni de référence : renvoie QUAND MÊME chaque produit visible (nom, description, photos, couleurs, tailles, caractéristiques). Si le prix n'est pas écrit, mets "prix_achat": null. N'invente jamais de prix. Si la référence n'est pas écrite, mets "reference": "".
- Pour les produits techniques (véhicules, machines, électronique), mets les caractéristiques écrites sur la page (ex. 8x4, moteur, puissance, charge) dans "description_proposee" et "remarques".
- Si une information n'est pas sur la page, mets une chaîne vide, null (pour le prix) ou une liste vide : n'invente rien.
- Si la page n'a aucun produit (couverture, sommaire), renvoie {"produits":[]}.`

/* ─── Validation : on ne fait jamais confiance à ce que renvoie l'IA ─── */
/* Les modèles ne donnent pas tous les cadres de la même façon : fractions (0-1), pourcentages (0-100),
   échelle 0-1000, ou tableau [ymin, xmin, ymax, xmax] (format « box_2d » de Gemini). On ramène tout en fractions. */
export function normaliserCadre(c) {
  if (c == null) return null
  // Format demandé : tableau box_2d [ymin, xmin, ymax, xmax] sur 0-1000 (c'est le format natif de Gemini)
  const tableau = Array.isArray(c) ? c : Array.isArray(c.box_2d) ? c.box_2d : null
  let v = tableau ? { y0: tableau[0], x0: tableau[1], y1: tableau[2], x1: tableau[3] }
    : { x0: c.x0 ?? c.xmin ?? c.left, y0: c.y0 ?? c.ymin ?? c.top, x1: c.x1 ?? c.xmax ?? c.right, y1: c.y1 ?? c.ymax ?? c.bottom }
  v = Object.fromEntries(Object.entries(v).map(([k, n]) => [k, Number(n)]))
  if (Object.values(v).some((n) => !Number.isFinite(n))) return c
  const max = Math.max(...Object.values(v))
  const echelle = tableau ? (max <= 1 ? 1 : 1000) : max <= 1 ? 1 : max <= 100 ? 100 : 1000
  return Object.fromEntries(Object.entries(v).map(([k, n]) => [k, n / echelle]))
}

const fraction = z.number().min(0).max(1)
const Cadre = z.preprocess(normaliserCadre, z.object({ x0: fraction, y0: fraction, x1: fraction, y1: fraction })
  .refine((c) => c.x1 > c.x0 && c.y1 > c.y0, 'cadre vide'))

/* Filet de sécurité : on retire tout caractère chinois, japonais ou coréen que l'IA aurait laissé passer */
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303F\uFF00-\uFFEF]+/gu
export const contientCjk = (t) => typeof t === 'string' && /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(t)
export const sansCjk = (t) => String(t ?? '').replace(CJK, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s,;:\-–·]+|[\s,;:\-–·]+$/g, '').trim()

const texte = (max) => z.preprocess(sansCjk, z.string().max(max)).catch('')

const Couleur = z.preprocess(
  // Si l'IA a laissé du chinois dans la couleur, on le retire et on marque la couleur « à vérifier »
  (c) => (c && typeof c === 'object' && (contientCjk(c.nom_fr) || contientCjk(c.code)) ? { ...c, a_verifier: true } : c),
  z.object({
  code: texte(40),
  nom_fr: texte(40),
  a_verifier: z.boolean().catch(false),
  remarque: texte(80),
  photo: Cadre.nullable().catch(null),
}))

/* Prix d'achat facultatif : absent, vide, 0, négatif ou illisible → null (l'admin le mettra plus tard) */
const prixFacultatif = z.preprocess((v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null }, z.number().positive().nullable())

export const Produit = z.object({
  reference: texte(60),
  nom_propose: texte(80),
  description_proposee: texte(800),
  prix_achat: prixFacultatif,
  devise: z.string().trim().toUpperCase().catch('USD'),
  tailles: z.array(z.string().trim().min(1).max(10)).max(20).catch([]),
  couleurs: z.array(Couleur).max(30).catch([]),
  photo_principale: Cadre.nullable().catch(null),
  remarques: texte(200),
  est_mannequin_ia: z.boolean().catch(false),
})

/* Un produit vaut d'être repris s'il a au moins un nom, une photo, une référence ou une couleur en photo */
const exploitable = (p) => !!(p.nom_propose || p.photo_principale || p.reference || p.couleurs.some((c) => c.photo))

/* Garde les produits valides ; les autres partent dans « ignores » avec le motif */
export function validerReponse(brut) {
  const liste = Array.isArray(brut?.produits) ? brut.produits : []
  const produits = []
  const ignores = []
  for (const p of liste) {
    const r = Produit.safeParse(p)
    if (r.success && exploitable(r.data)) produits.push(r.data)
    else if (r.success) ignores.push({ reference: '?', motif: 'rien d\u2019exploitable (ni nom, ni photo, ni référence)' })
    else ignores.push({ reference: p?.reference || '?', motif: r.error.issues.map((i) => i.message).join(', ') })
  }
  return { produits, ignores }
}

/* Gemini entoure parfois le JSON de ```json … ``` : on le retire */
export function extraireJson(texteBrut) {
  const t = String(texteBrut || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  return JSON.parse(t)
}

export class ErreurIA extends Error {
  constructor(code, message, statut = 502) { super(message); this.code = code; this.statut = statut }
}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms))

/* Un seul appel à Gemini avec un modèle donné. Renvoie la réponse, ou lance une ErreurIA. */
// Temps maximum d'attente d'une réponse de Google (sinon Node coupe tout seul au bout de 5 min avec « fetch failed »)
const DELAI_MAX_MS = Math.max(20, Number(process.env.GEMINI_DELAI_MAX_S) || 90) * 1000

async function appeler(modele, cle, corps) {
  let res
  try {
    res = await fetch(`${URL_API}/models/${encodeURIComponent(modele)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cle },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MAX_MS),
    })
  } catch (e) {
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
      throw new ErreurIA('GOOGLE_LENT', `Le modèle « ${modele} » n'a pas répondu en ${DELAI_MAX_MS / 1000} s.`, 504)
    }
    // « fetch failed » : coupure internet, pare-feu/antivirus, DNS… La vraie cause est dans e.cause
    const cause = e?.cause?.code || e?.cause?.message || e?.message || 'inconnue'
    console.error(`Connexion à Google impossible (${modele}) :`, cause)
    throw new ErreurIA('RESEAU', `Connexion à Google impossible (${cause}).`, 502)
  }
  const donnees = await res.json().catch(() => ({}))
  if (res.status === 429) throw new ErreurIA('LIMITE_GRATUITE', 'Limite gratuite atteinte : attends une minute puis reprends.', 429)
  if (res.status === 503 || res.status === 500) throw new ErreurIA('GOOGLE_SATURE', `Le modèle « ${modele} » est surchargé chez Google pour le moment.`, 503)
  if (res.status === 404) throw new ErreurIA('MODELE_INTROUVABLE', `Le modèle « ${modele} » n'existe pas pour ta clé. Clique sur « Voir mes modèles » et change GEMINI_MODEL dans .env.local.`, 400)
  if (res.status === 400 || res.status === 403) throw new ErreurIA('CLE_REFUSEE', `Google refuse la demande : ${donnees?.error?.message || 'clé invalide ?'}`, res.status)
  if (!res.ok) throw new ErreurIA('ERREUR_GOOGLE', `Erreur Google (${res.status}) : ${donnees?.error?.message || 'inconnue'}`)
  return donnees
}

/* Erreurs passagères : on réessaie, puis on passe au modèle de secours */
const passagere = (e) => e instanceof ErreurIA && ['GOOGLE_SATURE', 'LIMITE_GRATUITE', 'GOOGLE_LENT', 'RESEAU'].includes(e.code)

export async function lireCatalogue({ image, mimeType }) {
  const cle = process.env.GEMINI_API_KEY
  if (!cle) throw new ErreurIA('CLE_MANQUANTE', 'La clé GEMINI_API_KEY est vide : ouvre le fichier .env.local et colle ta clé, puis relance « npm run dev ».', 500)

  // Modèle principal, puis modèle(s) de secours si Google est saturé (séparés par des virgules)
  const modeles = [
    process.env.GEMINI_MODEL || 'gemini-flash-latest',
    ...String(process.env.GEMINI_MODEL_SECOURS || 'gemini-flash-lite-latest').split(','),
  ].map((m) => m.trim()).filter((m, i, l) => m && l.indexOf(m) === i)

  const corps = {
    contents: [{ parts: [{ text: CONSIGNE }, { inline_data: { mime_type: mimeType, data: image } }] }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
  }

  let derniere
  for (const modele of modeles) {
    // 3 essais par modèle, avec une attente de plus en plus longue (5 s, 15 s)
    for (let essai = 1; essai <= 3; essai++) {
      try {
        const donnees = await appeler(modele, cle, corps)
        const texteReponse = donnees?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || ''
        let brut
        try { brut = extraireJson(texteReponse) } catch {
          throw new ErreurIA('REPONSE_ILLISIBLE', 'Gemini n\u2019a pas renvoyé un JSON lisible pour cette page.')
        }
        return { ...validerReponse(brut), modele, brut }
      } catch (e) {
        derniere = e
        if (!passagere(e)) {
          // Modèle de secours introuvable : on passe au suivant ; toute autre erreur s'arrête là
          if (e.code === 'MODELE_INTROUVABLE' && modele !== modeles[0]) break
          throw e
        }
        if (essai < 3) await attendre(essai === 1 ? 5000 : 15000)
      }
    }
  }
  throw new ErreurIA(derniere?.code || 'GOOGLE_SATURE',
    `${derniere?.message || 'Google ne répond pas.'} Modèles essayés : ${modeles.join(', ')}. Réessaie dans quelques minutes.`, derniere?.statut || 503)
}

/* Liste des modèles disponibles pour la clé (pour choisir GEMINI_MODEL) */
export async function listerModeles() {
  const cle = process.env.GEMINI_API_KEY
  if (!cle) throw new ErreurIA('CLE_MANQUANTE', 'La clé GEMINI_API_KEY est vide dans .env.local.', 500)
  const res = await fetch(`${URL_API}/models?pageSize=200`, { headers: { 'x-goog-api-key': cle } })
  const donnees = await res.json().catch(() => ({}))
  if (!res.ok) throw new ErreurIA('CLE_REFUSEE', `Google refuse la demande : ${donnees?.error?.message || res.status}`, res.status)
  return (donnees.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''))
}

/* ─── 2e regard sur une couleur douteuse : la photo découpée de cette couleur, seule ───
   (Au 4e test, le modèle de secours avait nommé « Vert prairie » une robe noire.) */
export const CONSIGNE_COULEUR = 'Quelle est la couleur principale de ce vêtement ? Réponds en 1 à 3 mots en français.'

/* « La couleur principale est le noir. » → « Noir » ; '' si la réponse est inutilisable */
export function nomDeCouleur(reponse) {
  const t = sansCjk(String(reponse || '').split('\n')[0])
    .replace(/[*"«».!]/g, ' ')
    .replace(/^.*\bcouleur\b.*?\b(est|:)\s+/i, '')
    .replace(/^\s*(le |la |un |une |l['’])/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!t || t.length > 40 || t.split(' ').length > 3) return ''
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()
}

export async function nommerCouleur({ image, mimeType }) {
  const cle = process.env.GEMINI_API_KEY
  if (!cle) throw new ErreurIA('CLE_MANQUANTE', 'La clé GEMINI_API_KEY est vide.', 500)
  const modeles = [process.env.GEMINI_MODEL || 'gemini-flash-latest', ...String(process.env.GEMINI_MODEL_SECOURS || 'gemini-flash-lite-latest').split(',')]
    .map((m) => m.trim()).filter((m, i, l) => m && l.indexOf(m) === i)
  const corps = {
    contents: [{ parts: [{ text: CONSIGNE_COULEUR }, { inline_data: { mime_type: mimeType, data: image } }] }],
    generationConfig: { temperature: 0 },
  }
  let derniere
  // Un seul essai par modèle : le navigateur patiente et recommence lui-même
  for (const modele of modeles) {
    try {
      const donnees = await appeler(modele, cle, corps)
      return nomDeCouleur(donnees?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join(''))
    } catch (e) {
      derniere = e
      if (!passagere(e) && e.code !== 'MODELE_INTROUVABLE') throw e
    }
  }
  throw derniere
}
