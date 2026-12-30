import { describe, it, expect } from 'vitest'
import { normaliserCadre, sansCjk, validerReponse, nomDeCouleur } from '@/lib/ia/lireCatalogue'
import {
  prixAchatKMF, prixDeVente, rapprocherCouleur, nomsProches, couleursDouteuses, finaliserCouleurs,
  produitDeReference, doublons, codeFournisseur, brouillonDepuisIA, produitAInserer, variantesDe, raisonsAVerifier,
} from '@/components/admin/import/regles'
import { photoDeCouleur, repereCouleur } from '@/lib/photosCouleur'

/* Une réponse Gemini simulée, telle que le modèle la renvoie (cadres [haut, gauche, bas, droite] sur 0-1000) */
const reponse = (patch = {}) => ({ produits: [{
  reference: 'Y112', nom_propose: 'Robe longue imprimé tropical', description_proposee: 'Robe mi-longue.',
  prix_achat: 3, devise: 'USD', tailles: [],
  couleurs: [{ code: 'Y112-45', nom_fr: 'Vert prairie', a_verifier: false, remarque: '', photo: [191, 326, 486, 482] }],
  photo_principale: [191, 30, 781, 325], remarques: '', est_mannequin_ia: true, ...patch,
}] })

describe('normaliserCadre', () => {
  const voulu = { x0: 0.3, y0: 0.2, x1: 0.5, y1: 0.4 }
  it('lit les tableaux box_2d, les millièmes, les pourcentages et les fractions', () => {
    expect(normaliserCadre([200, 300, 400, 500])).toEqual(voulu)
    expect(normaliserCadre({ box_2d: [200, 300, 400, 500] })).toEqual(voulu)
    expect(normaliserCadre({ x0: 30, y0: 20, x1: 50, y1: 40 })).toEqual(voulu)
    expect(normaliserCadre({ xmin: 0.3, ymin: 0.2, xmax: 0.5, ymax: 0.4 })).toEqual(voulu)
    expect(normaliserCadre(null)).toBeNull()
  })
})

describe('sansCjk', () => {
  it('retire le chinois et la ponctuation qui reste', () => {
    expect(sansCjk('Y1047 克')).toBe('Y1047')
    expect(sansCjk('绿色 - Vert')).toBe('Vert')
    expect(sansCjk('大红')).toBe('')
  })
})

describe('Validation de la réponse de l’IA', () => {
  it('accepte une réponse correcte et ramène les cadres en fractions', () => {
    const { produits, ignores } = validerReponse(reponse())
    expect(ignores).toEqual([])
    expect(produits[0].photo_principale).toEqual({ x0: 0.03, y0: 0.191, x1: 0.325, y1: 0.781 })
  })
  it('refuse un prix négatif, avec un motif', () => {
    const { produits, ignores } = validerReponse(reponse({ prix_achat: -3 }))
    expect(produits).toEqual([])
    expect(ignores[0]).toEqual({ reference: 'Y112', motif: 'prix manquant ou négatif' })
  })
  it('ne garde pas un cadre hors limites', () => {
    const { produits } = validerReponse(reponse({ photo_principale: [-10, 0, 1500, 400] }))
    expect(produits[0].photo_principale).toBeNull()
  })
  it('une couleur avec du chinois est à vérifier ; une page sans produit est vide', () => {
    const { produits } = validerReponse(reponse({ couleurs: [{ code: 'Y112-1', nom_fr: 'Noir 克', photo: null }] }))
    expect(produits[0].couleurs[0]).toMatchObject({ nom_fr: 'Noir', a_verifier: true })
    expect(validerReponse({ produits: [] })).toEqual({ produits: [], ignores: [] })
  })
})

describe('Règle de prix', () => {
  it('3 $ à 440 KMF, × 3, arrondi à 500 au-dessus → 4 000 KMF', () => {
    const achat = prixAchatKMF(3, 'USD', { USD: 440 })
    expect(achat).toBe(1320)
    expect(prixDeVente(achat, 3, 500)).toBe(4000)
  })
  it('un montant déjà rond ne monte pas d’un pas, et sans taux il n’y a pas de prix', () => {
    expect(prixDeVente(1000, 3, 500)).toBe(3000)
    expect(prixAchatKMF(3, 'CNY', { USD: 440 })).toBeNull()
    expect(prixDeVente(null, 3, 500)).toBeNull()
  })
})

describe('Couleurs', () => {
  it('rapproche des couleurs courantes sans perdre les nuances', () => {
    expect(rapprocherCouleur('Rouge vif')).toBe('Rouge')
    expect(rapprocherCouleur('BLEU FONCÉ')).toBe('Bleu')
    expect(rapprocherCouleur('vert prairie')).toBe('Vert prairie')
    expect(rapprocherCouleur('Bleu marine')).toBe('Bleu marine')
  })
  it('repère les noms en double ou presque', () => {
    expect(nomsProches('Vert', 'Vert prairie')).toBe(true)
    expect(nomsProches('rose', 'Rose')).toBe(true)
    expect(nomsProches('Vert', 'Verveine')).toBe(false)
    const couleurs = [{ nom_fr: 'Vert' }, { nom_fr: 'Noir', a_verifier: true }, { nom_fr: 'Vert prairie' }, { nom_fr: 'Rose' }]
    expect(couleursDouteuses(couleurs)).toEqual([0, 1, 2])
  })
  it('ne laisse jamais deux couleurs avec le même nom', () => {
    const noms = finaliserCouleurs([{ nom_fr: 'Rouge' }, { nom_fr: 'Rouge vif' }, { nom_fr: 'Rouge' }, { nom_fr: '' }]).map((c) => c.nom_fr)
    expect(noms).toEqual(['Rouge', 'Rouge vif', 'Rouge 2', 'Couleur 4'])
  })
  it('lit la réponse du 2e regard', () => {
    expect(nomDeCouleur('Noir.')).toBe('Noir')
    expect(nomDeCouleur('La couleur principale est le bleu marine.')).toBe('Bleu marine')
    expect(nomDeCouleur('Je ne peux pas déterminer cela avec certitude')).toBe('')
  })
})

describe('Doublons par référence', () => {
  const produits = [{ nom: 'Robe Y112', reference_fournisseur: 'Y112' }, { nom: 'Sans référence', reference_fournisseur: null }]
  it('sans tenir compte des majuscules', () => {
    expect(produitDeReference(produits, 'y112')?.nom).toBe('Robe Y112')
    expect(produitDeReference(produits, '')).toBeNull()
    expect(doublons([{ id: 'a', reference: 'y112', nom: 'A' }, { id: 'b', reference: 'Y9', nom: 'B' }, { id: 'c', reference: 'y9', nom: 'C' }], produits))
      .toEqual({ a: { nom: 'Robe Y112', enBase: true }, c: { nom: 'B', enBase: false } })
  })
  it('un code fournisseur ne garde que lettres, chiffres et tirets', () => {
    expect(codeFournisseur(' Y1047 - 3 !')).toBe('Y1047-3')
  })
})

describe('Du catalogue au brouillon', () => {
  const reglages = { categorie: 'Vêtements', type: 'Robes', publicCible: 'femme', origine: 'Chine', tailles: ['M', 'L'], multiplicateur: 3, arrondi: 500, modePaiement: 'livraison' }
  const lu = validerReponse(reponse()).produits[0]
  const b = brouillonDepuisIA({ ...lu, couleurs: finaliserCouleurs(lu.couleurs) }, { page: 2, rang: 0, photos: { principale: 'P', couleurs: ['C'] }, reglages, taux: { USD: 440 } })

  it('calcule le prix, prend les tailles par défaut et n’a rien à vérifier', () => {
    expect(b).toMatchObject({ prixAchatKMF: 1320, prixVente: 4000, tailles: ['M', 'L'] })
    expect(raisonsAVerifier(b)).toEqual([])
  })
  it('crée toujours un brouillon, sans la mention du mannequin', () => {
    const ligne = produitAInserer(b, reglages, ['u'])
    expect(ligne).toMatchObject({ actif: false, multi_versions: false, prix_achat: 1320, reference_fournisseur: 'Y112', couleurs_fournisseur: { 'Vert prairie': 'Y112-45' } })
    expect(JSON.stringify(ligne)).not.toMatch(/mannequin|IA/)
  })
  it('crée les variantes couleur × taille', () => {
    expect(variantesDe(b, 7)).toEqual([
      { produit_id: 7, couleur: 'Vert prairie', taille: 'M', disponible: true },
      { produit_id: 7, couleur: 'Vert prairie', taille: 'L', disponible: true },
    ])
  })
})

describe('Photo de la couleur choisie', () => {
  const images = ['https://x/produits/1-aa.webp', `https://x/produits/2-bb--c-${repereCouleur('Vert prairie')}.webp`, 'https://x/produits/3-cc--c-vert.webp']
  it('retrouve la photo par le nom du fichier', () => {
    expect(photoDeCouleur(images, 'Vert prairie')).toBe(1)
    expect(photoDeCouleur(images, 'Vert')).toBe(2)
    expect(photoDeCouleur(images, 'Noir')).toBe(-1)
  })
})
