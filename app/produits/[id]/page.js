'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-browser'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import BarreNavMobile from '@/components/BarreNavMobile'
import ProduitImage from '@/components/ProduitImage'
import Icone from '@/components/ui/Icone'
import EtatVide from '@/components/ui/EtatVide'
import { Squelette } from '@/components/ui/Squelette'
import { WifiOff, Smartphone, BadgeCheck, Lock, Play, Heart, Check, Minus, Plus, Truck, Banknote, PackageX, RotateCcw, MessageCircle } from 'lucide-react'
import { ajouterAuPanier } from '@/lib/cart'
import Pastille, { CssPastille } from '@/components/ui/Pastille'
import { formatKMF, phraseQuantiteGroupee, codeCouleur, variantesAnciennes, libellePublic } from '@/lib/produit'
import { paiementDe, paiementParPiece } from '@/lib/avance'
import { estFichierVideo, siteDuLien } from '@/lib/videos'
import { ResumeAvis, SectionAvis } from '@/components/avis/AvisClients'
import { WHATSAPP_CHIFFRES } from '@/lib/config'
import { badgePaiement, detailPaiement, tonPaiement, TEXTE_GLOBAL } from '@/lib/paiement'
import { CATEGORIE_ADULTE, categorieCanonique, extraireFicheTelephone, simSansCarte } from '@/lib/produit'
import { produitVisible } from '@/lib/catalogue'
import { useAge } from '@/lib/age'
import AlerteAge from '@/components/catalogue/AlerteAge'
import { C } from '@/lib/theme'
import Link from 'next/link'

export default function FicheProduit() {
  const { id } = useParams()
  const supabase = createClient()

  const [user, setUser] = useState(null)
  const [estAdmin, setEstAdmin] = useState(false)
  const [produit, setProduit] = useState(null)
  const [variantes, setVariantes] = useState([])
  const [chargement, setChargement] = useState(true)

  const [photoActive, setPhotoActive] = useState(0) // index de la photo affichée en grand
  const [tailleChoisie, setTailleChoisie] = useState(null)
  const [couleurChoisie, setCouleurChoisie] = useState(null)
  const [mode, setMode] = useState('unite') // 'unite' ou 'lot'
  const [quantite, setQuantite] = useState(1) // nb d'unités si mode 'unite', nb de lots si mode 'lot'
  const [favori, setFavori] = useState(false)
  const [ajoute, setAjoute] = useState(false)
  const [avisPublics, setAvisPublics] = useState(null) // { nombre, moyenne, avis } (avis publiés seulement)
  const [tentative, setTentative] = useState(false) // le client a cliqué sur « Ajouter » sans avoir tout choisi

  useEffect(() => {
    const chargerUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      if (user) {
        // Un admin peut consulter un produit masqué (bandeau d'avertissement, pas d'achat)
        const { data: profil } = await supabase.from('users').select('role').eq('id', user.id).single()
        setEstAdmin(profil?.role === 'admin')
      }
    }
    chargerUser()
  }, [])

  useEffect(() => {
    const charger = async () => {
      setChargement(true)
      const { data: p } = await supabase.from('produits')
        // Colonnes listées une à une : jamais de prix d'achat côté visiteur
        .select('id, nom, description, categorie, sous_categorie, origine, prix_detail, prix_gros, qte_min_gros, mode_paiement, avance_unitaire, actif, images, videos, public_cible, marque')
        .eq('id', id)
        .single()
      setProduit(p)
      setPhotoActive(0)

      const { data: v } = await supabase.from('variantes')
        .select('id, produit_id, taille, couleur, disponible')
        .eq('produit_id', id)
        .order('taille').order('couleur')
      setVariantes(v || [])

      // Avis publiés : un échec ne doit jamais empêcher d'acheter, on n'affiche simplement rien
      const { data: a, error: erreurAvis } = await supabase.rpc('avis_publics', { p_produit: id })
      setAvisPublics(erreurAvis ? null : a)

      setChargement(false)
    }
    if (id) charger()
  }, [id])

  const images = produit?.images || []
  // Galerie : les photos d'abord, puis les vidéos (fichier ou lien externe)
  const videos = (produit?.videos || []).map((url) => ({ url, fichier: estFichierVideo(url), site: siteDuLien(url) }))
  const nbMedias = images.length + videos.length
  const videoActive = photoActive >= images.length ? videos[photoActive - images.length] : null

  const tailles = [...new Set(variantes.map((v) => v.taille).filter(Boolean))]
  const couleurs = [...new Set(variantes.map((v) => v.couleur).filter(Boolean))]

  /* Une taille est "disponible" s'il reste au moins une variante disponible avec elle
     (et avec la couleur déjà choisie, s'il y en a une) ; idem pour une couleur. */
  const aTailles = tailles.length > 0
  const aCouleurs = couleurs.length > 0
  // Anciennes données (tailles et couleurs en lignes séparées) : les deux choix ne se filtrent pas entre eux
  const anciennes = variantesAnciennes(variantes)
  const tailleDispo = (t) => variantes.some((v) => v.taille === t && v.disponible && (anciennes || !couleurChoisie || v.couleur === couleurChoisie))
  const couleurDispo = (c) => variantes.some((v) => v.couleur === c && v.disponible && (anciennes || !tailleChoisie || v.taille === tailleChoisie))
  const varianteChoisie = variantes.length === 0 ? null : anciennes
    ? (variantes.find((v) => tailleChoisie && v.taille === tailleChoisie && !v.couleur)
      || variantes.find((v) => couleurChoisie && v.couleur === couleurChoisie && !v.taille) || null)
    : variantes.find((v) =>
      (!aTailles || v.taille === tailleChoisie) && (!aCouleurs || v.couleur === couleurChoisie)) || null

  const choisirTaille = (t) => {
    setTailleChoisie(t)
    // Si la couleur déjà choisie n'existe plus dans cette taille, on la décoche
    if (!anciennes && couleurChoisie && !variantes.some((v) => v.taille === t && v.couleur === couleurChoisie && v.disponible)) setCouleurChoisie(null)
  }
  const choisirCouleur = (c) => {
    setCouleurChoisie(c)
    if (!anciennes && tailleChoisie && !variantes.some((v) => v.couleur === c && v.taille === tailleChoisie && v.disponible)) setTailleChoisie(null)
  }

  const router = useRouter()
  const [age, confirmerAgeSession] = useAge()
  const masquePourClients = produit && (produit.actif === false || !produitVisible(produit)) // rayon Adulte coupé = fiche introuvable
  const estAdulte = produit?.categorie === CATEGORIE_ADULTE
  const fiche = extraireFicheTelephone(produit?.description)
  /* Pourquoi "Ajouter au panier" est désactivé (texte affiché sous le bouton) */
  const motTaille = produit?.categorie === 'Chaussures' ? 'pointure' : 'taille'
  let raisonBloquee = ''
  let raisonChoix = false // true = il manque un choix (on l'explique au clic au lieu de griser le bouton)
  if (masquePourClients) raisonBloquee = 'Produit masqué : ajout au panier désactivé.'
  else if (variantes.length > 0) {
    if (anciennes && !tailleChoisie && !couleurChoisie) raisonBloquee = `Choisis une ${motTaille} ou une couleur.`
    else if (anciennes) raisonBloquee = ''
    else if (aTailles && !tailleChoisie && aCouleurs && !couleurChoisie) raisonBloquee = `Choisis une ${motTaille} et une couleur.`
    else if (aTailles && !tailleChoisie) raisonBloquee = `Choisis une ${motTaille}.`
    else if (aCouleurs && !couleurChoisie) raisonBloquee = 'Choisis une couleur.'
    else if (!varianteChoisie) raisonBloquee = 'Cette combinaison n\u2019existe pas.'
    else if (!varianteChoisie.disponible) raisonBloquee = 'Cette combinaison n\u2019est plus disponible.'
    raisonChoix = !!raisonBloquee
  }
  const choixManquant = tentative && raisonChoix

  // En base, prix_gros = prix TOTAL du lot
  const enGros = mode === 'lot' && produit?.prix_gros
  const tailleLot = produit?.qte_min_gros || 6
  const prixLot = produit?.prix_gros || 0
  const prixParPieceEnLot = tailleLot ? Math.round(prixLot / tailleLot) : 0

  // Total = (nb unités × prix unité) OU (nb lots × prix du lot)
  const prixTotal = enGros
    ? prixLot * quantite
    : (produit?.prix_detail || 0) * quantite

  const nbPiecesTotal = enGros ? quantite * tailleLot : quantite

  // Avance par pièce, pour l'affichage (la base recalcule) : jamais plus que le prix de la pièce
  const paiementComplet = produit?.mode_paiement === 'integral'
  const avancePiece = paiementDe(produit) === 'avance'
    ? paiementParPiece(produit, enGros ? prixParPieceEnLot : produit.prix_detail)
    : 0

  const changerMode = (nouveauMode) => {
    setMode(nouveauMode)
    setQuantite(1)
  }

  const ajouterPanier = () => {
    if (raisonBloquee) {
      if (raisonChoix) {
        setTentative(true)
        document.getElementById('choix-variante')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
      return
    }
    ajouterAuPanier(produit.id, mode, quantite, varianteChoisie?.id || null)
    setAjoute(true)
    setTimeout(() => setAjoute(false), 1800)
  }

  if (chargement) {
    return (
      <div className="app">
        <style>{css}</style>
        <Header />
        <div className="wrap" role="status" aria-busy="true">
          <span className="visually-hidden">Chargement du produit…</span>
          <div className="product-layout">
            <Squelette hauteur="auto" rayon={12} style={{ aspectRatio: '1' }} />
            <div className="sk-infos">
              <Squelette largeur="30%" hauteur={14} />
              <Squelette largeur="80%" hauteur={28} />
              <Squelette largeur="40%" hauteur={32} />
              <Squelette hauteur={80} />
              <Squelette hauteur={52} />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!produit || (masquePourClients && !estAdmin)) {
    return (
      <div className="app">
        <style>{css}</style>
        <Header />
        <EtatVide
          icone={PackageX}
          texte="Ce produit n'est plus disponible."
          action={{ label: 'Voir le catalogue', href: '/' }}
        />
        <BarreNavMobile />
      </div>
    )
  }

  return (
    <div className="app">
      <style>{css}</style>
      <CssPastille />

      <Header />
      {estAdulte && !age && <AlerteAge onConfirmer={confirmerAgeSession} onRetour={() => router.push('/')} />}

      {/* ── Fil d'ariane ── */}
      <div className={`wrap ${estAdulte && !age ? 'rayon-flou' : ''}`}>
        {masquePourClients && estAdmin && (
          <p className="bandeau-masque" role="status">Produit masqué : invisible pour les clients.</p>
        )}
        <nav className="breadcrumb" aria-label="Fil d'Ariane">
          <Link href="/">Accueil</Link>
          {[
            { label: categorieCanonique(produit.categorie), href: `/?${new URLSearchParams({ cat: categorieCanonique(produit.categorie) })}` },
            produit.sous_categorie && { label: produit.sous_categorie, href: `/?${new URLSearchParams({ cat: categorieCanonique(produit.categorie), type: produit.sous_categorie })}` },
            produit.sous_categorie && produit.marque && { label: produit.marque, href: `/?${new URLSearchParams({ cat: categorieCanonique(produit.categorie), type: produit.sous_categorie, marque: produit.marque })}` },
          ].filter(Boolean).map((n) => (
            <span key={n.href} className="breadcrumb-niveau"><span aria-hidden="true">›</span> <Link href={n.href}>{n.label}</Link></span>
          ))}
          <span className="breadcrumb-fin"><span aria-hidden="true">›</span><span className="breadcrumb-current" title={produit.nom}>{produit.nom}</span></span>
        </nav>

        {/* ── Contenu principal ── */}
        <div className="product-layout">

          {/* ── Visuel : grande photo + miniatures ── */}
          <div className="visual-col">
            <div className="visual-frame">
              {videoActive?.fichier ? (
                // Une vidéo ne se charge jamais toute seule (preload="none") : économie de données mobiles
                <video key={videoActive.url} src={videoActive.url} className="visual-video" controls preload="none" playsInline muted
                  poster={images[0]} aria-label={`Vidéo du produit ${produit.nom}`} />
              ) : videoActive ? (
                <div className="visual-lien">
                  <Icone icone={Play} taille={40} />
                  <a href={videoActive.url} target="_blank" rel="noopener noreferrer" className="visual-lien-bouton">
                    Voir la vidéo sur {videoActive.site || 'le site'}
                  </a>
                </div>
              ) : (
                <ProduitImage
                  produit={produit}
                  src={images[photoActive]}
                  alt={images.length > 1 ? `${produit.nom} — photo ${photoActive + 1} sur ${images.length}` : produit.nom}
                  emojiSize={120}
                  eager
                />
              )}
            </div>

            {/* Les miniatures n'apparaissent que s'il y a plusieurs photos ou vidéos */}
            {nbMedias > 1 && (
              <div className="thumbs">
                {images.map((url, i) => (
                  <button
                    key={url}
                    onClick={() => setPhotoActive(i)}
                    className={`thumb ${i === photoActive ? 'thumb-on' : ''}`}
                    aria-label={`Voir la photo ${i + 1}`}
                    aria-pressed={i === photoActive}
                  >
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
                {videos.map((v, j) => (
                  <button
                    key={v.url}
                    onClick={() => setPhotoActive(images.length + j)}
                    className={`thumb thumb-video ${images.length + j === photoActive ? 'thumb-on' : ''}`}
                    aria-label={`Voir la vidéo ${j + 1}`}
                    aria-pressed={images.length + j === photoActive}
                  >
                    <Icone icone={Play} taille={22} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ── Infos ── */}
          <div className="info-col">
            {(produit.origine || produit.public_cible) && (
              <div className="info-origin">
                {produit.public_cible && <span className="badge-public">{libellePublic(produit.public_cible)}</span>}
                {produit.origine && <>Origine : {produit.origine}</>}
              </div>
            )}
            <h1 className="info-title">{produit.nom}</h1>

            <div className="info-price-row">
              {enGros ? (
                <>
                  <span className="info-price">
                    {formatKMF(prixLot)}
                    <span className="info-currency"> KMF</span>
                  </span>
                  <span className="info-gros-active">les {tailleLot} pièces</span>
                </>
              ) : (
                <span className="info-price">
                  {formatKMF(produit.prix_detail)}
                  <span className="info-currency"> KMF</span>
                </span>
              )}
            </div>
            <ResumeAvis donnees={avisPublics} />
            <p className="price-note"><b className={`pc-badge pc-badge-${tonPaiement(produit)}`}>{badgePaiement(produit)}</b> {detailPaiement(produit)}</p>
            {produit.prix_gros && (
              <p className="price-note">{phraseQuantiteGroupee(produit)}</p>
            )}

            {fiche.etat || fiche.sim ? (
              <div className={`fiche-tel ${simSansCarte(fiche.sim) ? 'fiche-tel-alerte' : ''}`}>
                {fiche.sim && (
                  <p>
                    <Icone icone={simSansCarte(fiche.sim) ? WifiOff : Smartphone} />
                    {simSansCarte(fiche.sim) ? <><b>Wi-Fi uniquement :</b> ne fonctionne pas avec une carte SIM</> : <b>{fiche.sim}</b>}
                  </p>
                )}
                {fiche.etat && <p><Icone icone={BadgeCheck} /> <b>État :</b> {fiche.etat}</p>}
              </div>
            ) : null}
            {fiche.reste && (
              <p className="info-desc">{fiche.reste}</p>
            )}

            {/* Tailles et couleurs : mêmes pastilles que dans l'admin */}
            {variantes.length > 0 && (
              <div id="choix-variante" className={`choix-variante ${choixManquant ? 'choix-variante-manque' : ''}`}>
                {tailles.length > 0 && (
                  <div className="option-block">
                    <div className="option-label" id="label-taille">{produit.categorie === 'Chaussures' ? 'Pointure' : 'Taille'}</div>
                    <div className="pastille-row" role="group" aria-labelledby="label-taille">
                      {tailles.map((t) => (
                        <Pastille key={t} label={t} choisie={tailleChoisie === t}
                          disabled={!tailleDispo(t)} titre={tailleDispo(t) ? undefined : 'Indisponible'}
                          onClick={() => choisirTaille(t)} />
                      ))}
                    </div>
                  </div>
                )}

                {couleurs.length > 0 && (
                  <div className="option-block">
                    <div className="option-label" id="label-couleur">Couleur</div>
                    <div className="pastille-row" role="group" aria-labelledby="label-couleur">
                      {couleurs.map((c) => (
                        <Pastille key={c} label={c} choisie={couleurChoisie === c} couleur={codeCouleur(c) || 'autre'}
                          disabled={!couleurDispo(c)} titre={couleurDispo(c) ? undefined : 'Indisponible'}
                          onClick={() => choisirCouleur(c)} />
                      ))}
                    </div>
                  </div>
                )}

                {choixManquant && <p className="add-raison" role="alert">{raisonBloquee}</p>}
              </div>
            )}

            {produit.prix_gros ? (
              <div className="option-block">
                <div className="option-label">Combien de pièces d&apos;un coup ?</div>
                <div className="mode-row">
                  <button
                    onClick={() => changerMode('unite')}
                    aria-pressed={mode === 'unite'}
                    className={`mode-card ${mode === 'unite' ? 'mode-card-on' : ''}`}
                  >
                    <span className="mode-card-name">Une pièce</span>
                    <span className="mode-card-desc">Au prix normal</span>
                    <span className="mode-card-price">{formatKMF(produit.prix_detail)} KMF</span>
                  </button>
                  <button
                    onClick={() => changerMode('lot')}
                    aria-pressed={mode === 'lot'}
                    className={`mode-card ${mode === 'lot' ? 'mode-card-on' : ''}`}
                  >
                    <span className="mode-card-name">{tailleLot} pièces d&apos;un coup</span>
                    <span className="mode-card-desc">{formatKMF(prixParPieceEnLot)} KMF la pièce</span>
                    <span className="mode-card-price">{formatKMF(prixLot)} KMF <i>en tout</i></span>
                  </button>
                </div>

                <div className="option-block" style={{ marginTop: '16px' }}>
                  <div className="option-label">
                    {mode === 'lot' ? `Combien de fois ${tailleLot} pièces ?` : 'Combien de pièces ?'}
                  </div>
                  <div className="qty-row">
                    <button onClick={() => setQuantite((q) => Math.max(1, q - 1))} className="qty-btn" aria-label="Diminuer la quantité"><Icone icone={Minus} /></button>
                    <span className="qty-value" aria-live="polite">{quantite}</span>
                    <button onClick={() => setQuantite((q) => q + 1)} className="qty-btn" aria-label="Augmenter la quantité"><Icone icone={Plus} /></button>
                  </div>
                  {mode === 'lot' && (
                    <p className="qty-hint">
                      = {nbPiecesTotal} pièce{nbPiecesTotal > 1 ? 's' : ''} au total
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="option-block">
                <div className="option-label">Quantité</div>
                <div className="qty-row">
                  <button onClick={() => setQuantite((q) => Math.max(1, q - 1))} className="qty-btn" aria-label="Diminuer la quantité"><Icone icone={Minus} /></button>
                  <span className="qty-value" aria-live="polite">{quantite}</span>
                  <button onClick={() => setQuantite((q) => q + 1)} className="qty-btn" aria-label="Augmenter la quantité"><Icone icone={Plus} /></button>
                </div>
              </div>
            )}

            {/* Total + CTA */}
            <div className="cta-box">
              <div className="cta-total">
                <span>Total</span>
                <b>{formatKMF(prixTotal)} KMF</b>
              </div>
              <div className="cta-row">
                <button onClick={() => setFavori(!favori)} className="fav-btn"
                  aria-pressed={favori} aria-label={favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
                  <Icone icone={Heart} taille={24} fill={favori ? C.clay : 'none'} color={favori ? C.clay : C.inkDeep} />
                </button>
                <button onClick={ajouterPanier} disabled={masquePourClients} className={`add-btn ${ajoute ? 'add-btn-done' : ''}`}>
                  {ajoute ? <><Icone icone={Check} /> Ajouté au panier</> : 'Ajouter au panier'}
                </button>
              </div>
              {masquePourClients && <p className="add-raison" role="status">{raisonBloquee}</p>}
              {!user && (
                <p className="guest-note">
                  Pas besoin de compte : tu commandes avec ton prénom et ton téléphone.
                </p>
              )}
            </div>

            {/* Réassurance */}
            {estAdulte && (
              <p className="emballage-neutre"><Icone icone={Lock} /> Emballage neutre, sans mention du contenu.</p>
            )}
            <div className="mini-trust">
              <div><Icone icone={Truck} /> <span><b>Livraison</b> Grande Comore, Anjouan, Mohéli</span></div>
              <div><Icone icone={Banknote} /> <span><b>{TEXTE_GLOBAL}</b></span></div>
              <div><Icone icone={RotateCcw} /> <span><b>Retours</b> <Link href="/retours" className="trust-lien">Voir la politique de retour</Link></span></div>
              <div><Icone icone={MessageCircle} /> <span><b>Une question ?</b> <a href={`https://wa.me/${WHATSAPP_CHIFFRES}?text=${encodeURIComponent(`Bonjour, j'ai une question sur : ${produit.nom}`)}`} className="trust-lien" target="_blank" rel="noopener noreferrer">Écris-nous sur WhatsApp</a></span></div>
            </div>
          </div>
        </div>

        <SectionAvis donnees={avisPublics} />

        <div style={{ height: '60px' }} />
      </div>

      <Footer />

      {/* ── BOTTOM NAV (mobile) ── */}
      <BarreNavMobile />
    </div>
  )
}

/* ─────────── CSS ─────────── */
const css = `
  * { box-sizing: border-box; }

  .app {
    background: ${C.bgGrey}; min-height: 100vh;
    font-family: var(--font-jakarta), system-ui, sans-serif;
    color: ${C.inkDeep}; padding-bottom: 72px;
  }

  .wrap { max-width: 1200px; margin: 0 auto; padding: 16px; }

  .breadcrumb { font-size: 14px; color: ${C.inkSoft}; margin-bottom: 16px; display: flex; flex-wrap: wrap; gap: 4px; }
  .breadcrumb a { color: ${C.inkSoft}; display: inline-flex; align-items: center; min-height: 44px; }
  .breadcrumb-fin { display: flex; gap: 4px; flex: 1 1 8rem; min-width: 0; align-items: center; }
  .breadcrumb-current { color: ${C.inkDeep}; font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .product-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
  .visual-col { min-width: 0; }
  .sk-infos { display: flex; flex-direction: column; gap: 12px; }

  /* ── Visuel ── */
  .visual-frame {
    width: 100%; aspect-ratio: 1; background: ${C.sand}; border: 1px solid ${C.line};
    border-radius: 12px; display: flex; align-items: center; justify-content: center;
    position: relative; overflow: hidden;
  }
  .visual-badge {
    position: absolute; top: 12px; left: 12px; background: ${C.white}; color: ${C.ink};
    font-size: 13px; font-weight: 700; padding: 4px 8px; border-radius: 6px;
  }

  /* Miniatures : défilent horizontalement sur mobile si besoin */
  .thumbs { display: flex; gap: 8px; margin-top: 12px; overflow-x: auto; padding-bottom: 4px; }
  .thumb {
    flex: 0 0 64px; width: 64px; height: 64px; padding: 0; cursor: pointer;
    border-radius: 8px; overflow: hidden; background: ${C.white};
    border: 2px solid ${C.line}; opacity: 0.75;
  }
  .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .thumb:hover { opacity: 1; }
  .thumb-on { border-color: ${C.ink}; opacity: 1; }
  .thumb-video { display: flex; align-items: center; justify-content: center; background: ${C.inkDeep}; color: ${C.white}; }
  .visual-video { width: 100%; height: 100%; object-fit: contain; background: #000; display: block; }
  .visual-lien { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: ${C.inkDeep}; color: ${C.white}; padding: 16px; text-align: center; }
  .visual-lien-bouton { display: inline-flex; align-items: center; min-height: 48px; padding: 0 20px; border-radius: 24px; background: ${C.white}; color: ${C.inkDeep}; font-weight: 800; font-size: 15px; text-decoration: none; }

  /* ── Infos ── */
  .info-col { display: flex; flex-direction: column; min-width: 0; }
  .info-origin { font-size: 14px; color: ${C.inkSoft}; margin-bottom: 8px; }
  .info-title { font-size: 24px; font-weight: 800; color: ${C.inkDeep}; margin: 0 0 12px; line-height: 1.25; overflow-wrap: anywhere; }

  .badge-public { display: inline-block; background: ${C.sand}; border: 1px solid ${C.line}; color: ${C.inkDeep}; font-size: 13px; font-weight: 700; padding: 2px 10px; border-radius: 12px; margin-right: 8px; }
  .info-price-row { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
  .info-price { font-size: 32px; font-weight: 800; color: ${C.clay}; }
  .info-currency { font-size: 16px; font-weight: 600; color: ${C.inkSoft}; }
  .info-gros-active { font-size: 14px; font-weight: 700; color: ${C.leaf}; }

  .trust-lien { color: ${C.inkDeep}; text-decoration: underline; text-underline-offset: 3px; }
  .info-desc { font-size: 16px; line-height: 1.6; color: ${C.inkDeep}; margin: 0 0 24px; }

  .option-block { margin-bottom: 24px; }
  .option-label { font-size: 15px; font-weight: 700; color: ${C.inkDeep}; margin-bottom: 8px; }
  .choix-variante { border-radius: 10px; }
  .choix-variante-manque { outline: 2px solid ${C.clay}; outline-offset: 8px; }
  .add-btn:disabled { background: ${C.line}; color: ${C.inkSoft}; cursor: not-allowed; }
  .add-btn:disabled:hover { background: ${C.line}; }
  .add-raison { font-size: 14px; color: ${C.clay}; font-weight: 600; margin: 12px 0 0; line-height: 1.4; }
  .bandeau-masque { background: #fbf0d9; border: 1px solid #e6c987; color: #4d3305; border-radius: 8px; padding: 12px 16px; margin: 0 0 16px; font-size: 15px; font-weight: 700; }

  .qty-row { display: flex; align-items: center; width: fit-content; border: 1.5px solid ${C.line}; border-radius: 8px; overflow: hidden; background: ${C.white}; }
  .qty-btn {
    width: 48px; height: 48px; border: none; background: ${C.sand}; cursor: pointer; color: ${C.inkDeep};
    display: flex; align-items: center; justify-content: center;
  }
  .qty-btn:hover { background: ${C.line}; }
  .qty-value { width: 56px; text-align: center; font-size: 16px; font-weight: 700; color: ${C.inkDeep}; }

  .mode-row { display: flex; gap: 12px; flex-wrap: wrap; }
  .mode-card {
    flex: 1; min-width: 150px; text-align: left; cursor: pointer; font-family: inherit;
    background: ${C.white}; border: 1.5px solid ${C.line}; border-radius: 8px; padding: 12px 16px;
    display: flex; flex-direction: column; gap: 4px; min-height: 44px;
  }
  .mode-card-name { font-size: 15px; font-weight: 700; color: ${C.inkDeep}; }
  .mode-card-desc { font-size: 14px; color: ${C.inkSoft}; margin-bottom: 4px; }
  .mode-card-price { font-size: 18px; font-weight: 800; color: ${C.inkSoft}; }
  .mode-card-price i { font-size: 13px; font-weight: 500; font-style: normal; }
  .mode-card-on { border-color: ${C.ink}; box-shadow: inset 0 0 0 1px ${C.ink}; }
  .mode-card-on .mode-card-price { color: ${C.clay}; }

  .pc-badge { display: inline-block; font-size: 13px; font-weight: 700; padding: 2px 8px; border-radius: 6px; margin-right: 6px; }
  .pc-badge-bleu { background: #e8f0f5; color: #143a4b; }
  .pc-badge-or { background: #fbf3dc; color: #7a5a00; }
  .pc-badge-vert { background: #e6f3ec; color: #2c6e4d; }
  .fiche-tel { border: 1.5px solid ${C.line}; border-radius: 10px; padding: 12px 16px; margin: 0 0 16px; background: ${C.white}; }
  .fiche-tel p { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 15px; color: ${C.inkDeep}; min-height: 28px; }
  .fiche-tel-alerte { border-color: #d8a93a; background: #fbf3dc; }
  .price-note { font-size: 14px; color: ${C.inkSoft}; margin: -8px 0 16px; line-height: 1.5; }
  .qty-hint { font-size: 14px; color: ${C.leaf}; font-weight: 600; margin: 8px 0 0; }

  .cta-box { background: ${C.white}; border: 1px solid ${C.line}; border-radius: 12px; padding: 16px; margin-bottom: 24px; }
  .cta-total { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 12px; }
  .cta-total span { font-size: 15px; color: ${C.inkSoft}; font-weight: 600; }
  .cta-total b { font-size: 22px; font-weight: 800; color: ${C.inkDeep}; }
  .cta-row { display: flex; gap: 8px; }
  .fav-btn {
    width: 52px; height: 52px; border-radius: 8px; border: 1.5px solid ${C.line};
    background: ${C.white}; cursor: pointer; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
  }
  .fav-btn:hover { border-color: ${C.inkSoft}; }
  .add-btn {
    flex: 1; min-height: 52px; border: none; border-radius: 8px; cursor: pointer;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    background: ${C.gold}; color: ${C.inkDeep}; font-size: 16px; font-weight: 800; font-family: inherit;
  }
  .add-btn:hover { background: ${C.goldDeep}; }
  .add-btn-done { background: ${C.leaf}; color: ${C.white}; }
  .add-btn-done:hover { background: ${C.leaf}; }
  .guest-note { font-size: 14px; color: ${C.inkSoft}; margin: 12px 0 0; line-height: 1.5; }

  .emballage-neutre { display: flex; align-items: center; gap: 8px; background: ${C.sand}; border: 1px solid ${C.line}; border-radius: 8px; padding: 12px 16px; font-size: 14px; font-weight: 700; color: ${C.inkDeep}; margin: 0 0 12px; }
  .breadcrumb-niveau { display: inline-flex; gap: 4px; align-items: center; }
  .rayon-flou .visual-frame img, .rayon-flou .thumb img { filter: blur(22px); }
  .mini-trust { display: flex; flex-direction: column; gap: 8px; font-size: 14px; color: ${C.inkSoft}; }
  .mini-trust > div { display: flex; align-items: center; gap: 8px; color: ${C.ink}; }
  .mini-trust span { color: ${C.inkSoft}; }
  .mini-trust b { color: ${C.inkDeep}; }

  /* ═══════════ RESPONSIVE ═══════════ */
  @media (min-width: 800px) {
    .product-layout { grid-template-columns: 1fr 1fr; gap: 48px; }
  }
  @media (min-width: 1000px) {
    .product-layout { grid-template-columns: 5fr 6fr; }
    .app { padding-bottom: 0; }
  }
`
