/* ─────────── lib/import/lecture.js ───────────
   La lecture d'un catalogue, page par page, dans le navigateur. Une page à la fois, avec une pause,
   et on recommence quand Google ou le site disent « trop de requêtes ».
   Tout ce qui touche au navigateur (rendu, découpe, réseau, mémoire) est passé en paramètre.
*/

import { couleursDouteuses, finaliserCouleurs, brouillonDepuisIA } from '@/components/admin/import/regles'
import { MESSAGE_LIMITE_GRATUITE, messageImport } from './messages'
import { pagesALire } from './plage'

export const PAUSE_ENTRE_PAGES = 4000
/* Attentes avant les 3 nouveaux essais quand l'IA est limitée ou saturée */
export const ATTENTES = [30000, 60000, 120000]
/* Le limiteur du site (60 demandes par 10 minutes) se libère tout seul : on patiente plus longtemps */
const ATTENTE_SITE = 60000
const ESSAIS_SITE = 15

const PASSAGERES = ['LIMITE_GRATUITE', 'GOOGLE_SATURE', 'GOOGLE_LENT', 'RESEAU', 'DELAI']
/* Inutile de continuer avec les pages suivantes */
const BLOQUANTES = ['CLE_MANQUANTE', 'CLE_REFUSEE', 'MODELE_INTROUVABLE', 'NON_ADMIN']

export class ArretImport extends Error {
  constructor(code) { super(messageImport(code)); this.code = code }
}

/* Une demande à la route, avec les nouveaux essais. `appeler` renvoie { ok, code, donnees }. */
export async function demander(appeler, { attendre, arret, onAttente }) {
  let essais = 0
  let essaisSite = 0
  for (;;) {
    if (arret()) throw new ArretImport('ARRET')
    const r = await appeler()
    if (r.ok) return r.donnees
    if (r.code === 'LIMITE_SITE' && essaisSite < ESSAIS_SITE) {
      essaisSite++
      onAttente?.()
      await attendre(ATTENTE_SITE)
    } else if (PASSAGERES.includes(r.code) && essais < ATTENTES.length) {
      onAttente?.()
      await attendre(ATTENTES[essais++])
    } else {
      throw new ArretImport(r.code || 'ERREUR')
    }
  }
}

/* Lit une page : produits, photos découpées, puis 2e regard sur les couleurs douteuses */
export async function lirePage({ page, image, appelerPage, appelerCouleur, decouper, reglages, taux, ...outils }) {
  const reponse = await demander(() => appelerPage(image), outils)
  const brouillons = []
  for (const [rang, produit] of (reponse.produits || []).entries()) {
    const couper = async (cadre) => (cadre ? decouper(image, cadre).catch(() => null) : null)
    const photos = { principale: await couper(produit.photo_principale), couleurs: [] }
    for (const c of produit.couleurs) photos.couleurs.push(await couper(c.photo))

    const couleurs = produit.couleurs.map((c) => ({ ...c }))
    for (const i of couleursDouteuses(couleurs)) {
      if (!photos.couleurs[i]) { couleurs[i].a_verifier = true; continue }
      try {
        const { nom } = await demander(() => appelerCouleur(photos.couleurs[i]), outils)
        if (nom) couleurs[i].nom_fr = nom
      } catch (e) {
        // La vérification est un bonus : on garde le nom lu, sauf si tout est bloqué
        if (e.code === 'ARRET' || BLOQUANTES.includes(e.code)) throw e
      }
      couleurs[i].a_verifier = true
    }
    brouillons.push(brouillonDepuisIA({ ...produit, couleurs: finaliserCouleurs(couleurs) }, { page, rang, photos, reglages, taux }))
  }
  return { brouillons, ignores: (reponse.ignores || []).map((i) => ({ ...i, page })) }
}

/* Lit les pages de `depart` à `fin`, sans relire celles de `deja`. Chaque page est sauvegardée avant de passer à la suivante.
   Renvoie { fini, prochaine, message } — `prochaine` est la page où reprendre. */
export async function lireCatalogueEntier({ depart = 1, fin, deja = [], rendre, sauver, onProgres, attendre, arret, ...outils }) {
  const aLire = pagesALire(depart, fin, deja)
  for (const [i, page] of aLire.entries()) {
    try {
      if (arret()) throw new ArretImport('ARRET')
      onProgres?.({ page, attente: false })
      const image = await rendre(page)
      const resultat = await lirePage({ ...outils, page, image, attendre, arret, onAttente: () => onProgres?.({ page, attente: true }) })
      await sauver(page, resultat)
    } catch (e) {
      if (e.code === 'ARRET') return { fini: false, prochaine: page, message: '' }
      if (e.code === 'LIMITE_GRATUITE') return { fini: false, prochaine: page, message: MESSAGE_LIMITE_GRATUITE }
      if (BLOQUANTES.includes(e.code) || PASSAGERES.includes(e.code) || e.code === 'LIMITE_SITE') {
        return { fini: false, prochaine: page, message: e.message }
      }
      // Une page illisible ne doit pas arrêter les 150 suivantes
      await sauver(page, { echec: true, brouillons: [], ignores: [{ page, reference: '?', motif: 'page non lue' }] })
    }
    if (i < aLire.length - 1 && !arret()) await attendre(PAUSE_ENTRE_PAGES)
  }
  return { fini: true, prochaine: fin + 1, message: '' }
}
