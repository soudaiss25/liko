'use client'

/* ─────────── components/admin/import/ReglagesImport.js ───────────
   Étape 1 : le fichier et les réglages (retenus pour la prochaine fois).
*/

import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import Icone from '@/components/ui/Icone'
import ChampType from '@/components/admin/ChampType'
import {
  CATEGORIES, ORIGINES, PUBLICS, categorieAvecPublic, sousCategoriesDe, categorieCanonique, typeObligatoire,
  taillesProposees, modeTailles, nettoyerLibelle, formatKMF, ordonnerValeurs,
} from '@/lib/produit'
import { prixAchatKMF, prixDeVente } from '@/components/admin/import/regles'
import { estPdf, estImage, compterPages, TAILLE_FICHIERS_MAX, PAGES_MAX } from '@/lib/import/navigateur'
import { erreurPlage } from '@/lib/import/plage'
import BlocPages from './BlocPages'

export const REGLAGES_DEFAUT = {
  categorie: CATEGORIES[0], type: '', publicCible: '', origine: 'Chine', tailles: ['S', 'M', 'L', 'XL'],
  multiplicateur: 3, arrondi: 500, modePaiement: 'livraison', avance: '', livraisonIncluse: true,
}

const PAIEMENTS = [
  { valeur: 'livraison', label: 'Paiement à la livraison' },
  { valeur: 'avance', label: 'Avance' },
  { valeur: 'integral', label: 'Paiement complet' },
]

export default function ReglagesImport({ reglages, onReglages, produits, taux, onLancer, occupe }) {
  const [fichiers, setFichiers] = useState([])
  const [erreur, setErreur] = useState('')
  const [survol, setSurvol] = useState(false)
  const [refusees, setRefusees] = useState([]) // types créés malgré la ressemblance avec un autre
  const [nbPages, setNbPages] = useState(0)    // 0 = pas encore compté
  const [plage, setPlage] = useState({ debut: '1', fin: '' })
  const [erreurPages, setErreurPages] = useState(null)
  const dernierChoix = useRef(0)               // un fichier choisi ensuite annule le comptage en cours
  const r = reglages
  const changer = (patch) => onReglages({ ...r, ...patch })

  const choisir = async (liste) => {
    const tous = Array.from(liste || [])
    const pdf = tous.find(estPdf)
    const retenus = pdf ? [pdf] : tous.filter(estImage).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }))
    if (retenus.length === 0) { setErreur('Choisis un PDF, ou des photos JPEG, PNG ou WebP.'); return }
    if (retenus.reduce((s, f) => s + f.size, 0) > TAILLE_FICHIERS_MAX) { setErreur(`Fichier trop lourd : ${TAILLE_FICHIERS_MAX / 1024 / 1024} Mo maximum.`); return }
    if (retenus.length > PAGES_MAX) { setErreur(`${PAGES_MAX} pages maximum.`); return }
    setErreur('')
    setErreurPages(null)
    setFichiers(retenus)
    setNbPages(0)

    const numero = ++dernierChoix.current
    let n = 0
    let probleme = ''
    try {
      n = await compterPages(retenus)
      if (n > PAGES_MAX) probleme = `${PAGES_MAX} pages maximum.`
    } catch {
      probleme = 'Ce fichier ne peut pas être ouvert. Vérifie que c’est un PDF ou une photo lisible.'
    }
    if (numero !== dernierChoix.current) return
    if (probleme) { setErreur(probleme); setFichiers([]); return }
    setNbPages(n)
    setPlage({ debut: '1', fin: String(n) })
  }

  const memeRayon = produits.filter((p) => categorieCanonique(p.categorie) === categorieCanonique(r.categorie))
  const compte = new Map()
  memeRayon.forEach((p) => p.sous_categorie && compte.set(p.sous_categorie, (compte.get(p.sous_categorie) || 0) + 1))
  const connus = [...compte].map(([valeur, nombre]) => ({ valeur, nombre }))
  const tailles = ordonnerValeurs([...new Set([...taillesProposees(r.categorie), ...r.tailles])], taillesProposees(r.categorie))

  const achat = prixAchatKMF(3, 'USD', taux)
  const vente = prixDeVente(achat, r.multiplicateur, r.arrondi)

  const lancer = () => {
    if (fichiers.length === 0) { setErreur('Ajoute d’abord ton catalogue.'); return }
    if (typeObligatoire(r.categorie) && !nettoyerLibelle(r.type)) { setErreur('Choisis le type de produit.'); return }
    if (!(Number(r.multiplicateur) > 0) || !(Number(r.arrondi) > 0)) { setErreur('Vérifie la règle de prix.'); return }
    if (r.modePaiement === 'avance' && !(Number(r.avance) > 0)) { setErreur('Indique l’avance demandée par pièce.'); return }
    setErreur('')
    if (!nbPages) { setErreur('Attends la fin de la lecture du nombre de pages.'); return }
    const invalide = erreurPlage(plage.debut, plage.fin, nbPages)
    setErreurPages(invalide)
    if (invalide) { document.getElementById(`im-${invalide.champ}`)?.focus(); return }
    onLancer(fichiers, { nbPages, debut: Number(plage.debut), fin: Number(plage.fin) })
  }

  return (
    <div>
      <label className={`im-zone ${survol ? 'im-zone-on' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setSurvol(true) }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); choisir(e.dataTransfer.files) }}>
        <Icone icone={Upload} taille={28} />
        <b>Glisse ton PDF ou tes photos ici</b>
        <span className="btn-secondary">Choisir un fichier</span>
        <small>PDF, JPEG, PNG ou WebP · {TAILLE_FICHIERS_MAX / 1024 / 1024} Mo et {PAGES_MAX} pages maximum</small>
        <input type="file" className="visually-hidden" multiple accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => { choisir(e.target.files); e.target.value = '' }} />
      </label>
      {fichiers.length > 0 && (
        <p className="im-fichier" role="status">{fichiers.length === 1 ? fichiers[0].name : `${fichiers.length} photos`}</p>
      )}

      <div className="row">
        <div className="field">
          <label className="label" htmlFor="im-categorie">Catégorie</label>
          <select id="im-categorie" className="input" value={r.categorie}
            onChange={(e) => changer({ categorie: e.target.value, type: '', tailles: taillesProposees(e.target.value).slice(0, 4) })}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="im-origine">Origine</label>
          <select id="im-origine" className="input" value={r.origine} onChange={(e) => changer({ origine: e.target.value })}>
            {ORIGINES.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      </div>

      <ChampType key={r.categorie} label={typeObligatoire(r.categorie) ? 'Type (obligatoire)' : 'Type'} valeur={r.type}
        onChange={(type) => changer({ type })} connus={connus} suggestions={sousCategoriesDe(r.categorie)}
        refusees={refusees} onRefuser={(v) => setRefusees((l) => [...l, v])} />

      {categorieAvecPublic(r.categorie) && (
        <div className="field" role="group" aria-label="Public">
          <span className="label">Public</span>
          <div className="im-tailles">
            {PUBLICS.map((o) => (
              <button key={o.valeur} type="button" aria-pressed={r.publicCible === o.valeur}
                className={`im-pastille ${r.publicCible === o.valeur ? 'im-pastille-on' : ''}`}
                onClick={() => changer({ publicCible: r.publicCible === o.valeur ? '' : o.valeur })}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {modeTailles(r.categorie) !== 'aucune' && tailles.length > 0 && (
        <div className="field" role="group" aria-label="Tailles par défaut">
          <span className="label">Tailles par défaut <span className="optional">— si le catalogue n’en donne pas</span></span>
          <div className="im-tailles">
            {tailles.map((t) => (
              <button key={t} type="button" aria-pressed={r.tailles.includes(t)}
                className={`im-pastille ${r.tailles.includes(t) ? 'im-pastille-on' : ''}`}
                onClick={() => changer({ tailles: ordonnerValeurs(r.tailles.includes(t) ? r.tailles.filter((x) => x !== t) : [...r.tailles, t], taillesProposees(r.categorie)) })}>
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="row">
        <div className="field">
          <label className="label" htmlFor="im-mult">Prix de vente = prix d’achat ×</label>
          <input id="im-mult" className="input" type="number" inputMode="decimal" min="0" step="0.1" value={r.multiplicateur}
            onChange={(e) => changer({ multiplicateur: e.target.value })} />
        </div>
        <div className="field">
          <label className="label" htmlFor="im-arrondi">Arrondi au-dessus, à (KMF)</label>
          <input id="im-arrondi" className="input" type="number" inputMode="numeric" min="1" value={r.arrondi}
            onChange={(e) => changer({ arrondi: e.target.value })} />
        </div>
      </div>
      <p className="im-apercu" role="status">
        {achat && vente
          ? `3 $ → ${formatKMF(achat)} KMF d’achat → ${formatKMF(vente)} KMF de vente`
          : 'Taux du dollar inconnu : règle-le dans Réglages.'}
      </p>

      <div className="row">
        <div className="field">
          <label className="label" htmlFor="im-paiement">Mode de paiement</label>
          <select id="im-paiement" className="input" value={r.modePaiement} onChange={(e) => changer({ modePaiement: e.target.value })}>
            {PAIEMENTS.map((p) => <option key={p.valeur} value={p.valeur}>{p.label}</option>)}
          </select>
        </div>
        {r.modePaiement === 'avance' && (
          <div className="field">
            <label className="label" htmlFor="im-avance">Avance par pièce (KMF)</label>
            <input id="im-avance" className="input" type="number" inputMode="numeric" min="0" value={r.avance}
              onChange={(e) => changer({ avance: e.target.value })} />
          </div>
        )}
      </div>

      <div className="field">
        <label className="checkbox-row">
          <input type="checkbox" checked={r.livraisonIncluse !== false} onChange={(e) => changer({ livraisonIncluse: e.target.checked })} />
          <span>Le prix affiché inclut la livraison</span>
        </label>
      </div>

      {erreur && <p className="err" role="alert">{erreur}</p>}

      {fichiers.length > 0 && !nbPages && <p className="im-note" role="status">Lecture du nombre de pages…</p>}
      {nbPages > 1 && (
        <BlocPages nbPages={nbPages} debut={plage.debut} fin={plage.fin} erreur={erreurPages}
          onChange={(p) => { setPlage(p); setErreurPages(null) }} />
      )}
      <button type="button" className="btn-primary im-large" onClick={lancer} disabled={occupe}>Lire le catalogue</button>
    </div>
  )
}
