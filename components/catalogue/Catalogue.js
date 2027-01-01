'use client'

/* ─────────── components/catalogue/Catalogue.js ───────────
   Le catalogue de l'accueil, organisé comme Amazon / Jumia :
   Pour qui ? → Catégorie → Type (avec icônes) → Marque / Prix, tri, filtres actifs en puces.
   Les filtres vivent dans l'adresse (/?cat=Tech&type=Téléphones&marque=Samsung) : on peut la partager.
   Le filtrage se fait côté base, par pages de 24 produits (jamais tout le catalogue dans le navigateur).
*/

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Truck, Banknote, Clock, Search, SlidersHorizontal, X, Smartphone, Tablet, Laptop, Gamepad2, Camera, Headphones,
  Watch, Tv, Cable, Sofa, CookingPot, Refrigerator, Lamp, BedDouble, Package, Car, Bike,
} from 'lucide-react'
import { createClient } from '@/lib/supabase-browser'
import Footer from '@/components/Footer'
import Header from '@/components/Header'
import ProductCard from '@/components/ProductCard'
import BarreNavMobile from '@/components/BarreNavMobile'
import Icone from '@/components/ui/Icone'
import EtatVide, { EtatErreur } from '@/components/ui/EtatVide'
import { Squelette } from '@/components/ui/Squelette'
import PanneauFiltres from '@/components/catalogue/PanneauFiltres'
import AlerteAge from '@/components/catalogue/AlerteAge'
import { categorieAvecPublic, categorieCanonique, formatKMF, CATEGORIE_ADULTE } from '@/lib/produit'
import {
  categoriesVisibles, lireFiltres, versAdresse, FILTRES_VIDES, nombreFiltres, appliquerFiltres, appliquerTri,
  calculerFacettes, correspondALaRecherche, titreDuRayon, TAILLE_PAGE, TRIS,
} from '@/lib/catalogue'
import { useAge } from '@/lib/age'
import { TEXTE_GLOBAL, TEXTE_GLOBAL_DETAIL } from '@/lib/paiement'
import { DELAI_LIVRAISON } from '@/lib/config'
import { C } from '@/lib/theme'
import { useAuMontage } from '@/lib/hooks'

const COLONNES = 'id, nom, description, categorie, sous_categorie, marque, public_cible, origine, prix_detail, prix_barre, prix_gros, qte_min_gros, mode_paiement, avance_unitaire, livraison_incluse, images, created_at'
const CATEGORIES_TOUTES = categoriesVisibles()
const PUBLICS_ONGLETS = [{ valeur: 'tout', label: 'Tout' }, { valeur: 'femme', label: 'Femme' }, { valeur: 'homme', label: 'Homme' }, { valeur: 'enfant', label: 'Enfant' }]

/* Icône de chaque type connu ; un type créé par l'admin reçoit l'icône générique de sa catégorie */
const ICONES_TYPES = {
  'Téléphones': Smartphone, 'Tablettes': Tablet, 'Ordinateurs': Laptop, 'Consoles et jeux vidéo': Gamepad2,
  'Caméras et photo': Camera, 'Audio et écouteurs': Headphones, 'Montres connectées': Watch, 'TV et vidéo': Tv,
  'Accessoires tech': Cable, 'Meubles': Sofa, 'Ustensiles de cuisine': CookingPot, 'Électroménager': Refrigerator,
  'Décoration': Lamp, 'Linge de maison': BedDouble, 'Rangement': Package,
  'Voiture': Car, 'Moto': Bike, 'Scooter': Bike, 'Pièces et accessoires': Package,
}
const iconeDuType = (type) => ICONES_TYPES[type] || Package

export default function Catalogue() {
  const supabase = createClient()
  const router = useRouter()

  const [user, setUser] = useState(null)
  const [filtres, setFiltres] = useState(FILTRES_VIDES)
  const [pret, setPret] = useState(false)             // l'adresse a été lue
  const [produits, setProduits] = useState([])
  const [total, setTotal] = useState(0)
  const [facettes, setFacettes] = useState({ types: [], marques: [] })
  const [lignesFacettes, setLignesFacettes] = useState([])
  const [chargement, setChargement] = useState(true)
  const [chargementPlus, setChargementPlus] = useState(false)
  const [erreur, setErreur] = useState(false)
  const [panneauOuvert, setPanneauOuvert] = useState(false)
  const [age, confirmerAgeSession] = useAge()
  const [presentes, setPresentes] = useState(null) // catégories qui ont au moins un produit visible (null = pas encore connu)

  useAuMontage(async () => {
    const { data: { user: u } } = await supabase.auth.getUser()
    setUser(u)
  })

  useAuMontage(async () => {
    const { data } = await supabase.from('produits').select('categorie').eq('actif', true).limit(1000)
    if (data) setPresentes(new Set(data.map((p) => categorieCanonique(p.categorie))))
  })

  /* L'adresse est la source des filtres (lue au premier affichage) */
  useAuMontage(() => {
    const params = new URLSearchParams(window.location.search)
    if (!params.get('q') && params.get('recherche')) params.set('q', params.get('recherche'))
    setFiltres(lireFiltres(params))
    setPret(true)
  })

  const changer = (partiel) => {
    const suivant = { ...filtres, ...partiel }
    setFiltres(suivant)
    const adresse = versAdresse(suivant)
    window.history.replaceState(null, '', adresse ? `/?${adresse}` : '/')
  }
  const choisirCategorie = (cat) => changer({ cat, type: '', marques: [], pour: categorieAvecPublic(cat) || cat === 'Tout' ? filtres.pour : 'tout' })
  const effacerFiltres = () => changer({ type: '', marques: [], pour: 'tout', min: null, max: null, promo: false })
  const reinitialiser = () => changer({ ...FILTRES_VIDES })

  /* Ajoute les étoiles des cartes (après l'affichage, sans retarder le catalogue) */
  const chargerNotes = async (liste) => {
    const notes = await Promise.all(liste.map(async (p) => {
      const { data: a, error: e } = await supabase.rpc('avis_publics', { p_produit: p.id })
      return [p.id, !e && a?.nombre > 0 ? { nombre: a.nombre, moyenne: a.moyenne } : null]
    }))
    const parId = Object.fromEntries(notes.filter(([, n]) => n))
    if (Object.keys(parId).length > 0) setProduits((prev) => prev.map((p) => (parId[p.id] ? { ...p, avis: parId[p.id] } : p)))
  }

  /* Ajoute les configurations à prix (« dès … », prix barré) des cartes, après l'affichage */
  const chargerConfigurations = async (liste) => {
    if (liste.length === 0) return
    const { data } = await supabase.from('variantes').select('produit_id, prix, prix_barre, disponible').in('produit_id', liste.map((p) => p.id))
    if (!data || data.length === 0) return
    const parProduit = {}
    for (const v of data) (parProduit[v.produit_id] ||= []).push(v)
    setProduits((prev) => prev.map((p) => (parProduit[p.id] ? { ...p, variantes: parProduit[p.id] } : p)))
  }

  /* Une page de produits. Sans recherche : filtrage et pagination par la base.
     Avec une recherche : la base filtre d'abord (rayon, prix…), puis on cherche dans le texte (sans accents, marque et type compris). */
  const charger = async (f, debut) => {
    if (debut === 0) setChargement(true); else setChargementPlus(true)
    setErreur(false)
    // Filtre « En promotion » : on cherche aussi les produits dont une configuration a un prix barré
    let idsPromo = []
    if (f.promo) {
      const { data } = await supabase.from('variantes').select('produit_id').not('prix_barre', 'is', null).limit(500)
      idsPromo = [...new Set((data || []).map((v) => v.produit_id))]
    }
    const options = { ageConfirme: age, recherche: !!f.q, idsPromo }
    let requete = supabase.from('produits').select(COLONNES, { count: 'exact' })
    requete = appliquerTri(appliquerFiltres(requete, f, options), f.tri)
    let liste = []
    let nombre = 0
    if (f.q) {
      const { data, error } = await requete.limit(300)
      if (error) { setErreur(true); setChargement(false); setChargementPlus(false); return }
      const trouves = (data || []).filter((p) => correspondALaRecherche(p, f.q, { ageConfirme: age }))
      nombre = trouves.length
      liste = trouves.slice(debut, debut + TAILLE_PAGE)
    } else {
      const { data, error, count } = await requete.range(debut, debut + TAILLE_PAGE - 1)
      if (error) { setErreur(true); setChargement(false); setChargementPlus(false); return }
      liste = data || []
      nombre = count ?? liste.length
    }
    setProduits((prev) => (debut === 0 ? liste : [...prev, ...liste]))
    setTotal(nombre)
    setChargement(false)
    setChargementPlus(false)
    chargerNotes(liste)
    chargerConfigurations(liste)
  }

  const cleRequete = JSON.stringify({ ...filtres, age })
  useAuMontage(() => { if (pret) charger(filtres, 0) }, [pret, cleRequete])

  /* Types et marques proposés : calculés sur les produits réellement en ligne du rayon (colonnes minimales) */
  useAuMontage(async () => {
    if (!pret) return
    if (filtres.cat === 'Tout') { setLignesFacettes([]); return }
    const { data } = await appliquerFiltres(
      supabase.from('produits').select('sous_categorie, marque'),
      { ...FILTRES_VIDES, cat: filtres.cat },
    ).limit(1000)
    setLignesFacettes(data || [])
  }, [pret, filtres.cat])

  useAuMontage(() => {
    setFacettes(calculerFacettes(lignesFacettes, { categorie: filtres.cat, type: filtres.type }))
  }, [lignesFacettes, filtres.cat, filtres.type])

  const estAdulte = filtres.cat === CATEGORIE_ADULTE
  const flou = estAdulte && !age
  const avecPublic = filtres.cat === 'Tout' || categorieAvecPublic(filtres.cat)
  const nbFiltres = nombreFiltres(filtres)
  const titre = filtres.q ? `Résultats pour « ${filtres.q} »` : titreDuRayon(filtres)

  const puces = [
    ...(filtres.type ? [{ cle: 'type', label: filtres.type, retirer: () => changer({ type: '', marques: [] }) }] : []),
    ...filtres.marques.map((m) => ({ cle: `m-${m}`, label: m, retirer: () => changer({ marques: filtres.marques.filter((x) => x !== m) }) })),
    ...(filtres.pour !== 'tout' ? [{ cle: 'pour', label: PUBLICS_ONGLETS.find((o) => o.valeur === filtres.pour)?.label, retirer: () => changer({ pour: 'tout' }) }] : []),
    ...(filtres.min !== null ? [{ cle: 'min', label: `Plus de ${formatKMF(filtres.min)} KMF`, retirer: () => changer({ min: null }) }] : []),
    ...(filtres.max !== null ? [{ cle: 'max', label: `Moins de ${formatKMF(filtres.max)} KMF`, retirer: () => changer({ max: null }) }] : []),
    ...(filtres.promo ? [{ cle: 'promo', label: 'En promotion', retirer: () => changer({ promo: false }) }] : []),
  ]

  const allerAuxProduits = () =>
    document.getElementById('produits')?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const panneau = (
    <PanneauFiltres key={`${filtres.min}-${filtres.max}-${filtres.type}`} filtres={filtres} facettes={facettes} avecPublic={avecPublic} onChanger={changer} />
  )

  return (
    <div className="app">
      <style>{css}</style>

      <Header search={filtres.q} onSearchChange={(q) => changer({ q })} />

      {estAdulte && !age && <AlerteAge onConfirmer={confirmerAgeSession} onRetour={() => { reinitialiser(); router.push('/') }} />}

      {/* ════════ POUR QUI + CATÉGORIES ════════ */}
      <nav className="catrail" aria-label="Catégories">
        <div className="catrail-inner catrail-public" role="group" aria-label="Pour qui ?">
          {PUBLICS_ONGLETS.map((o) => (
            <button key={o.valeur} onClick={() => changer({ pour: o.valeur })} aria-pressed={filtres.pour === o.valeur}
              className={`catpublic ${filtres.pour === o.valeur ? 'catpublic-on' : ''}`}>
              {o.label}
            </button>
          ))}
        </div>
        <div className="catrail-inner">
          {['Tout', ...CATEGORIES_TOUTES.filter((c) => !presentes || presentes.has(c) || c === filtres.cat)].map((cat) => (
            <button key={cat} onClick={() => choisirCategorie(cat)}
              aria-pressed={filtres.cat === cat}
              className={`catchip ${filtres.cat === cat ? 'catchip-on' : ''}`}>
              {cat}
            </button>
          ))}
        </div>
        {facettes.types.length > 0 && filtres.cat !== 'Tout' && (
          <div className="catrail-inner catrail-sous" role="group" aria-label={`Type : ${filtres.cat}`}>
            {[{ valeur: '', nombre: 0 }, ...facettes.types].map((t) => {
              const actif = filtres.type === t.valeur
              return (
                <button key={t.valeur || 'tout'} onClick={() => changer({ type: t.valeur, marques: [] })}
                  aria-pressed={actif} className={`catchip catchip-sous ${actif ? 'catchip-on' : ''}`}>
                  {t.valeur && <Icone icone={iconeDuType(t.valeur)} taille={18} />}
                  {t.valeur || 'Tout'}
                </button>
              )
            })}
          </div>
        )}
      </nav>

      <main className="wrap">

        {/* ════════ BANDEAU (accueil seulement) ════════ */}
        {filtres.cat === 'Tout' && !filtres.q && nbFiltres === 0 && (
          <section className="promo" aria-label="Arrivage">
            <p className="promo-kicker">Arrivage de Chine</p>
            <h1 className="promo-title">Produits venus de Chine, livrés aux Comores.</h1>
            <p className="promo-sub">{TEXTE_GLOBAL}.</p>
            <button className="promo-cta" onClick={allerAuxProduits}>Voir les produits</button>
          </section>
        )}

        {!user && filtres.cat === 'Tout' && (
          <div className="guest-banner">
            <span>Pas besoin de compte : tu commandes avec ton prénom et ton téléphone.</span>
            <a href="/login" className="guest-banner-link">J&apos;ai un compte</a>
          </div>
        )}

        <div className="cat-corps">
          {/* Colonne de filtres (ordinateur) */}
          <aside className="cat-colonne" aria-label="Filtres">
            <h2 className="cat-colonne-titre">Filtres</h2>
            {panneau}
          </aside>

          <div className="cat-liste">
            <div className="section-head" id="produits">
              {estAdulte ? <h1 className="section-title">{titre}</h1> : <h2 className="section-title">{titre}</h2>}
              {!chargement && !erreur && (
                <span className="section-count">{total} produit{total > 1 ? 's' : ''}</span>
              )}
            </div>

            {/* Barre collée : Filtrer + Trier */}
            <div className="cat-barre">
              <button className="cat-filtrer" onClick={() => setPanneauOuvert(true)} aria-haspopup="dialog">
                <Icone icone={SlidersHorizontal} taille={18} /> Filtrer{nbFiltres > 0 ? ` (${nbFiltres})` : ''}
              </button>
              <label className="cat-tri">
                <span className="visually-hidden">Trier par</span>
                <select value={filtres.tri} onChange={(e) => changer({ tri: e.target.value })} aria-label="Trier par">
                  {TRIS.map((t) => <option key={t.valeur} value={t.valeur}>{t.label}</option>)}
                </select>
              </label>
            </div>

            {puces.length > 0 && (
              <div className="cat-puces" aria-label="Filtres actifs">
                {puces.map((p) => (
                  <button key={p.cle} onClick={p.retirer} className="cat-puce" aria-label={`Retirer le filtre ${p.label}`}>
                    {p.label} <Icone icone={X} taille={14} />
                  </button>
                ))}
                <button onClick={effacerFiltres} className="cat-effacer">Tout effacer</button>
              </div>
            )}

            {chargement ? (
              <div className="grid" role="status" aria-busy="true">
                <span className="visually-hidden">Chargement des produits…</span>
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="sk-carte">
                    <Squelette hauteur="auto" rayon={0} style={{ aspectRatio: '1' }} />
                    <div className="sk-texte">
                      <Squelette largeur="85%" hauteur={14} />
                      <Squelette largeur="40%" hauteur={20} />
                      <Squelette hauteur={44} />
                    </div>
                  </div>
                ))}
              </div>
            ) : erreur ? (
              <EtatErreur texte="Les produits ne se sont pas chargés. Vérifie ta connexion." onReessayer={() => charger(filtres, 0)} />
            ) : produits.length === 0 ? (
              <EtatVide
                icone={Search}
                texte="Aucun produit ne correspond à ta recherche."
                action={(filtres.q || filtres.cat !== 'Tout' || nbFiltres > 0) ? { label: 'Voir tous les produits', onClick: reinitialiser } : undefined}
              />
            ) : (
              <>
                <div className={`grid ${flou ? 'grid-flou' : ''}`}>
                  {produits.map((p) => (
                    <ProductCard key={p.id} produit={p} />
                  ))}
                </div>
                {produits.length < total && (
                  <div className="cat-plus">
                    <button className="cat-plus-btn" disabled={chargementPlus} onClick={() => charger(filtres, produits.length)}>
                      {chargementPlus ? 'Chargement…' : `Voir plus (${total - produits.length})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {/* ════════ Panneau de filtres (téléphone) ════════ */}
      {panneauOuvert && (
        <div className="cat-feuille-fond" onClick={() => setPanneauOuvert(false)}>
          <div className="cat-feuille" role="dialog" aria-modal="true" aria-label="Filtres" onClick={(e) => e.stopPropagation()}>
            <div className="cat-feuille-tete">
              <b>Filtres</b>
              <button onClick={() => setPanneauOuvert(false)} aria-label="Fermer les filtres" className="cat-feuille-x"><Icone icone={X} taille={22} /></button>
            </div>
            <div className="cat-feuille-corps">{panneau}</div>
            <div className="cat-feuille-pied">
              {nbFiltres > 0 && <button className="cat-effacer-gros" onClick={effacerFiltres}>Tout effacer</button>}
              <button className="cat-voir" onClick={() => setPanneauOuvert(false)}>
                Voir {total} produit{total > 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ════════ INFORMATIONS PRATIQUES ════════ */}
      <section className="trust" aria-label="Livraison et paiement">
        <div className="trust-inner">
          <div className="trust-item">
            <Icone icone={Truck} taille={24} />
            <div><b>Livraison sur les 3 îles</b><small>Grande Comore, Anjouan, Mohéli</small></div>
          </div>
          <div className="trust-item">
            <Icone icone={Banknote} taille={24} />
            <div><b>{TEXTE_GLOBAL}</b><small>{TEXTE_GLOBAL_DETAIL}</small></div>
          </div>
          <div className="trust-item">
            <Icone icone={Clock} taille={24} />
            <div><b>Délai : {DELAI_LIVRAISON}</b><small>Les produits sont achetés après ta commande</small></div>
          </div>
        </div>
      </section>

      <Footer />
      <BarreNavMobile actif="accueil" />
    </div>
  )
}

/* ─────────── CSS ───────────
   Le style des cartes est dans components/ProductCard.js */
const css = `
  * { box-sizing: border-box; }

  .app {
    background: ${C.bgGrey};
    min-height: 100vh;
    font-family: var(--font-jakarta), system-ui, sans-serif;
    color: ${C.inkDeep};
    padding-bottom: 72px;
  }

  /* ════ CATÉGORIES ════ */
  .catrail { background: ${C.white}; border-bottom: 1px solid ${C.line}; }
  .catrail-inner {
    max-width: 1280px; margin: 0 auto; padding: 0 8px;
    display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none;
  }
  .catrail-inner::-webkit-scrollbar { display: none; }
  .catchip {
    min-height: 48px; padding: 0 12px; background: none; border: none; cursor: pointer;
    font-family: inherit; font-size: 15px; font-weight: 600; color: ${C.inkSoft};
    white-space: nowrap; border-bottom: 3px solid transparent;
  }
  .catchip:hover { color: ${C.inkDeep}; }
  .catchip-on { color: ${C.ink}; border-bottom-color: ${C.ink}; font-weight: 700; }
  .catrail-public { gap: 8px; padding-bottom: 0; }
  .catpublic { min-height: 44px; flex: 1; max-width: 160px; border: none; border-bottom: 3px solid transparent; background: none; font-family: inherit; font-size: 16px; font-weight: 700; color: ${C.inkSoft}; cursor: pointer; }
  .catpublic-on { color: ${C.inkDeep}; border-bottom-color: ${C.clay}; }
  .catpublic:focus-visible { outline: 2px solid ${C.ink}; outline-offset: -2px; }
  .catrail-sous { border-top: 1px solid ${C.line}; }
  .catchip-sous { min-height: 44px; font-size: 14px; padding: 0 12px; display: inline-flex; align-items: center; gap: 6px; }

  /* ════ CORPS : colonne de filtres + liste ════ */
  .cat-corps { display: block; }
  .cat-colonne { display: none; }
  .cat-colonne-titre { font-size: 17px; font-weight: 800; margin: 0 0 12px; color: ${C.inkDeep}; }
  .cat-liste { min-width: 0; }
  .cat-barre { position: sticky; top: 0; z-index: 20; display: flex; gap: 8px; background: ${C.bgGrey}; padding: 8px 0; margin-bottom: 8px; }
  .cat-filtrer, .cat-tri select { min-height: 44px; border-radius: 8px; border: 1.5px solid ${C.line}; background: ${C.white}; font-family: inherit; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; }
  .cat-filtrer { display: inline-flex; align-items: center; gap: 8px; padding: 0 16px; cursor: pointer; }
  .cat-tri { flex: 1; min-width: 0; }
  .cat-tri select { width: 100%; padding: 0 12px; }
  .cat-puces { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; align-items: center; }
  .cat-puce { min-height: 44px; padding: 0 12px; border-radius: 22px; border: 1.5px solid ${C.ink}; background: ${C.white}; color: ${C.ink}; font-family: inherit; font-size: 14px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .cat-effacer { min-height: 44px; padding: 0 8px; background: none; border: none; color: ${C.clay}; font-family: inherit; font-size: 14px; font-weight: 700; text-decoration: underline; cursor: pointer; }
  .cat-plus { display: flex; justify-content: center; margin: 20px 0 8px; }
  .cat-plus-btn { min-height: 48px; padding: 0 28px; border-radius: 10px; border: 1.5px solid ${C.ink}; background: ${C.white}; color: ${C.ink}; font-family: inherit; font-size: 16px; font-weight: 800; cursor: pointer; }
  .cat-plus-btn:disabled { opacity: 0.6; cursor: wait; }
  .grid-flou img, .grid-flou [role="img"] { filter: blur(22px); }

  /* Panneau qui monte du bas (téléphone) */
  .cat-feuille-fond { position: fixed; inset: 0; z-index: 60; background: rgba(10,25,32,0.55); display: flex; align-items: flex-end; }
  .cat-feuille { background: ${C.white}; width: 100%; max-height: 88vh; border-radius: 16px 16px 0 0; display: flex; flex-direction: column; }
  .cat-feuille-tete { display: flex; align-items: center; justify-content: space-between; padding: 8px 8px 8px 16px; border-bottom: 1px solid ${C.line}; font-size: 17px; color: ${C.inkDeep}; }
  .cat-feuille-x { width: 44px; height: 44px; border: none; background: none; cursor: pointer; color: ${C.inkDeep}; display: flex; align-items: center; justify-content: center; }
  .cat-feuille-corps { overflow-y: auto; padding: 16px; }
  .cat-feuille-pied { display: flex; gap: 8px; padding: 12px 16px; border-top: 1px solid ${C.line}; }
  .cat-voir { flex: 1; min-height: 52px; border: none; border-radius: 10px; background: ${C.ink}; color: ${C.white}; font-family: inherit; font-size: 16px; font-weight: 800; cursor: pointer; }
  .cat-effacer-gros { min-height: 52px; padding: 0 16px; border: 1.5px solid ${C.line}; border-radius: 10px; background: ${C.white}; color: ${C.inkDeep}; font-family: inherit; font-size: 15px; font-weight: 700; cursor: pointer; }

  /* ════ CONTENU ════ */
  .wrap { max-width: 1280px; margin: 0 auto; padding: 16px; }

  /* ════ BANDEAU ════ */
  .promo { background: ${C.ink}; border-radius: 12px; padding: 24px 16px; color: ${C.white}; margin-bottom: 16px; }
  .promo-kicker { font-size: 13px; font-weight: 600; margin: 0 0 4px; opacity: 0.8; }
  .promo-title { font-size: 26px; font-weight: 800; margin: 0 0 8px; }
  .promo-sub { font-size: 15px; margin: 0 0 16px; opacity: 0.9; }
  .promo-cta {
    background: ${C.white}; color: ${C.inkDeep}; border: none; cursor: pointer;
    min-height: 44px; padding: 0 16px; border-radius: 8px; font-weight: 700; font-size: 15px; font-family: inherit;
  }
  .promo-cta:hover { background: ${C.sand}; }

  /* ════ Bandeau invité ════ */
  .guest-banner {
    background: ${C.white}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px 16px;
    font-size: 14px; color: ${C.inkDeep}; margin-bottom: 16px;
    display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
  }
  .guest-banner-link {
    color: ${C.ink}; font-weight: 700; white-space: nowrap; text-decoration: underline;
    min-height: 44px; display: inline-flex; align-items: center;
  }

  /* ════ SECTION ════ */
  .section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 16px; scroll-margin-top: 72px; }
  .section-title { font-size: 20px; font-weight: 800; color: ${C.inkDeep}; margin: 0; min-width: 0; overflow-wrap: anywhere; }
  .section-count { font-size: 14px; color: ${C.inkSoft}; white-space: nowrap; }

  /* ════ GRILLE (les cartes viennent de ProductCard) ════ */
  .grid { display: grid; gap: 12px; grid-template-columns: repeat(2, 1fr); }
  .sk-carte { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; overflow: hidden; }
  .sk-texte { padding: 12px; display: flex; flex-direction: column; gap: 8px; }

  /* ════ INFORMATIONS PRATIQUES ════ */
  .trust { background: ${C.white}; border-top: 1px solid ${C.line}; margin-top: 16px; color: ${C.ink}; }
  .trust-inner {
    max-width: 1280px; margin: 0 auto; padding: 24px 16px;
    display: grid; grid-template-columns: 1fr; gap: 16px;
  }
  .trust-item { display: flex; align-items: flex-start; gap: 12px; }
  .trust-item b { display: block; font-size: 15px; font-weight: 700; color: ${C.inkDeep}; }
  .trust-item small { font-size: 14px; color: ${C.inkSoft}; }

  /* ═══════════ RESPONSIVE ═══════════ */
  @media (min-width: 700px) {
    .grid { grid-template-columns: repeat(3, 1fr); gap: 16px; }
    .trust-inner { grid-template-columns: repeat(3, 1fr); }
    .promo { padding: 32px; }
  }
  @media (min-width: 1000px) {
    .grid { grid-template-columns: repeat(3, 1fr); }
    .app { padding-bottom: 0; }
    .cat-corps { display: grid; grid-template-columns: 240px 1fr; gap: 24px; align-items: start; }
    .cat-colonne { display: block; background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 16px; position: sticky; top: 16px; }
    .cat-filtrer { display: none; }
    .cat-tri { flex: none; width: 220px; margin-left: auto; }
    .cat-barre { position: static; padding-top: 0; }
  }
  @media (min-width: 1280px) {
    .grid { grid-template-columns: repeat(4, 1fr); }
  }
`
