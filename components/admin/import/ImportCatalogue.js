'use client'

/* ─────────── components/admin/import/ImportCatalogue.js ───────────
   Importer un catalogue fournisseur : 1. fichier et réglages · 2. lecture · 3. vérification · 4. création.
   Rien n'est publié : tout part en brouillon.
*/

import { useRef, useState, useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import { createClient } from '@/lib/supabase-browser'
import { useAuMontage } from '@/lib/hooks'
import { chargerTaux, lireTaux } from '@/lib/devises'
import { envoyerBlobProduit, supprimerPhotosProduit } from '@/lib/photos'
import { doublons, raisonsAVerifier, pretACreer } from '@/components/admin/import/regles'
import { lireCatalogueEntier } from '@/lib/import/lecture'
import { ouvrirSource, decouper, appelerRoute, PAGES_MAX } from '@/lib/import/navigateur'
import * as memoire from '@/lib/import/memoire'
import { completerEtat, erreurPlage, pagesALire, intervalle } from '@/lib/import/plage'
import BlocPages from './BlocPages'
import { creerTous } from '@/lib/import/creation'
import ReglagesImport, { REGLAGES_DEFAUT } from './ReglagesImport'
import CarteImport from './CarteImport'
import { C } from '@/lib/theme'

const CLE_REGLAGES = 'liko_import_reglages'
const PAR_ECRAN = 20

function reglagesRetenus() {
  try { return { ...REGLAGES_DEFAUT, ...JSON.parse(localStorage.getItem(CLE_REGLAGES) || '{}') } } catch { return REGLAGES_DEFAUT }
}

export default function ImportCatalogue({ produits, onFermer, onCrees, onVoirBrouillons }) {
  const supabase = createClient()

  const [etape, setEtape] = useState('chargement') // chargement | reglages | lecture | verification | creation | fin
  const [reglages, setReglages] = useState(REGLAGES_DEFAUT)
  const [taux, setTaux] = useState(lireTaux())
  const [etat, setEtat] = useState(null)        // { nom, fichiers, reglages, nbPages, debut, fin, prochaine, lues }
  const [brouillons, setBrouillons] = useState([])
  const [ignores, setIgnores] = useState([])
  const [progres, setProgres] = useState({ page: 1, attente: false })
  const [message, setMessage] = useState('')
  const [filtre, setFiltre] = useState(false)   // « À vérifier » seulement
  const [autres, setAutres] = useState(null)    // { debut, fin, erreur } : « lire d'autres pages » ouvert
  const [limite, setLimite] = useState(PAR_ECRAN)
  const [creation, setCreation] = useState({ fait: 0, total: 0, crees: 0, echecs: [] })
  const arretDemande = useRef(false)
  const reveil = useRef(null)                   // interrompt l'attente en cours quand on arrête

  useAuMontage(async () => {
    chargerTaux(supabase).then((t) => setTaux({ ...t }))
    setReglages(reglagesRetenus())
    const enCours = await memoire.lireImport().catch(() => null)
    if (!enCours) { setEtape('reglages'); return }
    setEtat(completerEtat(enCours.etat)); setBrouillons(enCours.produits); setIgnores(enCours.ignores)
    setEtape('verification')
  })

  /* Quitter l'écran arrête la lecture (les pages lues restent gardées) */
  useEffect(() => () => { arretDemande.current = true; reveil.current?.() }, [])
  useEffect(() => {
    if (etape !== 'lecture' && etape !== 'creation') return undefined
    const retenir = (e) => e.preventDefault()
    window.addEventListener('beforeunload', retenir)
    return () => window.removeEventListener('beforeunload', retenir)
  }, [etape])

  const changerReglages = (r) => {
    setReglages(r)
    try { localStorage.setItem(CLE_REGLAGES, JSON.stringify(r)) } catch { /* navigation privée : tant pis */ }
  }

  const attendre = (ms) => new Promise((ok) => {
    const minuteur = setTimeout(ok, ms)
    reveil.current = () => { clearTimeout(minuteur); ok() }
  })

  const lire = async (depart, source) => {
    arretDemande.current = false
    setMessage('')
    setProgres({ page: depart.prochaine, attente: false })
    setEtape('lecture')
    // L'écran du téléphone reste allumé pendant la lecture (quand le navigateur le permet)
    const veille = await navigator.wakeLock?.request('screen').catch(() => null)
    let courant = depart
    const resultat = await lireCatalogueEntier({
      depart: depart.prochaine,
      fin: depart.fin,
      deja: depart.lues,
      reglages: depart.reglages,
      taux: lireTaux(),
      rendre: source.rendre,
      decouper,
      appelerPage: (image) => appelerRoute(supabase, image),
      appelerCouleur: (image) => appelerRoute(supabase, image, 'couleur'),
      attendre,
      arret: () => arretDemande.current,
      onProgres: setProgres,
      sauver: async (page, lu) => {
        courant = { ...courant, prochaine: page + 1, lues: lu.echec ? courant.lues : [...courant.lues, page] }
        await memoire.sauverPage(courant, page, lu)
        setEtat(courant)
        setBrouillons((l) => [...l.filter((b) => b.page !== page), ...lu.brouillons])
        setIgnores((l) => [...l.filter((i) => i.page !== page), ...lu.ignores])
      },
    }).catch(() => ({ message: 'La lecture s’est arrêtée. Reprends : les pages lues sont gardées.' }))
    await veille?.release().catch(() => {})
    source.fermer()
    setMessage(resultat.message)
    setEtape('verification')
  }

  const ouvrirEtLire = async (depart, nouveau = false) => {
    const retour = etape
    setMessage('')
    setEtape('chargement') // l'ouverture d'un gros PDF prend un moment : pas de second clic
    try {
      const source = await ouvrirSource(depart.fichiers)
      if (source.nbPages > PAGES_MAX) { source.fermer(); setMessage(`${PAGES_MAX} pages maximum.`); setEtape(retour); return }
      const suite = { ...depart, nbPages: source.nbPages }
      if (nouveau) {
        await memoire.demarrerImport(suite)
        setBrouillons([]); setIgnores([])
      }
      setEtat(suite)
      await lire(suite, source)
    } catch {
      setMessage('Ce fichier ne peut pas être ouvert. Vérifie que c’est un PDF ou une photo lisible.')
      setEtape(retour)
    }
  }

  const lancer = (fichiers, { nbPages, debut, fin }) =>
    ouvrirEtLire({ nom: fichiers[0].name, fichiers, reglages, nbPages, debut, fin, prochaine: debut, lues: [] }, true)

  /* Une autre plage du même catalogue : les cartes déjà lues restent, les pages déjà lues sont sautées */
  const ouvrirAutres = () => {
    const restantes = pagesALire(1, etat.nbPages, etat.lues)
    const debut = restantes.find((p) => p > etat.fin) ?? restantes[0] ?? 1
    setAutres({ debut: String(debut), fin: String(etat.nbPages), erreur: null })
  }

  const lireAutres = () => {
    let erreur = erreurPlage(autres.debut, autres.fin, etat.nbPages)
    const nouvelles = erreur ? [] : pagesALire(autres.debut, autres.fin, etat.lues)
    if (!erreur && nouvelles.length === 0) erreur = { champ: 'debut', message: 'Choisis au moins une page.' }
    if (erreur) { setAutres({ ...autres, erreur }); return }
    setAutres(null)
    ouvrirEtLire({ ...etat, debut: Number(autres.debut), fin: Number(autres.fin), prochaine: Number(autres.debut) })
  }

  const recommencer = async () => {
    if (brouillons.length > 0 && !window.confirm('Effacer cet import ? Les produits pas encore créés seront perdus.')) return
    await memoire.effacerImport().catch(() => {})
    setEtat(null); setBrouillons([]); setIgnores([]); setMessage(''); setAutres(null); setLimite(PAR_ECRAN); setFiltre(false)
    setEtape('reglages')
  }

  const changerBrouillon = (id, patch) => setBrouillons((liste) => liste.map((b) => {
    if (b.id !== id) return b
    const nouveau = { ...b, ...patch }
    memoire.sauverProduit(nouveau).catch(() => {})
    return nouveau
  }))

  const repetes = doublons(brouillons, produits)
  const estCoche = (b) => b.importer ?? !repetes[b.id]
  const choisis = brouillons.filter(estCoche)
  const prets = choisis.filter(pretACreer)
  const sansPrix = prets.filter((b) => !(Number(b.prixVente) > 0)).length
  const aVerifier = brouillons.filter((b) => raisonsAVerifier(b).length > 0)
  const affiches = filtre ? aVerifier : brouillons

  const creer = async () => {
    arretDemande.current = false
    setEtape('creation')
    setCreation({ fait: 0, total: prets.length, crees: 0, echecs: [] })
    const resultat = await creerTous(supabase, prets, etat.reglages, {
      envoyer: (blob, couleur) => envoyerBlobProduit(supabase, blob, couleur),
      supprimerPhotos: (urls) => supprimerPhotosProduit(supabase, urls),
    }, {
      onProgres: (fait) => setCreation((c) => ({ ...c, fait })),
      // Créé : on le sort de la liste tout de suite, pour ne jamais le créer deux fois
      onCree: async (b) => {
        await memoire.retirerProduit(b.id).catch(() => {})
        setBrouillons((l) => l.filter((x) => x.id !== b.id))
      },
    })
    setCreation({ fait: prets.length, total: prets.length, crees: resultat.crees.length, echecs: resultat.echecs })
    setEtape('fin')
    onCrees()
  }

  const s = (n) => (n > 1 ? 's' : '')
  const reste = etat ? pagesALire(etat.prochaine, etat.fin, etat.lues) : []
  const total = etat ? intervalle(etat.debut, etat.fin).length : 0
  const position = etat ? Math.min(Math.max(progres.page - etat.debut + 1, 1), total) : 0

  return (
    <section aria-labelledby="titre-import" className="im">
      <style href="import-catalogue" precedence="default">{css}</style>
      <div className="page-head">
        <h1 id="titre-import" className="page-title">Importer un catalogue</h1>
        <button type="button" onClick={onFermer} className="btn-secondary" disabled={etape === 'creation'}>
          <Icone icone={ArrowLeft} taille={18} /> Retour à la liste
        </button>
      </div>

      {message && <p className="err" role="alert">{message}</p>}
      {etape === 'chargement' && <p role="status">Chargement…</p>}

      {etape === 'reglages' && (
        <ReglagesImport reglages={reglages} onReglages={changerReglages} produits={produits} taux={taux} onLancer={lancer} />
      )}

      {etape === 'lecture' && (
        <div className="im-bloc">
          <p role="status"><b>Page {position} / {total} (page {progres.page} du catalogue) · {brouillons.length} produit{s(brouillons.length)} trouvé{s(brouillons.length)}</b></p>
          <progress className="im-barre" max={total || 1} value={position - 1} />
          {progres.attente && <p className="im-note">L’IA demande de patienter, la lecture reprend toute seule.</p>}
          <p className="im-note">Laisse cette page ouverte.</p>
          <button type="button" className="btn-secondary im-large" onClick={() => { arretDemande.current = true; reveil.current?.() }}>Arrêter</button>
          <p className="im-note">Tu peux arrêter quand tu veux : les produits déjà lus sont gardés. Ils seront ajoutés au site quand tu cliqueras sur « Créer les brouillons ».</p>
        </div>
      )}

      {etape === 'verification' && etat && (
        <>
          <div className="im-bloc">
            <p><b>{etat.nom}</b> · {etat.lues.length} page{s(etat.lues.length)} lue{s(etat.lues.length)} sur {etat.nbPages} · {brouillons.length} produit{s(brouillons.length)}</p>
            {reste.length === 0 && <p className="im-note" role="status">Terminé : pages {etat.debut} à {etat.fin}.</p>}
            <div className="im-actions">
              {reste.length > 0 && (
                <button type="button" className="btn-primary" onClick={() => ouvrirEtLire(etat)}>Reprendre à la page {reste[0]}</button>
              )}
              {etat.nbPages > 1 && etat.lues.length < etat.nbPages && (
                <button type="button" className="btn-secondary" aria-expanded={!!autres}
                  onClick={() => (autres ? setAutres(null) : ouvrirAutres())}>
                  Lire d’autres pages de ce catalogue
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={recommencer}>Nouveau catalogue</button>
              <button type="button" className="btn-secondary" aria-pressed={filtre}
                onClick={() => { setFiltre(!filtre); setLimite(PAR_ECRAN) }}>
                À vérifier ({aVerifier.length})
              </button>
            </div>
          </div>

          {autres && (
            <div>
              <BlocPages nbPages={etat.nbPages} debut={autres.debut} fin={autres.fin} lues={etat.lues} erreur={autres.erreur}
                onChange={(p) => setAutres({ ...p, erreur: null })} />
              <button type="button" className="btn-primary im-large im-suite" onClick={lireAutres}>Lire ces pages</button>
            </div>
          )}

          {ignores.length > 0 && (
            <details className="im-bloc">
              <summary>{ignores.length} élément{s(ignores.length)} non repris</summary>
              <ul>{ignores.map((i, n) => <li key={n}>Page {i.page} · {i.reference} : {i.motif}</li>)}</ul>
            </details>
          )}
          {brouillons.length === 0 && <p className="im-note">Aucun produit à vérifier.</p>}

          {affiches.slice(0, limite).map((b) => (
            <CarteImport key={b.id} b={b} categorie={etat.reglages.categorie} doublon={repetes[b.id]} coche={estCoche(b)}
              onChange={(patch) => changerBrouillon(b.id, patch)} />
          ))}
          {affiches.length > limite && (
            <button type="button" className="btn-secondary im-large" onClick={() => setLimite(limite + PAR_ECRAN)}>
              Voir {Math.min(PAR_ECRAN, affiches.length - limite)} de plus
            </button>
          )}

          {brouillons.length > 0 && (
            <div className="im-pied">
              {choisis.length > prets.length && <p className="im-note">{choisis.length - prets.length} produit{s(choisis.length - prets.length)} coché{s(choisis.length - prets.length)} sans nom : ils ne seront pas créés.</p>}
              {prets.length > 0 && (
                <p className="im-note" role="status">
                  {prets.length} produit{s(prets.length)} ser{prets.length > 1 ? 'ont' : 'a'} créé{s(prets.length)} masqué{s(prets.length)}{sansPrix > 0 ? `, dont ${sansPrix} sans prix` : ''}.
                </p>
              )}
              <button type="button" className="btn-primary im-large" disabled={prets.length === 0} onClick={creer}>
                Créer {prets.length} brouillon{s(prets.length)}
              </button>
            </div>
          )}
        </>
      )}

      {etape === 'creation' && (
        <div className="im-bloc">
          <p role="status"><b>Création : {creation.fait} / {creation.total}</b></p>
          <progress className="im-barre" max={creation.total || 1} value={creation.fait} />
          <p className="im-note">Laisse cette page ouverte.</p>
        </div>
      )}

      {etape === 'fin' && (
        <div className="im-bloc">
          <p role="status"><b>{creation.crees} brouillon{s(creation.crees)} créé{s(creation.crees)}{creation.echecs.length > 0 ? ` · ${creation.echecs.length} en erreur` : ''}</b></p>
          {creation.echecs.length > 0 && (
            <details>
              <summary>Voir les erreurs</summary>
              <ul>{creation.echecs.map((e, n) => <li key={n}>{e.nom} ({e.reference || 'sans référence'}) : {e.motif}</li>)}</ul>
            </details>
          )}
          <div className="im-actions">
            <button type="button" className="btn-primary" onClick={onVoirBrouillons}>Voir les brouillons</button>
            <button type="button" className="btn-secondary" onClick={() => setEtape('verification')}>
              {brouillons.length > 0 ? 'Revenir aux produits restants' : 'Revenir au catalogue'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

const css = `
  .im { padding-bottom: 24px; }
  .im-zone { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; padding: 24px 16px; margin-bottom: 16px; border: 2px dashed ${C.line}; border-radius: 12px; background: ${C.white}; cursor: pointer; }
  .im-zone-on { border-color: ${C.ink}; background: ${C.sand}; }
  .im-zone:focus-within { border-color: ${C.ink}; }
  .im-zone small, .im-note, .im-ref, .im-achat { font-size: 14px; color: ${C.inkSoft}; }
  .im-fichier { font-weight: 700; overflow-wrap: anywhere; }
  .im-apercu { background: ${C.sand}; border-radius: 8px; padding: 12px; font-weight: 700; margin: 0 0 16px; }
  .im-large { width: 100%; }
  .im-suite { margin-bottom: 12px; }
  .im-pages { min-width: 0; }
  .im-pages legend { padding: 0 4px; margin: 0; }
  .im-pages .im-note { margin: 0 0 8px; }
  .im-pages .err { margin: 0 0 8px; }
  .im-deux { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
  .im-deux .input[aria-invalid="true"] { border-color: ${C.clay}; }
  .im-resume { font-weight: 700; margin: 12px 0 0; }
  .im-bloc, .im-carte { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 12px; margin-bottom: 12px; }
  .im-bloc summary { min-height: 44px; display: flex; align-items: center; cursor: pointer; font-weight: 700; }
  .im-barre { width: 100%; height: 12px; accent-color: ${C.ink}; }
  .im-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .im-actions [aria-pressed="true"] { border-color: ${C.ink}; background: ${C.sand}; }
  .im-carte-off { background: ${C.bgGrey}; }
  .im-carte-tete { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .im-doublon { background: #fbf0ee; border: 1px solid #efd4cf; border-radius: 8px; padding: 8px 12px; font-weight: 700; color: #a8453a; margin: 8px 0; }
  .im-badges { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
  .im-corps { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .im-champs { display: flex; flex-direction: column; gap: 6px; }
  .im-champs .label { margin: 4px 0 0; }
  .im-achat { margin: 4px 0 0; }
  .im-photo, .im-mini { display: flex; align-items: center; justify-content: center; overflow: hidden; border-radius: 8px; background: ${C.sand}; color: ${C.inkSoft}; }
  .im-photo { height: 280px; }
  .im-mini { height: 140px; }
  .im-photo img, .im-mini img { width: 100%; height: 100%; object-fit: contain; }
  .im-couleurs { list-style: none; padding: 0; margin: 12px 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .im-couleur { display: flex; flex-direction: column; gap: 6px; font-size: 14px; }
  .im-couleur .input { padding: 0 10px; }
  .im-couleur-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .im-couleur-actions button { padding: 0 10px; }
  .im-tailles { display: flex; flex-wrap: wrap; gap: 8px; }
  .im-pastille { min-height: 44px; min-width: 44px; padding: 0 14px; border-radius: 8px; border: 1.5px solid ${C.line}; background: ${C.white}; font-family: inherit; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; cursor: pointer; }
  .im-pastille-on { border-color: ${C.ink}; background: ${C.ink}; color: ${C.white}; }
  .im-pied { position: sticky; bottom: 0; background: ${C.bgGrey}; padding: 12px 0; z-index: 10; }
  @media (min-width: 700px) {
    .im-corps { grid-template-columns: 240px minmax(0, 1fr); }
    .im-couleurs { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
`
