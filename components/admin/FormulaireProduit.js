'use client'

/* ─────────── components/admin/FormulaireProduit.js ───────────
   Formulaire d'ajout / de modification d'un produit, en 5 étapes visibles :
     1. Photos   2. Informations   3. Tailles et couleurs   4. Prix et paiement   5. Visibilité

   Utilisation :
     <FormulaireProduit produit={null} … />   → nouveau produit
     <FormulaireProduit produit={p} … />      → modification de p
     onAnnuler()          → appelé quand on quitte sans enregistrer
     onEnregistre(texte)  → appelé après un enregistrement réussi, avec un message de succès

   Prix de gros :
   - dans le formulaire, on saisit le prix d'UNE pièce quand on achète le lot
   - en base, on enregistre le prix TOTAL du lot (prix_gros = pièce × nb)

   Tailles et couleurs :
   - l'admin coche des pastilles ; à l'enregistrement, une ligne `variantes` est créée pour chaque
     combinaison taille × couleur (voir combinaisonsVariantes / planVariantes dans lib/produit.js).
*/

import { useState } from 'react'
import { ArrowLeft, X, Plus, Star, RotateCw, ChevronDown, Banknote, Wallet, CreditCard } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Icone from '@/components/ui/Icone'
import ChoixVariantes from '@/components/admin/ChoixVariantes'
import VariantesProduit from '@/components/admin/VariantesProduit'
import ChampLibre from '@/components/admin/ChampLibre'
import SectionVideos from '@/components/admin/SectionVideos'
import { supprimerVideosStockage } from '@/lib/videos'
import { envoyerPhotoProduit, supprimerPhotosProduit } from '@/lib/photos'
import { useAuMontage } from '@/lib/hooks'
import {
  CATEGORIES, ORIGINES, sousCategoriesDe, PUBLICS, categorieAvecPublic,
  nettoyerDescription, estTelephone, composerDescription, extraireFicheTelephone, ETATS, SIM_OPTIONS, normaliserLibelle,
  marquesDe, typeObligatoire, nettoyerLibelle, libelleProche, categorieCanonique, CATEGORIE_ADULTE, formatKMF, prixPieceEnLot,
  modeTailles, combinaisonsVariantes, planVariantes, variantesAnciennes,
  ordonnerValeurs, taillesProposees, COULEURS_COURANTES,
} from '@/lib/produit'
import { C } from '@/lib/theme'

const MAX_PHOTOS = 15
const ENVOIS_SIMULTANES = 3   // photos envoyées en même temps (assez vite, sans saturer une petite connexion)

/* Transforme un produit de la base en valeurs de formulaire */
function versFormulaire(p) {
  if (!p) {
    return {
      nom: '', description: '', etat: '', sim: '', categorie: CATEGORIES[0], sous_categorie: '', marque: '', public_cible: '', origine: ORIGINES[0],
      prix_detail: '', avecGros: false, prix_piece_lot: '', qte_min_gros: '',
      prix_achat: '', actif: true, images: [], videos: [],
      mode_paiement: 'livraison', avance_unitaire: '',
    }
  }
  return {
    nom: p.nom || '',
    ...(() => { const f = extraireFicheTelephone(p.description); return { description: f.reste, etat: f.etat, sim: f.sim } })(),
    categorie: categorieCanonique(p.categorie) || CATEGORIES[0], // l'ancien nom « Maison » devient « Maison et cuisine »
    sous_categorie: p.sous_categorie || '',
    marque: p.marque || '',
    public_cible: p.public_cible || '',
    origine: p.origine || ORIGINES[0],
    prix_detail: p.prix_detail ?? '',
    avecGros: !!p.prix_gros,
    // En base on a le total du lot → on le repasse en prix par pièce pour le formulaire
    prix_piece_lot: prixPieceEnLot(p) ?? '',
    qte_min_gros: p.qte_min_gros ?? '',
    prix_achat: p.prix_achat ?? '',
    actif: p.actif,
    images: p.images || [],
    videos: p.videos || [],
    mode_paiement: ['avance', 'integral'].includes(p.mode_paiement) ? p.mode_paiement : 'livraison',
    avance_unitaire: p.avance_unitaire ?? '',
  }
}

/* Les 3 façons de payer un produit (colonne produits.mode_paiement) */
const MODES_PAIEMENT = [
  { valeur: 'livraison', icone: Banknote, titre: 'Paiement à la livraison', texte: 'Le client paie tout à la réception.' },
  { valeur: 'avance', icone: Wallet, titre: 'Avance', texte: 'Le client paie une partie avant l\u2019achat, le reste à la réception.' },
  { valeur: 'integral', icone: CreditCard, titre: 'Paiement complet', texte: 'Le client paie tout avant l\u2019achat. La livraison reste payée à la réception.' },
]

const valeursUniques = (liste) => [...new Set(liste.filter(Boolean))]

/* Une étape du formulaire : une carte avec son numéro et son titre */
function Etape({ numero, titre, aide, droite, children }) {
  const id = `etape-${numero}`
  return (
    <section className="fp-etape" aria-labelledby={id}>
      <header className="fp-etape-tete">
        <span className="fp-etape-num" aria-hidden="true">{numero}</span>
        <div className="fp-etape-titres">
          <h2 id={id} className="fp-etape-titre">{titre}</h2>
          {aide && <p className="fp-etape-aide">{aide}</p>}
        </div>
        {droite && <span className="fp-etape-droite">{droite}</span>}
      </header>
      {children}
    </section>
  )
}

export default function FormulaireProduit({ produit, produits = [], onAnnuler, onEnregistre, onOuvrirExistant }) {
  const supabase = createClient()

  const [form, setForm] = useState(() => versFormulaire(produit))
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [idCree, setIdCree] = useState(null)   // produit déjà créé : un nouvel essai le modifie au lieu d'en créer un second
  const idProduit = produit?.id || idCree
  const [idNouveau] = useState(() => crypto.randomUUID())   // id choisi d'avance : les vidéos sont rangées dans videos/<id>/ avant même la création
  const [videosRetirees, setVideosRetirees] = useState([])     // fichiers déjà enregistrés qu'on retire : effacés à l'enregistrement
  const [dejaEnregistre, setDejaEnregistre] = useState(false)   // le produit a été enregistré pendant cette session : ses photos sont à garder

  /* Photos en cours d'envoi ou en échec : { cle, fichier, etat: 'envoi' | 'erreur' } */
  const [envois, setEnvois] = useState([])
  const nbEnCours = envois.filter((e) => e.etat === 'envoi').length
  const nbEchecs = envois.filter((e) => e.etat === 'erreur').length

  /* Tailles et couleurs choisies (pastilles) */
  const [tailles, setTailles] = useState([])
  const [couleurs, setCouleurs] = useState([])
  const [initiales, setInitiales] = useState({ tailles: [], couleurs: [] })   // choix à l'ouverture (modification)
  const [variantesModifiees, setVariantesModifiees] = useState(false)
  const [chargementVariantes, setChargementVariantes] = useState(!!produit)
  const [erreurVariantes, setErreurVariantes] = useState(false)
  const [avisCategorie, setAvisCategorie] = useState('')

  /* Modification : on pré-sélectionne les pastilles à partir des variantes disponibles */
  const chargerVariantes = async () => {
    if (!produit) return
    setChargementVariantes(true)
    setErreurVariantes(false)
    const { data, error } = await supabase.from('variantes').select('taille, couleur, disponible').eq('produit_id', produit.id)
    if (error) {
      setErreurVariantes(true)
    } else {
      const dispo = (data || []).filter((v) => v.disponible)
      // La base ne garantit pas l'ordre des lignes : on remet les pastilles dans l'ordre des listes
      const t = ordonnerValeurs(valeursUniques(dispo.map((v) => v.taille)), taillesProposees(produit.categorie))
      const c = ordonnerValeurs(valeursUniques(dispo.map((v) => v.couleur)), COULEURS_COURANTES.map((x) => x.nom))
      setTailles(t); setCouleurs(c); setInitiales({ tailles: t, couleurs: c })
      // Anciennes lignes (taille seule / couleur seule) : un simple « Enregistrer » les transforme en combinaisons
      if (variantesAnciennes(data || [])) setVariantesModifiees(true)
    }
    setChargementVariantes(false)
  }
  useAuMontage(chargerVariantes, [produit?.id])

  const choisirTailles = (liste) => { setTailles(liste); setVariantesModifiees(true); setAvisCategorie('') }
  const choisirCouleurs = (liste) => { setCouleurs(liste); setVariantesModifiees(true) }

  /* Quand la catégorie change, on le dit au lieu d'effacer en silence */
  const changerCategorie = (categorie) => {
    setForm((f) => ({ ...f, categorie, sous_categorie: '', marque: '', public_cible: categorieAvecPublic(categorie) ? f.public_cible : '' }))
    if (tailles.length > 0) {
      setTailles([])
      setVariantesModifiees(true)
      setAvisCategorie('Les tailles ont été réinitialisées pour cette catégorie.')
    } else {
      setAvisCategorie('')
    }
  }

  const taillesActives = modeTailles(form.categorie) === 'aucune' ? [] : tailles
  const combinaisons = combinaisonsVariantes(taillesActives, couleurs)

  /* ── Calculs du lot, refaits à chaque frappe (affichage en direct) ── */
  const prixUnite = Number(form.prix_detail) || 0
  const nbLot = Number(form.qte_min_gros) || 0
  const pieceLot = Number(form.prix_piece_lot) || 0
  const totalLot = nbLot * pieceLot
  const economieLot = nbLot * prixUnite - totalLot
  const lotIncoherent = pieceLot > 0 && prixUnite > 0 && pieceLot >= prixUnite
  const avecAvance = form.mode_paiement === 'avance'
  const avance = Number(form.avance_unitaire) || 0

  /* ── Photos : chaque photo est compressée puis envoyée, 3 à la fois ── */
  const envoyerUne = async (element) => {
    setEnvois((liste) => liste.map((e) => (e.cle === element.cle ? { ...e, etat: 'envoi' } : e)))
    try {
      const url = await envoyerPhotoProduit(supabase, element.fichier)
      // forme "fonction" de setForm : on part toujours de la dernière version du formulaire
      setForm((f) => ({ ...f, images: [...f.images, url] }))
      setEnvois((liste) => liste.filter((e) => e.cle !== element.cle))
    } catch {
      setEnvois((liste) => liste.map((e) => (e.cle === element.cle ? { ...e, etat: 'erreur' } : e)))
    }
  }

  const envoyerEnFile = async (elements) => {
    const file = [...elements]
    const travailleur = async () => {
      while (file.length > 0) await envoyerUne(file.shift())
    }
    await Promise.all(Array.from({ length: Math.min(ENVOIS_SIMULTANES, file.length) }, travailleur))
  }

  const ajouterPhotos = (e) => {
    const fichiers = Array.from(e.target.files || [])
    e.target.value = '' // permet de re-choisir la même photo plus tard
    if (fichiers.length === 0) return

    const placesRestantes = MAX_PHOTOS - form.images.length - envois.length
    const retenus = fichiers.slice(0, Math.max(placesRestantes, 0))
    setErreur(fichiers.length > retenus.length
      ? `${MAX_PHOTOS} photos maximum par produit : seules les ${retenus.length} premières sont ajoutées.`
      : '')
    if (retenus.length === 0) return

    const elements = retenus.map((fichier) => ({
      cle: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, fichier, etat: 'envoi',
    }))
    setEnvois((liste) => [...liste, ...elements])
    envoyerEnFile(elements)
  }

  const reessayerPhoto = (element) => envoyerUne(element)
  const abandonnerPhoto = (cle) => setEnvois((liste) => liste.filter((e) => e.cle !== cle))

  /* On retire seulement l'adresse (pas le fichier) : si tu annules,
     le produit garde ses photos intactes. */
  const retirerPhoto = (url) => {
    setForm((f) => ({ ...f, images: f.images.filter((u) => u !== url) }))
  }

  const mettrePrincipale = (url) => {
    setForm((f) => ({ ...f, images: [url, ...f.images.filter((u) => u !== url)] }))
  }

  /* Quitter sans enregistrer : les photos envoyées pendant cette session ne servent plus, on les efface du stockage
     (celles du produit déjà enregistré ne sont jamais touchées). */
  const annuler = async () => {
    if (!dejaEnregistre) {
      const aEffacer = form.images.filter((u) => !(produit?.images || []).includes(u))
      if (aEffacer.length > 0) await supprimerPhotosProduit(supabase, aEffacer).catch(() => {})
      const videosEnTrop = form.videos.filter((u) => !(produit?.videos || []).includes(u))
      if (videosEnTrop.length > 0) await supprimerVideosStockage(supabase, videosEnTrop).catch(() => {})
    }
    onAnnuler()
  }

  /* ── Tailles et couleurs : on aligne la base sur les pastilles ── */
  const synchroniserVariantes = async (id) => {
    const { data: actuelles, error } = await supabase.from('variantes')
      .select('id, taille, couleur, disponible').eq('produit_id', id)
    if (error) throw error

    const { aAjouter, aRetirer, aReactiver } = planVariantes(actuelles || [], combinaisons, initiales)

    if (aAjouter.length > 0) {
      const { error: e } = await supabase.from('variantes').insert(
        aAjouter.map((v) => ({ produit_id: id, taille: v.taille, couleur: v.couleur, disponible: true })))
      if (e) throw e
    }
    if (aReactiver.length > 0) {
      const { error: e } = await supabase.from('variantes').update({ disponible: true }).in('id', aReactiver.map((v) => v.id))
      if (e) throw e
    }
    // Retrait : si la base refuse (23503 = déjà commandée), on la passe en indisponible, sans bruit
    for (const v of aRetirer) {
      const { error: e } = await supabase.from('variantes').delete().eq('id', v.id)
      if (!e) continue
      if (e.code !== '23503') throw e
      if (v.disponible) {
        const { error: e2 } = await supabase.from('variantes').update({ disponible: false }).eq('id', v.id)
        if (e2) throw e2
      }
    }
  }

  /* ── Enregistrement ── */
  const enregistrer = async () => {
    if (!form.nom.trim()) { setErreur('Le nom du produit est requis.'); return }
    if (typeObligatoire(form.categorie) && !nettoyerLibelle(form.sous_categorie)) { setErreur('Choisis le type de produit pour qu\u2019il apparaisse dans les bons filtres.'); return }
    if (telephone && (!form.etat || !form.sim)) { setErreur('Pour un téléphone ou une tablette, choisis l\u2019état et si la carte SIM est acceptée.'); return }
    if (doublon && !doublonIgnore) { setErreur('Un produit du même nom existe déjà : ouvre-le, ou choisis « Créer quand même ».'); return }
    if (typeEnAttente || marqueEnAttente) { setErreur('Un nom ressemble à un autre déjà utilisé : choisis « Oui » ou « Non » sous le champ.'); return }
    if (prixUnite <= 0) { setErreur('Indique un prix à l\u2019unité valide.'); return }
    if (form.avecGros) {
      if (nbLot < 2) { setErreur('Un lot contient au moins 2 pièces.'); return }
      if (pieceLot <= 0) { setErreur('Indique le prix d\u2019une pièce quand on achète le lot.'); return }
      if (lotIncoherent) {
        setErreur('Le prix par pièce en lot doit être plus bas que le prix à l\u2019unité, sinon le lot n\u2019a aucun intérêt pour le client.')
        return
      }
    }
    if (avecAvance) {
      if (!(avance > 0)) { setErreur('Indique l\u2019avance demandée par pièce (plus de 0 KMF).'); return }
      if (avance > prixUnite) {
        setErreur(`L'avance par pièce (${formatKMF(avance)} KMF) ne peut pas dépasser le prix à l'unité (${formatKMF(prixUnite)} KMF).`)
        return
      }
    }
    if (nbEnCours > 0) { setErreur('Attends la fin de l\u2019envoi des photos.'); return }
    if (nbEchecs > 0) { setErreur('Une photo n\u2019a pas été envoyée. Réessaie, ou retire-la.'); return }
    if (chargementVariantes || erreurVariantes) { setErreur('Les tailles et couleurs ne sont pas encore chargées. Réessaie dans un instant.'); return }

    setEnvoi(true)
    setErreur('')

    const payload = {
      nom: form.nom.trim(),
      description: composerDescription({ etat: telephone ? form.etat : '', sim: telephone ? form.sim : '', reste: nettoyerDescription(form.description) }) || null,
      categorie: form.categorie,
      sous_categorie: nettoyerLibelle(form.sous_categorie) || null,
      marque: (nettoyerLibelle(form.marque) && nettoyerLibelle(form.sous_categorie)) ? nettoyerLibelle(form.marque) : null,
      public_cible: categorieAvecPublic(form.categorie) ? (form.public_cible || null) : null,
      origine: form.origine,
      prix_detail: prixUnite,
      prix_gros: form.avecGros ? totalLot : null,       // TOTAL du lot en base
      qte_min_gros: form.avecGros ? nbLot : null,
      prix_achat: form.prix_achat ? Number(form.prix_achat) : null,
      actif: form.actif,
      images: form.images,
      videos: form.videos,
      mode_paiement: form.mode_paiement,
      avance_unitaire: avecAvance ? avance : null,   // null sauf en mode « avance » (en paiement complet, la base calcule)
    }

    let id = idProduit
    if (id) {
      const { error } = await supabase.from('produits').update(payload).eq('id', id)
      if (error) { setErreur('Le produit n\u2019a pas pu être enregistré. Vérifie ta connexion et réessaie.'); setEnvoi(false); return }
    } else {
      const { data, error } = await supabase.from('produits').insert({ ...payload, id: idNouveau }).select('id').single()
      if (error || !data) { setErreur('Le produit n\u2019a pas pu être créé. Vérifie ta connexion et réessaie.'); setEnvoi(false); return }
      id = data.id
      setIdCree(id)
    }

    setDejaEnregistre(true)
    if (videosRetirees.length > 0) await supprimerVideosStockage(supabase, videosRetirees).catch(() => {})

    // En modification, on ne touche aux variantes que si les pastilles ont bougé
    const syncVariantes = !produit || variantesModifiees
    if (syncVariantes) {
      try {
        await synchroniserVariantes(id)
      } catch {
        setErreur('Le produit est enregistré, mais ses tailles et couleurs ne l\u2019ont pas été. Appuie de nouveau sur « Enregistrer » pour réessayer.')
        setEnvoi(false)
        return
      }
    }

    setEnvoi(false)
    const n = combinaisons.length
    onEnregistre(syncVariantes && n > 0
      ? `Produit enregistré avec ${n} combinaison${n > 1 ? 's' : ''}.`
      : 'Produit enregistré.')
  }

  const photosPleines = form.images.length + envois.length >= MAX_PHOTOS
  const telephone = estTelephone(form.categorie, form.sous_categorie)
  /* Anti-doublon : à la création, un produit ACTIF du même nom existe-t-il déjà ? */
  const [doublonIgnore, setDoublonIgnore] = useState(false)
  const doublon = !produit && form.nom.trim().length > 2
    ? produits.find((p) => p.actif && normaliserLibelle(p.nom) === normaliserLibelle(form.nom)) : null

  /* Types et marques déjà utilisés dans cette catégorie (lus dans la liste des produits de l'admin) */
  const [typesRefuses, setTypesRefuses] = useState([])
  const [marquesRefusees, setMarquesRefusees] = useState([])
  const [autreMarque, setAutreMarque] = useState(false)
  const categorieCourante = categorieCanonique(form.categorie)
  const memeRayon = produits.filter((p) => categorieCanonique(p.categorie) === categorieCourante && p.id !== produit?.id)
  const compter = (valeurs) => {
    const m = new Map()
    for (const v of valeurs) if (v) m.set(v, (m.get(v) || 0) + 1)
    return [...m.entries()].map(([valeur, nombre]) => ({ valeur, nombre })).sort((a, b) => b.nombre - a.nombre)
  }
  const typesConnus = compter(memeRayon.map((p) => p.sous_categorie))
  const marquesConnues = compter(memeRayon.filter((p) => p.sous_categorie === nettoyerLibelle(form.sous_categorie)).map((p) => p.marque))
  const sousCategories = sousCategoriesDe(form.categorie)
  const marquesProposees = [...new Set([...marquesConnues.map((m) => m.valeur), ...marquesDe(nettoyerLibelle(form.sous_categorie)), ...(form.marque && !autreMarque ? [form.marque] : [])])]
  const typeEnAttente = !!libelleProche(form.sous_categorie, [...typesConnus.map((t) => t.valeur), ...sousCategories]) && !typesRefuses.includes(nettoyerLibelle(form.sous_categorie))
  const marqueEnAttente = autreMarque && !!libelleProche(form.marque, marquesProposees) && !marquesRefusees.includes(nettoyerLibelle(form.marque))
  const occupe = envoi || nbEnCours > 0

  return (
    <section className="fp-wrap" aria-labelledby="titre-form">
      <style href="admin-formulaire" precedence="default">{css}</style>

      <div className="page-head">
        <h1 id="titre-form" className="page-title">{produit ? 'Modifier le produit' : 'Nouveau produit'}</h1>
        <button onClick={annuler} className="btn-secondary"><Icone icone={ArrowLeft} taille={18} /> Retour à la liste</button>
      </div>

      {/* ═══ 1. Photos ═══ en premier : c'est ce que le client voit d'abord */}
      <Etape numero={1} titre="Photos" aide="La 1re photo est celle du catalogue. Tu peux en choisir une autre."
        droite={<b aria-live="polite">{form.images.length}/{MAX_PHOTOS} photos</b>}>
        <ul className="fp-photos">
          {form.images.map((url, i) => (
            <li key={url} className="fp-vignette">
              <div className={`fp-photo ${i === 0 ? 'fp-photo-principale' : ''}`}>
                <img src={url} alt={`Photo ${i + 1} du produit`} />
                <button type="button" onClick={() => retirerPhoto(url)} className="fp-photo-remove"
                  aria-label={`Retirer la photo ${i + 1}`}>
                  <Icone icone={X} taille={16} />
                </button>
              </div>
              {i === 0 ? (
                <span className="fp-photo-badge"><Icone icone={Star} taille={14} fill="currentColor" /> Principale</span>
              ) : (
                <button type="button" onClick={() => mettrePrincipale(url)} className="fp-photo-star"
                  aria-label={`Mettre la photo ${i + 1} en principale`}>
                  Mettre en principale
                </button>
              )}
            </li>
          ))}

          {envois.map((e) => (
            <li key={e.cle} className="fp-vignette">
              {e.etat === 'envoi' ? (
                <div className="fp-photo fp-photo-loading" role="status">
                  <span className="fp-spinner" aria-hidden="true" />
                  <span>Envoi…</span>
                </div>
              ) : (
                <>
                  <div className="fp-photo fp-photo-echec" role="alert">
                    <span>Photo non envoyée</span>
                  </div>
                  <div className="fp-echec-actions">
                    <button type="button" onClick={() => reessayerPhoto(e)} className="fp-photo-star">
                      <Icone icone={RotateCw} taille={14} /> Réessayer
                    </button>
                    <button type="button" onClick={() => abandonnerPhoto(e.cle)} className="fp-photo-star">Retirer</button>
                  </div>
                </>
              )}
            </li>
          ))}

          {/* Un <label> qui déclenche l'input fichier caché.
              Sur téléphone, il propose l'appareil photo ou la galerie. */}
          {!photosPleines && (
            <li className="fp-vignette">
              <label className="fp-photo fp-photo-add">
                <input type="file" accept="image/*" multiple onChange={ajouterPhotos} className="visually-hidden" />
                <span className="fp-photo-plus"><Icone icone={Plus} taille={24} /></span>
                <span>Ajouter</span>
              </label>
            </li>
          )}
        </ul>
        {photosPleines && <p className="fp-aide">Tu as atteint les {MAX_PHOTOS} photos. Retire-en une pour en ajouter une autre.</p>}

        <SectionVideos
          videos={form.videos}
          onChange={(liste) => setForm((f) => ({ ...f, videos: liste }))}
          dossier={idProduit || idNouveau}
          originales={produit?.videos || []}
          onRetireeEnregistree={(url) => setVideosRetirees((l) => [...l, url])}
        />
      </Etape>

      {/* ═══ 2. Informations ═══ */}
      <Etape numero={2} titre="Informations">
        <div className="field">
          <label className="label" htmlFor="nom">Nom du produit</label>
          <input id="nom" className="input" value={form.nom}
            onChange={(e) => setForm({ ...form, nom: e.target.value })}
            placeholder="Robe d'été fleurie" />
        </div>

        {doublon && !doublonIgnore && (
          <div className="cl-proche" role="alert">
            <p>Un produit « {doublon.nom} » existe déjà. Ajoute plutôt une couleur ou une taille à ce produit.</p>
            <div className="cl-proche-actions">
              <button type="button" className="btn-primary" onClick={() => onOuvrirExistant?.(doublon)}>Ouvrir ce produit</button>
              <button type="button" className="btn-secondary" onClick={() => setDoublonIgnore(true)}>Créer quand même</button>
            </div>
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor="description">Description <span className="optional">— facultatif</span></label>
          <textarea id="description" className="input textarea" value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Quelques lignes pour décrire le produit…" rows={3} />
        </div>

        <div className="row">
          <div className="field">
            <label className="label" htmlFor="categorie">Catégorie</label>
            <select id="categorie" className="input" value={form.categorie}
              onChange={(e) => changerCategorie(e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="origine">Origine</label>
            <select id="origine" className="input" value={form.origine}
              onChange={(e) => setForm({ ...form, origine: e.target.value })}>
              {ORIGINES.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        </div>

        {categorieAvecPublic(form.categorie) && (
          <div className="field" role="group" aria-label="Pour qui ?">
            <span className="label">Pour qui ?</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {PUBLICS.map((o) => (
                <button key={o.valeur} type="button" aria-pressed={form.public_cible === o.valeur}
                  onClick={() => setForm({ ...form, public_cible: form.public_cible === o.valeur ? '' : o.valeur })}
                  className={`fp-public ${form.public_cible === o.valeur ? 'fp-public-on' : ''}`}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <ChampLibre id="sous_categorie" nom="type" label={typeObligatoire(form.categorie) ? 'Type (obligatoire)' : 'Type'}
          placeholder="Ex : Téléphones" valeur={form.sous_categorie}
          onChange={(v) => setForm((f) => ({ ...f, sous_categorie: v, marque: v === f.sous_categorie ? f.marque : '' }))}
          connus={typesConnus} suggestions={sousCategories} refusees={typesRefuses} onRefuser={(v) => setTypesRefuses((l) => [...l, v])} />

        {nettoyerLibelle(form.sous_categorie) && (
          <div className="field" role="group" aria-label="Marque">
            <span className="label">Marque <span style={{ fontWeight: 500 }}>(facultatif)</span></span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {marquesProposees.map((m) => (
                <button key={m} type="button" aria-pressed={form.marque === m && !autreMarque}
                  onClick={() => { setAutreMarque(false); setForm({ ...form, marque: form.marque === m ? '' : m }) }}
                  className={`fp-public ${form.marque === m && !autreMarque ? 'fp-public-on' : ''}`}>
                  {m}
                </button>
              ))}
              <button type="button" aria-pressed={autreMarque}
                onClick={() => { setAutreMarque(!autreMarque); if (!autreMarque) setForm({ ...form, marque: '' }) }}
                className={`fp-public ${autreMarque ? 'fp-public-on' : ''}`}>
                Autre marque
              </button>
            </div>
            {autreMarque && (
              <ChampLibre id="marque_libre" nom="marque" label="Nom de la marque" placeholder="Ex : Oraimo" valeur={form.marque}
                onChange={(v) => setForm((f) => ({ ...f, marque: v }))} connus={marquesConnues} suggestions={marquesDe(nettoyerLibelle(form.sous_categorie))}
                refusees={marquesRefusees} onRefuser={(v) => setMarquesRefusees((l) => [...l, v])} />
            )}
          </div>
        )}

        {telephone && (
          <>
            <div className="field" role="group" aria-label="État">
              <span className="label">État (obligatoire)</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {ETATS.map((e) => (
                  <button key={e} type="button" aria-pressed={form.etat === e} onClick={() => setForm({ ...form, etat: e })}
                    className={`fp-public ${form.etat === e ? 'fp-public-on' : ''}`}>{e}</button>
                ))}
              </div>
            </div>
            <div className="field" role="group" aria-label="Carte SIM">
              <span className="label">Carte SIM (obligatoire)</span>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SIM_OPTIONS.map((o) => (
                  <button key={o} type="button" aria-pressed={form.sim === o} onClick={() => setForm({ ...form, sim: o })}
                    className={`fp-public ${form.sim === o ? 'fp-public-on' : ''}`}>{o}</button>
                ))}
              </div>
            </div>
          </>
        )}

        {form.categorie === CATEGORIE_ADULTE && (
          <p className="fp-adulte" role="note">
            Rayon Adulte : réservé aux 18 ans et plus, avec alerte à l&apos;entrée. Photos sobres uniquement (emballage du produit).
          </p>
        )}
      </Etape>

      {/* ═══ 3. Tailles et couleurs ═══ visible dès la création */}
      <Etape numero={3} titre="Tailles et couleurs disponibles"
        aide="Facultatif. Laisse vide si le produit n'a ni taille ni couleur.">
        {chargementVariantes ? (
          <p className="fp-aide" role="status">Chargement des tailles et couleurs…</p>
        ) : erreurVariantes ? (
          <div>
            <p className="err" role="alert">Les tailles et couleurs ne se sont pas chargées.</p>
            <button type="button" onClick={chargerVariantes} className="btn-secondary"><Icone icone={RotateCw} taille={18} /> Réessayer</button>
          </div>
        ) : (
          <ChoixVariantes
            categorie={form.categorie}
            tailles={tailles} couleurs={couleurs}
            onTailles={choisirTailles} onCouleurs={choisirCouleurs}
            avis={avisCategorie}
          />
        )}

        {/* Réglage fin : mettre en rupture une combinaison précise (ex. « M Noir ») */}
        {produit && !chargementVariantes && !erreurVariantes && (
          <details className="fp-fin">
            <summary>
              <span>Gérer la disponibilité de chaque combinaison</span>
              <Icone icone={ChevronDown} taille={18} />
            </summary>
            <p className="fp-aide">
              Ici, chaque clic est enregistré tout de suite. Sers-toi-en pour mettre en rupture une combinaison précise.
              Enregistre d&apos;abord les pastilles ci-dessus si tu viens de les changer.
            </p>
            <VariantesProduit produitId={produit.id} />
          </details>
        )}
      </Etape>

      {/* ═══ 4. Prix et paiement ═══ */}
      <Etape numero={4} titre="Prix et paiement">
        <div className="field">
          <label className="label" htmlFor="prix_detail">Prix à l&apos;unité (KMF)</label>
          <input id="prix_detail" className="input" type="number" inputMode="numeric" value={form.prix_detail}
            onChange={(e) => setForm({ ...form, prix_detail: e.target.value })}
            placeholder="2500" />
        </div>

        <fieldset className="field fp-paiement">
          <legend className="label">Comment le client paie ?</legend>
          <div className="fp-modes">
            {MODES_PAIEMENT.map((m) => (
              <label key={m.valeur} className={`fp-mode ${form.mode_paiement === m.valeur ? 'fp-mode-on' : ''}`}>
                <input type="radio" name="mode_paiement" className="visually-hidden" checked={form.mode_paiement === m.valeur}
                  onChange={() => setForm({ ...form, mode_paiement: m.valeur })} />
                <span className="fp-mode-icone" aria-hidden="true"><Icone icone={m.icone} taille={22} /></span>
                <span className="fp-mode-titre">{m.titre}</span>
                <span className="fp-mode-texte">{m.texte}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {avecAvance && (
          <div className="field">
            <label className="label" htmlFor="avance_unitaire">Avance par pièce (KMF)</label>
            <input id="avance_unitaire" className="input" type="number" inputMode="numeric" min="1" value={form.avance_unitaire}
              onChange={(e) => setForm({ ...form, avance_unitaire: e.target.value })}
              placeholder="500" />
            <p className="fp-aide">
              Le client paie cette somme par pièce à la commande, le reste à la livraison. Elle ne peut pas dépasser le prix à l&apos;unité
              {prixUnite > 0 && <> ({formatKMF(prixUnite)} KMF)</>}. En lot, elle est plafonnée au prix de la pièce en lot.
            </p>
          </div>
        )}

        <div className="field">
          <label className="checkbox-row">
            <input type="checkbox" checked={form.avecGros}
              onChange={(e) => setForm({ ...form, avecGros: e.target.checked })} />
            <span>Ce produit est aussi vendu par lot</span>
          </label>
        </div>

        {form.avecGros && (
          <div className="fp-gros">
            <div className="row">
              <div className="field">
                <label className="label" htmlFor="qte_min_gros">Nombre de pièces dans le lot</label>
                <input id="qte_min_gros" className="input" type="number" inputMode="numeric" value={form.qte_min_gros}
                  onChange={(e) => setForm({ ...form, qte_min_gros: e.target.value })}
                  placeholder="10" />
              </div>
              <div className="field">
                <label className="label" htmlFor="prix_piece_lot">Prix d&apos;une pièce dans le lot (KMF)</label>
                <input id="prix_piece_lot" className="input" type="number" inputMode="numeric" value={form.prix_piece_lot}
                  onChange={(e) => setForm({ ...form, prix_piece_lot: e.target.value })}
                  placeholder="1800" />
              </div>
            </div>

            {/* Résumé calculé en direct : on voit tout de suite si c'est cohérent */}
            {nbLot > 0 && pieceLot > 0 && (
              <p className={`fp-gros-resume ${lotIncoherent ? 'fp-gros-err' : ''}`} aria-live="polite">
                {lotIncoherent ? (
                  <>{formatKMF(pieceLot)} KMF la pièce en lot, c&apos;est plus cher ou égal au prix à l&apos;unité ({formatKMF(prixUnite)} KMF).</>
                ) : (
                  <>
                    Lot de {nbLot} × {formatKMF(pieceLot)} KMF = <b>{formatKMF(totalLot)} KMF le lot</b>
                    {economieLot > 0 && <> · le client économise {formatKMF(economieLot)} KMF</>}
                  </>
                )}
              </p>
            )}
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor="prix_achat">Prix d&apos;achat <span className="optional">— usage interne, sert à calculer ta marge</span></label>
          <input id="prix_achat" className="input" type="number" inputMode="numeric" value={form.prix_achat}
            onChange={(e) => setForm({ ...form, prix_achat: e.target.value })}
            placeholder="1200" />
        </div>
      </Etape>

      {/* ═══ 5. Visibilité ═══ */}
      <Etape numero={5} titre="Visibilité">
        <label className="checkbox-row">
          <input type="checkbox" checked={form.actif}
            onChange={(e) => setForm({ ...form, actif: e.target.checked })} />
          <span>Visible sur le site immédiatement</span>
        </label>
        <p className="fp-aide">Décoche pour garder le produit caché : tu pourras le mettre en ligne plus tard.</p>
      </Etape>

      {/* Barre d'enregistrement : reste en bas de l'écran, sans cacher le contenu */}
      <div className="fp-barre">
        {erreur && <p role="alert" className="err fp-barre-err">{erreur}</p>}
        <div className="fp-actions">
          <button onClick={annuler} className="btn-secondary">Annuler</button>
          <button onClick={enregistrer} disabled={occupe} className="btn-primary">
            {nbEnCours > 0
              ? `Envoi des photos (${nbEnCours})…`
              : envoi
                ? 'Enregistrement…'
                : produit ? 'Enregistrer' : 'Créer le produit'}
          </button>
        </div>
      </div>
    </section>
  )
}

/* ─────────── CSS (préfixe fp-) ─────────── */
const css = `
  .fp-wrap { max-width: 700px; }

  /* ── Étapes ── */
  .fp-etape { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
  .fp-etape-tete { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 16px; }
  .fp-etape-num {
    flex: none; width: 28px; height: 28px; border-radius: 50%; background: ${C.ink}; color: ${C.white};
    font-size: 14px; font-weight: 800; display: flex; align-items: center; justify-content: center; margin-top: 1px;
  }
  .fp-etape-titres { flex: 1; min-width: 0; }
  .fp-etape-titre { font-size: 18px; font-weight: 800; color: ${C.inkDeep}; margin: 0; line-height: 1.3; }
  .fp-etape-aide { font-size: 14px; color: ${C.inkSoft}; margin: 2px 0 0; line-height: 1.45; }
  .fp-etape-droite { flex: none; font-size: 14px; color: ${C.inkDeep}; white-space: nowrap; padding-top: 4px; }

  /* ── Photos : 3 colonnes à 360 px ── */
  .fp-photos { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .fp-vignette { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
  .fp-photo {
    position: relative; aspect-ratio: 1 / 1; border-radius: 8px; overflow: hidden;
    background: ${C.sand}; border: 1.5px solid ${C.line};
  }
  .fp-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .fp-photo-principale { border-color: ${C.ink}; border-width: 2.5px; }
  .fp-photo-badge {
    display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 44px;
    background: ${C.ink}; color: ${C.white}; font-size: 13px; font-weight: 700; border-radius: 8px; padding: 0 6px;
  }
  .fp-photo-star {
    display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 44px; width: 100%;
    background: ${C.white}; color: ${C.inkDeep}; border: 1.5px solid ${C.line}; border-radius: 8px; cursor: pointer;
    font-size: 12.5px; font-weight: 700; font-family: inherit; line-height: 1.2; padding: 0 6px; text-align: center;
  }
  .fp-photo-star:hover { border-color: ${C.inkSoft}; }
  .fp-photo-remove {
    position: absolute; top: 0; right: 0; width: 44px; height: 44px; border: none; cursor: pointer; background: transparent;
    display: flex; align-items: flex-start; justify-content: flex-end; padding: 5px; color: ${C.white};
  }
  .fp-photo-remove svg { box-sizing: content-box; background: rgba(20,58,75,0.85); border-radius: 50%; padding: 5px; width: 16px; height: 16px; }
  .fp-photo-remove:hover svg { background: ${C.clay}; }
  .fp-photo-loading, .fp-photo-echec {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center;
    font-size: 13px; font-weight: 600; color: ${C.inkSoft}; padding: 6px;
  }
  .fp-photo-echec { color: #a8453a; background: #fbf0ee; border-color: #efd4cf; }
  .fp-echec-actions { display: flex; flex-direction: column; gap: 6px; }
  .fp-spinner {
    width: 22px; height: 22px; border-radius: 50%; border: 3px solid ${C.line}; border-top-color: ${C.ink};
    animation: fp-tourne 0.8s linear infinite;
  }
  @keyframes fp-tourne { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .fp-spinner { animation: none; } }
  .fp-photo-add {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
    border-style: dashed; border-color: ${C.inkSoft}; cursor: pointer;
    font-size: 14px; font-weight: 700; color: ${C.ink};
  }
  .fp-photo-add:hover { background: ${C.white}; border-color: ${C.ink}; }
  .fp-photo-add:focus-within { outline: 2px solid ${C.ink}; outline-offset: 2px; }
  .fp-photo-plus { display: flex; }

  /* ── Bloc lot ── */
  .fp-gros { background: ${C.bgGrey}; border: 1px solid ${C.line}; border-radius: 8px; padding: 16px 16px 4px; margin: 0 0 16px; }
  .fp-gros-resume { font-size: 15px; color: #2c6e4d; font-weight: 600; line-height: 1.5; margin: 0 0 16px; }
  .fp-gros-resume b { font-weight: 800; }
  .fp-gros-err { color: ${C.clay}; }

  .fp-paiement { border: none; padding: 0; margin: 0 0 16px; min-width: 0; }
  .fp-paiement legend { padding: 0; }
  .fp-modes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  .fp-public { min-height: 44px; padding: 0 18px; border-radius: 22px; border: 1.5px solid ${C.line}; background: ${C.white}; color: ${C.inkDeep}; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }
  .fp-public-on { background: ${C.ink}; border-color: ${C.ink}; color: ${C.white}; }
  .fp-adulte { background: ${C.sand}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px 16px; font-size: 14px; font-weight: 700; color: ${C.inkDeep}; margin: 0; }
  .fp-mode {
    display: flex; flex-direction: column; gap: 4px; padding: 14px; min-height: 44px; border-radius: 10px; cursor: pointer;
    background: ${C.white}; border: 1.5px solid ${C.line}; color: ${C.inkDeep};
  }
  .fp-mode:hover { border-color: ${C.inkSoft}; }
  .fp-mode:focus-within { outline: 2px solid ${C.ink}; outline-offset: 2px; }
  .fp-mode-on { border-color: ${C.ink}; background: #eef4f7; box-shadow: inset 0 0 0 1px ${C.ink}; }
  .fp-mode-icone { display: flex; color: ${C.ink}; }
  .fp-mode-titre { font-size: 15px; font-weight: 800; line-height: 1.3; }
  .fp-mode-texte { font-size: 13.5px; color: ${C.inkSoft}; line-height: 1.4; }
  @media (max-width: 700px) { .fp-modes { grid-template-columns: 1fr; } }
  .fp-aide { font-size: 14px; color: ${C.inkSoft}; margin: 8px 0 0; line-height: 1.45; }

  /* ── Réglage fin des combinaisons ── */
  .fp-fin { margin-top: 20px; border-top: 1px solid ${C.line}; padding-top: 4px; }
  .fp-fin summary {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; cursor: pointer;
    font-size: 15px; font-weight: 700; color: ${C.ink}; list-style: none;
  }
  .fp-fin summary::-webkit-details-marker { display: none; }
  .fp-fin[open] summary svg { transform: rotate(180deg); }
  .fp-fin summary:focus-visible { outline: 2px solid ${C.ink}; outline-offset: 2px; }

  /* ── Barre d'enregistrement fixe en bas ── */
  .fp-barre {
    position: sticky; bottom: 0; z-index: 5; margin: 0 -16px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    background: ${C.white}; border-top: 1px solid ${C.line}; box-shadow: 0 -4px 12px rgba(20,58,75,0.08);
  }
  .fp-barre-err { margin: 0 0 10px; }
  .fp-actions { display: flex; gap: 12px; justify-content: flex-end; }
  .fp-actions .btn-primary { flex: 1; max-width: 320px; min-height: 48px; }

  @media (max-width: 700px) {
    .fp-etape { padding: 16px; }
    .fp-actions .btn-primary { max-width: none; }
  }
`
