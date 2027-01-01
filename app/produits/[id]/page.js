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
import { ecrireAchatDirect } from '@/lib/achatDirect'
import BoutonsAchat from '@/components/produit/BoutonsAchat'
import { photoDeCouleur } from '@/lib/photosCouleur'
import ChoixConfig from '@/components/produit/ChoixConfig'
import PlusieursVersions from '@/components/produit/PlusieursVersions'
import { modePlusieursVersions, estVersion } from '@/lib/versions'
import { LigneDevises, PrixBarre, MentionDevises } from '@/components/ui/Prix'
import {
  nettoyerChoix, completerChoix, configChoisie, optionsObligatoires, prixSelonChoix, aPrixPropres, libelleCourt, OPTIONS,
} from '@/lib/configurations'
import { formatKMF, phraseQuantiteGroupee, variantesAnciennes, libellePublic, livraisonIncluse } from '@/lib/produit'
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
  const [choix, setChoix] = useState({}) // { etat_produit, stockage, reseau, couleur, taille } : ce que le client a choisi LUI-MÊME
  const [avisChoix, setAvisChoix] = useState('') // « ton choix a été retiré… »
  const [confirmation, setConfirmation] = useState('') // « Ajouté : … » après l'ajout au panier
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
        .select('id, nom, description, categorie, sous_categorie, origine, prix_detail, prix_gros, qte_min_gros, mode_paiement, avance_unitaire, livraison_incluse, actif, images, videos, public_cible, marque, prix_barre, multi_versions')
        .eq('id', id)
        .single()
      setProduit(p)
      setPhotoActive(0)

      const { data: v } = await supabase.from('variantes')
        .select('id, produit_id, type_version, modele, taille, couleur, stockage, reseau, etat_produit, prix, prix_barre, disponible')
        .eq('produit_id', id)
        .order('taille').order('couleur')
      setVariantes(v || [])
      setChoix({})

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

  // Anciennes données (tailles et couleurs en lignes séparées) : les choix ne se filtrent pas entre eux
  const anciennes = variantesAnciennes(variantes)
  // Choix effectifs = ceux du client + ce qui n'a plus qu'une seule possibilité (choisi d'office, sans bloquer les autres choix)
  const choixEff = anciennes ? choix : completerChoix(variantes, choix)
  const varianteChoisie = variantes.length === 0 ? null : anciennes
    ? (variantes.find((v) => choix.taille && v.taille === choix.taille && !v.couleur)
      || variantes.find((v) => choix.couleur && v.couleur === choix.couleur && !v.taille) || null)
    : configChoisie(variantes, choixEff) || null

  const choisir = (cle, valeur) => {
    const demande = { ...choix, [cle]: choix[cle] === valeur ? undefined : valeur }   // un second clic annule le choix
    setConfirmation('')
    // La photo de la couleur choisie passe en grand
    if (cle === 'couleur' && demande.couleur) {
      const i = photoDeCouleur(produit.images || [], demande.couleur)
      if (i >= 0) setPhotoActive(i)
    }
    if (anciennes) { setChoix(demande); return }
    const { choix: propre, retires } = nettoyerChoix(variantes, demande, cle)
    setChoix(propre)
    setAvisChoix(retires.length > 0
      ? `Ton choix « ${retires.map((r) => r.valeur).join(' », « ')} » a été retiré : il n\u2019existe pas avec ta sélection.` : '')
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
    if (anciennes) {
      if (!choix.taille && !choix.couleur) raisonBloquee = `Choisis une ${motTaille} ou une couleur.`
    } else {
      const manquants = optionsObligatoires(variantes).filter((k) => !choixEff[k]).map((k) => (k === 'taille' ? motTaille : OPTIONS.find((o) => o.cle === k).titre.toLowerCase()))
      if (manquants.length > 0) raisonBloquee = `Choisis : ${manquants.length > 1 ? `${manquants.slice(0, -1).join(', ')} et ${manquants[manquants.length - 1]}` : manquants[0]}.`
      else if (!varianteChoisie) raisonBloquee = 'Cette configuration n\u2019est plus disponible.'
    }
    raisonChoix = !!raisonBloquee
  }
  const choixManquant = tentative && raisonChoix

  // Prix selon la configuration choisie (« dès … » tant qu'il reste un choix à faire)
  const prixPropres = aPrixPropres(variantes)
  const sel = prixSelonChoix(variantes, produit, choixEff)
  const multi = modePlusieursVersions(produit, variantes)
  const lotPossible = !multi && !!produit?.prix_gros && !prixPropres   // pas de prix par lot quand les configurations ont chacune leur prix

  // En base, prix_gros = prix TOTAL du lot
  const enGros = mode === 'lot' && lotPossible
  const tailleLot = produit?.qte_min_gros || 6
  const prixLot = produit?.prix_gros || 0
  const prixParPieceEnLot = tailleLot ? Math.round(prixLot / tailleLot) : 0

  // Total = (nb unités × prix unité) OU (nb lots × prix du lot)
  const prixTotal = enGros ? prixLot * quantite : sel.prix * quantite

  const nbPiecesTotal = enGros ? quantite * tailleLot : quantite

  // Avance par pièce, pour l'affichage (la base recalcule) : jamais plus que le prix de la pièce
  const paiementComplet = produit?.mode_paiement === 'integral'
  const avancePiece = paiementDe(produit) === 'avance'
    ? paiementParPiece(produit, enGros ? prixParPieceEnLot : sel.prix)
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
    const libelle = varianteChoisie ? libelleCourt(varianteChoisie) : ''
    const autre = [variantes.some((v) => v.couleur) && 'couleur', variantes.some((v) => v.taille) && motTaille].filter(Boolean)
    setConfirmation(`Ajouté : ${produit.nom}${libelle ? ` — ${libelle}` : ''}.${variantes.length > 0
      ? ` Tu en veux aussi dans ${autre.length > 0 ? `une autre ${autre.join(' ou ')}` : 'une autre configuration'} ? Choisis-la et ajoute-la.` : ''}`)
    setAjoute(true)
    setTimeout(() => setAjoute(false), 1800)
  }

  /* Achat direct : seulement cet article, le panier n'est pas touché */
  const acheter = () => {
    if (raisonBloquee) return
    const ligne = { id: produit.id, mode: enGros ? 'lot' : 'unite', quantite, ...(varianteChoisie ? { variante_id: varianteChoisie.id } : {}) }
    if (ecrireAchatDirect([ligne])) router.push('/commande?direct=1')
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
    <div className={`app ${multi ? 'app-multi' : 'app-achat'}`}>
      <style>{css}</style>
      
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
                <>
                  <span className="info-price">
                    {sel.des && <span className="info-des">dès </span>}{formatKMF(sel.prix)}
                    <span className="info-currency"> KMF</span>
                  </span>
                  <PrixBarre barre={sel.barre} prix={sel.prix} />
                </>
              )}
            </div>
            <LigneDevises kmf={enGros ? prixLot : sel.prix} className="info-devises" />
            <p className="info-livraison"><Icone icone={Truck} /> {livraisonIncluse(produit) ? 'Livraison incluse' : 'Livraison en plus : les frais te sont annoncés avant l\u2019achat'}</p>
            <ResumeAvis donnees={avisPublics} />
            <p className="price-note"><b className={`pc-badge pc-badge-${tonPaiement(produit)}`}>{badgePaiement(produit)}</b> {detailPaiement(produit)}</p>
            {lotPossible && (
              <p className="price-note">{phraseQuantiteGroupee(produit)}</p>
            )}

            {(fiche.etat || fiche.sim) && !variantes.some((v) => v.reseau || v.etat_produit) ? (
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

            {/* Configuration : état, stockage, réseau, couleur, taille */}
            {!multi && variantes.length > 0 && (
              <>
                <ChoixConfig variantes={variantes} produit={produit} choix={choixEff} manuels={choix} onChoisir={choisir}
                  manque={choixManquant} independantes={anciennes} />
                {avisChoix && <p className="avis-choix" role="status">{avisChoix}</p>}
                {choixManquant && <p className="add-raison" role="alert">{raisonBloquee}</p>}
              </>
            )}

            {multi ? (
              <>
                <PlusieursVersions produit={produit} variantes={variantes.filter(estVersion)} bloque={masquePourClients}
                  onAcheter={(lignes) => { if (ecrireAchatDirect(lignes)) router.push('/commande?direct=1') }} />
                {masquePourClients && <p className="add-raison" role="status">{raisonBloquee}</p>}
                <MentionDevises />
                {!user && <p className="guest-note">Pas besoin de compte : tu commandes avec ton prénom et ton téléphone.</p>}
              </>
            ) : lotPossible ? (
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
                    <span className="mode-card-price">{formatKMF(sel.prix)} KMF</span>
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
            {!multi && <div className="cta-box">
              <div className="cta-total">
                <span>Total</span>
                <b>{formatKMF(prixTotal)} KMF</b>
              </div>
              <LigneDevises kmf={prixTotal} className="cta-devises" />
              <div className="cta-row">
                <button onClick={() => setFavori(!favori)} className="fav-btn"
                  aria-pressed={favori} aria-label={favori ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
                  <Icone icone={Heart} taille={24} fill={favori ? C.clay : 'none'} color={favori ? C.clay : C.inkDeep} />
                </button>
                <div className="achat-barre">
                  {raisonChoix && <p className="achat-aide" role="status">{raisonBloquee}</p>}
                  <BoutonsAchat
                    onAjouter={ajouterPanier} ajouterBloque={masquePourClients} ajoute={ajoute}
                    onAcheter={acheter} acheterBloque={!!raisonBloquee}
                    ajouter={{
                      court: ajoute ? 'Ajouté' : 'Ajouter au panier',
                      long: ajoute ? <><Icone icone={Check} /> Ajouté au panier</> : varianteChoisie ? `Ajouter — ${libelleCourt(varianteChoisie)}` : 'Ajouter au panier',
                    }}
                    acheter={{ court: 'Acheter', long: 'Acheter maintenant' }}
                  />
                </div>
              </div>
              {masquePourClients && <p className="add-raison" role="status">{raisonBloquee}</p>}
              {confirmation && (
                <p className="ajout-ok" role="status">
                  <Icone icone={Check} /> <span>{confirmation} <Link href="/panier" className="trust-lien">Voir le panier</Link></span>
                </p>
              )}
              <MentionDevises />
              {!user && (
                <p className="guest-note">
                  Pas besoin de compte : tu commandes avec ton prénom et ton téléphone.
                </p>
              )}
            </div>}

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
  .app-multi { padding-bottom: 260px; }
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
  .info-des { font-size: 18px; font-weight: 600; color: ${C.inkSoft}; }
  .info-devises { margin: -4px 0 10px; }
  .info-livraison { display: flex; align-items: center; gap: 6px; font-size: 14px; color: ${C.inkSoft}; margin: -4px 0 16px; }
  .cta-devises { text-align: right; margin: -4px 0 10px; }
  .avis-choix { font-size: 14px; color: ${C.inkSoft}; margin: -8px 0 16px; line-height: 1.4; }
  .ajout-ok { display: flex; align-items: flex-start; gap: 10px; margin: 12px 0 0; padding: 12px 14px; background: #e9f5ee; border: 1px solid #a9d5bc; border-radius: 10px; font-size: 15px; font-weight: 600; color: #1f5238; line-height: 1.45; }
  .ajout-ok svg { flex: none; margin-top: 2px; }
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
  .achat-barre { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .achat-aide { font-size: 14px; font-weight: 700; color: ${C.clay}; margin: 0; line-height: 1.35; text-align: center; }
  /* Téléphone : les deux boutons restent collés en bas, au-dessus de la navigation */
  @media (max-width: 999px) {
    .achat-barre {
      position: fixed; left: 0; right: 0; bottom: calc(61px + env(safe-area-inset-bottom, 0px)); z-index: 39;
      padding: 8px 12px 10px; background: ${C.white}; border-top: 1px solid ${C.line}; box-shadow: 0 -6px 18px rgba(0,0,0,.08);
    }
    .app-achat { padding-bottom: calc(180px + env(safe-area-inset-bottom, 0px)); }
  }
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
    .app-multi { padding-bottom: 170px; }
  }
`
