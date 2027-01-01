'use client'

/* ─────────── components/admin/ListeProduits.js ───────────
   Liste des produits de l'admin, avec recherche, filtres et tri.

   Les filtres sont gardés par la PAGE (props filtres / setFiltres) et pas ici :
   comme ça, le tableau de bord peut ouvrir cette liste déjà filtrée
   (ex : bouton "Voir" sur "3 produits sans photo").
*/

import { useState } from 'react'
import { Search, Pencil, Trash2, Plus, Package, FileUp } from 'lucide-react'
import ProduitImage from '@/components/ProduitImage'
import Icone from '@/components/ui/Icone'
import EtatVide from '@/components/ui/EtatVide'
import Badge from '@/components/ui/Badge'
import { CATEGORIES, formatKMF, prixPieceEnLot, normaliserTexte, peutPublier, livraisonIncluse } from '@/lib/produit'

import { C } from '@/lib/theme'
/* Valeurs "rien de filtré". Exportée pour que la page puisse s'en servir. */
export const FILTRES_VIDES = {
  texte: '',
  categorie: 'Toutes',
  statut: 'tous',        // 'tous' | 'en_ligne' | 'masques' | 'sans_prix'
  sansPhoto: false,
  avecLot: false,
  jamaisVendu: false,
  tri: 'recents',        // voir TRIS ci-dessous
}

const TRIS = [
  { id: 'recents', label: 'Plus récents' },
  { id: 'vendus', label: 'Plus vendus' },
  { id: 'prix_asc', label: 'Prix croissant' },
  { id: 'prix_desc', label: 'Prix décroissant' },
  { id: 'nom', label: 'Nom (A → Z)' },
]

export default function ListeProduits({
  produits, ventesParProduit, filtres, setFiltres,
  onAjouter, onModifier, onToggleActif, onSupprimer, onImporter, onPublier,
}) {
  const [coches, setCoches] = useState(() => new Set()) // brouillons à publier
  const [publication, setPublication] = useState(false)

  /* Petit raccourci : changer UN filtre en gardant les autres */
  const changer = (cle, valeur) => setFiltres({ ...filtres, [cle]: valeur })

  const piecesVendues = (p) => ventesParProduit[p.id]?.pieces || 0

  /* ── 1. Filtrer ── */
  const recherche = normaliserTexte(filtres.texte)

  const filtres_ok = (p, ignorerStatut = false) => {
    if (recherche && !normaliserTexte(`${p.nom} ${p.description || ''}`).includes(recherche)) return false
    if (filtres.categorie !== 'Toutes' && p.categorie !== filtres.categorie) return false
    if (!ignorerStatut && filtres.statut === 'en_ligne' && !p.actif) return false
    if (!ignorerStatut && filtres.statut === 'masques' && p.actif) return false
    if (!ignorerStatut && filtres.statut === 'sans_prix' && peutPublier(p)) return false
    if (filtres.sansPhoto && p.images && p.images.length > 0) return false
    if (filtres.avecLot && !p.prix_gros) return false
    if (filtres.jamaisVendu && piecesVendues(p) > 0) return false
    return true
  }

  const resultats = produits.filter((p) => filtres_ok(p))

  /* ── 2. Trier ── (on copie avec [...] pour ne pas modifier la liste d'origine) */
  const tries = [...resultats].sort((a, b) => {
    switch (filtres.tri) {
      case 'vendus': return piecesVendues(b) - piecesVendues(a)
      // Les produits sans prix vont à la fin, dans les deux sens
      case 'prix_asc': return peutPublier(b) - peutPublier(a) || Number(a.prix_detail) - Number(b.prix_detail)
      case 'prix_desc': return peutPublier(b) - peutPublier(a) || Number(b.prix_detail) - Number(a.prix_detail)
      case 'nom': return (a.nom || '').localeCompare(b.nom || '', 'fr')
      default: return new Date(b.created_at) - new Date(a.created_at)
    }
  })

  /* Compteurs affichés sur les boutons de statut (avec les autres filtres appliqués) */
  const baseStatut = produits.filter((p) => filtres_ok(p, true))
  const compteurs = {
    tous: baseStatut.length,
    en_ligne: baseStatut.filter((p) => p.actif).length,
    masques: baseStatut.filter((p) => !p.actif).length,
    sans_prix: baseStatut.filter((p) => !peutPublier(p)).length,
  }

  /* Publier en lot : seulement dans la vue « Brouillons » */
  const enBrouillons = filtres.statut === 'masques'
  const selection = enBrouillons ? resultats.filter((p) => !p.actif && coches.has(p.id)) : []
  const tousCoches = tries.length > 0 && tries.every((p) => coches.has(p.id))
  const cocher = (id) => setCoches((c) => { const s = new Set(c); if (!s.delete(id)) s.add(id); return s })
  const publier = async () => {
    setPublication(true)
    await onPublier(selection.map((p) => p.id))
    setCoches(new Set())
    setPublication(false)
  }

  const filtresActifs = JSON.stringify({ ...filtres, tri: 'recents' }) !== JSON.stringify(FILTRES_VIDES)

  return (
    <section aria-labelledby="titre-produits">
      <style href="admin-liste" precedence="default">{css}</style>

      <div className="page-head">
        <div>
          <h1 id="titre-produits" className="page-title">Produits</h1>
          <p className="page-sub">{produits.length} produit{produits.length > 1 ? 's' : ''} au total</p>
        </div>
        <div className="lf-actions">
          <button onClick={onImporter} className="btn-secondary"><Icone icone={FileUp} taille={18} /> Importer un catalogue</button>
          <button onClick={onAjouter} className="btn-primary"><Icone icone={Plus} taille={18} /> Ajouter un produit</button>
        </div>
      </div>

      {/* ════════ FILTRES ════════ */}
      <div className="lf-box">
        {/* Recherche */}
        <div className="lf-search">
          <span className="lf-search-icone"><Icone icone={Search} taille={18} /></span>
          <input
            type="search"
            className="input lf-search-input"
            placeholder="Rechercher un produit…"
            aria-label="Rechercher un produit"
            value={filtres.texte}
            onChange={(e) => changer('texte', e.target.value)}
          />
        </div>

        <div className="lf-ligne">
          {/* Statut : 3 choix exclusifs → boutons segmentés */}
          <div className="lf-segment" role="group" aria-label="Statut">
            {[
              { id: 'tous', label: 'Tous' },
              { id: 'en_ligne', label: 'En ligne' },
              { id: 'masques', label: 'Brouillons' },
              { id: 'sans_prix', label: 'Sans prix' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => changer('statut', s.id)}
                aria-pressed={filtres.statut === s.id}
                className={`lf-seg ${filtres.statut === s.id ? 'lf-seg-on' : ''}`}
              >
                {s.label} <span className="lf-seg-nb">{compteurs[s.id]}</span>
              </button>
            ))}
          </div>

          <select
            className="input lf-select"
            aria-label="Catégorie"
            value={filtres.categorie}
            onChange={(e) => changer('categorie', e.target.value)}
          >
            <option value="Toutes">Toutes les catégories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <select
            className="input lf-select"
            aria-label="Trier par"
            value={filtres.tri}
            onChange={(e) => changer('tri', e.target.value)}
          >
            {TRIS.map((t) => <option key={t.id} value={t.id}>Tri : {t.label}</option>)}
          </select>
        </div>

        {/* Filtres oui/non → petites puces qu'on allume/éteint */}
        <div className="lf-chips">
          {[
            { cle: 'sansPhoto', label: 'Sans photo' },
            { cle: 'avecLot', label: 'Vendu par lot' },
            { cle: 'jamaisVendu', label: 'Jamais vendu' },
          ].map((c) => (
            <button
              key={c.cle}
              onClick={() => changer(c.cle, !filtres[c.cle])}
              aria-pressed={filtres[c.cle]}
              className={`lf-chip ${filtres[c.cle] ? 'lf-chip-on' : ''}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Résumé des résultats */}
      <div className="lf-resume" aria-live="polite">
        <span>
          {tries.length} produit{tries.length > 1 ? 's' : ''}
          {filtresActifs && ` sur ${produits.length}`}
        </span>
        {filtresActifs && (
          <button onClick={() => setFiltres(FILTRES_VIDES)} className="lf-reset">
            Effacer les filtres
          </button>
        )}
      </div>

      {enBrouillons && tries.length > 0 && (
        <div className="lf-publier">
          <label className="checkbox-row">
            <input type="checkbox" checked={tousCoches}
              onChange={() => setCoches(tousCoches ? new Set() : new Set(tries.map((p) => p.id)))} />
            <span>Tout cocher</span>
          </label>
          <button type="button" className="btn-primary" disabled={selection.length === 0 || publication} onClick={publier}>
            {publication ? 'Publication…' : `Publier${selection.length > 0 ? ` (${selection.length})` : ''}`}
          </button>
        </div>
      )}

      {/* ════════ LISTE ════════ */}
      {produits.length === 0 ? (
        <EtatVide icone={Package} texte="Aucun produit pour l'instant." action={{ label: 'Ajouter ton premier produit', onClick: onAjouter }} />
      ) : tries.length === 0 ? (
        <EtatVide icone={Search} texte="Aucun produit ne correspond à ces filtres." action={{ label: 'Effacer les filtres', onClick: () => setFiltres(FILTRES_VIDES) }} />
      ) : (
        <div className="liste">
          {tries.map((p) => {
            const vendus = piecesVendues(p)
            return (
              <div key={p.id} className={`ligne-produit ${!p.actif ? 'ligne-inactive' : ''}`}>
                <div className="lp-thumb">
                  <ProduitImage produit={p} emojiSize={24} />
                </div>
                {enBrouillons && (
                  <label className="lp-coche">
                    <input type="checkbox" checked={coches.has(p.id)} onChange={() => cocher(p.id)} aria-label={`Choisir ${p.nom}`} />
                    <span>Publier</span>
                  </label>
                )}

                <div className="lp-main">
                  <div className="lp-nom">{p.nom}</div>
                  <div className="lp-meta">
                    {p.categorie} · {p.origine}
                    {p.prix_gros && <span className="lp-gros"> · Lot de {p.qte_min_gros}</span>}
                  </div>
                  <div className="lp-tags">
                    <span className={vendus > 0 ? 'lp-vendus' : 'lp-zero'}>
                      {vendus > 0 ? `${vendus} vendu${vendus > 1 ? 's' : ''}` : 'Jamais vendu'}
                    </span>
                    {(!p.images || p.images.length === 0) && <span className="lp-sans-photo">Sans photo</span>}
                    {p.mode_paiement === 'avance' && <Badge ton="or">Avance {formatKMF(p.avance_unitaire)} KMF</Badge>}
                    {p.mode_paiement === 'integral' && <Badge ton="or">Paiement complet</Badge>}
                  </div>
                </div>

                <div className="lp-prix">
                  {peutPublier(p) ? <b>{formatKMF(p.prix_detail)} KMF</b> : <Badge ton="or">Prix à renseigner</Badge>}
                  {!livraisonIncluse(p) && <span className="lp-prix-gros"><Badge ton="or">Livraison en plus</Badge></span>}
                  {p.prix_gros && (
                    <span className="lp-prix-gros">en lot : {formatKMF(prixPieceEnLot(p))} KMF/pièce</span>
                  )}
                </div>

                <button onClick={() => onToggleActif(p)} className={`lp-statut ${p.actif ? 'statut-on' : 'statut-off'}`}
                  aria-label={p.actif ? `${p.nom} est en ligne, cliquer pour masquer` : `${p.nom} est en brouillon, cliquer pour mettre en ligne`}>
                  {p.actif ? 'En ligne' : 'Brouillon'}
                </button>

                <div className="lp-actions">
                  <button onClick={() => onModifier(p)} className="lp-btn"><Icone icone={Pencil} taille={18} /> Modifier</button>
                  <button onClick={() => onSupprimer(p)} className="lp-btn lp-btn-danger" aria-label={`Supprimer ${p.nom}`}><Icone icone={Trash2} taille={18} /></button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

/* ─────────── CSS (préfixes lf- pour les filtres, lp- pour les lignes) ─────────── */
const css = `
  /* ── Filtres ── */
  .lf-box {
    background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 16px;
    display: flex; flex-direction: column; gap: 12px; margin-bottom: 12px;
  }
  .lf-search { position: relative; }
  .lf-search-icone { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); display: flex; color: ${C.inkSoft}; }
  .lf-search-input { padding-left: 44px; }

  .lf-ligne { display: flex; flex-wrap: wrap; gap: 12px; }
  .lf-select { flex: 1 1 180px; width: auto; }

  .lf-segment {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); background: ${C.sand}; border-radius: 8px; padding: 4px; gap: 4px;
    flex: 1 1 100%;
  }
  .lf-seg {
    flex: 1; border: none; background: none; cursor: pointer; font-family: inherit;
    font-size: 15px; font-weight: 600; color: ${C.inkSoft};
    min-height: 44px; padding: 0 8px; border-radius: 6px; white-space: nowrap;
  }
  .lf-seg-on { background: ${C.white}; color: ${C.inkDeep}; }
  .lf-seg-nb { font-size: 14px; color: ${C.inkSoft}; font-weight: 700; margin-left: 4px; }

  .lf-chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .lf-chip {
    border: 1.5px solid ${C.line}; background: ${C.white}; cursor: pointer; font-family: inherit;
    font-size: 15px; font-weight: 600; color: ${C.inkDeep};
    min-height: 44px; padding: 0 16px; border-radius: 8px;
  }
  .lf-chip-on { border-color: ${C.ink}; background: ${C.ink}; color: ${C.white}; }

  .lf-resume {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    font-size: 15px; color: ${C.inkSoft}; margin: 0 0 12px;
  }
  .lf-reset {
    background: none; border: none; cursor: pointer; font-family: inherit;
    font-size: 15px; font-weight: 700; color: ${C.clay}; min-height: 44px; padding: 0 8px; text-decoration: underline;
  }

  .lf-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .lf-publier { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; position: sticky; bottom: 0; }
  .lp-coche { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 700; cursor: pointer; }
  .lp-coche input { width: 22px; height: 22px; accent-color: ${C.ink}; }

  /* ── Liste ── */
  .liste { display: flex; flex-direction: column; gap: 12px; }
  .ligne-produit {
    background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 12px;
    display: grid; grid-template-columns: 64px 1fr auto auto auto; gap: 16px; align-items: center;
  }
  .ligne-inactive { background: ${C.bgGrey}; }
  .ligne-inactive .lp-thumb, .ligne-inactive .lp-main { opacity: 0.6; }

  .lp-thumb {
    width: 64px; height: 64px; border-radius: 8px; overflow: hidden;
    background: ${C.sand}; display: flex; align-items: center; justify-content: center;
  }
  .lp-main { min-width: 0; }
  .lp-nom { font-size: 16px; font-weight: 700; color: ${C.inkDeep}; overflow-wrap: anywhere; }
  .lp-meta { font-size: 14px; color: ${C.inkSoft}; margin-top: 4px; }
  .lp-gros { color: ${C.ink}; font-weight: 600; }
  .lp-tags { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; font-size: 14px; font-weight: 600; }
  .lp-vendus { color: #2c6e4d; }
  .lp-zero { color: ${C.inkSoft}; }
  .lp-sans-photo { color: ${C.clay}; }

  .lp-prix { text-align: right; white-space: nowrap; }
  .lp-prix b { font-size: 16px; color: ${C.clay}; }
  .lp-prix-gros { display: block; font-size: 14px; color: ${C.inkSoft}; margin-top: 2px; }

  .lp-statut {
    border: none; cursor: pointer; min-height: 44px; padding: 0 16px; border-radius: 8px;
    font-size: 15px; font-weight: 700; font-family: inherit; white-space: nowrap;
  }
  .statut-on { background: #e6f3ec; color: #2c6e4d; }
  .statut-off { background: ${C.line}; color: ${C.inkDeep}; }

  .lp-actions { display: flex; gap: 8px; }
  .lp-btn {
    background: ${C.white}; border: 1.5px solid ${C.line}; cursor: pointer; min-height: 44px; min-width: 44px; padding: 0 12px;
    border-radius: 8px; font-size: 15px; font-weight: 600; color: ${C.inkDeep}; font-family: inherit;
    white-space: nowrap; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  }
  .lp-btn:hover { border-color: ${C.inkSoft}; }
  .lp-btn-danger { color: ${C.clay}; }
  .lp-btn-danger:hover { background: #fbf0ee; border-color: #e9c9c4; }

  @media (min-width: 800px) {
    .lf-segment { display: flex; flex: 0 0 auto; }
  }

  @media (max-width: 700px) {
    .ligne-produit { grid-template-columns: 64px 1fr; }
    .lp-prix, .lp-statut, .lp-actions { grid-column: 1 / -1; }
    .lp-prix { text-align: left; }
    .lp-statut { justify-self: start; }
    .lp-actions { justify-content: flex-start; }
  }
`