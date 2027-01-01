'use client'

/* ─────────── app/admin/page.js ───────────
   Espace admin — pas de Header/Footer client (voir note du projet).
   Gate d'accès : réservé aux comptes avec role = 'admin'.

   Rôle de cette page = le "chef d'orchestre" :
   1. vérifie que tu es admin (lib/garde.js : login redemandé si accès direct par l'URL)
   2. charge les données UNE fois (produits + commandes + lignes de commande)
   3. affiche le bon écran selon l'onglet :
        Tableau de bord  → components/admin/Dashboard.js
        Produits         → components/admin/ListeProduits.js
        Formulaire       → components/admin/FormulaireProduit.js
        Commandes        → components/admin/Commandes.js
        Collaborateurs   → components/admin/Collaborateurs.js
*/

import { useState } from 'react'
import { LayoutDashboard, ClipboardList, Package, Users, Lock, ExternalLink, Star, Settings } from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Icone from '@/components/ui/Icone'
import { ChargementListe } from '@/components/ui/Squelette'
import { useGardeAcces } from '@/lib/garde'
import { supprimerPhotosProduit } from '@/lib/photos'
import { supprimerVideosStockage } from '@/lib/videos'
import { calculerVentes } from '@/lib/ventes'
import { peutPublier, messageErreurPrix, MESSAGE_PRIX_REQUIS } from '@/lib/produit'
import Dashboard from '@/components/admin/Dashboard'
import ListeProduits, { FILTRES_VIDES } from '@/components/admin/ListeProduits'
import FormulaireProduit from '@/components/admin/FormulaireProduit'
import Collaborateurs from '@/components/admin/Collaborateurs'
import Avis from '@/components/admin/Avis'
import Reglages from '@/components/admin/Reglages'
import Commandes from '@/components/admin/Commandes'
import ImportCatalogue from '@/components/admin/import/ImportCatalogue'

import { C } from '@/lib/theme'
import { useAuMontage } from '@/lib/hooks'
import Link from 'next/link'
import { NOM_BOUTIQUE } from '@/lib/config'
export default function Admin() {
  const supabase = createClient()

  /* ── Accès (redirection vers /login gérée par la garde) ── */
  const { etat, profil } = useGardeAcces(['admin'])
  const autorise = etat === 'ok'
  const prenom = profil?.prenom || ''

  /* ── Données ── */
  const [produits, setProduits] = useState([])
  const [commandes, setCommandes] = useState([])
  const [items, setItems] = useState([])
  const [chargementDonnees, setChargementDonnees] = useState(true)
  const [alerteDonnees, setAlerteDonnees] = useState('')
  const [avisEnAttente, setAvisEnAttente] = useState(0) // pastille de l'onglet Avis
  const [succes, setSucces] = useState('') // message après un enregistrement de produit

  /* ── Navigation ── */
  const [vue, setVue] = useState('dashboard') // 'dashboard' | 'commandes' | 'produits' | 'form' | 'collaborateurs' | 'import'
  const [produitEdite, setProduitEdite] = useState(null) // null = nouveau produit
  const [filtres, setFiltres] = useState(FILTRES_VIDES)

  /* ── Chargement des données ──
     Promise.all lance les 3 requêtes EN MÊME TEMPS au lieu de l'une après l'autre
     → la page s'affiche plus vite. */
  const chargerDonnees = async () => {
    setChargementDonnees(true)
    setAlerteDonnees('')

    const [resProduits, resCommandes, resItems] = await Promise.all([
      // Guichet réservé à l'admin : toutes les colonnes (prix d'achat compris), du plus récent au plus ancien
      supabase.rpc('produits_admin'),
      supabase.from('commandes').select('id, statut, ile, montant_total, created_at'),
      supabase.from('commande_items').select('commande_id, produit_id, quantite, prix_unitaire'),
    ])

    setProduits(resProduits.data || [])
    setCommandes(resCommandes.data || [])
    setItems(resItems.data || [])

    if (resCommandes.error || resItems.error) {
      setAlerteDonnees('Les ventes ne peuvent pas être lues. Vérifie que le SQL des droits admin sur les commandes a bien été lancé.')
    }
    setChargementDonnees(false)
  }

  /* Nombre d'avis qui attendent ta validation (si la liste ne se charge pas, on n'affiche simplement pas de pastille) */
  const chargerNbAvis = async () => {
    const { data, error } = await supabase.rpc('avis_admin', { p_statut: 'en_attente' })
    setAvisEnAttente(!error && Array.isArray(data) ? data.length : 0)
  }

  useAuMontage(() => { if (autorise) { chargerDonnees(); chargerNbAvis() } }, [autorise])

  /* Nombre de commandes qui attendent ton appel de confirmation (pastille sur l'onglet) */
  const aConfirmer = commandes.filter((c) => c.statut === 'recue').length

  /* Ventes de chaque produit depuis le début (pour la liste : "12 vendus", tri…) */
  const ventesParProduit = calculerVentes({ commandes, items, produits }).parProduit

  /* ── Navigation ── */
  const allerA = (nouvelleVue) => setVue(nouvelleVue)

  // Appelé par le tableau de bord : ouvre la liste avec des filtres déjà réglés
  const voirProduits = (filtresPartiels) => {
    setFiltres({ ...FILTRES_VIDES, ...filtresPartiels })
    setVue('produits')
  }

  /* Publier plusieurs brouillons d'un coup (par paquets : l'adresse de la requête reste courte) */
  const publier = async (ids) => {
    const avecPrix = ids.filter((id) => peutPublier(produits.find((p) => p.id === id)))
    const sansPrix = ids.length - avecPrix.length
    let publies = 0
    setSucces('')
    for (let i = 0; i < avecPrix.length; i += 100) {
      const paquet = avecPrix.slice(i, i + 100)
      const { error } = await supabase.from('produits').update({ actif: true }).in('id', paquet)
      if (error) { window.alert(messageErreurPrix(error) || 'La publication a échoué. Réessaie.'); break }
      publies += paquet.length
    }
    if (sansPrix > 0) {
      const s = (n) => (n > 1 ? 's' : '')
      setSucces(`${publies} produit${s(publies)} publié${s(publies)}. ${sansPrix} produit${s(sansPrix)} sans prix ${sansPrix > 1 ? 'sont restés masqués' : 'est resté masqué'}.`)
    }
    await chargerDonnees()
  }

  const ouvrirAjout = () => { setProduitEdite(null); setVue('form') }
  const ouvrirEdition = (p) => { setProduitEdite(p); setVue('form') }
  const fermerFormulaire = () => setVue('produits')
  const apresEnregistrement = (texte) => {
    setVue('produits')
    setSucces(texte || 'Produit enregistré.')
    window.scrollTo({ top: 0 })
    chargerDonnees()
  }

  /* ── Actions sur un produit ── */
  const toggleActif = async (p) => {
    if (!p.actif && !peutPublier(p)) { window.alert(MESSAGE_PRIX_REQUIS); return }
    const { error } = await supabase.from('produits').update({ actif: !p.actif }).eq('id', p.id)
    if (error) window.alert(messageErreurPrix(error) || 'La modification a échoué. Réessaie.')
    chargerDonnees()
  }

  const supprimer = async (p) => {
    if (!window.confirm(`Supprimer « ${p.nom} » ? Cette action est définitive.`)) return

    const { error } = await supabase.from('produits').delete().eq('id', p.id)
    if (error) {
      // 23503 = le produit figure dans une commande (clé étrangère) → la base refuse
      window.alert(error.code === '23503'
        ? 'Ce produit ne peut pas être supprimé, car il figure dans des commandes. Clique plutôt sur « Masquer » : il disparaîtra du site sans effacer l’historique.'
        : 'La suppression a échoué. Réessaie, ou masque le produit.')
      return
    }
    await supprimerPhotosProduit(supabase, p.images || [])
    await supprimerVideosStockage(supabase, p.videos || []).catch(() => {})
    chargerDonnees()
  }

  const deconnexion = async () => {
    await supabase.auth.signOut()
    window.location.href = '/'
  }

  /* ═══════════ Chargement ═══════════ */
  if (etat === 'verification') {
    return (
      <div className="app">
        <style>{css}</style>
        <div className="state"><ChargementListe nb={2} hauteur={72} /></div>
      </div>
    )
  }

  /* ═══════════ Accès refusé ═══════════ */
  if (!autorise) {
    return (
      <div className="app">
        <style>{css}</style>
        <div className="refuse-box">
          <div className="refuse-emoji"><Icone icone={Lock} taille={32} /></div>
          <h1 className="refuse-title">Accès réservé</h1>
          <p className="refuse-sub">Cette page est réservée aux administrateurs de {NOM_BOUTIQUE}.</p>
          <Link href="/" className="refuse-btn">Retour à l&apos;accueil</Link>
        </div>
      </div>
    )
  }

  /* ═══════════ Espace admin ═══════════ */
  const ongletActif = vue === 'form' || vue === 'import' ? 'produits' : vue

  return (
    <div className="app">
      <style>{css}</style>

      {/* ── Barre admin (distincte du site client) ── */}
      <header className="admin-header">
        <div className="admin-header-inner">
          <div className="admin-brand">
            <img src="/logo.png" alt={NOM_BOUTIQUE} className="admin-logo" />
            <div>
              <div className="admin-title">Espace Admin</div>
              <div className="admin-sub">Connecté en tant que {prenom || 'admin'}</div>
            </div>
          </div>
          <div className="admin-actions">
            <Link href="/" className="admin-link">Voir le site <Icone icone={ExternalLink} taille={16} /></Link>
            <button onClick={deconnexion} className="admin-logout">Déconnexion</button>
          </div>
        </div>

        {/* ── Onglets ── */}
        <nav className="admin-tabs" aria-label="Sections de l'admin">
          <div className="admin-tabs-inner">
            <button
              onClick={() => allerA('dashboard')}
              aria-current={ongletActif === 'dashboard' ? 'page' : undefined}
              className={`admin-tab ${ongletActif === 'dashboard' ? 'admin-tab-on' : ''}`}
            >
              <Icone icone={LayoutDashboard} taille={18} /> Tableau de bord
            </button>
            <button
              onClick={() => allerA('commandes')}
              aria-current={ongletActif === 'commandes' ? 'page' : undefined}
              className={`admin-tab ${ongletActif === 'commandes' ? 'admin-tab-on' : ''}`}
            >
              <Icone icone={ClipboardList} taille={18} /> Commandes
              {aConfirmer > 0 && <span className="admin-tab-nb admin-tab-alerte">{aConfirmer}</span>}
            </button>
            <button
              onClick={() => allerA('produits')}
              aria-current={ongletActif === 'produits' ? 'page' : undefined}
              className={`admin-tab ${ongletActif === 'produits' ? 'admin-tab-on' : ''}`}
            >
              <Icone icone={Package} taille={18} /> Produits <span className="admin-tab-nb">{produits.length}</span>
            </button>
            <button
              onClick={() => allerA('collaborateurs')}
              aria-current={ongletActif === 'collaborateurs' ? 'page' : undefined}
              className={`admin-tab ${ongletActif === 'collaborateurs' ? 'admin-tab-on' : ''}`}
            >
              <Icone icone={Users} taille={18} /> Collaborateurs
            </button>
            <button
              onClick={() => allerA('avis')}
              aria-current={ongletActif === 'avis' ? 'page' : undefined}
              className={`admin-tab ${ongletActif === 'avis' ? 'admin-tab-on' : ''}`}
            >
              <Icone icone={Star} taille={18} /> Avis
              {avisEnAttente > 0 && <span className="admin-tab-nb admin-tab-alerte">{avisEnAttente}</span>}
            </button>
            <button
              onClick={() => allerA('reglages')}
              aria-current={ongletActif === 'reglages' ? 'page' : undefined}
              className={`admin-tab ${ongletActif === 'reglages' ? 'admin-tab-on' : ''}`}
            >
              <Icone icone={Settings} taille={18} /> Réglages
            </button>
          </div>
        </nav>
      </header>

      <main className="wrap">
        {alerteDonnees && <p role="alert" className="err">{alerteDonnees}</p>}
        {succes && vue === 'produits' && (
          <p role="status" className="admin-succes">
            <span>{succes}</span>
            <button onClick={() => setSucces('')} className="admin-succes-fermer" aria-label="Fermer le message">OK</button>
          </p>
        )}

        {vue === 'reglages' ? (
          <Reglages />
        ) : vue === 'avis' ? (
          <Avis onChange={chargerNbAvis} />
        ) : vue === 'collaborateurs' ? (
          <Collaborateurs />
        ) : vue === 'commandes' ? (
          <Commandes onChange={chargerDonnees} />
        ) : chargementDonnees && produits.length === 0 && vue !== 'import' ? (
          <div className="state"><ChargementListe nb={3} hauteur={96} /></div>
        ) : vue === 'dashboard' ? (
          <Dashboard
            produits={produits}
            onOuvrirExistant={ouvrirEdition}
            commandes={commandes}
            items={items}
            onVoirProduits={voirProduits}
            onActualiser={chargerDonnees}
          />
        ) : vue === 'produits' ? (
          <ListeProduits
            produits={produits}
            ventesParProduit={ventesParProduit}
            filtres={filtres}
            setFiltres={setFiltres}
            onAjouter={ouvrirAjout}
            onModifier={ouvrirEdition}
            onToggleActif={toggleActif}
            onSupprimer={supprimer}
            onImporter={() => setVue('import')}
            onPublier={publier}
          />
        ) : vue === 'import' ? (
          <ImportCatalogue
            produits={produits}
            onFermer={fermerFormulaire}
            onCrees={chargerDonnees}
            onVoirBrouillons={() => voirProduits({ statut: 'masques' })}
          />
        ) : (
          <FormulaireProduit
            // key : force un formulaire "neuf" quand on change de produit
            key={produitEdite ? produitEdite.id : 'nouveau'}
            produit={produitEdite}
            produits={produits}
            onAnnuler={fermerFormulaire}
            onEnregistre={apresEnregistrement}
          />
        )}

      </main>
    </div>
  )
}

/* ─────────── CSS ───────────
   Ici : uniquement le style COMMUN à tout l'admin (barre, onglets, boutons, champs).
   Chaque composant (Dashboard, ListeProduits, FormulaireProduit) apporte son propre style. */
const css = `
  * { box-sizing: border-box; }

  .app {
    background: ${C.bgGrey}; min-height: 100vh;
    font-family: var(--font-jakarta), system-ui, sans-serif;
    color: ${C.inkDeep};
  }

  .state { padding: 24px 0; color: ${C.inkSoft}; font-size: 15px; }

  /* ── Accès refusé ── */
  .refuse-box { max-width: 420px; margin: 64px auto; text-align: center; padding: 16px; color: ${C.inkSoft}; }
  .refuse-emoji { margin-bottom: 16px; }
  .refuse-title { font-size: 24px; font-weight: 800; margin: 0 0 8px; color: ${C.inkDeep}; }
  .refuse-sub { font-size: 16px; color: ${C.inkSoft}; margin: 0 0 24px; line-height: 1.5; }
  .refuse-btn {
    display: inline-flex; align-items: center; min-height: 44px; background: ${C.ink}; color: ${C.white}; text-decoration: none;
    padding: 0 24px; border-radius: 8px; font-weight: 700; font-size: 15px;
  }

  /* ── Barre admin ── */
  .admin-header { background: ${C.inkDeep}; position: sticky; top: 0; z-index: 30; }
  .admin-header-inner {
    max-width: 1100px; margin: 0 auto; padding: 12px 16px 8px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .admin-brand { display: flex; align-items: center; gap: 12px; }
  .admin-logo { width: 40px; height: 40px; object-fit: contain; background: ${C.white}; border-radius: 8px; padding: 4px; }
  .admin-title { font-size: 16px; font-weight: 800; color: ${C.white}; }
  .admin-sub { font-size: 14px; color: rgba(255,255,255,0.75); }
  .admin-actions { display: flex; align-items: center; gap: 8px; }
  .admin-link {
    font-size: 14px; color: ${C.white}; text-decoration: underline; font-weight: 600;
    min-height: 44px; display: inline-flex; align-items: center; gap: 4px; padding: 0 8px;
  }
  .admin-logout {
    background: rgba(255,255,255,0.12); border: none; color: ${C.white}; cursor: pointer;
    min-height: 44px; padding: 0 16px; border-radius: 8px; font-size: 14px; font-weight: 600; font-family: inherit;
  }
  .admin-logout:hover { background: rgba(255,255,255,0.2); }

  /* ── Onglets ── */
  .admin-tabs-inner {
    max-width: 1100px; margin: 0 auto; padding: 0 8px;
    display: flex; gap: 4px; overflow-x: auto;
  }
  .admin-tab {
    background: none; border: none; cursor: pointer; font-family: inherit;
    font-size: 15px; font-weight: 700; color: rgba(255,255,255,0.75);
    min-height: 48px; padding: 0 12px; border-bottom: 3px solid transparent; white-space: nowrap;
    display: inline-flex; align-items: center; gap: 8px;
  }
  .admin-tab:hover { color: ${C.white}; }
  .admin-tab-on { color: ${C.white}; border-bottom-color: ${C.white}; }
  .admin-tab-nb {
    font-size: 13px; background: rgba(255,255,255,0.18); padding: 2px 8px; border-radius: 6px;
  }
  .admin-tab-alerte { background: ${C.clay}; color: ${C.white}; font-weight: 800; }

  .wrap { max-width: 1100px; margin: 0 auto; padding: 24px 16px 48px; }

  /* ── Éléments communs utilisés par tous les composants admin ── */
  .page-head {
    display: flex; align-items: flex-start; justify-content: space-between;
    gap: 12px; margin-bottom: 16px; flex-wrap: wrap;
  }
  .admin-succes {
    display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 16px;
    background: #eaf5ef; border: 1px solid #bfdccd; color: #1f5a3c; border-radius: 8px; padding: 8px 8px 8px 16px;
    font-size: 15px; font-weight: 700;
  }
  .admin-succes-fermer { min-height: 44px; min-width: 44px; background: none; border: none; cursor: pointer; font-family: inherit; font-weight: 800; color: inherit; }
  .page-title { font-size: 24px; font-weight: 800; color: ${C.inkDeep}; margin: 0; }
  .page-sub { font-size: 15px; color: ${C.inkSoft}; margin: 4px 0 0; }

  .btn-primary, .btn-secondary {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    min-height: 44px; padding: 0 16px; border-radius: 8px; cursor: pointer;
    font-size: 15px; font-weight: 700; font-family: inherit; white-space: nowrap; text-decoration: none;
  }
  .btn-primary { background: ${C.ink}; color: ${C.white}; border: none; }
  .btn-primary:hover { background: ${C.inkDeep}; }
  .btn-primary:disabled { background: ${C.line}; color: ${C.inkSoft}; cursor: not-allowed; }
  .btn-secondary { background: ${C.white}; color: ${C.inkDeep}; border: 1.5px solid ${C.line}; }
  .btn-secondary:hover { border-color: ${C.inkSoft}; }

  .field { margin-bottom: 16px; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .label { display: block; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; margin-bottom: 8px; }
  .optional { font-weight: 500; color: ${C.inkSoft}; font-size: 14px; }

  .input {
    width: 100%; padding: 0 16px; min-height: 48px; border-radius: 8px;
    border: 1.5px solid ${C.line}; background: ${C.sand}; font-size: 16px; font-family: inherit;
    color: ${C.inkDeep}; outline: none;
  }
  .input:focus { border-color: ${C.ink}; background: ${C.white}; }
  .textarea { height: auto; padding: 12px 16px; resize: vertical; }

  .checkbox-row { display: flex; align-items: center; gap: 12px; min-height: 44px; font-size: 15px; color: ${C.inkDeep}; cursor: pointer; }
  .checkbox-row input { width: 20px; height: 20px; cursor: pointer; accent-color: ${C.ink}; }

  .err {
    font-size: 15px; color: #a8453a; background: #fbf0ee; border: 1px solid #efd4cf;
    border-radius: 8px; padding: 12px 16px; margin: 0 0 16px; line-height: 1.45;
  }

  @media (max-width: 700px) {
    .row { grid-template-columns: 1fr; }
    .admin-sub { display: none; }
  }
`
